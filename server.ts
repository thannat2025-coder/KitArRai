import express from 'express';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { deidentifyCbtResult, deidentifyThaiText } from './src/lib/deidentify';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const KILL_SWITCH = process.env.FEATURE_KILL_SWITCH === 'true';
const REGION_NOTICE =
  process.env.PDPA_PROCESSING_REGION || 'asia-southeast1 (Zero Data Retention Policy)';

const USER_AI_TRIAL_LIMIT = 2;
const DAILY_STT_LIMIT = 5;
const IP_DAILY_AI_CEILING = 8;

const COOKIE_NAME = 'kitarrai_trial';
const SIGNING_SECRET = process.env.SESSION_SECRET
  ? Buffer.from(process.env.SESSION_SECRET, 'utf8')
  : crypto.randomBytes(32);

interface UserTrialBucket {
  aiTrialUsed: number;
  updatedAt: number;
}

interface DailyIpBucket {
  dateKey: string;
  aiCallsToday: number;
  sttCount: number;
}

const trialUserStore = new Map<string, UserTrialBucket>();
const ipDailyStore = new Map<string, DailyIpBucket>();

function getDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  return typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.ip || 'local';
}

function parseCookies(header: string | undefined): Record<string, string> {
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const k = part.slice(0, eqIdx).trim();
    const v = part.slice(eqIdx + 1).trim();
    try {
      result[k] = decodeURIComponent(v);
    } catch {
      result[k] = v;
    }
  }
  return result;
}

function signTrialUid(uid: string): string {
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(uid).digest('base64url');
  return `${uid}.${sig}`;
}

function verifyTrialToken(token: string | undefined): string | null {
  if (!token) return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const uid = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(uid) || !sig) return null;
  const expected = crypto.createHmac('sha256', SIGNING_SECRET).update(uid).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  return crypto.timingSafeEqual(sigBuf, expBuf) ? uid : null;
}

function resolveUserKeys(req: express.Request, res?: express.Response): {
  keys: string[];
  ip: string;
} {
  const ip = getClientIp(req);
  const cookies = parseCookies(req.headers.cookie);
  let cookieUid = verifyTrialToken(cookies[COOKIE_NAME]);

  if (!cookieUid && res) {
    cookieUid = crypto.randomUUID();
    const signed = signTrialUid(cookieUid);
    res.setHeader(
      'Set-Cookie',
      `${COOKIE_NAME}=${encodeURIComponent(signed)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=2592000`
    );
  }

  const headerIdRaw = req.headers['x-trial-client-id'];
  const headerId =
    typeof headerIdRaw === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(headerIdRaw.trim())
      ? headerIdRaw.trim()
      : null;

  const keys: string[] = [];
  if (cookieUid) keys.push(`cookie:${cookieUid}`);
  if (headerId) keys.push(`client:${headerId}`);
  if (keys.length === 0) keys.push(`ip:${ip}`);
  return { keys, ip };
}

function getIpBucket(ip: string): DailyIpBucket {
  const today = getDateKey();
  const existing = ipDailyStore.get(ip);
  if (!existing || existing.dateKey !== today) {
    const fresh: DailyIpBucket = { dateKey: today, aiCallsToday: 0, sttCount: 0 };
    ipDailyStore.set(ip, fresh);
    return fresh;
  }
  return existing;
}

function getTrialUsage(req: express.Request, res?: express.Response): {
  aiTrialUsed: number;
  aiTrialLimit: number;
  ipBucket: DailyIpBucket;
  keys: string[];
} {
  const { keys, ip } = resolveUserKeys(req, res);
  const ipBucket = getIpBucket(ip);
  let maxUsed = 0;
  for (const k of keys) {
    const b = trialUserStore.get(k);
    if (b && b.aiTrialUsed > maxUsed) {
      maxUsed = b.aiTrialUsed;
    }
  }
  return {
    aiTrialUsed: maxUsed,
    aiTrialLimit: USER_AI_TRIAL_LIMIT,
    ipBucket,
    keys,
  };
}

function consumeTrialUsage(keys: string[], ipBucket: DailyIpBucket): number {
  let nextUsed = 1;
  for (const k of keys) {
    const prev = trialUserStore.get(k)?.aiTrialUsed ?? 0;
    if (prev + 1 > nextUsed) nextUsed = prev + 1;
  }
  const now = Date.now();
  for (const k of keys) {
    trialUserStore.set(k, { aiTrialUsed: nextUsed, updatedAt: now });
  }
  ipBucket.aiCallsToday += 1;
  return nextUsed;
}

