import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const KILL_SWITCH = process.env.FEATURE_KILL_SWITCH === 'true';
const REGION_NOTICE =
  process.env.PDPA_PROCESSING_REGION || 'asia-southeast1 (Zero Data Retention Policy)';

const DAILY_LLM_LIMIT = 20;
const DAILY_STT_LIMIT = 5;

interface DailyQuotaBucket {
  dateKey: string;
  llmCount: number;
  sttCount: number;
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
    const fresh: DailyQuotaBucket = { dateKey: today, llmCount: 0, sttCount: 0 };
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
  if (raw === 'MISSING_API_KEY' || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 500,
      message: 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY หรือคีย์ไม่ถูกต้อง กรุณาตรวจสอบใน Settings > Secrets หรือเลือกจัดโครงสร้างบนเครื่องแทน',
    };
  }
  if (isTransientUpstreamError(err)) {
    return {
      status: 503,
      message: 'ระบบ AI ภายนอกมีผู้ใช้งานหนาแน่นชั่วคราว กรุณาลองใหม่อีกครั้งในอีกสักครู่ หรือกด "จัดโครงสร้างบนเครื่องเอง" ได้ทันที',
    };
  }
  return {
    status: 500,
    message: 'ไม่สามารถเชื่อมต่อระบบสรุปความคิดได้ชั่วคราว คุณยังสามารถกดจัดโครงสร้างบนเครื่องเองได้ทันที',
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
3. ใช้ภาษาไทยที่อบอุ่น สุภาพ เป็นมิตร และใช้ท่าทีเชิงสมมติฐาน/ร่วมสำรวจ (เช่น "ฟังดูเหมือนตอนนี้คุณกำลังรู้สึก...", "เป็นไปได้ไหมว่าส่วนหนึ่งของความกังวลเกิดจาก...")
4. คงรหัสแทนชื่อที่ปิดบังตัวตนไว้ตามเดิม (เช่น [PERSON_1]) ห้ามเดาชื่อจริงกลับมา
5. สกัดเฉพาะข้อมูลที่มีอยู่ในข้อความ ห้ามแต่งเติมเกินจริง (Zero Hallucination) หากข้อมูลส่วนใดไม่ได้กล่าวถึง ให้ระบุอย่างอ่อนโยนว่า "ยังไม่ได้ระบุชัดเจนในบันทึกนี้ (คุณสามารถเติมเองได้)"
6. ในช่อง broad_emotional_need ให้เลือกเพียงหนึ่งใน 4 ค่าเท่านั้น:
   - "grounding": เมื่อผู้ใช้รู้สึกสับสน ว้าวุ่น หรือต้องการความมั่นคง
   - "warmth_rest": เมื่อผู้ใช้เหนื่อยล้า หมดแรง ต้องการความอบอุ่นและการพัก
   - "release_calm": เมื่อผู้ใช้ตึงเครียด คิดวน อยากผ่อนคลายความอึดอัด
   - "hope_space": เมื่อผู้ใช้รู้สึกตัน มองไม่เห็นทาง ต้องการพื้นที่โปร่งโล่ง
7. ใน gentle_next_step ให้เสนอมุมมองหรือก้าวเล็กๆ ที่ทำได้จริงแบบไม่เร่งเร้า และไม่ใช้พลังบวกปลอม (Anti-Toxic Positivity)
8. ในช่อง cognitive_biases ให้สกัด "อคติทางความคิดหรือรูปแบบความคิดอัตโนมัติ (Cognitive Biases)" ที่สังเกตได้จริงจากสถานการณ์หรือคำพูดในข้อความ (1–3 ข้อ หากไม่ปรากฏชัดเจนให้คืนอาเรย์ว่าง []) โดยเลือกจากรูปแบบที่เป็นสากล เช่น การคิดแบบขาว-ดำ (All-or-Nothing Thinking), การขยายความกังวลไปสุดขั้ว (Catastrophizing), การเดาใจคนอื่น (Mind Reading), การทำนายอนาคตทางลบ (Fortune Telling), การเหมารวมจากเหตุการณ์เดียว (Overgeneralization), กฎคำว่า "ต้อง/ควรจะ" ที่กดดันตัวเอง (Should Statements), การมองข้ามเรื่องดี (Mental Filter), การใช้ความรู้สึกตัดสินความจริง (Emotional Reasoning), หรือการโทษตัวเองทั้งหมด (Personalization) ทั้งนี้ห้ามตัดสินว่าผู้ใช้คิดผิด ให้ใช้ภาษาที่อ่อนโยนแบบร่วมสำรวจสมมติฐาน`;

const CBT_SYSTEM_INSTRUCTION_LIMITED = `${CBT_SYSTEM_INSTRUCTION_STANDARD}

โหมดความปลอดภัยระดับจำกัด (Limited / Low-Stimulation Mode):
- ผู้ใช้อยู่ในภาวะเปราะบางหรือมีความหนักใจสูง ห้ามตั้งคำถามเจาะลึกถึงบาดแผลทางใจหรือเหตุการณ์สะเทือนใจ
- เน้นการรับฟังอย่างสงบ สั้น กระชับ ยอมรับความรู้สึกปัจจุบัน และชวนดูแลความปลอดภัยเฉพาะหน้าหรือพักผ่อนเบาๆ เท่านั้น
- ในโหมดนี้ให้คืน cognitive_biases เป็นอาเรย์ว่าง [] หรืออย่างมาก 1 ข้อที่อ่อนโยนมากที่สุดและไม่ทำให้ผู้ใช้รู้สึกถูกวิพากษ์วิจารณ์
- ช่อง gentle_next_step ให้เน้นการอยู่ใกล้คนที่ไว้ใจ การพักกาย หรือติดต่อผู้เชี่ยวชาญ/สายด่วน 1323 อย่างอ่อนโยน`;

const CBT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    situation: {
      type: Type.STRING,
      description: 'สรุปสถานการณ์หรือเหตุการณ์ที่เกิดขึ้นอย่างเป็นกลางและกระชับ',
    },
    automatic_thoughts: {
      type: Type.STRING,
      description: 'ความคิดหรือเสียงในใจที่ผุดขึ้นโดยอัตโนมัติในรูปแบบเชิงสมมติฐาน',
    },
    cognitive_biases: {
      type: Type.ARRAY,
      description: 'รายการอคติทางความคิดหรือรูปแบบความคิดอัตโนมัติที่อาจกำลังทำงานอยู่ 0-3 ข้อ (ไม่ตัดสินว่าผิด)',
      items: {
        type: Type.OBJECT,
        properties: {
          name_th: {
            type: Type.STRING,
            description: 'ชื่ออคติทางความคิดภาษาไทยพร้อมวงเล็บอังกฤษ เช่น การคิดแบบขาว-ดำ (All-or-Nothing Thinking)',
          },
          clue_from_text: {
            type: Type.STRING,
            description: 'ส่วนของสถานการณ์หรือความคิดในบันทึกที่ชวนให้สังเกตเห็นรูปแบบนี้',
          },
          gentle_reframe_question: {
            type: Type.STRING,
            description: 'คำถามชวนสำรวจมุมมองอย่างอ่อนโยนและเป็นกลาง 1 ประโยค',
          },
        },
        required: ['name_th', 'clue_from_text', 'gentle_reframe_question'],
      },
    },
    emotions: {
      type: Type.ARRAY,
      description: 'รายการอารมณ์ที่สังเกตได้พร้อมระดับความเข้มข้นเบื้องต้น 0-100',
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING, description: 'ชื่ออารมณ์ภาษาไทยที่เข้าใจง่าย' },
          suggested_intensity: {
            type: Type.INTEGER,
            description: 'ระดับความเข้มข้นที่คาดคะเนเชิงสมมติฐาน 0-100',
          },
        },
        required: ['label', 'suggested_intensity'],
      },
    },
    physical_sensations: {
      type: Type.STRING,
      description: 'อาการทางกายที่ผู้ใช้กล่าวถึง หรือระบุว่ายังไม่ได้กล่าวถึง',
    },
    behaviors_or_urges: {
      type: Type.STRING,
      description: 'พฤติกรรมที่ทำไปหรือแรงกระตุ้นที่อยากทำ',
    },
    empathic_reflection: {
      type: Type.STRING,
      description: 'ข้อความสะท้อนความเข้าใจแบบ Reflective Mirror 2-3 ประโยค ใช้ภาษาเชิงสมมติฐาน',
    },
    broad_emotional_need: {
      type: Type.STRING,
      description: 'เลือกเพียงหนึ่งค่า: grounding | warmth_rest | release_calm | hope_space',
    },
    gentle_next_step: {
      type: Type.STRING,
      description: 'ก้าวเล็กๆ ที่อ่อนโยนและทำได้จริงในวันนี้ 1-2 ประโยค',
    },
  },
  required: [
    'situation',
    'automatic_thoughts',
    'cognitive_biases',
    'emotions',
    'physical_sensations',
    'behaviors_or_urges',
    'empathic_reflection',
    'broad_emotional_need',
    'gentle_next_step',
  ],
};

async function generateCbtWithRetry(
  ai: GoogleGenAI,
  anonymizedText: string,
  systemInstruction: string
) {
  const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  let lastError: unknown;

  for (const modelName of modelsToTry) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('503_UPSTREAM_TIMEOUT')), 12000)
        );
        const callPromise = ai.models.generateContent({
          model: modelName,
          contents: `ข้อความที่ผ่านการปิดบังตัวตนอัตโนมัติแล้ว:\n"""\n${anonymizedText.trim()}\n"""`,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: CBT_RESPONSE_SCHEMA,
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
          return candidate;
        }
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (!isTransientUpstreamError(err)) {
          throw err;
        }
        // Immediately advance to the fallback model on timeout or degraded output
        if (msg.includes('TIMEOUT') || msg.includes('DEGRADED')) {
          break;
        }
        await sleep(400 * (attempt + 1));
      }
    }
  }
  throw lastError ?? new Error('UPSTREAM_UNAVAILABLE');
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
      optInVisualUsedThisWeek: 0,
      optInVisualWeeklyLimit: 3,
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

    if (hasServerHighRiskSignal(anonymizedText)) {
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

      const rawText = await generateCbtWithRetry(ai, anonymizedText, systemInstruction);
      const parsed = JSON.parse(rawText);
      const allowedNeeds = new Set(['grounding', 'warmth_rest', 'release_calm', 'hope_space']);
      if (!allowedNeeds.has(parsed.broad_emotional_need)) {
        parsed.broad_emotional_need = 'grounding';
      }
      if (!Array.isArray(parsed.emotions) || parsed.emotions.length === 0) {
        parsed.emotions = [{ label: 'หนักใจ', suggested_intensity: 50 }];
      }
      parsed.emotions = parsed.emotions
        .slice(0, 4)
        .map((e: { label?: string; suggested_intensity?: number }) => ({
          label: String(e.label || 'ความรู้สึก').slice(0, 40),
          suggested_intensity: Math.max(
            0,
            Math.min(100, Math.round(Number(e.suggested_intensity ?? 50)))
          ),
        }));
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
      parsed.limitedMode = mode === 'limited';

      bucket.llmCount += 1;

      res.json({
        reflection: parsed,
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
