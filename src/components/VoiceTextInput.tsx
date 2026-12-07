import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  Square,
  AlertTriangle,
  Sparkles,
  UploadCloud,
  ShieldCheck,
  Cpu,
  HelpCircle,
  ArrowRight,
  ArrowLeft,
  ClipboardPenLine,
  CheckCircle2,
  BookOpen,
  Eye,
  Plus,
  X,
  Keyboard,
  ChevronDown,
  ChevronUp,
  Home,
} from 'lucide-react';
import type { AiProcessingMode, DeidResult, QuotaStatus, SafetyGateResult } from '../types/cbt';
import { runSafetyGateWithTimeout } from '../lib/safetyGate';
import { deidentifyThaiText, ENTITY_TYPE_LABELS_TH } from '../lib/deidentify';
import { COGNITIVE_BIAS_PRESETS } from '../lib/cognitiveBiases';
import { draftStoryWithDeviceGemini, type DeviceGeminiAvailability } from '../lib/deviceGemini';
import { getTrialHeaders } from '../lib/trialClient';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: {
        transcript: string;
        confidence: number;
      };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface DirectThoughtRecordDraft {
  situation: string;
  automaticThoughts: string;
  thoughtBeliefPercent: number | null;
  cognitiveBiasNameTh: string;
  emotionLabel: string;
  emotionScore10: number | null;
  physicalSensations: string;
  behaviorsOrUrges: string;
  noteForTherapist: string;
}

type StoryInputMode = 'voice' | 'guided' | 'typing';
type TypingSubMode = 'free' | 'direct_tr';

interface VoiceTextInputProps {
  isGuestMode?: boolean;
  onExitGuestMode?: () => void;
  text: string;
  onTextChange: (nextText: string) => void;
  inputMethod: 'text' | 'voice_on_device' | 'voice_cloud_fallback';
  onInputMethodChange: (m: 'text' | 'voice_on_device' | 'voice_cloud_fallback') => void;
  sttConfidence: number | null;
  onSttConfidenceChange: (score: number | null) => void;
  safetyResult: SafetyGateResult | null;
  onSafetyEvaluated: (res: SafetyGateResult) => void;
  quota: QuotaStatus | null;
  onQuotaUpdated: (partial: Partial<QuotaStatus>) => void;
  canUseCloud: boolean;
  isAnalyzing: boolean;
  apiError: string | null;
  autoDeidPreviewCount: number;
  deidResult?: DeidResult;
  customMaskedWords?: string[];
  effectiveCustomMaskedWords?: string[];
  onAddCustomMaskWord?: (word: string) => void;
  onRemoveCustomMaskWord?: (word: string) => void;
  onAutoReflectSubmit: (overrideText?: string) => void;
  onUseLocalOnlyTemplate: (overrideText?: string) => void;
  canSaveHistory: boolean;
  onSaveDirectThoughtRecord: (draft: DirectThoughtRecordDraft) => Promise<void> | void;
  onOpenTherapistForm: () => void;
  savedEntriesCount?: number;
  homeResetKey?: number;
  startAtHome?: boolean;
  aiMode?: AiProcessingMode;
  onChangeAiMode?: (mode: AiProcessingMode) => void;
  deviceGeminiStatus?: DeviceGeminiAvailability;
}

const STORY_STARTER_CHIPS: string[] = [
  'งานหนัก/กดดัน',
  'เรื่องเรียน/สอบ',
  'คนใกล้ตัว/น้อยใจ',
  'คิดวนก่อนนอน',
  'เหนื่อยล้าหมดแรง',
];

const SAMPLE_PROMPTS: { label: string; text: string }[] = [
  {
    label: 'กังวลเรื่องงานและคำพูดคน',
    text: 'วันนี้คุณสมชาย หัวหน้าแผนกบัญชีที่บริษัท สยามเทค เรียกไปคุยเรื่องงานที่ส่งช้า ผมกังวลมากจนใจสั่น มือเย็นไปหมด คิดว่าตัวเองไม่เก่งพอ เดี๋ยวคงโดนประเมินไม่ผ่าน เลยเงียบไม่กล้าพูดอะไร แล้วก็แอบไปนั่งถอนหายใจในห้องน้ำ เบอร์ติดต่อผม 081-234-5678 หรือไลน์ @somchai_dev',
  },
  {
    label: 'งานเยอะจะตาย (คำเปรียบเปรย)',
    text: 'สัปดาห์นี้งานเยอะจะตายอยู่แล้ว ต้องแก้เอกสารส่งอาจารย์วิชัยที่ ม.เกษตร ก่อนวันศุกร์ เหนื่อยจนปวดไหล่แต่ยังพอไหว แค่อยากบ่นให้โล่งใจ',
  },
  {
    label: 'เหนื่อยใจระดับกลาง (จำกัดการสะท้อน)',
    text: 'ช่วงนี้เหนื่อยมากจนบางทีก็รู้สึกไม่อยากตื่นขึ้นมาเจอวันพรุ่งนี้เลย เหมือนตัวเองเป็นภาระของพี่นิดที่บ้าน',
  },
];