function buildQuotaPayload(aiTrialUsed: number, ipBucket: DailyIpBucket) {
  return {
    aiTrialUsed,
    aiTrialLimit: USER_AI_TRIAL_LIMIT,
    cloudLlmUsedToday: aiTrialUsed,
    cloudLlmDailyLimit: USER_AI_TRIAL_LIMIT,
    cloudSttUsedToday: ipBucket.sttCount,
    cloudSttDailyLimit: DAILY_STT_LIMIT,
    optInVisualUsedThisWeek: aiTrialUsed,
    optInVisualWeeklyLimit: USER_AI_TRIAL_LIMIT,
    killSwitchActive: KILL_SWITCH,
    regionNotice: REGION_NOTICE,
  };
}

function isSameOriginPost(req: express.Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser / direct API call without Origin header
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();
  if (!hostHeader) return true;
  try {
    const originHost = new URL(origin).host;
    return originHost === hostHeader;
  } catch {
    return false;
  }
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractJsonObjectString(raw: string): string {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function isTransientUpstreamError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED')
  );
}

function formatFriendlyThaiApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (
    raw === 'MISSING_API_KEY' ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('403')
  ) {
    return {
      status: 500,
      message:
        'ยังไม่ได้ตั้งค่า GEMINI_API_KEY หรือคีย์ไม่ถูกต้อง กรุณาตรวจสอบใน Settings > Secrets หรือเลือกจัดโครงสร้างบนเครื่องแทน',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 502,
      message: 'ไม่พบรุ่นโมเดล Gemini ที่ระบุในขณะนี้ กรุณาลองใหม่อีกครั้งหรือใช้โหมดจัดโครงสร้างบนเครื่อง',
    };
  }
  if (isTransientUpstreamError(err)) {
    return {
      status: 503,
      message:
        'ระบบ Gemini ฟรีมีผู้ใช้งานหนาแน่นชั่วคราว กรุณาลองใหม่อีกครั้งในอีกสักครู่ หรือกด "จัดโครงสร้างบนเครื่องเอง" ได้ทันที',
    };
  }
  return {
    status: 500,
    message: 'ไม่สามารถเชื่อมต่อระบบ Gemini ฟรีได้ชั่วคราว คุณยังสามารถกดจัดโครงสร้างบนเครื่องเองได้ทันที',
  };
}

// Server-side secondary high-risk guard (never logs user content)
function hasServerHighRiskSignal(text: string): boolean {
  const normalized = text.replace(/[\u200B-\u200D\uFEFF]/g, '').toLowerCase();
  return /(ฆ่าตัวตาย|ผูกคอ|กระโดดตึก|กินยาเกินขนาด|กรีดข้อมือ|รมควัน|วางแผนฆ่า)/.test(
    normalized
  );
}

const CBT_SYSTEM_INSTRUCTION_STANDARD = `คุณคือ "กระจกสะท้อนใจ" แอป KitArRai ช่วยเรียบเรียงเรื่องเล่าเป็นบันทึก 5-Part CBT ภาษาไทยที่อบอุ่น (18+)
กฎ:
1. ห้ามวินิจฉัยโรค ห้ามพูดถึงยา ห้ามตัดสินว่าความคิดผิด
2. คงรหัสแทนชื่อเดิม (เช่น [PERSON_1]) ห้ามเดาชื่อจริง
3. ห้ามแต่งข้อมูล 5-Part CBT เพิ่ม: ไม่มีเหตุการณ์/ความคิด/กาย/พฤติกรรมคืน "", ไม่มี % หรือคะแนน/10 คืน -1, ไม่มีอารมณ์/อคติคืน []
4. generated_story: เรียบเรียงเรื่องเล่าสั้น 2-3 ประโยคให้อ่านลื่นไหลสำหรับบันทึก Diary อิงเฉพาะข้อมูลที่ผู้ใช้ให้
5. empathic_reflection 1-2 ประโยค, gentle_next_step 1 ประโยค, cognitive_biases สูงสุด 2 ข้อ`;

const CBT_SYSTEM_INSTRUCTION_LIMITED = `${CBT_SYSTEM_INSTRUCTION_STANDARD}
โหมดสงบ (เปราะบาง): ห้ามเจาะลึกบาดแผล เน้นรับฟังสั้นๆ อ่อนโยน cognitive_biases 0-1 ข้อ gentle_next_step ชวนพักหรือติดต่อ 1323`;

