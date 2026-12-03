import type {
  BroadEmotionalNeed,
  CbtReflectionResult,
  CognitiveBiasItem,
  StorySceneKey,
} from '../types/cbt';
import { inferStoryThemeFromText } from '../components/StoryThemeVisual';

interface DeviceAiSession {
  prompt: (
    input: string,
    options?: {
      responseConstraint?: Record<string, unknown>;
      signal?: AbortSignal;
    }
  ) => Promise<string>;
  destroy?: () => void;
}

interface ModernLanguageModelApi {
  availability?: (options?: Record<string, unknown>) => Promise<string>;
  create?: (options?: {
    systemPrompt?: string;
    initialPrompts?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    expectedInputs?: Array<{ type: string; languages?: string[] }>;
    expectedOutputs?: Array<{ type: string; languages?: string[] }>;
  }) => Promise<DeviceAiSession>;
}

interface LegacyWindowAiApi {
  languageModel?: {
    capabilities?: () => Promise<{ available?: string }>;
    create?: (options?: { systemPrompt?: string }) => Promise<DeviceAiSession>;
  };
}

const CBT_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    situation: { type: 'string' },
    automatic_thoughts: { type: 'string' },
    thought_belief_percent: { type: 'integer' },
    cognitive_biases: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name_th: { type: 'string' },
          clue_from_text: { type: 'string' },
          gentle_reframe_question: { type: 'string' },
        },
        required: ['name_th', 'clue_from_text', 'gentle_reframe_question'],
      },
    },
    emotions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          intensity_10: { type: 'integer' },
        },
        required: ['label', 'intensity_10'],
      },
    },
    physical_sensations: { type: 'string' },
    behaviors_or_urges: { type: 'string' },
    empathic_reflection: { type: 'string' },
    broad_emotional_need: {
      type: 'string',
      enum: ['grounding', 'warmth_rest', 'release_calm', 'hope_space'],
    },
    gentle_next_step: { type: 'string' },
    story_theme: {
      type: 'object',
      properties: {
        scene_key: {
          type: 'string',
          enum: [
            'work_desk',
            'study_books',
            'rainy_window',
            'social_cafe',
            'night_overthink',
            'home_quiet',
            'city_commute',
            'dawn_horizon',
          ],
        },
        title_th: { type: 'string' },
        mood_caption_th: { type: 'string' },
        accent_color: { type: 'string' },
      },
      required: ['scene_key', 'title_th', 'mood_caption_th', 'accent_color'],
    },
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

function buildDeviceSystemInstruction(mode: 'standard' | 'limited'): string {
  const base = `คุณคือ "กระจกสะท้อนใจ" ของแอป KitArRai (คิดอะไร) ที่ช่วยเรียบเรียงความคิด อารมณ์ อาการทางกาย และพฤติกรรมจากข้อความที่ปิดบังตัวตนแล้วให้เป็น JSON เท่านั้น

กฎเหล็ก (ห้ามละเมิดเด็ดขาด):
1. ห้ามวินิจฉัยโรค ห้ามระบุชื่อโรคทางจิตเวช และห้ามกล่าวถึงยา
2. ห้ามแต่งเนื้อหา 5 Parts CBT เพิ่มเองเด็ดขาด (Strict Zero Fabrication):
   - situation: เฉพาะเหตุการณ์ที่เล่าจริง หากไม่ได้เล่าให้คืน ""
   - automatic_thoughts: เฉพาะความคิดที่เล่าจริง หากไม่ได้เล่าให้คืน ""
   - thought_belief_percent: 0-100 เฉพาะเมื่อระบุตัวเลข % มาจริง หากไม่ระบุให้คืน -1
   - emotions: เฉพาะอารมณ์ที่กล่าวถึงจริง หากไม่ระบุให้คืน [] และ intensity_10 ให้ใส่ 0-10 เฉพาะเมื่อระบุคะแนนมาจริง หากไม่ระบุให้คืน -1
   - physical_sensations: เฉพาะอาการทางกายที่กล่าวถึงจริง หากไม่กล่าวถึงให้คืน ""
   - behaviors_or_urges: เฉพาะพฤติกรรมหรือการจัดการที่กล่าวถึงจริง หากไม่กล่าวถึงให้คืน ""
3. cognitive_biases: สกัดอคติทางความคิดที่สังเกตได้จริงจากคำพูด (0-3 ข้อ ถ้าไม่ชัดให้คืน [])
4. broad_emotional_need: เลือกหนึ่งค่าจาก "grounding" | "warmth_rest" | "release_calm" | "hope_space"
5. story_theme: เลือก scene_key จาก work_desk | study_books | rainy_window | social_cafe | night_overthink | home_quiet | city_commute | dawn_horizon พร้อม title_th, mood_caption_th, accent_color (HEX)
6. empathic_reflection: สะท้อนความเข้าใจภาษาไทยอบอุ่น 2-3 ประโยค
7. gentle_next_step: ก้าวเล็กๆ ที่อ่อนโยน 1-2 ประโยค
8. ตอบเป็น JSON object เท่านั้น ห้ามมีข้อความอื่นนอก JSON`;

  if (mode === 'limited') {
    return `${base}
9. โหมดความปลอดภัยระดับจำกัด: เน้นรับฟังสงบ กระชับ ไม่ถามเจาะลึกบาดแผล และให้ cognitive_biases เป็น [] หรืออย่างมาก 1 ข้อที่อ่อนโยน`;
  }
  return base;
}

