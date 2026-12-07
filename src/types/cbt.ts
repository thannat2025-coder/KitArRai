export type SafetyLevel = 0 | 1 | 2 | 3;

export type SafetyCheckpoint =
  | 'input_raw'
  | 'llm_output'
  | 'visual_prompt'
  | 'visual_output';

export interface SafetyGateResult {
  level: SafetyLevel;
  checkpoint: SafetyCheckpoint;
  category:
    | 'normal'
    | 'metaphor_benign'
    | 'mild_distress'
    | 'passive_ideation'
    | 'crisis_self_harm'
    | 'crisis_other_harm'
    | 'uncertain_failsafe';
  confidence: number;
  matchedSignals: string[];
  failSafeTriggered: boolean;
  otherHarmDetected: boolean;
  disableImagery: boolean;
  limitReflectionDepth: boolean;
  triggerCircuitBreaker: boolean;
  repeatedModerateTrend: boolean;
  guidanceMessage: string;
}

export type AiProcessingMode = 'developer_trial' | 'own_device' | 'manual_diary';

export interface ConsentSettings {
  ageConfirmed18Plus: boolean;
  aiMode?: AiProcessingMode;
  consentCloudAnonymizedCbt: boolean;
  consentDeviceGemini?: boolean;
  consentLocalEncryptedHistory: boolean;
  consentResearchAnonymousStats: boolean; // default false
  lowStimulationMode: boolean;
  boundaryFlags: {
    hallucinationOrDelusion: boolean;
    extremeAgitation: boolean;
    severeSubstanceUse: boolean;
    activeTraumaTreatment: boolean;
  };
  consentedAt: string;
}

export type DeidEntityType =
  | 'PERSON'
  | 'ORG'
  | 'LOC'
  | 'PHONE'
  | 'THAI_ID'
  | 'LINE_ID'
  | 'EMAIL'
  | 'ADDRESS'
  | 'QUASI'
  | 'CUSTOM';

export interface DeidEntity {
  id: string;
  token: string;
  type: DeidEntityType;
  original: string;
  start: number;
  end: number;
  pass: 1 | 2 | 'manual';
}

export interface DeidResult {
  anonymizedText: string;
  entities: DeidEntity[];
  mappingTable: Record<string, string>; // RAM-only session table
  piiCount: number;
}

export type BroadEmotionalNeed =
  | 'grounding'
  | 'warmth_rest'
  | 'release_calm'
  | 'hope_space';

export type StorySceneKey =
  | 'work_desk'
  | 'study_books'
  | 'rainy_window'
  | 'social_cafe'
  | 'night_overthink'
  | 'home_quiet'
  | 'city_commute'
  | 'dawn_horizon';

export type VisualTimeOfDay = 'morning' | 'afternoon' | 'twilight' | 'night' | 'overcast';

export type VisualAtmosphereEffect =
  | 'sunbeams'
  | 'rain'
  | 'stars'
  | 'fireflies'
  | 'mist'
  | 'leaves'
  | 'bokeh'
  | 'calm';

export type VisualSettingElement =
  | 'window_frame'
  | 'desk_lamp'
  | 'warm_mug'
  | 'books_stack'
  | 'potted_plant'
  | 'rain_clouds'
  | 'distant_hills'
  | 'lanterns'
  | 'curtains'
  | 'calm_water'
  | 'crescent_moon'
  | 'notebook'
  | 'vinyl_player'
  | 'tea_steam';

export interface StoryVisualBlueprint {
  time_of_day: VisualTimeOfDay;
  sky_top_hex: string;
  sky_bottom_hex: string;
  glow_hex: string;
  horizon_hex: string;
  atmosphere_effect: VisualAtmosphereEffect;
  setting_elements: VisualSettingElement[];
  focal_summary_th: string;
}

export interface StoryThemeVisual {
  scene_key: StorySceneKey;
  title_th: string;
  mood_caption_th: string;
  accent_color: string;
  visual_blueprint?: StoryVisualBlueprint;
}

export interface CbtEmotion {
  label: string;
  suggested_intensity: number; // 0-100 (legacy / derived from intensity_10 * 10)
  intensity_10?: number | null; // 0-10 explicit user/story score; null if not specified
}

export interface CognitiveBiasItem {
  name_th: string;
  clue_from_text: string;
  gentle_reframe_question: string;
}

export interface CbtReflectionResult {
  generated_story?: string;
  situation: string;
  automatic_thoughts: string;
  thought_belief_percent?: number | null; // 0-100 explicit belief percentage; null if not specified
  cognitive_biases?: CognitiveBiasItem[];
  emotions: CbtEmotion[];
  physical_sensations: string;
  behaviors_or_urges: string;
  empathic_reflection: string;
  broad_emotional_need: BroadEmotionalNeed;
  gentle_next_step: string;
  story_theme?: StoryThemeVisual;
  ai_source?: 'device_gemini' | 'free_cloud_gemini' | 'local_template';
  limitedMode?: boolean;
}

export interface StoredReflectionEntry {
  id: string;
  createdAt: string;
  inputMethod: 'text' | 'voice_on_device' | 'voice_cloud_fallback';
  entrySource?: 'ai_reflection' | 'direct_thought_record';
  sttConfidence?: number;
  safetyLevel: SafetyLevel;
  cbt: CbtReflectionResult;
  noteForTherapist?: string;
  resonanceScore?: number; // 1-5 "ตรงกับใจแค่ไหน"
  userEdited: boolean;
  safePlaceUsed?: BroadEmotionalNeed | null;
}

export interface QuotaStatus {
  aiTrialUsed: number;
  aiTrialLimit: number;
  cloudLlmUsedToday: number;
  cloudLlmDailyLimit: number;
  cloudSttUsedToday: number;
  cloudSttDailyLimit: number;
  optInVisualUsedThisWeek: number;
  optInVisualWeeklyLimit: number;
  killSwitchActive: boolean;
  regionNotice: string;
}

export interface LocalPrivacyStats {
  totalSessions: number;
  safetyCounts: Record<SafetyLevel, number>;
  moderateTimestamps: number[];
  hotlineTapCount: number;
  editCount: number;
}