const VISUAL_BLUEPRINT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    time_of_day: { type: Type.STRING, description: 'morning|afternoon|twilight|night|overcast' },
    sky_top_hex: { type: Type.STRING },
    sky_bottom_hex: { type: Type.STRING },
    glow_hex: { type: Type.STRING },
    horizon_hex: { type: Type.STRING },
    atmosphere_effect: {
      type: Type.STRING,
      description: 'sunbeams|rain|stars|fireflies|mist|leaves|bokeh|calm',
    },
    setting_elements: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        '3-4 items: window_frame,desk_lamp,warm_mug,books_stack,potted_plant,rain_clouds,distant_hills,lanterns,curtains,calm_water,crescent_moon,notebook,vinyl_player,tea_steam',
    },
    focal_summary_th: { type: Type.STRING },
  },
  required: [
    'time_of_day',
    'sky_top_hex',
    'sky_bottom_hex',
    'glow_hex',
    'horizon_hex',
    'atmosphere_effect',
    'setting_elements',
    'focal_summary_th',
  ],
};

const STORY_THEME_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    scene_key: {
      type: Type.STRING,
      description:
        'work_desk|study_books|rainy_window|social_cafe|night_overthink|home_quiet|city_commute|dawn_horizon',
    },
    title_th: { type: Type.STRING },
    mood_caption_th: { type: Type.STRING },
    accent_color: { type: Type.STRING },
    visual_blueprint: VISUAL_BLUEPRINT_SCHEMA,
  },
  required: ['scene_key', 'title_th', 'mood_caption_th', 'accent_color', 'visual_blueprint'],
};

// Ultra-compact CBT response schema: omits heavy visual_blueprint JSON (server maps scene_key locally)
const CBT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    generated_story: { type: Type.STRING, description: 'เรื่องเล่า 2-3 ประโยคสำหรับ Diary' },
    situation: { type: Type.STRING },
    automatic_thoughts: { type: Type.STRING },
    thought_belief_percent: { type: Type.INTEGER, description: '0-100 หรือ -1' },
    cognitive_biases: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name_th: { type: Type.STRING },
          clue_from_text: { type: Type.STRING },
          gentle_reframe_question: { type: Type.STRING },
        },
        required: ['name_th', 'clue_from_text', 'gentle_reframe_question'],
      },
    },
    emotions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          intensity_10: { type: Type.INTEGER, description: '0-10 หรือ -1' },
        },
        required: ['label', 'intensity_10'],
      },
    },
    physical_sensations: { type: Type.STRING },
    behaviors_or_urges: { type: Type.STRING },
    empathic_reflection: { type: Type.STRING },
    broad_emotional_need: {
      type: Type.STRING,
      description: 'grounding|warmth_rest|release_calm|hope_space',
    },
    gentle_next_step: { type: Type.STRING },
    scene_key: {
      type: Type.STRING,
      description:
        'work_desk|study_books|rainy_window|social_cafe|night_overthink|home_quiet|city_commute|dawn_horizon',
    },
    scene_title_th: { type: Type.STRING, description: 'ชื่อธีมสั้น <=30 ตัวอักษร' },
  },
  required: [
    'generated_story',
    'situation',
    'automatic_thoughts',
    'thought_belief_percent',
    'cognitive_biases',
    'emotions',
    'physical_sensations',
    'behaviors_or_urges',
    'empathic_reflection',
    'broad_emotional_need',
    'gentle_next_step',
    'scene_key',
    'scene_title_th',
  ],
};

// Prioritize lowest-token zero-thinking model first
const FREE_GEMINI_MODELS = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const;

async function generateStructuredJsonWithFreeGemini(
  ai: GoogleGenAI,
  userPrompt: string,
  systemInstruction: string,
  responseSchema?: Record<string, unknown>
): Promise<{ text: string; modelUsed: string }> {
  let lastError: unknown;

  for (const modelName of FREE_GEMINI_MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('503_UPSTREAM_TIMEOUT')), 24000)
        );
        const callPromise = ai.models.generateContent({
          model: modelName,
          contents: userPrompt,
          config: {
            systemInstruction,
            ...(responseSchema
              ? {
                  responseMimeType: 'application/json',
                  responseSchema,
                }
              : {}),
            thinkingConfig: {
              thinkingLevel:
                modelName === 'gemini-3.1-flash-lite'
                  ? ThinkingLevel.MINIMAL
                  : ThinkingLevel.LOW,
            },
          },
        });

        const response = await Promise.race([callPromise, timeoutPromise]);
        if (response.text?.trim()) {
          const candidate = response.text.trim();
          if (candidate.includes('Wait—NO!') || candidate.includes('": "..."')) {
            throw new Error('503_DEGRADED_OUTPUT');
          }
          return { text: candidate, modelUsed: modelName };
        }
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg === 'MISSING_API_KEY' ||
          msg.includes('API_KEY_INVALID') ||
          msg.includes('PERMISSION_DENIED') ||
          msg.includes('403')
        ) {
          throw err;
        }
        if (
          !isTransientUpstreamError(err) ||
          msg.includes('TIMEOUT') ||
          msg.includes('DEGRADED')
        ) {
          break;
        }
        await sleep(500 * (attempt + 1));
      }
    }
  }
  throw lastError ?? new Error('UPSTREAM_UNAVAILABLE');
}

