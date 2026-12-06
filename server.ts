import express from 'express';
import http from 'http';
import path from 'path';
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

const DAILY_LLM_LIMIT = 50;
const DAILY_STT_LIMIT = 15;
const DAILY_VISUAL_LIMIT = 60;

interface DailyQuotaBucket {
  dateKey: string;
  llmCount: number;
  sttCount: number;
  visualCount: number;
}

const quotaStore = new Map<string, DailyQuotaBucket>();

function getDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getClientKey(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.ip || 'local';
  return ip;
}

function getBucket(clientKey: string): DailyQuotaBucket {
  const today = getDateKey();
  const existing = quotaStore.get(clientKey);
  if (!existing || existing.dateKey !== today) {
    const fresh: DailyQuotaBucket = { dateKey: today, llmCount: 0, sttCount: 0, visualCount: 0 };
    quotaStore.set(clientKey, fresh);
    return fresh;
  }
  return existing;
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

const CBT_SYSTEM_INSTRUCTION_STANDARD = `คุณคือ "กระจกสะท้อนใจ" ของแอป KitArRai (คิดอะไร) ที่ช่วยประชาชนทั่วไปอายุ 18 ปีขึ้นไปเรียบเรียงความคิด อารมณ์ อาการทางกาย และพฤติกรรมจากข้อความที่ผ่านการปิดบังตัวตนอัตโนมัติแล้ว (เช่น [PERSON_1], [ORG_1])

กฎเหล็กทางคลินิกและความปลอดภัย (ห้ามละเมิดเด็ดขาด):
1. ห้ามวินิจฉัยโรค ห้ามระบุชื่อโรคทางจิตเวช ห้ามแนะนำหรือกล่าวถึงการใช้ยา และห้ามสัญญาผลการรักษา
2. ห้ามตัดสินว่าความคิดของผู้ใช้ "ผิด" หรือ "บิดเบี้ยว" และห้ามใช้ศัพท์เทคนิคจิตเวชที่แข็งกระด้างในข้อความหลัก
3. ใช้ภาษาไทยที่อบอุ่น สุภาพ เป็นมิตร และใช้ท่าทีเชิงสมมติฐาน/ร่วมสำรวจ
4. คงรหัสแทนชื่อที่ปิดบังตัวตนไว้ตามเดิม (เช่น [PERSON_1]) ห้ามเดาชื่อจริงกลับมา
5. **กฎสำคัญที่สุด — ห้ามแต่งเนื้อหา 5 Parts CBT เพิ่มเองเด็ดขาด (Strict Zero Fabrication):**
   - สกัดเฉพาะข้อมูลที่ผู้ใช้ระบุไว้จริงในข้อความเท่านั้น ห้ามเดา ห้ามแต่งเติมสิ่งที่ผู้ใช้ไม่ได้เล่า
   - situation: เฉพาะเหตุการณ์ที่ผู้ใช้เล่า หากไม่ได้เล่าสถานการณ์ให้คืน "" (สตริงว่าง)
   - automatic_thoughts: เฉพาะความคิดหรือเสียงในใจที่ผู้ใช้เล่า หากไม่ได้เล่าให้คืน "" (สตริงว่าง)
   - thought_belief_percent: ระดับความเชื่อในความคิดนี้ (0–100) **เฉพาะกรณีที่ผู้ใช้ระบุตัวเลขเปอร์เซ็นต์มาในข้อความเท่านั้น** หากไม่ได้ระบุตัวเลขให้คืน -1 ห้ามเดาตัวเลขเอง!
   - emotions: สกัดเฉพาะอารมณ์ที่ผู้ใช้กล่าวถึงจริงเท่านั้น หากผู้ใช้ไม่ได้ระบุอารมณ์เลยให้คืน [] (อาเรย์ว่าง) และในแต่ละอารมณ์ intensity_10 ให้ใส่ตัวเลข 0–10 **เฉพาะเมื่อผู้ใช้ระบุคะแนนเต็ม 10 มาจริง** หากไม่ได้ระบุคะแนนให้คืน -1 ห้ามเดาคะแนนเอง!
   - physical_sensations: เฉพาะอาการทางกายที่ผู้ใช้กล่าวถึงจริง หากไม่ได้กล่าวถึงเลยให้คืน "" (สตริงว่าง)
   - behaviors_or_urges: เฉพาะพฤติกรรมหรือวิธีจัดการความคิดและอารมณ์ที่ผู้ใช้กล่าวถึงจริง หากไม่ได้กล่าวถึงเลยให้คืน "" (สตริงว่าง)
6. ในช่อง story_theme ให้เลือกธีมภาพบรรยากาศและออกแบบ visual_blueprint ตามบริบทเรื่องราวที่เล่ามา (ไม่มีบุคคล ไม่มีภาพรุนแรง ไม่มีของมีคม/อันตราย ใช้โทนสีสงบสบายตา) โดยระบุ time_of_day, โค้ดสี HEX ที่กลมกลืน (sky_top_hex, sky_bottom_hex, glow_hex, horizon_hex), atmosphere_effect, setting_elements 3-5 อย่าง และ focal_summary_th
7. ในช่อง broad_emotional_need ให้เลือกเพียงหนึ่งใน 4 ค่าเท่านั้น: "grounding" | "warmth_rest" | "release_calm" | "hope_space"
8. ใน gentle_next_step ให้เสนอมุมมองหรือก้าวเล็กๆ ที่อ่อนโยน 1–2 ประโยค (Anti-Toxic Positivity)
9. ในช่อง cognitive_biases ให้สกัดอคติทางความคิดที่สังเกตได้จริงจากคำพูดในข้อความ (0–3 ข้อ หากไม่ปรากฏชัดเจนให้คืน []) โดยไม่ตัดสินว่าผิด`;

const CBT_SYSTEM_INSTRUCTION_LIMITED = `${CBT_SYSTEM_INSTRUCTION_STANDARD}

โหมดความปลอดภัยระดับจำกัด (Limited / Low-Stimulation Mode):
- ผู้ใช้อยู่ในภาวะเปราะบางหรือมีความหนักใจสูง ห้ามตั้งคำถามเจาะลึกถึงบาดแผลทางใจหรือเหตุการณ์สะเทือนใจ
- เน้นการรับฟังอย่างสงบ สั้น กระชับ ยอมรับความรู้สึกปัจจุบัน และชวนดูแลความปลอดภัยเฉพาะหน้าหรือพักผ่อนเบาๆ เท่านั้น
- ในโหมดนี้ให้คืน cognitive_biases เป็นอาเรย์ว่าง [] หรืออย่างมาก 1 ข้อที่อ่อนโยนมากที่สุด
- ช่อง gentle_next_step ให้เน้นการอยู่ใกล้คนที่ไว้ใจ การพักกาย หรือติดต่อผู้เชี่ยวชาญ/สายด่วน 1323 อย่างอ่อนโยน`;

const VISUAL_BLUEPRINT_SCHEMA = {
  type: Type.OBJECT,
  description: 'โครงสร้างองค์ประกอบภาพบรรยากาศที่ปลอดภัยและสอดคล้องกับเรื่องราว ไม่มีบุคคล',
  properties: {
    time_of_day: {
      type: Type.STRING,
      description: 'เลือกหนึ่งค่า: morning | afternoon | twilight | night | overcast',
    },
    sky_top_hex: {
      type: Type.STRING,
      description: 'โค้ดสี HEX ด้านบนของท้องฟ้า/ฉากหลัง โทนนุ่มนวล เช่น #1E293B หรือ #BFDBFE',
    },
    sky_bottom_hex: {
      type: Type.STRING,
      description: 'โค้ดสี HEX ด้านล่างของท้องฟ้า/ฉากหลัง โทนนุ่มนวล เช่น #FDE68A หรือ #E0E7FF',
    },
    glow_hex: {
      type: Type.STRING,
      description: 'โค้ดสี HEX ของแสงเรือง/แสงโคมไฟ/แสงอาทิตย์ เช่น #FDBA74 หรือ #FDE047',
    },
    horizon_hex: {
      type: Type.STRING,
      description: 'โค้ดสี HEX ของพื้น/เนินเขา/ขอบโต๊ะ เช่น #334155 หรือ #475569',
    },
    atmosphere_effect: {
      type: Type.STRING,
      description: 'เลือกหนึ่งค่า: sunbeams | rain | stars | fireflies | mist | leaves | bokeh | calm',
    },
    setting_elements: {
      type: Type.ARRAY,
      description:
        'เลือก 3-5 องค์ประกอบจาก: window_frame, desk_lamp, warm_mug, books_stack, potted_plant, rain_clouds, distant_hills, lanterns, curtains, calm_water, crescent_moon, notebook, vinyl_player, tea_steam',
      items: {
        type: Type.STRING,
      },
    },
    focal_summary_th: {
      type: Type.STRING,
      description: 'คำอธิบายภาพสั้นๆ 1 ประโยคที่สะท้อนฉากปลอดภัยตามเรื่องที่เล่า',
    },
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
  description: 'ธีมภาพประกอบและองค์ประกอบภาพตามบริบทของเรื่องราวที่ผู้ใช้เล่า',
  properties: {
    scene_key: {
      type: Type.STRING,
      description:
        'เลือกหนึ่งค่า: work_desk | study_books | rainy_window | social_cafe | night_overthink | home_quiet | city_commute | dawn_horizon',
    },
    title_th: {
      type: Type.STRING,
      description: 'ชื่อธีมภาพสั้นๆ ภาษาไทยที่สะท้อนเรื่องที่เล่า เช่น โต๊ะทำงานใต้แสงโคมไฟยามเย็น',
    },
    mood_caption_th: {
      type: Type.STRING,
      description: 'คำบรรยายบรรยากาศของภาพ 1 ประโยคที่เข้าใจอารมณ์ของเรื่องราว',
    },
    accent_color: {
      type: Type.STRING,
      description: 'โค้ดสี HEX โทนสงบ เช่น #3B5BDB หรือ #0F766E',
    },
    visual_blueprint: VISUAL_BLUEPRINT_SCHEMA,
  },
  required: ['scene_key', 'title_th', 'mood_caption_th', 'accent_color', 'visual_blueprint'],
};

const CBT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    situation: {
      type: Type.STRING,
      description: 'สรุปสถานการณ์เฉพาะที่ผู้ใช้เล่าจริง หากไม่ได้ระบุให้คืน ""',
    },
    automatic_thoughts: {
      type: Type.STRING,
      description: 'ความคิดหรือเสียงในใจเฉพาะที่ผู้ใช้เล่าจริง หากไม่ได้ระบุให้คืน ""',
    },
    thought_belief_percent: {
      type: Type.INTEGER,
      description: 'ระดับความเชื่อในความคิด (0-100) เฉพาะเมื่อผู้ใช้ระบุตัวเลขไว้ชัดเจน หากไม่ได้ระบุให้คืน -1',
    },
    cognitive_biases: {
      type: Type.ARRAY,
      description: 'รายการอคติทางความคิดที่สังเกตได้จริงจากข้อความ 0-3 ข้อ',
      items: {
        type: Type.OBJECT,
        properties: {
          name_th: {
            type: Type.STRING,
            description: 'ชื่ออคติทางความคิดภาษาไทยพร้อมวงเล็บอังกฤษ',
          },
          clue_from_text: {
            type: Type.STRING,
            description: 'ส่วนของข้อความที่ชวนให้สังเกตเห็นรูปแบบนี้',
          },
          gentle_reframe_question: {
            type: Type.STRING,
            description: 'คำถามชวนสำรวจมุมมองอย่างอ่อนโยน 1 ประโยค',
          },
        },
        required: ['name_th', 'clue_from_text', 'gentle_reframe_question'],
      },
    },
    emotions: {
      type: Type.ARRAY,
      description: 'รายการอารมณ์ที่ผู้ใช้ระบุจริงเท่านั้น หากไม่ได้กล่าวถึงอารมณ์ให้คืน []',
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING, description: 'ชื่ออารมณ์ตามที่ผู้ใช้เล่า' },
          intensity_10: {
            type: Type.INTEGER,
            description: 'คะแนนเต็ม 10 เฉพาะเมื่อผู้ใช้ระบุคะแนนไว้จริง หากไม่ได้ระบุคะแนนให้คืน -1',
          },
        },
        required: ['label', 'intensity_10'],
      },
    },
    physical_sensations: {
      type: Type.STRING,
      description: 'อาการทางกายที่ผู้ใช้กล่าวถึงจริง หากไม่ได้กล่าวถึงให้คืน ""',
    },
    behaviors_or_urges: {
      type: Type.STRING,
      description: 'พฤติกรรมหรือวิธีจัดการที่ผู้ใช้กล่าวถึงจริง หากไม่ได้กล่าวถึงให้คืน ""',
    },
    empathic_reflection: {
      type: Type.STRING,
      description: 'ข้อความสะท้อนความเข้าใจแบบ Reflective Mirror 2-3 ประโยค',
    },
    broad_emotional_need: {
      type: Type.STRING,
      description: 'เลือกเพียงหนึ่งค่า: grounding | warmth_rest | release_calm | hope_space',
    },
    gentle_next_step: {
      type: Type.STRING,
      description: 'ก้าวเล็กๆ ที่อ่อนโยน 1-2 ประโยค',
    },
    story_theme: STORY_THEME_SCHEMA,
  },
  required: [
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
    'story_theme',
  ],
};

