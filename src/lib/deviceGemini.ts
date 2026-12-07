import type {
  BroadEmotionalNeed,
  CbtReflectionResult,
  CognitiveBiasItem,
  StorySceneKey,
  StoryThemeVisual,
  StoryVisualBlueprint,
  VisualAtmosphereEffect,
  VisualSettingElement,
  VisualTimeOfDay,
} from '../types/cbt';
import { getDefaultBlueprintForScene, inferStoryThemeFromText } from '../components/StoryThemeVisual';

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
    monitor?: (m: EventTarget) => void;
  }) => Promise<DeviceAiSession>;
}

interface LegacyWindowAiApi {
  languageModel?: {
    capabilities?: () => Promise<{ available?: string }>;
    create?: (options?: { systemPrompt?: string }) => Promise<DeviceAiSession>;
  };
}

export type DeviceGeminiAvailability =
  | 'ready'
  | 'downloadable'
  | 'downloading'
  | 'unsupported';

const STORY_THEME_JSON_SCHEMA: Record<string, unknown> = {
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
    visual_blueprint: {
      type: 'object',
      properties: {
        time_of_day: {
          type: 'string',
          enum: ['morning', 'afternoon', 'twilight', 'night', 'overcast'],
        },
        sky_top_hex: { type: 'string' },
        sky_bottom_hex: { type: 'string' },
        glow_hex: { type: 'string' },
        horizon_hex: { type: 'string' },
        atmosphere_effect: {
          type: 'string',
          enum: ['sunbeams', 'rain', 'stars', 'fireflies', 'mist', 'leaves', 'bokeh', 'calm'],
        },
        setting_elements: {
          type: 'array',
          items: {
            type: 'string',
            enum: [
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
            ],
          },
        },
        focal_summary_th: { type: 'string' },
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
    },
  },
  required: ['scene_key', 'title_th', 'mood_caption_th', 'accent_color', 'visual_blueprint'],
};