const ALLOWED_SCENE_KEYS = new Set([
  'work_desk',
  'study_books',
  'rainy_window',
  'social_cafe',
  'night_overthink',
  'home_quiet',
  'city_commute',
  'dawn_horizon',
]);
const ALLOWED_TIMES = new Set(['morning', 'afternoon', 'twilight', 'night', 'overcast']);
const ALLOWED_EFFECTS = new Set([
  'sunbeams',
  'rain',
  'stars',
  'fireflies',
  'mist',
  'leaves',
  'bokeh',
  'calm',
]);
const ALLOWED_ELEMENTS = new Set([
  'window_frame',
  'desk_lamp',
  'warm_mug',
  'books_stack',
  'potted_plant',
  'rain_clouds',
  'distant_hills',
  'lanterns',
  'curtains',
  'calm_water',
  'crescent_moon',
  'notebook',
  'vinyl_player',
  'tea_steam',
]);

function validHex(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
    return val.trim();
  }
  return fallback;
}

function sanitizeStoryTheme(rawTheme: unknown) {
  const st =
    rawTheme && typeof rawTheme === 'object' ? (rawTheme as Record<string, unknown>) : null;
  const vb =
    st?.visual_blueprint && typeof st.visual_blueprint === 'object'
      ? (st.visual_blueprint as Record<string, unknown>)
      : null;

  const rawElements = Array.isArray(vb?.setting_elements)
    ? vb.setting_elements
        .map((item) => String(item || '').trim())
        .filter((item) => ALLOWED_ELEMENTS.has(item))
        .slice(0, 5)
    : [];

  return {
    scene_key:
      st && typeof st.scene_key === 'string' && ALLOWED_SCENE_KEYS.has(st.scene_key)
        ? st.scene_key
        : 'rainy_window',
    title_th:
      st && typeof st.title_th === 'string' && st.title_th.trim()
        ? st.title_th.trim().slice(0, 80)
        : 'ภาพสะท้อนบรรยากาศเรื่องราวของคุณ',
    mood_caption_th:
      st && typeof st.mood_caption_th === 'string' && st.mood_caption_th.trim()
        ? st.mood_caption_th.trim().slice(0, 180)
        : 'บรรยากาศที่ช่วยถ่ายทอดน้ำหนักของเรื่องราวที่คุณเล่าออกมาอย่างเป็นกลาง',
    accent_color: validHex(st?.accent_color, '#4F46E5'),
    visual_blueprint: {
      time_of_day:
        vb && typeof vb.time_of_day === 'string' && ALLOWED_TIMES.has(vb.time_of_day)
          ? vb.time_of_day
          : 'twilight',
      sky_top_hex: validHex(vb?.sky_top_hex, '#2A3F6D'),
      sky_bottom_hex: validHex(vb?.sky_bottom_hex, '#E8C5B0'),
      glow_hex: validHex(vb?.glow_hex, '#FDBA74'),
      horizon_hex: validHex(vb?.horizon_hex, '#2D3A54'),
      atmosphere_effect:
        vb && typeof vb.atmosphere_effect === 'string' && ALLOWED_EFFECTS.has(vb.atmosphere_effect)
          ? vb.atmosphere_effect
          : 'bokeh',
      setting_elements:
        rawElements.length > 0
          ? rawElements
          : ['window_frame', 'desk_lamp', 'warm_mug', 'potted_plant'],
      focal_summary_th:
        vb && typeof vb.focal_summary_th === 'string' && vb.focal_summary_th.trim()
          ? vb.focal_summary_th.trim().slice(0, 140)
          : 'มุมพักใจที่สงบ อบอุ่น และปลอดภัยสำหรับจัดระเบียบความคิด',
    },
  };
}