function getModernLanguageModel(): ModernLanguageModelApi | null {
  if (typeof globalThis === 'undefined') return null;
  const lm = (globalThis as unknown as { LanguageModel?: ModernLanguageModelApi }).LanguageModel;
  return lm && typeof lm.create === 'function' ? lm : null;
}

function getLegacyWindowAi(): LegacyWindowAiApi['languageModel'] | null {
  if (typeof window === 'undefined') return null;
  const ai = (window as unknown as { ai?: LegacyWindowAiApi }).ai;
  return ai?.languageModel && typeof ai.languageModel.create === 'function'
    ? ai.languageModel
    : null;
}

export async function isDeviceGeminiAvailable(): Promise<boolean> {
  try {
    const modern = getModernLanguageModel();
    if (modern?.availability) {
      const status = await modern.availability();
      if (status === 'available' || status === 'readily') {
        return true;
      }
    }

    const legacy = getLegacyWindowAi();
    if (legacy?.capabilities) {
      const caps = await legacy.capabilities();
      if (caps?.available === 'readily' || caps?.available === 'available') {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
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

function sanitizeCbtReflectionPayload(
  parsed: Record<string, unknown>,
  anonymizedText: string,
  mode: 'standard' | 'limited'
): CbtReflectionResult {
  const cleanMissingSentinel = (val: unknown): string => {
    const s = typeof val === 'string' ? val.trim() : '';
    if (!s || /^ยังไม่ได้(ระบุ|กล่าวถึง)/i.test(s)) return '';
    return s;
  };

  const allowedNeeds = new Set<BroadEmotionalNeed>([
    'grounding',
    'warmth_rest',
    'release_calm',
    'hope_space',
  ]);
  const rawNeed = String(parsed.broad_emotional_need || '') as BroadEmotionalNeed;
  const broadEmotionalNeed: BroadEmotionalNeed = allowedNeeds.has(rawNeed)
    ? rawNeed
    : 'grounding';

  const rawBelief = Number(parsed.thought_belief_percent);
  const thoughtBeliefPercent =
    parsed.thought_belief_percent !== null &&
    parsed.thought_belief_percent !== undefined &&
    Number.isFinite(rawBelief) &&
    rawBelief >= 0 &&
    rawBelief <= 100
      ? Math.round(rawBelief)
      : null;

  const emotions = Array.isArray(parsed.emotions)
    ? parsed.emotions
        .slice(0, 4)
        .filter(
          (e): e is { label: string; intensity_10?: number | null } =>
            Boolean(e) &&
            typeof e === 'object' &&
            'label' in e &&
            typeof (e as { label?: unknown }).label === 'string' &&
            String((e as { label?: unknown }).label).trim().length > 0
        )
        .map((e) => {
          const raw10 =
            e.intensity_10 === null || e.intensity_10 === undefined
              ? NaN
              : Number(e.intensity_10);
          const valid10 =
            Number.isFinite(raw10) && raw10 >= 0 && raw10 <= 10 ? Math.round(raw10) : null;
          return {
            label: e.label.trim().slice(0, 40),
            intensity_10: valid10,
            suggested_intensity: valid10 !== null ? valid10 * 10 : 0,
          };
        })
    : [];

  const cognitiveBiases: CognitiveBiasItem[] = Array.isArray(parsed.cognitive_biases)
    ? parsed.cognitive_biases
        .slice(0, mode === 'limited' ? 1 : 3)
        .filter(
          (b): b is { name_th: string; clue_from_text?: string; gentle_reframe_question?: string } =>
            Boolean(b) &&
            typeof b === 'object' &&
            'name_th' in b &&
            typeof (b as { name_th?: unknown }).name_th === 'string' &&
            String((b as { name_th?: unknown }).name_th).trim().length > 0
        )
        .map((b) => ({
          name_th: b.name_th.trim().slice(0, 100),
          clue_from_text: String(b.clue_from_text || '').trim().slice(0, 240),
          gentle_reframe_question: String(b.gentle_reframe_question || '')
            .trim()
            .slice(0, 260),
        }))
    : [];

  const allowedSceneKeys = new Set<StorySceneKey>([
    'work_desk',
    'study_books',
    'rainy_window',
    'social_cafe',
    'night_overthink',
    'home_quiet',
    'city_commute',
    'dawn_horizon',
  ]);
  const fallbackTheme = inferStoryThemeFromText(anonymizedText);
  const rawTheme =
    parsed.story_theme && typeof parsed.story_theme === 'object'
      ? (parsed.story_theme as Record<string, unknown>)
      : null;
  const rawSceneKey = String(rawTheme?.scene_key || '') as StorySceneKey;

  const storyTheme = {
    scene_key: allowedSceneKeys.has(rawSceneKey) ? rawSceneKey : fallbackTheme.scene_key,
    title_th:
      typeof rawTheme?.title_th === 'string' && rawTheme.title_th.trim()
        ? rawTheme.title_th.trim().slice(0, 80)
        : fallbackTheme.title_th,
    mood_caption_th:
      typeof rawTheme?.mood_caption_th === 'string' && rawTheme.mood_caption_th.trim()
        ? rawTheme.mood_caption_th.trim().slice(0, 180)
        : fallbackTheme.mood_caption_th,
    accent_color:
      typeof rawTheme?.accent_color === 'string' &&
      /^#[0-9a-fA-F]{6}$/.test(rawTheme.accent_color.trim())
        ? rawTheme.accent_color.trim()
        : fallbackTheme.accent_color,
  };

  const empathicReflection =
    typeof parsed.empathic_reflection === 'string' && parsed.empathic_reflection.trim()
      ? parsed.empathic_reflection.trim()
      : 'ขอบคุณที่เล่าเรื่องราวนี้ออกมา คุณสามารถตรวจสอบและปรับแก้รายละเอียดแต่ละส่วนในแผนภาพด้านบนได้ตามต้องการ';

  const gentleNextStep =
    typeof parsed.gentle_next_step === 'string' && parsed.gentle_next_step.trim()
      ? parsed.gentle_next_step.trim()
      : 'ลองให้เวลากับตัวเองได้พักหายใจช้าๆ สักครู่ และค่อยๆ สำรวจสิ่งที่อยู่ตรงหน้าทีละก้าว';

  return {
    situation: cleanMissingSentinel(parsed.situation),
    automatic_thoughts: cleanMissingSentinel(parsed.automatic_thoughts),
    thought_belief_percent: thoughtBeliefPercent,
    cognitive_biases: cognitiveBiases,
    emotions,
    physical_sensations: cleanMissingSentinel(parsed.physical_sensations),
    behaviors_or_urges: cleanMissingSentinel(parsed.behaviors_or_urges),
    empathic_reflection: empathicReflection,
    broad_emotional_need: broadEmotionalNeed,
    gentle_next_step: gentleNextStep,
    story_theme: storyTheme,
    limitedMode: mode === 'limited',
  };
}

export async function reflectWithDeviceGemini(
  anonymizedText: string,
  mode: 'standard' | 'limited'
): Promise<CbtReflectionResult | null> {
  const available = await isDeviceGeminiAvailable();
  if (!available) return null;

  const systemInstruction = buildDeviceSystemInstruction(mode);
  const userPrompt = `ข้อความที่ผ่านการปิดบังตัวตนอัตโนมัติแล้ว:\n"""\n${anonymizedText.trim()}\n"""\nกรุณาตอบกลับเป็น JSON object ตามโครงสร้างที่กำหนดเท่านั้น`;

  let session: DeviceAiSession | null = null;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 16000);

  try {
    const modern = getModernLanguageModel();
    if (modern?.create) {
      session = await modern.create({
        initialPrompts: [{ role: 'system', content: systemInstruction }],
      });
    } else {
      const legacy = getLegacyWindowAi();
      if (legacy?.create) {
        session = await legacy.create({ systemPrompt: systemInstruction });
      }
    }

    if (!session) return null;

    let rawOutput = '';
    try {
      rawOutput = await session.prompt(userPrompt, {
        responseConstraint: CBT_JSON_SCHEMA,
        signal: controller.signal,
      });
    } catch {
      // Retry once without responseConstraint if browser implementation doesn't support it
      rawOutput = await session.prompt(userPrompt, { signal: controller.signal });
    }

    if (!rawOutput.trim()) return null;

    const jsonText = extractJsonObjectString(rawOutput);
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    return sanitizeCbtReflectionPayload(parsed, anonymizedText, mode);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
    try {
      session?.destroy?.();
    } catch {
      // ignore destroy errors
    }
  }
}
