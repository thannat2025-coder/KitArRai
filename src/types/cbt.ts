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

export interface ConsentSettings {
  ageConfirmed18Plus: boolean;
  consentCloudAnonymizedCbt: boolean;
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

export interface CbtEmotion {
  label: string;
  suggested_intensity: number; // 0-100
}

export interface CognitiveBiasItem {
  name_th: string;
  clue_from_text: string;
  gentle_reframe_question: string;
}

export interface CbtReflectionResult {
  situation: string;
  automatic_thoughts: string;
  cognitive_biases?: CognitiveBiasItem[];
  emotions: CbtEmotion[];
  physical_sensations: string;
  behaviors_or_urges: string;
  empathic_reflection: string;
  broad_emotional_need: BroadEmotionalNeed;
  gentle_next_step: string;
  limitedMode?: boolean;
}

export interface StoredReflectionEntry {
  id: string;
  createdAt: string;
  inputMethod: 'text' | 'voice_on_device' | 'voice_cloud_fallback';
  sttConfidence?: number;
  safetyLevel: SafetyLevel;
  cbt: CbtReflectionResult;
  resonanceScore?: number; // 1-5 "ตรงกับใจแค่ไหน"
  userEdited: boolean;
  safePlaceUsed?: BroadEmotionalNeed | null;
}

export interface QuotaStatus {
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