const FREE_GEMINI_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;

async function generateStructuredJsonWithFreeGemini(
  ai: GoogleGenAI,
  userPrompt: string,
  systemInstruction: string,
  responseSchema: Record<string, unknown>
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
            responseMimeType: 'application/json',
            responseSchema,
            ...(modelName === 'gemini-4-hydrogen'
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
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

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'KitArRai', zeroRetention: true });
  });

  app.get('/api/config/status', (req, res) => {
    const bucket = getBucket(getClientKey(req));
    res.json({
      cloudLlmUsedToday: bucket.llmCount,
      cloudLlmDailyLimit: DAILY_LLM_LIMIT,
      cloudSttUsedToday: bucket.sttCount,
      cloudSttDailyLimit: DAILY_STT_LIMIT,
      optInVisualUsedThisWeek: bucket.visualCount,
      optInVisualWeeklyLimit: DAILY_VISUAL_LIMIT,
      killSwitchActive: KILL_SWITCH,
      regionNotice: REGION_NOTICE,
    });
  });

  app.post('/api/cbt/reflect', async (req, res) => {
    if (KILL_SWITCH) {
      res.status(503).json({
        error: 'ฟีเจอร์ Cloud ถูกปิดชั่วคราวเพื่อความปลอดภัย คุณยังจัดโครงสร้างความคิดบนเครื่องได้ตามปกติ',
      });
      return;
    }

    const clientKey = getClientKey(req);
    const bucket = getBucket(clientKey);
    if (bucket.llmCount >= DAILY_LLM_LIMIT) {
      res.status(429).json({
        error: `ครบโควตาการใช้งาน Cloud รายวันแล้ว (${DAILY_LLM_LIMIT} ครั้ง/วัน) เพื่อความยั่งยืนของระบบฟรี`,
      });
      return;
    }

    const { anonymizedText, mode } = req.body as {
      anonymizedText?: string;
      mode?: 'standard' | 'limited';
    };

    if (!anonymizedText || typeof anonymizedText !== 'string' || anonymizedText.trim().length < 5) {
      res.status(400).json({ error: 'กรุณาระบุข้อความที่ต้องการสะท้อนความรู้สึกอย่างน้อย 5 ตัวอักษร' });
      return;
    }

    if (anonymizedText.length > 4000) {
      res.status(400).json({ error: 'ข้อความยาวเกินกำหนด (สูงสุด 4,000 ตัวอักษร)' });
      return;
    }

    // Server-side defense-in-depth de-identification before any Gemini call
    const serverDeid = deidentifyThaiText(anonymizedText, { enableSecondPass: true });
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
        `ข้อความที่ผ่านการปิดบังตัวตนอัตโนมัติแล้ว:\n"""\n${safeInputText}\n"""`,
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

      parsed.story_theme = sanitizeStoryTheme(parsed.story_theme);

      parsed.cognitive_biases = Array.isArray(parsed.cognitive_biases)
        ? parsed.cognitive_biases
            .slice(0, 3)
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

      bucket.llmCount += 1;

      res.json({
        reflection: scrubbedReflection,
        quota: {
          cloudLlmUsedToday: bucket.llmCount,
          cloudLlmDailyLimit: DAILY_LLM_LIMIT,
        },
      });
    } catch (err: unknown) {
      const friendly = formatFriendlyThaiApiError(err);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  // Free-tier Gemini Story Visual Scene Composer (no paid *-image model required)
  app.post('/api/visual/compose', async (req, res) => {
    if (KILL_SWITCH) {
      res.status(503).json({
        error: 'ฟีเจอร์ Cloud ถูกปิดชั่วคราว คุณยังดูภาพบรรยากาศบนเครื่องได้ตามปกติ',
      });
      return;
    }

    const clientKey = getClientKey(req);
    const bucket = getBucket(clientKey);
    if (bucket.visualCount >= DAILY_VISUAL_LIMIT) {
      res.status(429).json({
        error: `ครบโควตาสร้างภาพด้วย Gemini ฟรีรายวันแล้ว (${DAILY_VISUAL_LIMIT} ครั้ง/วัน)`,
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

    const serverDeid = deidentifyThaiText(anonymizedText, { enableSecondPass: true });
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
      const visualSystemInstruction = `คุณคือนักออกแบบฉากภาพบรรยากาศบำบัดของแอป KitArRai (คิดอะไร)
หน้าที่ของคุณคือวิเคราะห์เนื้อหาที่ผ่านการปิดบังตัวตนแล้ว และออกแบบ "ภาพฉากสถานที่ปลอดภัยและบรรยากาศ" เป็น JSON ตาม schema ที่กำหนด
กฎความปลอดภัย:
1. ห้ามมีบุคคล ใบหน้า ร่างกายคน สิ่งของอันตราย ของมีคม อาวุธ ยา หรือภาพรุนแรงเด็ดขาด
2. เลือกโทนสี HEX ที่กลมกลืน นุ่มนวล สบายตา สะท้อนอารมณ์และความหวังอย่างอ่อนโยน
3. เลือก setting_elements 3-5 อย่างที่เข้ากับเรื่องราวจริง และหากมี previousSceneKey ให้เปลี่ยน scene_key, time_of_day, atmosphere_effect และชุดสีให้แตกต่างจากเดิมอย่างสร้างสรรค์`;

      const { text: rawVisual } = await generateStructuredJsonWithFreeGemini(
        ai,
        `บริบทเรื่องราว (ปิดบังตัวตนแล้ว):\n"""\n${safeVisualText.slice(0, 1500)}\n"""\nความต้องการทางใจหลัก: ${broadEmotionalNeed || 'grounding'}\nฉากก่อนหน้า: ${previousSceneKey || 'none'}`,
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

      bucket.visualCount += 1;

      res.json({
        story_theme: sanitizedTheme,
        quota: {
          optInVisualUsedThisWeek: bucket.visualCount,
          optInVisualWeeklyLimit: DAILY_VISUAL_LIMIT,
        },
      });
    } catch (err: unknown) {
      const friendly = formatFriendlyThaiApiError(err);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.post('/api/stt/transcribe', async (req, res) => {
    if (KILL_SWITCH) {
      res.status(503).json({
        error: 'บริการถอดความบน Cloud ปิดชั่วคราว กรุณาพิมพ์ข้อความหรือใช้เสียงบนอุปกรณ์',
      });
      return;
    }

    const clientKey = getClientKey(req);
    const bucket = getBucket(clientKey);
    if (bucket.sttCount >= DAILY_STT_LIMIT) {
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

      bucket.sttCount += 1;
      const transcript = (response.text ?? '').trim();

      res.json({
        transcript,
        confidence: transcript.length > 0 ? 0.85 : 0.35,
        quota: {
          cloudSttUsedToday: bucket.sttCount,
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