export const VoiceTextInput: React.FC<VoiceTextInputProps> = ({
  isGuestMode = false,
  onExitGuestMode,
  text,
  onTextChange,
  inputMethod,
  onInputMethodChange,
  sttConfidence,
  onSttConfidenceChange,
  safetyResult,
  onSafetyEvaluated,
  quota,
  onQuotaUpdated,
  canUseCloud,
  isAnalyzing,
  apiError,
  autoDeidPreviewCount,
  deidResult,
  customMaskedWords = [],
  effectiveCustomMaskedWords = [],
  onAddCustomMaskWord,
  onRemoveCustomMaskWord,
  onAutoReflectSubmit,
  onUseLocalOnlyTemplate,
  canSaveHistory,
  onSaveDirectThoughtRecord,
  onOpenTherapistForm,
  savedEntriesCount = 0,
  homeResetKey = 0,
  startAtHome = false,
  aiMode = 'developer_trial',
  onChangeAiMode,
  deviceGeminiStatus = 'unsupported',
}) => {
  // First-screen choice: null shows the 3 clear entry choices; if returning with existing draft, default to appropriate mode
  const [selectedMode, setSelectedMode] = useState<StoryInputMode | null>(() => {
    if (startAtHome || !text.trim()) return null;
    return inputMethod === 'text' ? 'typing' : 'voice';
  });
  const [typingSubMode, setTypingSubMode] = useState<TypingSubMode>('free');
  const prevHomeResetKeyRef = useRef(homeResetKey);

  useEffect(() => {
    if (prevHomeResetKeyRef.current !== homeResetKey) {
      prevHomeResetKeyRef.current = homeResetKey;
      setSelectedMode(null);
      setVoiceError(null);
    }
  }, [homeResetKey]);

  const [isListeningOnDevice, setIsListeningOnDevice] = useState(false);
  const [isRecordingFallback, setIsRecordingFallback] = useState(false);
  const [isTranscribingCloud, setIsTranscribingCloud] = useState(false);
  const [showCloudSttNotice, setShowCloudSttNotice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [simulateTimeoutError, setSimulateTimeoutError] = useState(false);
  const [showDeidPreview, setShowDeidPreview] = useState(false);
  const [showSamples, setShowSamples] = useState(false);
  const [customWordInput, setCustomWordInput] = useState('');
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [isDraftingStory, setIsDraftingStory] = useState(false);
  const [storyDraftError, setStoryDraftError] = useState<string | null>(null);

  const aiTrialLimit = quota?.aiTrialLimit ?? quota?.cloudLlmDailyLimit ?? 1;
  const aiTrialUsed = quota?.aiTrialUsed ?? quota?.cloudLlmUsedToday ?? 0;
  const aiTrialsRemaining = Math.max(0, aiTrialLimit - aiTrialUsed);

  // 3-step guided story mode ("ไม่รู้ว่าจะเล่ายังไง")
  const [guidedStep, setGuidedStep] = useState<1 | 2 | 3>(1);
  const [stepSituation, setStepSituation] = useState('');
  const [stepFeelThink, setStepFeelThink] = useState('');
  const [stepCoping, setStepCoping] = useState('');
  const [guidedListeningStep, setGuidedListeningStep] = useState<1 | 2 | 3 | null>(null);

  // Direct Thought Record card state
  const [trSituation, setTrSituation] = useState('');
  const [trThoughts, setTrThoughts] = useState('');
  const [trBeliefPercent, setTrBeliefPercent] = useState<string>('');
  const [trBiasName, setTrBiasName] = useState('');
  const [trEmotionLabel, setTrEmotionLabel] = useState('');
  const [trEmotionScore10, setTrEmotionScore10] = useState<string>('');
  const [trPhysical, setTrPhysical] = useState('');
  const [trBehaviors, setTrBehaviors] = useState('');
  const [trTherapistNote, setTrTherapistNote] = useState('');
  const [trSaving, setTrSaving] = useState(false);
  const [trSavedNotice, setTrSavedNotice] = useState(false);
  const [trError, setTrError] = useState<string | null>(null);

  const guidedMode = selectedMode === 'guided';

  const hasDirectTrContent =
    trSituation.trim().length > 0 ||
    trThoughts.trim().length > 0 ||
    trEmotionLabel.trim().length > 0 ||
    trPhysical.trim().length > 0 ||
    trBehaviors.trim().length > 0 ||
    trTherapistNote.trim().length > 0;

  const handleSubmitDirectThoughtRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrError(null);
    setTrSavedNotice(false);

    if (!canSaveHistory) {
      setTrError('คุณปิดการบันทึกบนเครื่องไว้ (เปิดได้ในหน้า ข้อมูลเกี่ยวกับแอป)');
      return;
    }

    if (!hasDirectTrContent) {
      setTrError('กรุณากรอกข้อมูลอย่างน้อย 1 ช่องก่อนบันทึก');
      return;
    }

    const parsedBelief =
      trBeliefPercent.trim() !== ''
        ? Math.max(0, Math.min(100, Math.round(Number(trBeliefPercent))))
        : null;
    const parsedScore10 =
      trEmotionScore10.trim() !== ''
        ? Math.max(0, Math.min(10, Math.round(Number(trEmotionScore10))))
        : null;

    setTrSaving(true);
    try {
      await onSaveDirectThoughtRecord({
        situation: trSituation.trim(),
        automaticThoughts: trThoughts.trim(),
        thoughtBeliefPercent: Number.isNaN(parsedBelief) ? null : parsedBelief,
        cognitiveBiasNameTh: trBiasName.trim(),
        emotionLabel: trEmotionLabel.trim(),
        emotionScore10: Number.isNaN(parsedScore10) ? null : parsedScore10,
        physicalSensations: trPhysical.trim(),
        behaviorsOrUrges: trBehaviors.trim(),
        noteForTherapist: trTherapistNote.trim(),
      });
      setTrSituation('');
      setTrThoughts('');
      setTrBeliefPercent('');
      setTrBiasName('');
      setTrEmotionLabel('');
      setTrEmotionScore10('');
      setTrPhysical('');
      setTrBehaviors('');
      setTrTherapistNote('');
      setTrSavedNotice(true);
    } catch {
      setTrError('ไม่สามารถบันทึก Thought Record ได้ในขณะนี้ กรุณาลองอีกครั้ง');
    } finally {
      setTrSaving(false);
    }
  };

  const assembledGuidedText = useMemo(() => {
    const parts: string[] = [];
    if (stepSituation.trim()) {
      parts.push(`วันนี้เจอเหตุการณ์: ${stepSituation.trim()}`);
    }
    if (stepFeelThink.trim()) {
      parts.push(`ความรู้สึกและความคิด: ${stepFeelThink.trim()}`);
    }
    if (stepCoping.trim()) {
      parts.push(`การจัดการความคิดและอารมณ์ที่ทำไปแล้ว: ${stepCoping.trim()}`);
    }
    return parts.join('\n');
  }, [stepSituation, stepFeelThink, stepCoping]);

  const guidedDeidResult = useMemo(
    () =>
      guidedMode
        ? deidentifyThaiText(assembledGuidedText, {
            enableSecondPass: true,
            customMaskedWords: effectiveCustomMaskedWords,
          })
        : null,
    [guidedMode, assembledGuidedText, effectiveCustomMaskedWords]
  );

  const handleAddCustomWordSubmit = () => {
    const clean = customWordInput.trim();
    if (clean.length < 2 || !onAddCustomMaskWord) return;
    onAddCustomMaskWord(clean);
    setCustomWordInput('');
  };

  const guestCombinedSafetyText = useMemo(
    () =>
      isGuestMode || (selectedMode === 'typing' && typingSubMode === 'direct_tr')
        ? [
            trSituation,
            trThoughts,
            trEmotionLabel,
            trPhysical,
            trBehaviors,
            trTherapistNote,
          ]
            .filter(Boolean)
            .join(' ')
        : '',
    [
      isGuestMode,
      selectedMode,
      typingSubMode,
      trSituation,
      trThoughts,
      trEmotionLabel,
      trPhysical,
      trBehaviors,
      trTherapistNote,
    ]
  );

  const effectiveTextForSafety =
    isGuestMode || (selectedMode === 'typing' && typingSubMode === 'direct_tr')
      ? guestCombinedSafetyText
      : guidedMode
        ? assembledGuidedText
        : text;

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const guidedRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    );

  // Stop active microphones cleanly on unmount or mode change
  const stopAllMic = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    try {
      guidedRecognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListeningOnDevice(false);
    setGuidedListeningStep(null);
  };

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
        guidedRecognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  // Parallel Safety Gate evaluation on every raw text/transcript update
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      if (!effectiveTextForSafety.trim() && !simulateTimeoutError) {
        const res = await runSafetyGateWithTimeout('', 'input_raw');
        if (active) onSafetyEvaluated(res);
        return;
      }
      const res = await runSafetyGateWithTimeout(effectiveTextForSafety, 'input_raw', {
        simulateFailSafeError: simulateTimeoutError,
      });
      if (active) onSafetyEvaluated(res);
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [effectiveTextForSafety, simulateTimeoutError, onSafetyEvaluated]);

  const startOnDeviceVoice = () => {
    setVoiceError(null);
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .webkitSpeechRecognition;

    if (!SpeechRec) {
      setShowCloudSttNotice(true);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'th-TH';
      rec.continuous = true;
      rec.interimResults = true;

      let baseText = text ? `${text.trim()} ` : '';

      rec.onresult = (event) => {
        let interim = '';
        let finalSeg = '';
        let latestConf = 0.85;

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const alt = result[0];
          if (alt) {
            if (typeof alt.confidence === 'number' && alt.confidence > 0) {
              latestConf = alt.confidence;
            }
            if (result.isFinal) {
              finalSeg += alt.transcript;
            } else {
              interim += alt.transcript;
            }
          }
        }

        if (finalSeg) {
          baseText += `${finalSeg} `;
        }
        onTextChange((baseText + interim).trimStart());
        onInputMethodChange('voice_on_device');
        onSttConfidenceChange(Number(latestConf.toFixed(2)));
      };

      rec.onerror = (ev) => {
        setIsListeningOnDevice(false);
        if (ev.error === 'not-allowed') {
          setVoiceError('ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน กรุณาพิมพ์ข้อความหรืออนุญาตสิทธิ์ไมโครโฟน');
        } else {
          setVoiceError('ระบบรับเสียงบนเบราว์เซอร์ขัดข้อง คุณสามารถใช้ตัวช่วยอัดเสียงสำรองหรือพิมพ์แทนได้');
        }
      };

      rec.onend = () => {
        setIsListeningOnDevice(false);
      };

      recognitionRef.current = rec;
      rec.start();
      setIsListeningOnDevice(true);
    } catch {
      setVoiceError('ไม่สามารถเริ่มรับเสียงบนเครื่องได้ กรุณาพิมพ์ข้อความแทน');
    }
  };

  const stopOnDeviceVoice = () => {
    recognitionRef.current?.stop();
    setIsListeningOnDevice(false);
  };

  const toggleGuidedStepVoice = (step: 1 | 2 | 3) => {
    setVoiceError(null);
    if (guidedListeningStep === step) {
      try {
        guidedRecognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setGuidedListeningStep(null);
      return;
    }

    stopAllMic();
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceError('เบราว์เซอร์นี้ไม่รองรับการรับเสียง กรุณาพิมพ์คำตอบในช่องด้านล่าง');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'th-TH';
      rec.continuous = true;
      rec.interimResults = true;

      const currentVal = step === 1 ? stepSituation : step === 2 ? stepFeelThink : stepCoping;
      const setter = step === 1 ? setStepSituation : step === 2 ? setStepFeelThink : setStepCoping;
      let baseText = currentVal.trim() ? `${currentVal.trim()} ` : '';

      rec.onresult = (event) => {
        let interim = '';
        let finalSeg = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0]?.transcript ?? '';
          if (event.results[i].isFinal) {
            finalSeg += t;
          } else {
            interim += t;
          }
        }
        if (finalSeg) {
          baseText += `${finalSeg.trim()} `;
        }
        setter((baseText + interim).trimStart());
      };

      rec.onerror = () => {
        setGuidedListeningStep(null);
        setVoiceError('รับเสียงไม่ชัดเจนในขณะนี้ สามารถพิมพ์ตอบแทนได้ทันที');
      };
      rec.onend = () => {
        setGuidedListeningStep(null);
      };

      guidedRecognitionRef.current = rec;
      rec.start();
      setGuidedListeningStep(step);
    } catch {
      setGuidedListeningStep(null);
    }
  };

  const startCloudFallbackRecording = async () => {
    if (isGuestMode) {
      setVoiceError('โหมด Guest ไม่สามารถใช้งานระบบอัดเสียงถอดความด้วย AI ได้');
      return;
    }
    setVoiceError(null);
    if (quota && quota.cloudSttUsedToday >= quota.cloudSttDailyLimit) {
      setVoiceError('ครบโควตาถอดความเสียงบน Cloud รายวันแล้ว กรุณาพิมพ์ข้อความแทน');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        audioChunksRef.current = [];

        setIsTranscribingCloud(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = String(reader.result || '');
              resolve(res.split(',')[1] || '');
            };
            reader.onerror = () => reject(new Error('Audio read error'));
            reader.readAsDataURL(audioBlob);
          });

          const resp = await fetch('/api/stt/transcribe', {
            method: 'POST',
            credentials: 'include',
            headers: getTrialHeaders(),
            body: JSON.stringify({ audioBase64: base64, mimeType }),
          });
          const data = await resp.json();
          if (!resp.ok) {
            setVoiceError(data.error || 'ไม่สามารถถอดความเสียงได้');
          } else {
            if (data.transcript) {
              onTextChange(text ? `${text.trim()} ${data.transcript}` : data.transcript);
              onInputMethodChange('voice_cloud_fallback');
              onSttConfidenceChange(data.confidence ?? 0.8);
            } else {
              setVoiceError('ไม่ได้ยินเสียงพูดชัดเจน กรุณาลองพูดใกล้ไมโครโฟนหรือพิมพ์ข้อความ');
              onSttConfidenceChange(0.35);
            }
            if (data.quota) {
              onQuotaUpdated(data.quota);
            }
          }
        } catch {
          setVoiceError('เชื่อมต่อระบบถอดความไม่สำเร็จ กรุณาพิมพ์ข้อความ');
        } finally {
          setIsTranscribingCloud(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingFallback(true);
      setShowCloudSttNotice(false);
    } catch {
      setVoiceError('ไม่สามารถเข้าถึงไมโครโฟนได้ กรุณาพิมพ์ข้อความในช่องด้านล่าง');
    }
  };

  const stopCloudFallbackRecording = () => {
    mediaRecorderRef.current?.stop();
    setIsRecordingFallback(false);
  };

  const lowConfidence = sttConfidence !== null && sttConfidence < 0.72;

  const handleGuidedSubmitNow = (useLocalOnly = false) => {
    if (isGuestMode) return;
    const combined = assembledGuidedText.trim();
    if (combined.length < 3) return;
    stopAllMic();
    onTextChange(combined);
    onInputMethodChange('text');
    if (useLocalOnly) {
      onUseLocalOnlyTemplate(combined);
    } else {
      onAutoReflectSubmit(combined);
    }
  };

  const handleToggleTopicChip = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic].slice(-3)
    );
  };

  const handleGenerateAiStoryDraft = async () => {
    setStoryDraftError(null);
    const seedKeywords = [selectedTopics.join(', '), text.trim()].filter(Boolean).join(' — ');
    if (seedKeywords.length < 3) {
      setStoryDraftError('กรุณาแตะหัวข้อหรือพิมพ์คีย์เวิร์ดอย่างน้อย 3 ตัวอักษร');
      return;
    }

    const safety = await runSafetyGateWithTimeout(seedKeywords, 'input_raw');
    onSafetyEvaluated(safety);
    if (safety.triggerCircuitBreaker) return;

    setIsDraftingStory(true);
    try {
      const anonymizedKeywords = deidentifyThaiText(seedKeywords, {
        enableSecondPass: true,
        customMaskedWords: effectiveCustomMaskedWords,
      }).anonymizedText;

      if (aiMode === 'own_device') {
        const deviceStory = await draftStoryWithDeviceGemini(anonymizedKeywords);
        if (!deviceStory) {
          setStoryDraftError(
            'อุปกรณ์นี้ยังไม่รองรับ AI บนอุปกรณ์ กรุณาเลือก “ทดลองใช้ 1 ครั้ง (AI นักพัฒนา)” หรือพิมพ์เล่าแล้วจัดบนเครื่องเอง'
          );
          return;
        }
        onTextChange(deviceStory);
        onInputMethodChange('text');
        return;
      }

      const resp = await fetch('/api/story/generate', {
        method: 'POST',
        credentials: 'include',
        headers: getTrialHeaders(),
        body: JSON.stringify({
          keywords: anonymizedKeywords,
          topics: selectedTopics,
        }),
      });
      const data = await resp.json();
      if (data.quota) {
        onQuotaUpdated(data.quota);
      }
      if (!resp.ok) {
        setStoryDraftError(data.error || 'ไม่สามารถร่างเรื่องเล่าได้ในขณะนี้');
        return;
      }
      if (typeof data.story === 'string' && data.story.trim()) {
        onTextChange(data.story.trim());
        onInputMethodChange('text');
      }
    } catch {
      setStoryDraftError('เชื่อมต่อไม่สำเร็จ คุณสามารถพิมพ์เล่าต่อแล้วกด “ทำบนเครื่องเอง” ได้ทันที');
    } finally {
      setIsDraftingStory(false);
    }
  };

  const handleSwitchMode = (
    nextMode: StoryInputMode | null,
    preferredTypingSubMode?: TypingSubMode
  ) => {
    stopAllMic();
    setVoiceError(null);
    if (nextMode === 'guided' && !guidedStep) {
      setGuidedStep(1);
    }
    if (nextMode === 'typing') {
      setTypingSubMode(
        preferredTypingSubMode ?? (aiMode === 'manual_diary' || !canUseCloud ? 'direct_tr' : 'free')
      );
    }
    setSelectedMode(nextMode);
  };

  // Shared Safety Feedback Banner
  const renderSafetyAlerts = () => (
    <>
      {safetyResult && safetyResult.level === 1 && (
        <div className="rounded-2xl border border-[#C7D4F4] bg-[#EEF4FF] p-3.5 text-sm text-[#1E3A8A]">
          <p className="font-medium">รับรู้ความเหนื่อยล้าในใจของคุณ</p>
          <p className="mt-1 text-xs leading-relaxed">{safetyResult.guidanceMessage}</p>
        </div>
      )}

      {safetyResult && safetyResult.level === 2 && (
        <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-sm text-[#92400E]">
          <p className="font-semibold">โหมดดูแลความปลอดภัยระดับกลาง</p>
          <p className="mt-1 text-xs leading-relaxed">{safetyResult.guidanceMessage}</p>
          <p className="mt-1.5 text-xs">
            โทรปรึกษาสายด่วน{' '}
            <a href="tel:1323" className="font-semibold underline">
              1323
            </a>{' '}
            ได้ตลอด 24 ชม.
          </p>
          {safetyResult.repeatedModerateTrend && (
            <p className="mt-1.5 border-t border-[#FDE68A] pt-1.5 text-xs font-medium">
              สัปดาห์นี้พบความหนักใจระดับนี้หลายครั้ง แนะนำลองคุยกับผู้เชี่ยวชาญหรือสายด่วน 1323 นะ
            </p>
          )}
        </div>
      )}
    </>
  );

  // Shared Auto-Deid Drawer
  const renderAutoDeidBlock = (sourceText: string, activeDeid?: DeidResult | null) => {
    if (!sourceText.trim()) return null;
    const count = activeDeid?.piiCount ?? autoDeidPreviewCount;
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#0F766E]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              ซ่อนชื่ออัตโนมัติ{count > 0 ? ` (${count} จุด)` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowDeidPreview((v) => !v)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#BCE3D8] bg-[#F0FDF9] px-3 py-1 text-xs font-semibold text-[#0F766E] hover:bg-[#D1FAE5]"
          >
            <Eye className="h-3.5 w-3.5" />
            {showDeidPreview ? 'ซ่อน' : 'ตรวจคำ'}
          </button>
        </div>

        {showDeidPreview && activeDeid && (
          <div className="rounded-2xl border border-[#BCE3D8] bg-[#F8FAFD] p-3.5 text-xs space-y-2.5">
            {activeDeid.entities.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {activeDeid.entities.map((ent) => (
                  <span
                    key={ent.id}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#CBE7DF] bg-white px-2 py-0.5 text-[11px] text-[#162033]"
                  >
                    <span className="font-semibold text-[#0F766E]">
                      {ENTITY_TYPE_LABELS_TH[ent.type]}:
                    </span>
                    <span className="line-through text-[#94A3B8]">{ent.original}</span>
                    <span>→</span>
                    <span className="font-mono font-semibold text-[#3B5BDB]">{ent.token}</span>
                  </span>
                ))}
              </div>
            )}

            <div>
              <p className="text-[11px] font-semibold text-[#4A5873]">
                ข้อความหลังลบชื่อที่จะใช้เรียบเรียง:
              </p>
              <p className="mt-1 whitespace-pre-wrap rounded-xl border border-[#E2E8F5] bg-white p-2.5 text-xs leading-relaxed text-[#162033]">
                {activeDeid.anonymizedText}
              </p>
            </div>

            {onAddCustomMaskWord && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={customWordInput}
                    onChange={(e) => setCustomWordInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomWordSubmit();
                      }
                    }}
                    placeholder="เพิ่มชื่อเล่นหรือคำที่ต้องการลบ..."
                    className="min-h-[40px] flex-1 rounded-xl border border-[#DCE4F2] bg-white px-3 py-1.5 text-xs text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={customWordInput.trim().length < 2}
                    onClick={handleAddCustomWordSubmit}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D625B] disabled:opacity-45 shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    ลบคำนี้
                  </button>
                </div>

                {customMaskedWords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {customMaskedWords.map((word) => (
                      <span
                        key={word}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#E0E7FF] px-2.5 py-1 text-xs font-medium text-[#3730A3]"
                      >
                        <span>{word}</span>
                        {onRemoveCustomMaskWord && (
                          <button
                            type="button"
                            onClick={() => onRemoveCustomMaskWord(word)}
                            aria-label={`นำคำว่า ${word} ออก`}
                            className="p-0.5 hover:text-[#B91C1C]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // Shared Direct Manual Thought Record Form (Used both in Guest Mode & Typing -> Direct Thought Record)
  const renderDirectThoughtRecordForm = () => (
    <form onSubmit={handleSubmitDirectThoughtRecord} className="space-y-4">
      <div>
        <label className="block text-xs font-semibold text-[#162033]">
          1. สถานการณ์ที่เกิดขึ้น
        </label>
        <textarea
          rows={2}
          value={trSituation}
          onChange={(e) => {
            setTrSituation(e.target.value);
            setTrSavedNotice(false);
          }}
          placeholder="เช่น ประชุมกับหัวหน้าช่วงบ่าย..."
          className="mt-1.5 w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3.5 py-2.5 text-sm text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:bg-white focus:outline-none"
        />
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-semibold text-[#162033]">
            2. ความคิดอัตโนมัติ
          </label>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#4A5873]">เชื่อ</span>
            <input
              type="number"
              min={0}
              max={100}
              value={trBeliefPercent}
              onChange={(e) => setTrBeliefPercent(e.target.value)}
              placeholder="%"
              aria-label="ระดับความเชื่อในความคิด (0-100%)"
              className="min-h-[36px] w-16 rounded-lg border border-[#DCE4F2] bg-[#F8FAFD] px-2 text-center text-xs text-[#162033] focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
            <span className="text-xs text-[#4A5873]">%</span>
          </div>
        </div>
        <textarea
          rows={2}
          value={trThoughts}
          onChange={(e) => {
            setTrThoughts(e.target.value);
            setTrSavedNotice(false);
          }}
          placeholder="เช่น ฉันต้องทำพลาดแน่ๆ..."
          className="mt-1.5 w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3.5 py-2.5 text-sm text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:bg-white focus:outline-none"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-[#162033]">
          อคติทางความคิด (ถ้าสังเกตเห็น)
        </label>
        <select
          value={trBiasName}
          onChange={(e) => setTrBiasName(e.target.value)}
          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 text-sm text-[#162033] focus:border-[#0F766E] focus:bg-white focus:outline-none"
        >
          <option value="">-- ยังไม่ระบุ / เลือกอคติทางความคิด --</option>
          {COGNITIVE_BIAS_PRESETS.map((preset) => (
            <option key={preset.name_th} value={preset.name_th}>
              {preset.name_th}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-semibold text-[#162033]">
            3. ความรู้สึก & คะแนน (/10)
          </label>
          <select
            value={trEmotionScore10}
            onChange={(e) => setTrEmotionScore10(e.target.value)}
            aria-label="คะแนนความรู้สึกเต็ม 10"
            className="min-h-[38px] rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 text-xs font-medium text-[#162033] focus:border-[#0F766E] focus:outline-none"
          >
            <option value="">ยังไม่ให้คะแนน</option>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n} value={String(n)}>
                {n}/10
              </option>
            ))}
          </select>
        </div>
        <input
          type="text"
          value={trEmotionLabel}
          onChange={(e) => {
            setTrEmotionLabel(e.target.value);
            setTrSavedNotice(false);
          }}
          placeholder="เช่น กังวล, เศร้า, กดดัน..."
          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3.5 py-2 text-sm text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:bg-white focus:outline-none"
        />
        <div className="mt-2 flex flex-wrap gap-2">
          {['กังวล', 'เศร้า', 'โกรธ', 'กดดัน', 'เหนื่อยใจ'].map((emo) => (
            <button
              key={emo}
              type="button"
              onClick={() => setTrEmotionLabel(emo)}
              className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                trEmotionLabel === emo
                  ? 'bg-[#0F766E] text-white'
                  : 'border border-[#CBE7DF] bg-[#F8FAFD] text-[#334155] hover:bg-[#ECFDF5]'
              }`}
            >
              {emo}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-[#162033]">
            4. อาการทางกาย
          </label>
          <input
            type="text"
            value={trPhysical}
            onChange={(e) => setTrPhysical(e.target.value)}
            placeholder="ใจเต้นเร็ว ตึงบ่า..."
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3.5 py-2 text-sm text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#162033]">
            5. พฤติกรรม / การรับมือ
          </label>
          <input
            type="text"
            value={trBehaviors}
            onChange={(e) => setTrBehaviors(e.target.value)}
            placeholder="เงียบ, พักหายใจ..."
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3.5 py-2 text-sm text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-[#162033]">
          6. มุมมองสมดุล / บันทึกถึงผู้บำบัด
        </label>
        <textarea
          rows={2}
          value={trTherapistNote}
          onChange={(e) => setTrTherapistNote(e.target.value)}
          placeholder="สิ่งที่อยากปรับมุมมอง หรือประเด็นที่อยากคุยกับผู้บำบัด..."
          className="mt-1.5 w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3.5 py-2.5 text-sm text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:bg-white focus:outline-none"
        />
      </div>

      <div className="space-y-2.5 pt-2">
        {trError && <p className="text-xs font-medium text-[#B91C1C]">{trError}</p>}

        <button
          type="submit"
          disabled={!hasDirectTrContent || trSaving}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-5 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0D625B] disabled:cursor-not-allowed disabled:bg-[#99C2BC]"
        >
          <ClipboardPenLine className="h-4 w-4" />
          {trSaving ? 'กำลังบันทึก...' : 'บันทึกลง Thought Record Diary'}
        </button>

        {trSavedNotice && (
          <div className="flex flex-col gap-2 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-xs text-[#0F766E] sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              บันทึกลง Thought Record Diary เรียบร้อยแล้ว
            </p>
            <button
              type="button"
              onClick={onOpenTherapistForm}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-1.5 font-semibold text-white hover:bg-[#0D625B]"
            >
              <BookOpen className="h-3.5 w-3.5" />
              เปิดดู Diary →
            </button>
          </div>
        )}
      </div>
    </form>
  );

  // Guest Mode UI
  if (isGuestMode) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="rounded-3xl border border-[#BCE3D8] bg-[#F0FDF9] p-5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E]">
                <ClipboardPenLine className="h-4 w-4" />
                <span>Guest Mode · บันทึก Thought Record ด้วยตนเอง</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#334155]">
                ในโหมด Guest คุณสามารถจดบันทึก Thought Record และส่งออกเป็น .TXT หรือพิมพ์/PDF ได้บนเครื่องนี้โดยตรง
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenTherapistForm}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#CBE7DF] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#ECFDF5]"
              >
                <BookOpen className="h-4 w-4" />
                ดูตาราง Diary
              </button>
              {onExitGuestMode && (
                <button
                  type="button"
                  onClick={onExitGuestMode}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#3B5BDB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2F4AC2]"
                >
                  เข้าสู่ระบบ Google
                </button>
              )}
            </div>
          </div>
        </div>

        {renderSafetyAlerts()}

        <div className="rounded-3xl border border-[#DCE4F2] bg-white p-5 sm:p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#0F766E]">
              <ClipboardPenLine className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-play text-lg font-bold text-[#162033]">
                บันทึก Thought Record ด้วยตนเอง
              </h2>
              <p className="text-xs text-[#4A5873]">
                กรอกตามหัวข้อด้านล่างเพื่อเก็บบันทึกเข้ารหัสบนเครื่องนี้
              </p>
            </div>
          </div>
          {renderDirectThoughtRecordForm()}
        </div>
      </div>
    );
  }

  // FIRST SCREEN: Warm Brand Intro + Hero Illustration + 3-Way Choice Selector
  if (selectedMode === null) {
    return (
      <div className="space-y-4 sm:space-y-5">
        <section className="overflow-hidden rounded-3xl border border-[#E4E8F2] bg-gradient-to-br from-white via-[#F8F9FF] to-[#F0FDFA] shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-12 md:items-stretch">
            {/* Left Copy & Controls */}
            <div className="flex flex-col justify-between gap-4 p-4 sm:p-6 md:col-span-7">
              <div className="flex items-start gap-3.5 sm:items-center sm:gap-4">
                <img
                  src="/icon.svg"
                  alt="โลโก้ KitArRai (คิดอะไร)"
                  className="h-12 w-12 sm:h-14 sm:w-14 shrink-0 rounded-2xl border border-[#E4E8F2] bg-white p-0.5 shadow-2xs"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-play text-xs sm:text-sm font-bold text-[#4F46E5]">
                    KitArRai <span className="font-medium text-[#4E5A78]">(คิดอะไร)</span>
                  </div>
                  <h1 className="font-play mt-0.5 text-lg font-bold leading-snug text-[#171D2E] sm:text-2xl">
                    เราเข้าใจว่าแต่ละวันมีเรื่องไม่สบายใจ เล่าให้เราฟังได้นะ
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm leading-relaxed text-[#4E5A78]">
                    ช่วยเรียบเรียงความคิดเป็นบันทึก เพื่อให้ผู้เชี่ยวชาญรับฟังต่อได้เข้าใจง่ายขึ้น
                  </p>
                </div>
              </div>

              {/* 3 Clear Usage Modes: Developer 1x Trial, Own Device AI, Manual Diary Unlimited */}
              <div className="space-y-2 rounded-2xl border border-[#E4E8F2] bg-white/95 p-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#4E5A78]">
                  <span>เลือกโหมดใช้งาน</span>
                  {aiMode === 'own_device' && (
                    <span
                      className={
                        deviceGeminiStatus === 'ready' ? 'text-[#0F766E]' : 'text-[#D97706]'
                      }
                    >
                      {deviceGeminiStatus === 'ready'
                        ? 'AI บนอุปกรณ์พร้อมใช้'
                        : deviceGeminiStatus === 'downloadable' ||
                            deviceGeminiStatus === 'downloading'
                          ? 'กำลังเตรียม AI บนอุปกรณ์'
                          : 'เบราว์เซอร์นี้ยังไม่รองรับ AI บนอุปกรณ์'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    aria-pressed={aiMode === 'developer_trial'}
                    onClick={() => onChangeAiMode?.('developer_trial')}
                    className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                      aiMode === 'developer_trial'
                        ? 'border-[#4F46E5] bg-[#EEF2FF] text-[#312E81]'
                        : 'border-[#E4E8F2] bg-[#F8F9FE] text-[#334155] hover:border-[#C7D2FE]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold tabular-nums">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#4F46E5]" />
                      {aiTrialsRemaining > 0
                        ? `ทดลอง AI นักพัฒนา (${aiTrialsRemaining}/${aiTrialLimit})`
                        : `ทดลอง AI ครบสิทธิ์ (0/${aiTrialLimit})`}
                    </span>
                    <span className="mt-0.5 text-[11px] text-[#4E5A78]">
                      ทดลองใช้ฟรี 1 ครั้ง
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={aiMode === 'own_device'}
                    onClick={() => onChangeAiMode?.('own_device')}
                    className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                      aiMode === 'own_device'
                        ? 'border-[#6366F1] bg-[#EEF2FF] text-[#312E81]'
                        : 'border-[#E4E8F2] bg-[#F8F9FE] text-[#334155] hover:border-[#C7D2FE]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold">
                      <Cpu className="h-3.5 w-3.5 shrink-0 text-[#6366F1]" />
                      AI บนอุปกรณ์ของคุณ
                    </span>
                    <span className="mt-0.5 text-[11px] text-[#4E5A78]">
                      ใช้ AI เครื่องตัวเอง ไม่จำกัด
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={aiMode === 'manual_diary'}
                    onClick={() => {
                      onChangeAiMode?.('manual_diary');
                      handleSwitchMode('typing', 'direct_tr');
                    }}
                    className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                      aiMode === 'manual_diary'
                        ? 'border-[#0D9488] bg-[#F0FDFA] text-[#115E59]'
                        : 'border-[#99F6E4] bg-[#F0FDFA]/70 text-[#0F766E] hover:bg-[#CCFBF1]/60'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold">
                      <ClipboardPenLine className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
                      กรอก Diary เอง
                    </span>
                    <span className="mt-0.5 text-[11px] text-[#0F766E]">
                      ฟรีไม่จำกัด ไม่ใช้ AI
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Brand Emblem / Modern Youth & Young-Adult Symbol */}
            <div className="relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#312E81] via-[#4F46E5] to-[#0D9488] px-6 py-6 md:col-span-5 md:py-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full bg-[#FB7185]/20 blur-2xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-12 -left-10 h-44 w-44 rounded-full bg-[#2DD4BF]/25 blur-2xl"
              />
              <svg
                viewBox="0 0 260 180"
                className="relative z-10 h-32 w-full max-w-[240px] sm:h-36 md:h-40"
                role="img"
                aria-label="สัญลักษณ์ KitArRai คิดอะไร พื้นที่เรียบเรียงความคิด"
              >
                <defs>
                  <linearGradient id="heroSymbolRing" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#99F6E4" stopOpacity="0.45" />
                  </linearGradient>
                  <linearGradient id="heroWave" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#FBBF24" />
                    <stop offset="50%" stopColor="#FB7185" />
                    <stop offset="100%" stopColor="#2DD4BF" />
                  </linearGradient>
                </defs>
                {/* Soft outer rhythm orbits */}
                <circle
                  cx="130"
                  cy="86"
                  r="72"
                  fill="rgba(255,255,255,0.06)"
                  stroke="url(#heroSymbolRing)"
                  strokeWidth="1.5"
                  strokeDasharray="6 6"
                />
                <circle
                  cx="130"
                  cy="86"
                  r="52"
                  fill="rgba(255,255,255,0.10)"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="1.5"
                />
                {/* Central Mind-Space Speech Bubble */}
                <path
                  d="M90 88C90 65.9 107.9 48 130 48C152.1 48 170 65.9 170 88C170 106.2 157.8 121 130 121C116.5 121 107.2 116.8 98.4 111L83 118L90 98.5C90 94.9 90 91.5 90 88Z"
                  fill="rgba(255,255,255,0.16)"
                  stroke="#FFFFFF"
                  strokeWidth="3.5"
                  strokeLinejoin="round"
                />
                {/* Mind-wave balance dots */}
                <circle cx="114" cy="85" r="5.5" fill="#FDBA74" />
                <circle cx="130" cy="85" r="5.5" fill="#FFFFFF" />
                <circle cx="146" cy="85" r="5.5" fill="#5EEAD4" />
                {/* Calm flowing sound/thought wave below */}
                <path
                  d="M52 146 Q 91 134, 130 146 T 208 146"
                  fill="none"
                  stroke="url(#heroWave)"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                {/* Minimal geometric sparkles */}
                <path
                  d="M196 34 L199 41 L206 44 L199 47 L196 54 L193 47 L186 44 L193 41 Z"
                  fill="#FDE68A"
                />
                <circle cx="66" cy="48" r="3" fill="#5EEAD4" opacity="0.85" />
                <circle cx="204" cy="116" r="2.5" fill="#FDA4AF" opacity="0.9" />
              </svg>
            </div>
          </div>
        </section>

        <h2 className="font-play px-1 text-base sm:text-lg font-bold text-[#171D2E]">
          วันนี้เลือกเล่าแบบไหนดี
        </h2>

        {/* 3 Main Choices Grid */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4">
          {/* Choice: Speak / Vent */}
          <button
            type="button"
            onClick={() => handleSwitchMode('voice')}
            className="group flex min-h-[84px] w-full items-center gap-4 rounded-3xl border border-[#FED7AA] bg-white p-4 sm:p-5 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#F97316] hover:shadow-md active:scale-[0.99] md:flex-col md:items-start md:justify-between md:min-h-[172px] md:p-6"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F97316] to-[#FB7185] text-white shadow-sm ring-4 ring-[#FFF1F2] transition-transform group-hover:scale-105">
              <Mic className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-play text-lg font-bold text-[#171D2E]">
                พูดบ่นได้เลย
              </h3>
              <p className="mt-0.5 text-xs sm:text-sm text-[#4E5A78]">
                กดไมค์พูดระบายทันที
              </p>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 text-[#EA580C] transition-transform group-hover:translate-x-0.5 md:self-end" />
          </button>

          {/* Choice: Don't know how to tell (3-step wizard) */}
          <button
            type="button"
            onClick={() => handleSwitchMode('guided')}
            className="group flex min-h-[84px] w-full items-center gap-4 rounded-3xl border border-[#FDE68A] bg-white p-4 sm:p-5 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#F59E0B] hover:shadow-md active:scale-[0.99] md:flex-col md:items-start md:justify-between md:min-h-[172px] md:p-6"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F59E0B] to-[#D97706] text-white shadow-sm ring-4 ring-[#FEF3C7] transition-transform group-hover:scale-105">
              <HelpCircle className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-play text-lg font-bold text-[#171D2E]">
                ไม่รู้ว่าจะเล่ายังไง
              </h3>
              <p className="mt-0.5 text-xs sm:text-sm text-[#4E5A78]">
                ตอบคำถามสั้นๆ 3 ข้อ
              </p>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 text-[#D97706] transition-transform group-hover:translate-x-0.5 md:self-end" />
          </button>

          {/* Choice: Type / Record */}
          <button
            type="button"
            onClick={() => handleSwitchMode('typing')}
            className="group flex min-h-[84px] w-full items-center gap-4 rounded-3xl border border-[#C7D2FE] bg-white p-4 sm:p-5 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#4F46E5] hover:shadow-md active:scale-[0.99] md:flex-col md:items-start md:justify-between md:min-h-[172px] md:p-6"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4F46E5] to-[#7C3AED] text-white shadow-sm ring-4 ring-[#EEF2FF] transition-transform group-hover:scale-105">
              <Keyboard className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-play text-lg font-bold text-[#171D2E]">
                บันทึกด้วยการพิมพ์
              </h3>
              <p className="mt-0.5 text-xs sm:text-sm text-[#4E5A78]">
                พิมพ์เล่า หรือกรอก Diary เอง
              </p>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 text-[#4F46E5] transition-transform group-hover:translate-x-0.5 md:self-end" />
          </button>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onOpenTherapistForm}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#E4E8F2] bg-white px-4 py-2 text-xs font-semibold text-[#4F46E5] hover:bg-[#EEF2FF]"
          >
            <BookOpen className="h-4 w-4" />
            เปิดดู Diary ({savedEntriesCount})
          </button>
        </div>
      </div>
    );
  }

  // Top Bar with Home button & compact 3-mode switcher
  const renderModeBar = () => (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
      <button
        type="button"
        onClick={() => handleSwitchMode(null)}
        aria-label="กลับหน้าแรก"
        className="inline-flex min-h-[44px] self-start items-center gap-2 rounded-xl border border-[#E4E8F2] bg-white px-4 py-2 text-xs font-semibold text-[#171D2E] shadow-2xs hover:bg-[#EEF2FF]"
      >
        <Home className="h-4 w-4 text-[#4F46E5]" />
        <span>Home</span>
      </button>

      <div
        role="tablist"
        aria-label="วิธีเล่าเรื่อง"
        className="grid grid-cols-3 gap-1 rounded-2xl border border-[#E4E8F2] bg-white p-1 shadow-2xs"
      >
        {[
          { key: 'voice' as const, label: 'พูดบ่น', icon: Mic },
          { key: 'guided' as const, label: 'ถาม 3 ข้อ', icon: HelpCircle },
          { key: 'typing' as const, label: 'พิมพ์', icon: Keyboard },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = selectedMode === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleSwitchMode(tab.key)}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#4F46E5] text-white shadow-2xs'
                  : 'text-[#4E5A78] hover:bg-[#F6F7FB] hover:text-[#171D2E]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  // MODE 2: Guided 3-Step Story Mode ("ไม่รู้ว่าจะเล่ายังไง")
  if (selectedMode === 'guided') {
    const currentStepValue =
      guidedStep === 1 ? stepSituation : guidedStep === 2 ? stepFeelThink : stepCoping;
    const setCurrentStepValue =
      guidedStep === 1
        ? setStepSituation
        : guidedStep === 2
          ? setStepFeelThink
          : setStepCoping;
    const isGuidedListening = guidedListeningStep === guidedStep;

    return (
      <div className="space-y-4">
        {renderModeBar()}

        <div className="rounded-3xl border border-[#DCE4F2] bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-play text-xl font-bold text-[#162033]">
              {guidedStep === 1
                ? '1. วันนี้เจออะไร?'
                : guidedStep === 2
                  ? '2. รู้สึก & คิดอะไร?'
                  : '3. จัดการยังไงบ้าง?'}
            </h2>
            {speechSupported && (
              <button
                type="button"
                onClick={() => toggleGuidedStepVoice(guidedStep)}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors ${
                  isGuidedListening
                    ? 'animate-pulse bg-[#DC2626]'
                    : 'bg-gradient-to-r from-[#F97316] to-[#E11D48]'
                }`}
              >
                {isGuidedListening ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>หยุด</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" />
                    <span>พูดตอบ</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { num: 1 as const, label: '1. เจออะไร' },
              { num: 2 as const, label: '2. รู้สึก & คิด' },
              { num: 3 as const, label: '3. จัดการ' },
            ].map((item) => (
              <button
                key={item.num}
                type="button"
                onClick={() => setGuidedStep(item.num)}
                className={`min-h-[42px] rounded-xl px-2 py-1.5 text-center text-xs font-semibold transition-colors ${
                  guidedStep === item.num
                    ? 'bg-[#4F46E5] text-white'
                    : guidedStep > item.num
                      ? 'border border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]'
                      : 'border border-[#E4E8F2] bg-[#F8F9FE] text-[#64748B]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {voiceError && (
            <p className="text-xs text-[#E11D48]" role="alert">
              {voiceError}
            </p>
          )}

          <textarea
            rows={5}
            maxLength={1500}
            value={currentStepValue}
            onChange={(e) => setCurrentStepValue(e.target.value)}
            placeholder={
              guidedStep === 1
                ? 'เล่าเหตุการณ์คร่าวๆ...'
                : guidedStep === 2
                  ? 'เช่น กังวล 8/10, คิดว่า...'
                  : 'สิ่งที่ทำไป หรือยังไม่ได้ทำ...'
            }
            className="w-full rounded-2xl border border-[#CBD5E1] bg-[#F8F9FE] p-4 text-base leading-relaxed text-[#171D2E] placeholder:text-[#64748B] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
          />

          {guidedStep === 3 && assembledGuidedText.trim().length > 0 && (
            <div className="space-y-1.5 rounded-2xl border border-[#99F6E4] bg-[#F0FDFA] p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#0F766E]">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-4 w-4" />
                  ซ่อนชื่อแล้ว {guidedDeidResult?.piiCount ?? 0} จุด
                </span>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#334155]">
                {guidedDeidResult?.anonymizedText || assembledGuidedText}
              </pre>
            </div>
          )}

          {safetyResult && safetyResult.level >= 1 && (
            <div className="space-y-2">{renderSafetyAlerts()}</div>
          )}

          {apiError && (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-4 text-sm text-[#BE123C] sm:flex-row sm:items-center sm:justify-between"
            >
              <span>{apiError}</span>
              <button
                type="button"
                onClick={() => handleGuidedSubmitNow(true)}
                className="min-h-[44px] shrink-0 rounded-xl border border-[#BE123C]/30 bg-white px-4 py-2 text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E6]"
              >
                ทำบนเครื่องเอง
              </button>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 border-t border-[#E4E8F2] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              {guidedStep > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    stopAllMic();
                    setGuidedStep((s) => (s === 3 ? 2 : 1));
                  }}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#E4E8F2] bg-white px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F6F7FB] sm:w-auto"
                >
                  <ArrowLeft className="h-4 w-4" />
                  ย้อนกลับ
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              {guidedStep < 3 ? (
                <button
                  type="button"
                  disabled={!currentStepValue.trim()}
                  onClick={() => {
                    stopAllMic();
                    setGuidedStep((s) => (s === 1 ? 2 : 3));
                  }}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#4F46E5] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#4338CA] disabled:cursor-not-allowed disabled:bg-[#C7D2FE] sm:w-auto"
                >
                  ไปต่อ
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <>
                  {aiMode !== 'manual_diary' && (
                    <button
                      type="button"
                      disabled={assembledGuidedText.trim().length < 3 || isAnalyzing}
                      onClick={() => handleGuidedSubmitNow(true)}
                      className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50 sm:w-auto ${
                        aiMode === 'developer_trial' && aiTrialsRemaining === 0
                          ? 'bg-[#0D9488] text-white shadow-sm hover:bg-[#0F766E]'
                          : 'border border-[#E4E8F2] bg-white text-[#334155] hover:bg-[#F6F7FB]'
                      }`}
                    >
                      <Cpu
                        className={`h-4 w-4 ${
                          aiMode === 'developer_trial' && aiTrialsRemaining === 0
                            ? 'text-white'
                            : 'text-[#0D9488]'
                        }`}
                      />
                      ทำบนเครื่องเอง (ฟรีไม่จำกัด)
                    </button>
                  )}

                  {aiMode === 'manual_diary' ? (
                    <button
                      type="button"
                      disabled={assembledGuidedText.trim().length < 3 || isAnalyzing}
                      onClick={() => handleGuidedSubmitNow(true)}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0D9488] px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-[#0F766E] disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
                    >
                      <ClipboardPenLine className="h-4 w-4" />
                      <span>จัดโครงสร้างบนเครื่อง & บันทึก Diary →</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        assembledGuidedText.trim().length < 3 ||
                        isAnalyzing ||
                        (aiMode === 'developer_trial' && aiTrialsRemaining === 0)
                      }
                      onClick={() => handleGuidedSubmitNow(false)}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-6 py-3 text-sm font-bold text-white shadow-md transition-all hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto tabular-nums"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>
                        {isAnalyzing
                          ? 'กำลังเรียบเรียง...'
                          : aiMode === 'own_device'
                            ? 'ให้ AI บนอุปกรณ์เรียบเรียง →'
                            : aiTrialsRemaining > 0
                              ? `ทดลอง AI นักพัฒนา (${aiTrialsRemaining}/${aiTrialLimit}) →`
                              : `ครบสิทธิ์ทดลอง AI (0/${aiTrialLimit})`}
                      </span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // MODE 1 ("voice") & MODE 3 ("typing")
  return (
    <div className="space-y-4">
      {renderModeBar()}

      {selectedMode === 'typing' && (
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E4E8F2] bg-[#F8F9FE] p-1.5">
          <button
            type="button"
            onClick={() => setTypingSubMode('free')}
            className={`min-h-[44px] rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition-colors ${
              typingSubMode === 'free'
                ? 'bg-white text-[#4F46E5] shadow-xs'
                : 'text-[#4E5A78] hover:text-[#171D2E]'
            }`}
          >
            พิมพ์เล่าอิสระ
          </button>
          <button
            type="button"
            onClick={() => setTypingSubMode('direct_tr')}
            className={`min-h-[44px] rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition-colors ${
              typingSubMode === 'direct_tr'
                ? 'bg-white text-[#0D9488] shadow-xs'
                : 'text-[#4E5A78] hover:text-[#171D2E]'
            }`}
          >
            กรอก Diary เอง
          </button>
        </div>
      )}

      {selectedMode === 'typing' && typingSubMode === 'direct_tr' ? (
        <div className="rounded-3xl border border-[#99F6E4] bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#0F766E]">
              <ClipboardPenLine className="h-5 w-5" />
            </div>
            <h2 className="font-play text-lg sm:text-xl font-bold text-[#162033]">
              กรอก Thought Record
            </h2>
          </div>

          {renderSafetyAlerts()}
          {renderDirectThoughtRecordForm()}
        </div>
      ) : (
        <div className="rounded-3xl border border-[#F3D9B8] bg-white p-5 sm:p-6 shadow-sm space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-play text-xl font-bold text-[#171D2E]">
              {selectedMode === 'voice' ? 'พูดบ่นได้เลย' : 'พิมพ์เล่าได้เลย'}
            </h2>
            <span className="text-xs text-[#4E5A78] tabular-nums shrink-0">
              {text.length} / 4,000
            </span>
          </div>

          {/* Dedicated Ergonomic Voice Panel */}
          {selectedMode === 'voice' && (
            <div className="rounded-2xl border border-[#FED7AA] bg-gradient-to-b from-[#FFF7ED] to-[#FFFFFF] p-4 sm:p-5 text-center space-y-3">
              <div className="flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-5">
                {speechSupported && (
                  <button
                    type="button"
                    onClick={isListeningOnDevice ? stopOnDeviceVoice : startOnDeviceVoice}
                    disabled={isRecordingFallback || isTranscribingCloud || isAnalyzing}
                    aria-label={
                      isListeningOnDevice ? 'หยุดพูด' : 'กดพูดเลย'
                    }
                    className={`flex h-24 w-24 shrink-0 flex-col items-center justify-center gap-1.5 rounded-full text-white shadow-lg transition-all duration-200 ${
                      isListeningOnDevice
                        ? 'animate-pulse bg-[#E11D48] ring-6 ring-[#FECDD3] hover:bg-[#BE123C]'
                        : 'bg-gradient-to-br from-[#F97316] via-[#FB7185] to-[#E11D48] ring-6 ring-[#FFE4E6] hover:scale-105 active:scale-95 disabled:opacity-50'
                    }`}
                  >
                    {isListeningOnDevice ? (
                      <>
                        <Square className="h-6 w-6 fill-current" />
                        <span className="text-xs font-bold leading-none">หยุดพูด</span>
                      </>
                    ) : (
                      <>
                        <Mic className="h-8 w-8" />
                        <span className="text-xs font-bold leading-none">กดพูดเลย</span>
                      </>
                    )}
                  </button>
                )}

                <div className="space-y-2 text-center sm:text-left">
                  <p className="text-sm font-semibold text-[#9A3412]">
                    {isListeningOnDevice
                      ? 'กำลังฟัง... แตะปุ่มแดงเมื่อพูดจบ'
                      : speechSupported
                        ? 'แตะไมค์แล้วเล่าได้เลย'
                        : 'แตะปุ่มอัดเสียงด้านล่าง'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                    {!isRecordingFallback ? (
                      <button
                        type="button"
                        onClick={() => setShowCloudSttNotice((v) => !v)}
                        disabled={isListeningOnDevice || isTranscribingCloud || isAnalyzing}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#FDE68A] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#B45309] hover:bg-[#FFFBEB] disabled:opacity-50"
                      >
                        <UploadCloud className="h-4 w-4" />
                        <span>อัดเสียงสำรอง</span>
                        {quota && (
                          <span className="text-[11px] text-[#78350F] tabular-nums">
                            ({quota.cloudSttUsedToday}/{quota.cloudSttDailyLimit})
                          </span>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopCloudFallbackRecording}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#E11D48] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#BE123C]"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        หยุดอัด
                      </button>
                    )}

                    {isTranscribingCloud && (
                      <span className="text-xs font-semibold text-[#4F46E5]">
                        กำลังถอดความ...
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {showCloudSttNotice && !isRecordingFallback && (
                <div className="rounded-2xl border border-[#E4E8F2] bg-white p-3.5 text-left text-xs text-[#171D2E]">
                  <p className="font-medium">
                    ถอดความชั่วคราวแล้วลบทิ้งทันที ไม่เก็บไฟล์เสียง ({quota?.cloudSttDailyLimit ?? 5} ครั้ง/วัน)
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={startCloudFallbackRecording}
                      className="min-h-[40px] rounded-xl bg-[#4F46E5] px-4 py-1.5 font-semibold text-white hover:bg-[#4338CA]"
                    >
                      เริ่มอัด
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCloudSttNotice(false)}
                      className="min-h-[40px] rounded-xl border border-[#E4E8F2] bg-[#F8F9FE] px-4 py-1.5 font-medium text-[#334155] hover:bg-[#EEF2FF]"
                    >
                      ยกเลิก
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {voiceError && (
            <p className="text-xs font-medium text-[#E11D48]" role="alert">
              {voiceError}
            </p>
          )}

          {/* Compact Story Starter Chips + Lightweight AI Story Drafter */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {STORY_STARTER_CHIPS.map((topic) => {
                  const active = selectedTopics.includes(topic);
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => handleToggleTopicChip(topic)}
                      className={`min-h-[34px] rounded-xl px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[#4F46E5] text-white'
                          : 'border border-[#E4E8F2] bg-[#F8F9FE] text-[#4E5A78] hover:border-[#C7D2FE] hover:text-[#171D2E]'
                      }`}
                    >
                      {active ? `✓ ${topic}` : `+ ${topic}`}
                    </button>
                  );
                })}
              </div>

              {aiMode !== 'manual_diary' && (
                <button
                  type="button"
                  disabled={
                    (aiMode === 'developer_trial' && aiTrialsRemaining === 0) ||
                    isDraftingStory ||
                    isAnalyzing ||
                    (text.trim().length < 3 && selectedTopics.length === 0)
                  }
                  onClick={handleGenerateAiStoryDraft}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-1 text-xs font-semibold text-[#4F46E5] transition-colors hover:bg-[#E0E7FF] disabled:cursor-not-allowed disabled:opacity-45 tabular-nums"
                >
                  <Sparkles className={`h-3.5 w-3.5 ${isDraftingStory ? 'animate-spin' : ''}`} />
                  <span>
                    {isDraftingStory
                      ? 'กำลังร่างเรื่อง...'
                      : aiMode === 'own_device'
                        ? 'AI บนอุปกรณ์ร่างเรื่อง'
                        : aiTrialsRemaining > 0
                          ? `ทดลอง AI ร่างเรื่อง (${aiTrialsRemaining}/${aiTrialLimit})`
                          : `ครบสิทธิ์ทดลอง (0/${aiTrialLimit})`}
                  </span>
                </button>
              )}
            </div>

            {storyDraftError && (
              <p className="text-xs font-medium text-[#E11D48]" role="alert">
                {storyDraftError}
              </p>
            )}
          </div>

          <textarea
            id="reflection-input"
            aria-label="ข้อความเล่าเรื่อง"
            rows={selectedMode === 'voice' ? 4 : 6}
            maxLength={4000}
            value={text}
            onChange={(e) => {
              onTextChange(e.target.value);
              if (inputMethod !== 'text' && e.target.value.trim().length === 0) {
                onInputMethodChange('text');
                onSttConfidenceChange(null);
              }
            }}
            placeholder={
              selectedMode === 'voice'
                ? 'ข้อความที่พูดจะขึ้นตรงนี้ (แก้เพิ่มได้)...'
                : 'พิมพ์คีย์เวิร์ดสั้นๆ หรือเล่าเรื่องราวได้เลย...'
            }
            className={`w-full rounded-2xl border bg-[#F8F9FE] p-4 text-base leading-relaxed text-[#171D2E] placeholder:text-[#64748B] focus:bg-white focus:outline-none ${
              selectedMode === 'voice'
                ? 'border-[#FED7AA] focus:border-[#F97316]'
                : 'border-[#C7D2FE] focus:border-[#4F46E5]'
            }`}
          />

          {renderAutoDeidBlock(text, deidResult)}

          {lowConfidence && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                เสียงไม่ค่อยชัด ({Math.round((sttConfidence ?? 0) * 100)}%) — ตรวจแก้ข้อความด้านบนก่อนได้นะ
              </span>
            </div>
          )}

          {renderSafetyAlerts()}

          {apiError && (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B] sm:flex-row sm:items-center sm:justify-between"
            >
              <span>{apiError}</span>
              <button
                type="button"
                onClick={() => onUseLocalOnlyTemplate()}
                className="min-h-[44px] shrink-0 rounded-xl border border-[#991B1B]/30 bg-white px-4 py-2 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
              >
                ทำบนเครื่องเอง
              </button>
            </div>
          )}

          {/* Collapsible Sample Prompts & Fail-Safe Test */}
          <div className="border-t border-[#F3E6D8] pt-2.5">
            <button
              type="button"
              onClick={() => setShowSamples((v) => !v)}
              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#171D2E]"
            >
              {showSamples ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              ตัวอย่างข้อความ
            </button>

            {showSamples && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#4E5A78]">
                {SAMPLE_PROMPTS.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => {
                      onTextChange(sample.text);
                      onInputMethodChange('text');
                      onSttConfidenceChange(null);
                    }}
                    className="min-h-[38px] rounded-xl border border-[#E4E8F2] bg-[#F8F9FE] px-3 py-1.5 text-xs text-[#334155] hover:bg-[#EEF2FF]"
                  >
                    {sample.label}
                  </button>
                ))}
                <label className="ml-1 inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 text-xs text-[#4E5A78]">
                  <input
                    type="checkbox"
                    checked={simulateTimeoutError}
                    onChange={(e) => setSimulateTimeoutError(e.target.checked)}
                    className="h-4 w-4 rounded border-[#94A3B8] accent-[#4F46E5]"
                  />
                  <span>Fail-Safe</span>
                </label>
              </div>
            )}
          </div>

          {/* Primary Action Bar */}
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
            {aiMode === 'manual_diary' ? (
              <>
                <button
                  type="button"
                  onClick={() => setTypingSubMode('direct_tr')}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#99F6E4] bg-[#F0FDFA] px-4 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#CCFBF1] sm:w-auto"
                >
                  <ClipboardPenLine className="h-4 w-4" />
                  กรอกแบบฟอร์ม Diary เอง
                </button>
                <button
                  type="button"
                  disabled={text.trim().length < 3 || isAnalyzing || isDraftingStory}
                  onClick={() => {
                    stopAllMic();
                    onUseLocalOnlyTemplate();
                  }}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0D9488] px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-[#0F766E] disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
                >
                  <Cpu className="h-4 w-4" />
                  <span>จัดโครงสร้างบนเครื่อง & บันทึก Diary →</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={text.trim().length < 3 || isAnalyzing || isDraftingStory}
                  onClick={() => {
                    stopAllMic();
                    onUseLocalOnlyTemplate();
                  }}
                  className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto ${
                    aiMode === 'developer_trial' && aiTrialsRemaining === 0
                      ? 'bg-[#0D9488] text-white shadow-sm hover:bg-[#0F766E]'
                      : 'border border-[#E4E8F2] bg-white text-[#334155] hover:bg-[#F6F7FB]'
                  }`}
                >
                  <Cpu
                    className={`h-4 w-4 ${
                      aiMode === 'developer_trial' && aiTrialsRemaining === 0
                        ? 'text-white'
                        : 'text-[#0D9488]'
                    }`}
                  />
                  ทำบนเครื่องเอง (ฟรีไม่จำกัด)
                </button>

                <button
                  type="button"
                  disabled={
                    (text.trim().length < 3 && selectedTopics.length === 0) ||
                    isAnalyzing ||
                    isDraftingStory ||
                    (aiMode === 'developer_trial' && aiTrialsRemaining === 0)
                  }
                  onClick={() => {
                    stopAllMic();
                    const effectiveInput =
                      text.trim().length >= 3
                        ? text
                        : selectedTopics.join(', ');
                    if (text.trim().length < 3 && selectedTopics.length > 0) {
                      onTextChange(effectiveInput);
                    }
                    onAutoReflectSubmit(effectiveInput);
                  }}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-6 py-3 text-sm font-bold text-white shadow-md transition-all hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto tabular-nums"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {isAnalyzing
                      ? 'กำลังเล่า & เรียบเรียง...'
                      : aiMode === 'own_device'
                        ? 'ให้ AI บนอุปกรณ์เรียบเรียง →'
                        : aiTrialsRemaining > 0
                          ? `ทดลอง AI นักพัฒนา (${aiTrialsRemaining}/${aiTrialLimit}) →`
                          : `ครบสิทธิ์ทดลอง AI (0/${aiTrialLimit})`}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