const SCENE_DEFAULTS: Record<string, { caption: string; accent: string }> = {
  work_desk: {
    caption: 'พื้นที่พักใจจากเรื่องงานและความรับผิดชอบ',
    accent: '#4F46E5',
  },
  study_books: {
    caption: 'มุมสงบให้ใจได้พักจากความกดดันเรื่องเรียน',
    accent: '#0D9488',
  },
  rainy_window: {
    caption: 'ความรู้สึกหนักใจกำลังถูกโอบรับไว้อย่างอ่อนโยน',
    accent: '#4F46E5',
  },
  social_cafe: {
    caption: 'มุมเงียบสำหรับทบทวนบทสนทนาและความสัมพันธ์',
    accent: '#D97706',
  },
  night_overthink: {
    caption: 'แสงดาวและโคมไฟอ่อนๆ อยู่เป็นเพื่อนในคืนที่คิดมาก',
    accent: '#6366F1',
  },
  home_quiet: {
    caption: 'มุมพักเงียบๆ ชวนวางภาระหนักลงชั่วคราว',
    accent: '#D97706',
  },
  city_commute: {
    caption: 'แสงเย็นอ่อนๆ ในช่วงเปลี่ยนผ่านของวัน',
    accent: '#F59E0B',
  },
  dawn_horizon: {
    caption: 'พื้นที่โปร่งสบายสำหรับจัดระเบียบความคิด',
    accent: '#4F46E5',
  },
};

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'KitArRai', zeroRetention: true });
  });

  app.get('/api/config/status', (req, res) => {
    const { aiTrialUsed, ipBucket } = getTrialUsage(req, res);
    res.json(buildQuotaPayload(aiTrialUsed, ipBucket));
  });

  // Token-saving AI story drafter (1 call = ~60-100 output tokens, counts toward 2-trial per user limit)
  app.post('/api/story/generate', async (req, res) => {
    if (!isSameOriginPost(req)) {
      res.status(403).json({ error: 'Invalid request origin' });
      return;
    }
    if (KILL_SWITCH) {
      res.status(503).json({
        error: 'ฟีเจอร์ Cloud ถูกปิดชั่วคราว คุณยังพิมพ์เล่าและทำบนเครื่องได้ตามปกติ',
      });
      return;
    }

    const { aiTrialUsed, aiTrialLimit, ipBucket, keys } = getTrialUsage(req, res);
    if (aiTrialUsed >= aiTrialLimit || ipBucket.aiCallsToday >= IP_DAILY_AI_CEILING) {
      res.status(429).json({
        trialExhausted: true,
        error: `ใช้สิทธิ์ทดลอง AI ฟรีครบ ${aiTrialLimit} ครั้งแล้ว คุณยังพิมพ์/กรอก Diary บนเครื่องได้ฟรีไม่จำกัด`,
        quota: buildQuotaPayload(aiTrialUsed, ipBucket),
      });
      return;
    }

    const { keywords, topics } = req.body as {
      keywords?: string;
      topics?: string[];
    };

    const topicList = Array.isArray(topics)
      ? topics
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .map((t) => t.trim().slice(0, 40))
          .slice(0, 4)
      : [];

    const combinedRaw = [topicList.join(', '), typeof keywords === 'string' ? keywords.trim() : '']
      .filter(Boolean)
      .join(' — ');

    if (combinedRaw.length < 3) {
      res.status(400).json({ error: 'กรุณาพิมพ์คีย์เวิร์ดหรือเลือกหัวข้ออย่างน้อย 3 ตัวอักษร' });
      return;
    }

    const serverDeid = deidentifyThaiText(combinedRaw.slice(0, 800), { enableSecondPass: true });
    const safePromptText = serverDeid.anonymizedText.trim();

    if (hasServerHighRiskSignal(safePromptText)) {
      res.status(422).json({
        circuitBreaker: true,
        error: 'ตรวจพบสัญญาณความเสี่ยงสูง ระบบหยุดการประมวลผลอัตโนมัติ กรุณาติดต่อสายด่วน 1323 หรือ 1669',
      });
      return;
    }

    try {
      const ai = getAiClient();
      const storyPrompt = `ช่วยร่างเรื่องเล่าสำหรับบันทึก Diary ภาษาไทย (มุมมองบุคคลที่ 1 ใช้คำว่า "เรา" หรือละประธาน) ยาว 2-3 ประโยค ให้อ่านลื่นไหล อ่อนโยน ชัดเจน จากคีย์เวิร์ดนี้:
"${safePromptText}"
กฎ: ห้ามแต่งเหตุการณ์รุนแรงเกินจริง ห้ามวินิจฉัยโรค ห้ามเติมรหัส [PERSON_1] หรือวงเล็บเหลี่ยมเองหากไม่มีอยู่ในข้อความเดิม และตอบเป็นข้อความเรื่องเล่าอย่างเดียวไม่ต้องมีหัวข้อ`;

      const { text: rawStory } = await generateStructuredJsonWithFreeGemini(
        ai,
        storyPrompt,
        'เขียนเรื่องเล่าสั้น 2-3 ประโยคภาษาไทยที่เป็นธรรมชาติและประหยัดคำ'
      );

      const scrubbedStory = deidentifyThaiText(rawStory.trim().slice(0, 800), {
        enableSecondPass: true,
      }).anonymizedText.trim();

      const nextUsed = consumeTrialUsage(keys, ipBucket);

      res.json({
        story: scrubbedStory,
        quota: buildQuotaPayload(nextUsed, ipBucket),
      });
    } catch (err: unknown) {
      const friendly = formatFriendlyThaiApiError(err);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.post('/api/cbt/reflect', async (req, res) => {
    if (!isSameOriginPost(req)) {
      res.status(403).json({ error: 'Invalid request origin' });
      return;
    }
    if (KILL_SWITCH) {
      res.status(503).json({
        error: 'ฟีเจอร์ Cloud ถูกปิดชั่วคราวเพื่อความปลอดภัย คุณยังจัดโครงสร้างความคิดบนเครื่องได้ตามปกติ',
      });
      return;
    }

    const { aiTrialUsed, aiTrialLimit, ipBucket, keys } = getTrialUsage(req, res);
    if (aiTrialUsed >= aiTrialLimit || ipBucket.aiCallsToday >= IP_DAILY_AI_CEILING) {
      res.status(429).json({
        trialExhausted: true,
        error: `ใช้สิทธิ์ทดลอง AI ฟรีครบ ${aiTrialLimit} ครั้งแล้ว คุณยังใช้ "ทำบนเครื่องเอง" หรือ "กรอก Diary เอง" ได้ฟรีไม่จำกัด`,
        quota: buildQuotaPayload(aiTrialUsed, ipBucket),
      });
      return;
    }

    const { anonymizedText, mode } = req.body as {
      anonymizedText?: string;
      mode?: 'standard' | 'limited';
    };

    if (!anonymizedText || typeof anonymizedText !== 'string' || anonymizedText.trim().length < 3) {
      res.status(400).json({ error: 'กรุณาระบุข้อความหรือคีย์เวิร์ดอย่างน้อย 3 ตัวอักษร' });
      return;
    }

    if (anonymizedText.length > 4000) {
      res.status(400).json({ error: 'ข้อความยาวเกินกำหนด (สูงสุด 4,000 ตัวอักษร)' });
      return;
    }

    // Server-side defense-in-depth de-identification before any Gemini call; cap prompt length to save tokens
    const serverDeid = deidentifyThaiText(anonymizedText.slice(0, 1200), { enableSecondPass: true });
    const safeInputText = serverDeid.anonymizedText.trim();

    if (hasServerHighRiskSignal(safeInputText)) {
      res.status(422).json({
        circuitBreaker: true,
        error: 'ตรวจพบสัญญาณความเสี่ยงสูง ระบบหยุดการประมวลผลอัตโนมัติ กรุณาติดต่อสายด่วน 1323 หรือ 1669',
      });
      return;
    }

    try {
      const ai = getAiClient();
      const systemInstruction =
        mode === 'limited' ? CBT_SYSTEM_INSTRUCTION_LIMITED : CBT_SYSTEM_INSTRUCTION_STANDARD;

      const { text: rawText } = await generateStructuredJsonWithFreeGemini(
        ai,
        `ข้อความ:\n"""\n${safeInputText}\n"""`,
        systemInstruction,
        CBT_RESPONSE_SCHEMA
      );
      const parsed = JSON.parse(extractJsonObjectString(rawText));
      const allowedNeeds = new Set(['grounding', 'warmth_rest', 'release_calm', 'hope_space']);
      if (!allowedNeeds.has(parsed.broad_emotional_need)) {
        parsed.broad_emotional_need = 'grounding';
      }

      const cleanMissingSentinel = (val: unknown): string => {
        const s = typeof val === 'string' ? val.trim() : '';
        if (!s || /^ยังไม่ได้(ระบุ|กล่าวถึง)/i.test(s)) return '';
        return s;
      };

      parsed.generated_story = cleanMissingSentinel(parsed.generated_story).slice(0, 600);
      parsed.situation = cleanMissingSentinel(parsed.situation);
      parsed.automatic_thoughts = cleanMissingSentinel(parsed.automatic_thoughts);
      parsed.physical_sensations = cleanMissingSentinel(parsed.physical_sensations);
      parsed.behaviors_or_urges = cleanMissingSentinel(parsed.behaviors_or_urges);

      const rawBelief = Number(parsed.thought_belief_percent);
      parsed.thought_belief_percent =
        Number.isFinite(rawBelief) && rawBelief >= 0 && rawBelief <= 100
          ? Math.round(rawBelief)
          : null;

      // Zero fabrication: keep emotions [] if none were stated; keep intensity_10 null if -1
      parsed.emotions = Array.isArray(parsed.emotions)
        ? parsed.emotions
            .slice(0, 4)
            .filter((e: { label?: string }) => e && typeof e.label === 'string' && e.label.trim().length > 0)
            .map((e: { label?: string; intensity_10?: number }) => {
              const raw10 = Number(e.intensity_10);
              const valid10 =
                Number.isFinite(raw10) && raw10 >= 0 && raw10 <= 10
                  ? Math.round(raw10)
                  : null;
              return {
                label: String(e.label || '').trim().slice(0, 40),
                intensity_10: valid10,
                suggested_intensity: valid10 !== null ? valid10 * 10 : 0,
              };
            })
        : [];

      const sceneKey =
        typeof parsed.scene_key === 'string' && ALLOWED_SCENE_KEYS.has(parsed.scene_key)
          ? parsed.scene_key
          : 'dawn_horizon';
      const sceneMeta = SCENE_DEFAULTS[sceneKey] ?? SCENE_DEFAULTS.dawn_horizon;
      const sceneTitle =
        typeof parsed.scene_title_th === 'string' && parsed.scene_title_th.trim()
          ? parsed.scene_title_th.trim().slice(0, 60)
          : 'ภาพบรรยากาศเรื่องราวของคุณ';
      parsed.story_theme = {
        scene_key: sceneKey,
        title_th: sceneTitle,
        mood_caption_th: sceneMeta.caption,
        accent_color: sceneMeta.accent,
      };
      delete parsed.scene_key;
      delete parsed.scene_title_th;

      parsed.cognitive_biases = Array.isArray(parsed.cognitive_biases)
        ? parsed.cognitive_biases
            .slice(0, 2)
            .filter(
              (b: { name_th?: string; clue_from_text?: string; gentle_reframe_question?: string }) =>
                b && typeof b.name_th === 'string' && b.name_th.trim().length > 0
            )
            .map(
              (b: {
                name_th?: string;
                clue_from_text?: string;
                gentle_reframe_question?: string;
              }) => ({
                name_th: String(b.name_th || '').trim().slice(0, 100),
                clue_from_text: String(b.clue_from_text || '').trim().slice(0, 240),
                gentle_reframe_question: String(b.gentle_reframe_question || '').trim().slice(0, 260),
              })
            )
        : [];
      parsed.ai_source = 'free_cloud_gemini';
      parsed.limitedMode = mode === 'limited';

      // Post-AI scrub: guarantee no names/PII survive in the returned CBT summary
      const scrubbedReflection = deidentifyCbtResult(parsed);
      if (scrubbedReflection.generated_story) {
        scrubbedReflection.generated_story = deidentifyThaiText(scrubbedReflection.generated_story, {
          enableSecondPass: true,
        }).anonymizedText;
      }

      const nextUsed = consumeTrialUsage(keys, ipBucket);

      res.json({
        reflection: scrubbedReflection,
        quota: buildQuotaPayload(nextUsed, ipBucket),
      });
    } catch (err: unknown) {
      const friendly = formatFriendlyThaiApiError(err);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  // Token-saving Gemini Visual Scene Composer (shares per-user 2-trial AI limit)
  app.post('/api/visual/compose', async (req, res) => {
    if (!isSameOriginPost(req)) {
      res.status(403).json({ error: 'Invalid request origin' });
      return;
    }
    if (KILL_SWITCH) {
      res.status(503).json({
        error: 'ฟีเจอร์ Cloud ถูกปิดชั่วคราว คุณยังดูภาพบรรยากาศบนเครื่องได้ตามปกติ',
      });
      return;
    }

    const { aiTrialUsed, aiTrialLimit, ipBucket, keys } = getTrialUsage(req, res);
    if (aiTrialUsed >= aiTrialLimit || ipBucket.aiCallsToday >= IP_DAILY_AI_CEILING) {
      res.status(429).json({
        trialExhausted: true,
        error: `ใช้สิทธิ์ทดลอง AI ฟรีครบ ${aiTrialLimit} ครั้งแล้ว คุณยังเปลี่ยนฉากภาพบนเครื่องได้ฟรี`,
        quota: buildQuotaPayload(aiTrialUsed, ipBucket),
      });
      return;
    }

    const { anonymizedText, broadEmotionalNeed, previousSceneKey } = req.body as {
      anonymizedText?: string;
      broadEmotionalNeed?: string;
      previousSceneKey?: string;
    };

    if (!anonymizedText || typeof anonymizedText !== 'string' || anonymizedText.trim().length < 3) {
      res.status(400).json({ error: 'กรุณามีข้อมูลเรื่องราวอย่างน้อย 3 ตัวอักษรเพื่อสร้างภาพ' });
      return;
    }

    const serverDeid = deidentifyThaiText(anonymizedText.slice(0, 600), { enableSecondPass: true });
    const safeVisualText = serverDeid.anonymizedText.trim();

    if (hasServerHighRiskSignal(safeVisualText)) {
      res.status(422).json({
        circuitBreaker: true,
        error: 'ตรวจพบสัญญาณความเสี่ยงสูง ระบบงดสร้างภาพอัตโนมัติ กรุณาติดต่อสายด่วน 1323',
      });
      return;
    }

    try {
      const ai = getAiClient();
      const visualSystemInstruction = `ออกแบบฉากภาพปลอดภัย KitArRai เป็น JSON: ห้ามมีบุคคล/อาวุธ/ยา สีโทนสงบ เลือก 3-4 elements และเปลี่ยนฉากจาก previousSceneKey`;

      const { text: rawVisual } = await generateStructuredJsonWithFreeGemini(
        ai,
        `บริบท: "${safeVisualText}"\nneed: ${broadEmotionalNeed || 'grounding'}\nprev: ${previousSceneKey || 'none'}`,
        visualSystemInstruction,
        STORY_THEME_SCHEMA
      );

      const parsedTheme = JSON.parse(extractJsonObjectString(rawVisual));
      const sanitizedTheme = sanitizeStoryTheme(parsedTheme);
      sanitizedTheme.title_th = deidentifyThaiText(sanitizedTheme.title_th, {
        enableSecondPass: true,
      }).anonymizedText;
      sanitizedTheme.mood_caption_th = deidentifyThaiText(sanitizedTheme.mood_caption_th, {
        enableSecondPass: true,
      }).anonymizedText;
      sanitizedTheme.visual_blueprint.focal_summary_th = deidentifyThaiText(
        sanitizedTheme.visual_blueprint.focal_summary_th,
        { enableSecondPass: true }
      ).anonymizedText;

      const nextUsed = consumeTrialUsage(keys, ipBucket);

      res.json({
        story_theme: sanitizedTheme,
        quota: buildQuotaPayload(nextUsed, ipBucket),
      });
    } catch (err: unknown) {
      const friendly = formatFriendlyThaiApiError(err);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.post('/api/stt/transcribe', async (req, res) => {
    if (!isSameOriginPost(req)) {
      res.status(403).json({ error: 'Invalid request origin' });
      return;
    }
    if (KILL_SWITCH) {
      res.status(503).json({
        error: 'บริการถอดความบน Cloud ปิดชั่วคราว กรุณาพิมพ์ข้อความหรือใช้เสียงบนอุปกรณ์',
      });
      return;
    }

    const { ipBucket } = getTrialUsage(req, res);
    if (ipBucket.sttCount >= DAILY_STT_LIMIT) {
      res.status(429).json({
        error: `ครบโควตาถอดความเสียงบน Cloud รายวันแล้ว (${DAILY_STT_LIMIT} ครั้ง/วัน) คุณยังพิมพ์ข้อความได้ไม่จำกัด`,
      });
      return;
    }

    const { audioBase64, mimeType } = req.body as {
      audioBase64?: string;
      mimeType?: string;
    };

    if (!audioBase64 || typeof audioBase64 !== 'string') {
      res.status(400).json({ error: 'ไม่พบข้อมูลเสียงสำหรับถอดความ' });
      return;
    }

    try {
      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || 'audio/webm',
                data: audioBase64,
              },
            },
            {
              text: 'ถอดความเสียงภาษาไทยนี้เป็นข้อความตรงตามคำพูด ไม่ต้องสรุปหรือแต่งเติม หากไม่มีเสียงพูดให้ตอบว่า ""',
            },
          ],
        },
      });

      ipBucket.sttCount += 1;
      const transcript = (response.text ?? '').trim();

      res.json({
        transcript,
        confidence: transcript.length > 0 ? 0.85 : 0.35,
        quota: {
          cloudSttUsedToday: ipBucket.sttCount,
          cloudSttDailyLimit: DAILY_STT_LIMIT,
        },
      });
    } catch (err: unknown) {
      const friendly = formatFriendlyThaiApiError(err);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const SELF_UNREGISTER_SW = `
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.registration.unregister();
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const client of clients) {
        client.navigate(client.url);
      }
    } catch {}
  })());
});
`.trim();

    app.get(['/dev-sw.js', '/sw.js'], (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.send(SELF_UNREGISTER_SW);
    });

    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      plugins: hmrDisabled
        ? [
            {
              name: 'disable-hmr-ws-client',
              enforce: 'post',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs') || id.includes('vite/dist/client/bundledDevClient.mjs')) {
                  return code.replace(
                    'transport.connect(createHMRHandler(handleMessage));',
                    'transport.send = async () => {}; transport.invoke = async () => undefined; /* HMR disabled: WebSocket connection skipped */'
                  );
                }
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : true,
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`KitArRai server listening on http://localhost:${PORT}`);
  });
}

startServer();