const CBT_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    generated_story: { type: 'string' },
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
    story_theme: STORY_THEME_JSON_SCHEMA,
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
5. story_theme: เลือก scene_key, title_th, mood_caption_th, accent_color (HEX) พร้อม visual_blueprint ที่ไม่มีบุคคล ไม่มีของอันตราย (ระบุ time_of_day, sky_top_hex, sky_bottom_hex, glow_hex, horizon_hex, atmosphere_effect, setting_elements 3-5 อย่าง, focal_summary_th)
6. generated_story: เรียบเรียงคำเล่าของผู้ใช้ให้เป็นเรื่องเล่าภาษาไทยสั้น 2-3 ประโยคอ่อนโยนสำหรับบันทึก Diary (ห้ามแต่งเติมเหตุการณ์ที่ผู้ใช้ไม่ได้เล่า)
7. empathic_reflection: สะท้อนความเข้าใจภาษาไทยอบอุ่น 2-3 ประโยค
8. gentle_next_step: ก้าวเล็กๆ ที่อ่อนโยน 1-2 ประโยค
9. ตอบเป็น JSON object เท่านั้น ห้ามมีข้อความอื่นนอก JSON`;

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

export async function getDeviceGeminiStatus(): Promise<DeviceGeminiAvailability> {
  try {
    const modern = getModernLanguageModel();
    if (modern?.availability) {
      const status = await modern.availability();
      if (status === 'available' || status === 'readily') return 'ready';
      if (status === 'downloadable' || status === 'after-download') return 'downloadable';
      if (status === 'downloading') return 'downloading';
      return 'unsupported';
    }

    const legacy = getLegacyWindowAi();
    if (legacy?.capabilities) {
      const caps = await legacy.capabilities();
      const avail = caps?.available;
      if (avail === 'readily' || avail === 'available') return 'ready';
      if (avail === 'after-download' || avail === 'downloadable') return 'downloadable';
      if (avail === 'downloading') return 'downloading';
      return 'unsupported';
    }
  } catch {
    return 'unsupported';
  }
  return 'unsupported';
}

export async function authorizeAndWarmupDeviceGemini(
  onDownloadProgress?: (percent: number) => void
): Promise<DeviceGeminiAvailability> {
  const status = await getDeviceGeminiStatus();
  if (status === 'unsupported') {
    return 'unsupported';
  }

  let session: DeviceAiSession | null = null;
  try {
    const modern = getModernLanguageModel();
    if (modern?.create) {
      session = await modern.create({
        monitor(m) {
          m.addEventListener('downloadprogress', (event: Event) => {
            const ev = event as Event & { loaded?: number; total?: number };
            if (typeof ev.loaded === 'number' && typeof ev.total === 'number' && ev.total > 0) {
              const pct = Math.max(0, Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
              onDownloadProgress?.(pct);
            }
          });
        },
      });
      return 'ready';
    }

    const legacy = getLegacyWindowAi();
    if (legacy?.create) {
      session = await legacy.create({});
      return 'ready';
    }
  } catch {
    return await getDeviceGeminiStatus();
  } finally {
    try {
      session?.destroy?.();
    } catch {
      // ignore destroy errors
    }
  }
  return 'unsupported';
}

export async function isDeviceGeminiAvailable(): Promise<boolean> {
  const status = await getDeviceGeminiStatus();
  return status === 'ready';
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

const ALLOWED_SCENE_KEYS = new Set<StorySceneKey>([
  'work_desk',
  'study_books',
  'rainy_window',
  'social_cafe',
  'night_overthink',
  'home_quiet',
  'city_commute',
  'dawn_horizon',
]);
const ALLOWED_TIMES = new Set<VisualTimeOfDay>(['morning', 'afternoon', 'twilight', 'night', 'overcast']);
const ALLOWED_EFFECTS = new Set<VisualAtmosphereEffect>([
  'sunbeams',
  'rain',
  'stars',
  'fireflies',
  'mist',
  'leaves',
  'bokeh',
  'calm',
]);
const ALLOWED_ELEMENTS = new Set<VisualSettingElement>([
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

function sanitizeStoryThemePayload(
  rawThemeObj: unknown,
  fallbackText: string
): StoryThemeVisual {
  const fallbackTheme = inferStoryThemeFromText(fallbackText);
  const rawTheme =
    rawThemeObj && typeof rawThemeObj === 'object'
      ? (rawThemeObj as Record<string, unknown>)
      : null;
  const rawSceneKey = String(rawTheme?.scene_key || '') as StorySceneKey;
  const sceneKey = ALLOWED_SCENE_KEYS.has(rawSceneKey) ? rawSceneKey : fallbackTheme.scene_key;
  const defaultBlueprint = getDefaultBlueprintForScene(sceneKey);

  const rawVb =
    rawTheme?.visual_blueprint && typeof rawTheme.visual_blueprint === 'object'
      ? (rawTheme.visual_blueprint as Record<string, unknown>)
      : null;

  const rawElements = Array.isArray(rawVb?.setting_elements)
    ? rawVb.setting_elements
        .map((el) => String(el || '').trim() as VisualSettingElement)
        .filter((el) => ALLOWED_ELEMENTS.has(el))
        .slice(0, 5)
    : [];

  const visualBlueprint: StoryVisualBlueprint = {
    time_of_day: ALLOWED_TIMES.has(String(rawVb?.time_of_day) as VisualTimeOfDay)
      ? (String(rawVb?.time_of_day) as VisualTimeOfDay)
      : defaultBlueprint.time_of_day,
    sky_top_hex: validHex(rawVb?.sky_top_hex, defaultBlueprint.sky_top_hex),
    sky_bottom_hex: validHex(rawVb?.sky_bottom_hex, defaultBlueprint.sky_bottom_hex),
    glow_hex: validHex(rawVb?.glow_hex, defaultBlueprint.glow_hex),
    horizon_hex: validHex(rawVb?.horizon_hex, defaultBlueprint.horizon_hex),
    atmosphere_effect: ALLOWED_EFFECTS.has(
      String(rawVb?.atmosphere_effect) as VisualAtmosphereEffect
    )
      ? (String(rawVb?.atmosphere_effect) as VisualAtmosphereEffect)
      : defaultBlueprint.atmosphere_effect,
    setting_elements: rawElements.length > 0 ? rawElements : defaultBlueprint.setting_elements,
    focal_summary_th:
      typeof rawVb?.focal_summary_th === 'string' && rawVb.focal_summary_th.trim()
        ? rawVb.focal_summary_th.trim().slice(0, 140)
        : defaultBlueprint.focal_summary_th,
  };

  return {
    scene_key: sceneKey,
    title_th:
      typeof rawTheme?.title_th === 'string' && rawTheme.title_th.trim()
        ? rawTheme.title_th.trim().slice(0, 80)
        : fallbackTheme.title_th,
    mood_caption_th:
      typeof rawTheme?.mood_caption_th === 'string' && rawTheme.mood_caption_th.trim()
        ? rawTheme.mood_caption_th.trim().slice(0, 180)
        : fallbackTheme.mood_caption_th,
    accent_color: validHex(rawTheme?.accent_color, fallbackTheme.accent_color),
    visual_blueprint: visualBlueprint,
  };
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

  const storyTheme = sanitizeStoryThemePayload(parsed.story_theme, anonymizedText);

  const empathicReflection =
    typeof parsed.empathic_reflection === 'string' && parsed.empathic_reflection.trim()
      ? parsed.empathic_reflection.trim()
      : 'ขอบคุณที่เล่าเรื่องราวนี้ออกมา คุณสามารถตรวจสอบและปรับแก้รายละเอียดแต่ละส่วนในแผนภาพด้านบนได้ตามต้องการ';

  const gentleNextStep =
    typeof parsed.gentle_next_step === 'string' && parsed.gentle_next_step.trim()
      ? parsed.gentle_next_step.trim()
      : 'ลองให้เวลากับตัวเองได้พักหายใจช้าๆ สักครู่ และค่อยๆ สำรวจสิ่งที่อยู่ตรงหน้าทีละก้าว';

  return {
    generated_story: cleanMissingSentinel(parsed.generated_story).slice(0, 600) || undefined,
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
    ai_source: 'device_gemini',
    limitedMode: mode === 'limited',
  };
}

export async function draftStoryWithDeviceGemini(
  anonymizedKeywords: string
): Promise<string | null> {
  const available = await isDeviceGeminiAvailable();
  if (!available) return null;

  const systemInstruction =
    'เขียนเรื่องเล่าสั้น 2-3 ประโยคภาษาไทยมุมมองบุคคลที่ 1 ("เรา") สำหรับบันทึก Diary จากคีย์เวิร์ดที่ปิดบังตัวตนแล้ว ห้ามแต่งเหตุการณ์รุนแรงเกินจริง ห้ามวินิจฉัยโรค และตอบเฉพาะข้อความเรื่องเล่า';
  const userPrompt = `คีย์เวิร์ด: """${anonymizedKeywords.trim().slice(0, 600)}"""`;

  let session: DeviceAiSession | null = null;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 14000);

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
    const raw = await session.prompt(userPrompt, { signal: controller.signal });
    const cleaned = raw.trim().slice(0, 800);
    return cleaned || null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
    try {
      session?.destroy?.();
    } catch {
      // ignore
    }
  }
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
  const timeoutId = window.setTimeout(() => controller.abort(), 18000);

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

export async function composeVisualWithDeviceGemini(
  anonymizedText: string,
  broadEmotionalNeed: BroadEmotionalNeed
): Promise<StoryThemeVisual | null> {
  const available = await isDeviceGeminiAvailable();
  if (!available) return null;

  const systemInstruction = `คุณคือนักออกแบบฉากภาพบรรยากาศบำบัดของแอป KitArRai ออกแบบเฉพาะองค์ประกอบภาพที่ไม่มีบุคคลและไม่มีสิ่งอันตราย คืนค่าเป็น JSON ตามโครงสร้าง story_theme เท่านั้น`;
  const userPrompt = `เรื่องราว (ปิดบังตัวตนแล้ว): """${anonymizedText.trim().slice(0, 1200)}"""\nความต้องการทางใจ: ${broadEmotionalNeed}`;

  let session: DeviceAiSession | null = null;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 14000);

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
        responseConstraint: STORY_THEME_JSON_SCHEMA,
        signal: controller.signal,
      });
    } catch {
      rawOutput = await session.prompt(userPrompt, { signal: controller.signal });
    }

    if (!rawOutput.trim()) return null;
    const parsed = JSON.parse(extractJsonObjectString(rawOutput)) as Record<string, unknown>;
    return sanitizeStoryThemePayload(parsed, anonymizedText);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
    try {
      session?.destroy?.();
    } catch {
      // ignore
    }
  }
}
