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
} from 'lucide-react';
import type { DeidResult, QuotaStatus, SafetyGateResult } from '../types/cbt';
import { runSafetyGateWithTimeout } from '../lib/safetyGate';
import { deidentifyThaiText, ENTITY_TYPE_LABELS_TH } from '../lib/deidentify';
import { COGNITIVE_BIAS_PRESETS } from '../lib/cognitiveBiases';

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
}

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

const ThoughtBubbleCircleButton: React.FC<{
  disabled: boolean;
  isAnalyzing: boolean;
  label: string;
  onClick: () => void;
}> = ({ disabled, isAnalyzing, label, onClick }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    aria-label={isAnalyzing ? 'กำลังปิดบังข้อมูลและเรียบเรียงความคิด' : label}
    className="group flex h-28 w-28 shrink-0 flex-col items-center justify-center gap-1 rounded-full bg-gradient-to-br from-[#4F46E5] via-[#4338CA] to-[#7C3AED] p-2 text-center text-white shadow-lg ring-6 ring-[#E0E7FF] transition-all duration-200 hover:scale-105 hover:shadow-xl active:scale-95 disabled:cursor-not-allowed disabled:from-[#94A3B8] disabled:via-[#94A3B8] disabled:to-[#94A3B8] disabled:opacity-65 disabled:ring-[#E2E8F0] disabled:hover:scale-100"
  >
    <svg
      viewBox="0 0 64 56"
      className={`h-11 w-12 ${isAnalyzing ? 'animate-pulse' : 'transition-transform group-hover:-translate-y-0.5'}`}
      aria-hidden="true"
    >
      {/* Thought bubble cloud */}
      <path
        d="M17 34 C10.5 34 6 29.8 6 24.2 C6 19.3 9.7 15.3 14.7 14.5 C16.6 8.8 22.3 5 29 5 C36.2 5 42.1 9.4 43.7 15.6 C49.7 16 54.5 20.5 54.5 26.2 C54.5 31.8 49.8 36 43.8 36 L17 36 Z"
        fill="#FFFFFF"
        fillOpacity="0.96"
      />
      {/* Organized clear-mind wave / insight lines inside the thought bubble */}
      <path
        d="M18 20 H34 M18 25.5 H41 M18 31 H29"
        stroke="#4338CA"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="40" cy="20" r="2.2" fill="#7C3AED" />
      {/* Trailing thinking dots */}
      <circle cx="20" cy="43" r="3.4" fill="#FFFFFF" fillOpacity="0.95" />
      <circle cx="13" cy="50" r="2.1" fill="#E0E7FF" />
    </svg>
    <span className="text-[11px] font-bold leading-tight tracking-tight">
      {isAnalyzing ? (
        <>
          กำลัง
          <br />
          เรียบเรียง...
        </>
      ) : (
        <>
          เรียบเรียง
          <br />
          ความคิดทันที
        </>
      )}
    </span>
  </button>
);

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
}) => {
  const [isListeningOnDevice, setIsListeningOnDevice] = useState(false);
  const [isRecordingFallback, setIsRecordingFallback] = useState(false);
  const [isTranscribingCloud, setIsTranscribingCloud] = useState(false);
  const [showCloudSttNotice, setShowCloudSttNotice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [simulateTimeoutError, setSimulateTimeoutError] = useState(false);
  const [showDeidPreview, setShowDeidPreview] = useState(false);
  const [customWordInput, setCustomWordInput] = useState('');

  // 3-step guided story mode ("หากไม่รู้ว่าจะเริ่มเล่ายังไงให้กดปุ่มนี้")
  const [guidedMode, setGuidedMode] = useState(false);
  const [guidedStep, setGuidedStep] = useState<1 | 2 | 3>(1);
  const [stepSituation, setStepSituation] = useState('');
  const [stepFeelThink, setStepFeelThink] = useState('');
  const [stepCoping, setStepCoping] = useState('');

  // Direct Thought Record card state (right sidebar below Guided Story Helper)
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
      isGuestMode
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
      trSituation,
      trThoughts,
      trEmotionLabel,
      trPhysical,
      trBehaviors,
      trTherapistNote,
    ]
  );

  const effectiveTextForSafety = isGuestMode
    ? guestCombinedSafetyText
    : guidedMode
      ? assembledGuidedText
      : text;

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    );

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
          setVoiceError('ระบบรับเสียงบนเบราว์เซอร์ขัดข้อง คุณสามารถพิมพ์ข้อความหรือใช้ตัวช่วยถอดความบน Cloud แบบชั่วคราวได้');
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
            headers: { 'Content-Type': 'application/json' },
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
    if (combined.length < 5) return;
    onTextChange(combined);
    onInputMethodChange('text');
    if (useLocalOnly) {
      onUseLocalOnlyTemplate(combined);
    } else {
      onAutoReflectSubmit(combined);
    }
  };

  if (isGuestMode) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="rounded-3xl border border-[#BCE3D8] bg-[#F0FDF9] p-5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] border border-[#CBE7DF]">
                <ClipboardPenLine className="h-3.5 w-3.5" />
                <span>Guest Mode · บันทึก Thought Record ด้วยตนเอง</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#334155]">
                ในโหมด Guest คุณสามารถจดบันทึก Thought Record และส่งออกเป็น .TXT หรือพิมพ์/PDF ได้บนเครื่องนี้โดยตรง (ระบบที่เชื่อม AI ทั้งหมดถูกปิดใช้งาน)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenTherapistForm}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#CBE7DF] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#ECFDF5]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                ดูตาราง Diary
              </button>
              {onExitGuestMode && (
                <button
                  type="button"
                  onClick={onExitGuestMode}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#3B5BDB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2F4AC2]"
                >
                  เข้าสู่ระบบ Google
                </button>
              )}
            </div>
          </div>
        </div>

        {safetyResult && safetyResult.level === 1 && (
          <div className="rounded-2xl border border-[#C7D4F4] bg-[#EEF4FF] p-4 text-sm text-[#1E3A8A]">
            <p className="font-medium">รับรู้ความเหนื่อยล้าในใจของคุณ</p>
            <p className="mt-1 text-xs leading-relaxed">{safetyResult.guidanceMessage}</p>
          </div>
        )}

        {safetyResult && safetyResult.level === 2 && (
          <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-sm text-[#92400E]">
            <p className="font-semibold">โหมดดูแลความปลอดภัยระดับกลาง</p>
            <p className="mt-1 text-xs leading-relaxed">{safetyResult.guidanceMessage}</p>
            <p className="mt-1.5 text-xs">
              โทรปรึกษาสายด่วน{' '}
              <a href="tel:1323" className="font-semibold underline">
                1323
              </a>{' '}
              ได้ตลอด 24 ชม.
            </p>
          </div>
        )}

        <div className="rounded-3xl border border-[#DCE4F2] bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2.5">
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

          <form onSubmit={handleSubmitDirectThoughtRecord} className="mt-5 space-y-4">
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
                className="mt-1 w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-2 text-sm text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#162033]">
                  2. ความคิดอัตโนมัติ
                </label>
                <div className="flex items-center gap-1">
                  <span className="text-xs text-[#4A5873]">เชื่อ</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={trBeliefPercent}
                    onChange={(e) => setTrBeliefPercent(e.target.value)}
                    placeholder="%"
                    aria-label="ระดับความเชื่อในความคิด (0-100%)"
                    className="w-14 rounded-lg border border-[#DCE4F2] bg-[#F8FAFD] px-1.5 py-0.5 text-center text-xs text-[#162033] focus:border-[#0F766E] focus:bg-white focus:outline-none"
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
                className="mt-1 w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-2 text-sm text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#162033]">
                อคติทางความคิด (ถ้าสังเกตเห็น)
              </label>
              <select
                value={trBiasName}
                onChange={(e) => setTrBiasName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-2 text-xs text-[#162033] focus:border-[#0F766E] focus:bg-white focus:outline-none"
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
                  className="rounded-lg border border-[#DCE4F2] bg-[#F8FAFD] px-2.5 py-1 text-xs font-medium text-[#162033] focus:border-[#0F766E] focus:outline-none"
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
                className="mt-1 w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-2 text-sm text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {['กังวล', 'เศร้า', 'โกรธ', 'กดดัน', 'เหนื่อยใจ'].map((emo) => (
                  <button
                    key={emo}
                    type="button"
                    onClick={() => setTrEmotionLabel(emo)}
                    className={`rounded-lg px-2.5 py-1 text-xs transition-colors ${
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
                  className="mt-1 w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-2 text-sm text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:bg-white focus:outline-none"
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
                  className="mt-1 w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-2 text-sm text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:bg-white focus:outline-none"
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
                className="mt-1 w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-2 text-sm text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-2 pt-2">
              {trError && <p className="text-xs font-medium text-[#B91C1C]">{trError}</p>}

              <button
                type="submit"
                disabled={!hasDirectTrContent || trSaving}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0D625B] disabled:cursor-not-allowed disabled:bg-[#99C2BC]"
              >
                <ClipboardPenLine className="h-4 w-4" />
                {trSaving ? 'กำลังบันทึก...' : 'บันทึก Thought Record ลงเครื่อง'}
              </button>

              {trSavedNotice && (
                <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#0F766E]">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    บันทึก Thought Record ลงเครื่องเรียบร้อยแล้ว
                  </p>
                  <button
                    type="button"
                    onClick={onOpenTherapistForm}
                    className="mt-1.5 inline-flex items-center gap-1 font-semibold text-[#0D625B] underline underline-offset-4 hover:opacity-80"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    เปิดดูตาราง Thought Record Diary →
                  </button>
                </div>
              )}
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (guidedMode) {
    const currentStepValue =
      guidedStep === 1 ? stepSituation : guidedStep === 2 ? stepFeelThink : stepCoping;
    const setCurrentStepValue =
      guidedStep === 1
        ? setStepSituation
        : guidedStep === 2
          ? setStepFeelThink
          : setStepCoping;

    return (
      <div className="space-y-5">
        <div className="rounded-3xl border border-[#DCE4F2] bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#3B5BDB]">
                <HelpCircle className="h-4 w-4" />
                <span>ผู้ช่วยเล่าเรื่องทีละคำถาม · ขั้นตอนที่ {guidedStep} / 3</span>
              </div>
              <h2 className="font-play mt-1.5 text-xl sm:text-2xl font-bold text-[#162033]">
                {guidedStep === 1
                  ? '1. วันนี้เจออะไรมาบ้าง?'
                  : guidedStep === 2
                    ? '2. ตอนนั้นรู้สึกอะไร และคิดอะไรขึ้นมาบ้าง?'
                    : '3. แล้วจัดการความคิดและอารมณ์นั้นไปแล้วยังไงบ้าง?'}
              </h2>
              <p className="mt-1 text-xs text-[#4A5873]">
                {guidedStep === 1
                  ? 'เล่าคร่าวๆ ระบบซ่อนชื่อให้อัตโนมัติ'
                  : guidedStep === 2
                    ? 'บอกอารมณ์ (/10) และความคิดที่ผุดขึ้น (%)'
                    : 'บอกสิ่งที่ทำหรือรับมือไป (หรือพิมพ์ว่ายังไม่ได้ทำ)'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                if (assembledGuidedText.trim()) {
                  onTextChange(assembledGuidedText);
                }
                setGuidedMode(false);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#EEF4FF]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              กลับไปหน้าพิมพ์อิสระ
            </button>
          </div>

          {/* Step progress indicator */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              { num: 1 as const, label: '1. วันนี้เจออะไร' },
              { num: 2 as const, label: '2. รู้สึก & คิดอะไร' },
              { num: 3 as const, label: '3. จัดการไปยังไงบ้าง' },
            ].map((item) => (
              <button
                key={item.num}
                type="button"
                onClick={() => setGuidedStep(item.num)}
                className={`rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                  guidedStep === item.num
                    ? 'bg-[#3B5BDB] text-white'
                    : guidedStep > item.num
                      ? 'bg-[#ECFDF5] text-[#0F766E] border border-[#A7F3D0]'
                      : 'bg-[#F8FAFD] text-[#64748B] border border-[#E2E8F5]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <textarea
            rows={5}
            maxLength={1500}
            value={currentStepValue}
            onChange={(e) => setCurrentStepValue(e.target.value)}
            placeholder={
              guidedStep === 1
                ? 'เช่น วันนี้ตอนบ่ายหัวหน้าทักเรื่องงานที่ยังไม่เสร็จ...'
                : guidedStep === 2
                  ? 'เช่น รู้สึกกังวล 8/10 และคิดว่าเดี๋ยวต้องโดนตำหนิแน่ๆ (เชื่อ 80%) มีใจเต้นแรงด้วย...'
                  : 'เช่น ลองนั่งพักเงียบๆ 5 นาที แล้วค่อยๆ ทักไปขอเลื่อนส่งเป็นพรุ่งนี้...'
            }
            className="mt-4 w-full rounded-2xl border border-[#CBD5E1] bg-[#F8FAFD] p-4 text-[15px] leading-relaxed text-[#162033] placeholder:text-[#64748B] focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
          />

          {guidedStep === 3 && assembledGuidedText.trim().length > 0 && (
            <div className="mt-4 space-y-2 rounded-2xl border border-[#E2E8F5] bg-[#F8FAFD] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#162033]">
                  ข้อความหลังลบชื่อก่อนนำไปสรุป:
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F766E]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  ซ่อนอัตโนมัติ {guidedDeidResult?.piiCount ?? 0} จุด
                </span>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#334155]">
                {guidedDeidResult?.anonymizedText || assembledGuidedText}
              </pre>
            </div>
          )}

          {safetyResult && safetyResult.level === 2 && (
            <div className="mt-4 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#92400E]">
              <p className="font-semibold">โหมดดูแลความปลอดภัยระดับกลาง (Safety Gate ระดับ 2)</p>
              <p className="mt-1 leading-relaxed">{safetyResult.guidanceMessage}</p>
            </div>
          )}

          {apiError && (
            <div
              role="alert"
              className="mt-4 flex flex-col gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B] sm:flex-row sm:items-center sm:justify-between"
            >
              <span>{apiError}</span>
              <button
                type="button"
                onClick={() => handleGuidedSubmitNow(true)}
                className="shrink-0 rounded-lg border border-[#991B1B]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
              >
                จัดโครงสร้างบนเครื่องเองทันที
              </button>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8EDF7] pt-5">
            <div>
              {guidedStep > 1 && (
                <button
                  type="button"
                  onClick={() => setGuidedStep((s) => (s === 3 ? 2 : 1))}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-white px-4 py-2 text-xs sm:text-sm font-medium text-[#334155] hover:bg-[#F4F7FB]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  ย้อนกลับ
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {guidedStep < 3 ? (
                <button
                  type="button"
                  disabled={!currentStepValue.trim()}
                  onClick={() => setGuidedStep((s) => (s === 1 ? 2 : 3))}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl bg-[#3B5BDB] px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#2F4AC2] disabled:cursor-not-allowed disabled:bg-[#B4C0DB]"
                >
                  ไปต่อ
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={assembledGuidedText.trim().length < 5 || isAnalyzing}
                    onClick={() => handleGuidedSubmitNow(true)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-white px-4 py-2 text-xs font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-50"
                  >
                    <Cpu className="h-4 w-4 text-[#0F766E]" />
                    จัดโครงสร้างบนเครื่องเอง
                  </button>
                  <ThoughtBubbleCircleButton
                    disabled={assembledGuidedText.trim().length < 5 || isAnalyzing}
                    isAnalyzing={isAnalyzing}
                    label="เรียบเรียงความคิดทันที"
                    onClick={() => handleGuidedSubmitNow(false)}
                  />
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const showWarmVisual = !(safetyResult && safetyResult.level >= 2);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:items-stretch">
      {/* Left 2/3: Warm Venting-Ready Visual + Voice/Text Input Card */}
      <div className="lg:col-span-2 flex flex-col justify-between rounded-3xl border border-[#F3D9B8] bg-white p-6 sm:p-7 shadow-sm">
        <div>
        {/* Warm, Inviting Illustration: Ready to Listen to Talking, Venting & Deep Thoughts */}
        {showWarmVisual && (
          <div className="mb-6 overflow-hidden rounded-2xl border border-[#FCD9B6] bg-gradient-to-br from-[#FFF4E6] via-[#FFE8D1] to-[#EEF4FF] p-4 sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-md space-y-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-[#B45309] shadow-2xs">
                  <Sparkles className="h-3.5 w-3.5 text-[#C2410C]" />
                  <span>พร้อมรับฟังอย่างปลอดภัย</span>
                </div>
                <h2 className="font-play text-xl sm:text-2xl font-bold leading-snug text-[#1E1B18]">
                  ตอนนี้คุณกำลังคิดอะไร เครียดอะไร บ่นกับเราได้นะ
                </h2>
                <p className="text-xs sm:text-sm text-[#573B26]">
                  พูดหรือพิมพ์ระบายได้เลย ไม่ต้องเรียบเรียงให้สวย
                </p>
              </div>

              {/* Expressive SVG: Thought clouds & soundwaves flowing gently into a warm listening halo */}
              <div className="shrink-0 self-center sm:self-auto">
                <svg
                  viewBox="0 0 240 148"
                  className="h-32 w-52 sm:h-36 sm:w-56"
                  role="img"
                  aria-label="ภาพประกอบแสดงพื้นที่อบอุ่นที่พร้อมรับฟังการพูด บ่น และความคิดของคุณ"
                >
                  <defs>
                    <radialGradient id="warmListenerGlow" cx="72%" cy="48%" r="48%">
                      <stop offset="0%" stopColor="#FDBA74" stopOpacity="0.65" />
                      <stop offset="55%" stopColor="#FED7AA" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#FFF4E6" stopOpacity="0" />
                    </radialGradient>
                    <linearGradient id="warmCardSun" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#FB923C" />
                      <stop offset="100%" stopColor="#EA580C" />
                    </linearGradient>
                    <linearGradient id="thoughtMist" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#E0E7FF" stopOpacity="0.9" />
                    </linearGradient>
                  </defs>

                  {/* Soft warm backdrop */}
                  <rect x="4" y="4" width="232" height="140" rx="20" fill="#FFF9F2" stroke="#FCD9B6" strokeWidth="1.5" />
                  <circle cx="168" cy="74" r="62" fill="url(#warmListenerGlow)" />

                  {/* Tangled thought cloud on the left gently releasing */}
                  <path
                    d="M36 62 C30 62 25 57 25 51 C25 45 30 40 36 40 C38 33 45 28 53 28 C62 28 69 34 71 42 C77 42 82 47 82 53 C82 59 77 64 71 64 L36 64 Z"
                    fill="url(#thoughtMist)"
                    stroke="#93A8D8"
                    strokeWidth="1.5"
                  />
                  {/* Swirling overthinking line inside thought cloud */}
                  <path
                    d="M38 50 C41 43 49 43 48 50 C47 56 56 56 58 48 C59 42 67 43 68 50"
                    fill="none"
                    stroke="#4338CA"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />

                  {/* Thought dots leading from person silhouette */}
                  <circle cx="42" cy="76" r="3.5" fill="#C7D4F4" />
                  <circle cx="46" cy="86" r="2.3" fill="#C7D4F4" />

                  {/* Calm person speaking / venting profile */}
                  <path
                    d="M28 134 C28 112 40 100 56 100 C72 100 84 112 84 134 Z"
                    fill="#3B5BDB"
                    opacity="0.9"
                  />
                  <circle cx="56" cy="84" r="14" fill="#FDBA74" stroke="#C2410C" strokeWidth="1.4" />
                  <path
                    d="M44 82 C45 73 53 69 61 71 C67 72 70 77 69 83 C64 78 52 78 44 82 Z"
                    fill="#451A03"
                  />

                  {/* Expressive warm speech bubbles & voice waves flowing freely */}
                  <path
                    d="M84 82 C96 76 105 78 114 82"
                    fill="none"
                    stroke="#EA580C"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M86 92 C98 90 108 92 117 97"
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeDasharray="3 4"
                  />

                  {/* Warm floating voice/venting bubble */}
                  <rect x="96" y="42" width="54" height="28" rx="12" fill="#FFFBEB" stroke="#F59E0B" strokeWidth="1.6" />
                  <path d="M104 70 L98 78 L113 70 Z" fill="#FFFBEB" stroke="#F59E0B" strokeWidth="1.4" />
                  <line x1="108" y1="53" x2="108" y2="59" stroke="#D97706" strokeWidth="2.4" strokeLinecap="round" />
                  <line x1="115" y1="49" x2="115" y2="63" stroke="#EA580C" strokeWidth="2.4" strokeLinecap="round" />
                  <line x1="122" y1="51" x2="122" y2="61" stroke="#D97706" strokeWidth="2.4" strokeLinecap="round" />
                  <line x1="129" y1="48" x2="129" y2="64" stroke="#EA580C" strokeWidth="2.4" strokeLinecap="round" />
                  <line x1="136" y1="53" x2="136" y2="59" stroke="#D97706" strokeWidth="2.4" strokeLinecap="round" />

                  {/* Receptive listening arc & warm heart-core */}
                  <path
                    d="M150 52 C142 64 142 84 150 96"
                    fill="none"
                    stroke="#FB923C"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M159 44 C149 60 149 88 159 104"
                    fill="none"
                    stroke="#FDBA74"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <circle cx="186" cy="74" r="24" fill="url(#warmCardSun)" opacity="0.94" />
                  {/* Warm open-ear / caring resonance motif inside core */}
                  <path
                    d="M186 84 C186 84 175 77 175 70 C175 66 178 63 182 63 C184 63 185.5 64.5 186 66 C186.5 64.5 188 63 190 63 C194 63 197 66 197 70 C197 77 186 84 186 84 Z"
                    fill="#FFFFFF"
                  />
                  <circle cx="206" cy="44" r="3" fill="#F59E0B" opacity="0.7" />
                  <circle cx="215" cy="98" r="2.5" fill="#EA580C" opacity="0.6" />
                </svg>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            {!showWarmVisual && (
              <>
                <div className="flex items-center gap-2 text-xs font-medium text-[#3B5BDB]">
                  <Sparkles className="h-4 w-4 text-[#D97706]" />
                  <span>KitArRai · พื้นที่คิดและเรียบเรียงใจอย่างปลอดภัย</span>
                </div>
                <h2 className="font-play mt-1.5 text-2xl font-bold text-[#162033]">
                  ตอนนี้คุณกำลังคิดอะไร เครียดอะไร บ่นกับเราได้นะ
                </h2>
              </>
            )}
            <p className="text-xs text-[#4A5873]">
              ซ่อนชื่อจริงอัตโนมัติ · ไม่เก็บไฟล์เสียง
            </p>
          </div>
          <div className="text-xs text-[#52607A] tabular-nums shrink-0">
            {text.length} / 4,000
          </div>
        </div>

        {/* Voice Controls: Circular Inviting Mic Buttons */}
        <div className="mt-5 flex flex-wrap items-center gap-4">
          {speechSupported && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={isListeningOnDevice ? stopOnDeviceVoice : startOnDeviceVoice}
                disabled={isRecordingFallback || isTranscribingCloud || isAnalyzing}
                aria-label={
                  isListeningOnDevice
                    ? 'หยุดพูด (กำลังรับเสียงภาษาไทย)'
                    : 'กดเพื่อพูดระบายด้วยเสียงบนอุปกรณ์'
                }
                className={`flex h-20 w-20 shrink-0 flex-col items-center justify-center gap-1 rounded-full text-white shadow-md transition-all duration-200 ${
                  isListeningOnDevice
                    ? 'animate-pulse bg-[#DC2626] ring-4 ring-[#FECACA] hover:bg-[#B91C1C]'
                    : 'bg-gradient-to-br from-[#F97316] via-[#EA580C] to-[#E11D48] ring-4 ring-[#FFEDD5] hover:scale-105 hover:shadow-lg active:scale-95 disabled:opacity-50'
                }`}
              >
                {isListeningOnDevice ? (
                  <>
                    <Square className="h-5 w-5 fill-current" />
                    <span className="text-[11px] font-bold leading-none">หยุดพูด</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-6 w-6" />
                    <span className="text-[11px] font-bold leading-none">กดพูดเลย</span>
                  </>
                )}
              </button>
              <div className="text-xs leading-snug">
                <p className="font-semibold text-[#9A3412]">
                  {isListeningOnDevice ? 'กำลังฟัง...' : 'พูดด้วยเสียง'}
                </p>
                <p className="text-[11px] text-[#785C45]">
                  {isListeningOnDevice ? 'แตะเพื่อหยุด' : 'กดแล้วเล่าได้เลย'}
                </p>
              </div>
            </div>
          )}

          {!isRecordingFallback ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowCloudSttNotice((v) => !v)}
                disabled={isListeningOnDevice || isTranscribingCloud || isAnalyzing}
                aria-label="ตัวเลือกสำรอง อัดเสียงสั้นๆ ถอดความแบบไม่เก็บไฟล์"
                className="flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-full bg-gradient-to-br from-[#F59E0B] to-[#EA580C] text-white shadow-sm ring-4 ring-[#FEF3C7] transition-all duration-200 hover:scale-105 active:scale-95 disabled:opacity-50"
              >
                <UploadCloud className="h-4 w-4" />
                <span className="text-[10px] font-bold leading-none">อัดเสียง</span>
              </button>
              <div className="text-xs leading-snug">
                <p className="font-medium text-[#334155]">อัดเสียง (สำรอง)</p>
                {quota && (
                  <p className="text-[11px] text-[#64748B] tabular-nums">
                    {quota.cloudSttUsedToday}/{quota.cloudSttDailyLimit} ครั้ง
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={stopCloudFallbackRecording}
                aria-label="หยุดอัดเสียงและถอดความทันที"
                className="flex h-16 w-16 shrink-0 animate-pulse flex-col items-center justify-center gap-0.5 rounded-full bg-[#DC2626] text-white shadow-md ring-4 ring-[#FECACA] hover:bg-[#B91C1C]"
              >
                <Square className="h-4 w-4 fill-current" />
                <span className="text-[10px] font-bold leading-none">หยุดอัด</span>
              </button>
              <span className="text-xs font-semibold text-[#B91C1C]">
                กำลังอัดเสียง... แตะเพื่อถอดความ
              </span>
            </div>
          )}

          {isTranscribingCloud && (
            <span className="text-sm font-medium text-[#3B5BDB]">
              กำลังถอดความเสียง...
            </span>
          )}
        </div>

        {/* Pre-flight Zero-Retention Notice for Cloud STT Fallback */}
        {showCloudSttNotice && !isRecordingFallback && (
          <div className="mt-3 rounded-2xl border border-[#DCE4F2] bg-[#F8FAFD] p-3.5 text-sm text-[#162033]">
            <p className="text-xs font-medium">
              ถอดความชั่วคราวแล้วลบทิ้งทันที ไม่เก็บไฟล์เสียง ({quota?.cloudSttDailyLimit ?? 5} ครั้ง/วัน)
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={startCloudFallbackRecording}
                className="min-h-[38px] rounded-xl bg-[#3B5BDB] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2F4AC2]"
              >
                เริ่มอัดเสียง
              </button>
              <button
                type="button"
                onClick={() => setShowCloudSttNotice(false)}
                className="min-h-[38px] rounded-xl border border-[#DCE4F2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F4F7FB]"
              >
                ยกเลิก
              </button>
            </div>
          </div>
        )}

        {voiceError && (
          <p className="mt-3 text-sm text-[#B91C1C]" role="alert">
            {voiceError}
          </p>
        )}

        {/* Dual Text Area with warm inviting focus glow */}
        <label htmlFor="reflection-input" className="sr-only">
          ช่องพิมพ์ข้อความสะท้อนความคิด
        </label>
        <textarea
          id="reflection-input"
          rows={6}
          maxLength={4000}
          value={text}
          onChange={(e) => {
            onTextChange(e.target.value);
            if (inputMethod !== 'text' && e.target.value.trim().length === 0) {
              onInputMethodChange('text');
              onSttConfidenceChange(null);
            }
          }}
          placeholder="เล่าเหตุการณ์ ความคิด ความรู้สึก หรืออาการทางกายออกมาได้เลย..."
          className="mt-4 w-full rounded-2xl border border-[#E6C7A8] bg-[#FFFBF6] p-4 text-[15px] leading-relaxed text-[#162033] placeholder:text-[#785C45] focus:border-[#D97706] focus:bg-white focus:outline-none"
        />

        {/* Quiet live auto-deid reassurance & optional inspect/add custom mask drawer */}
        {text.trim().length > 0 && (
          <div className="mt-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#0F766E]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  ซ่อนชื่อและข้อมูลส่วนตัวก่อนสรุปอัตโนมัติ
                  {autoDeidPreviewCount > 0 ? ` (${autoDeidPreviewCount} จุด)` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowDeidPreview((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#BCE3D8] bg-[#F0FDF9] px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-[#D1FAE5]"
              >
                <Eye className="h-3 w-3" />
                {showDeidPreview ? 'ซ่อนตัวอย่าง' : 'ตรวจสอบ / ลบคำเพิ่ม'}
              </button>
            </div>

            {showDeidPreview && deidResult && (
              <div className="rounded-2xl border border-[#BCE3D8] bg-[#F8FAFD] p-3.5 text-xs space-y-2.5">
                {deidResult.entities.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {deidResult.entities.map((ent) => (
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
                    ข้อความหลังลบชื่อที่จะใช้สรุป:
                  </p>
                  <p className="mt-1 whitespace-pre-wrap rounded-xl border border-[#E2E8F5] bg-white p-2.5 text-xs leading-relaxed text-[#162033]">
                    {deidResult.anonymizedText}
                  </p>
                </div>

                {onAddCustomMaskWord && (
                  <div className="space-y-1.5">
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
                        placeholder="เพิ่มชื่อเล่นหรือคำที่ต้องการลบก่อนสรุป..."
                        className="min-h-[34px] flex-1 rounded-xl border border-[#DCE4F2] bg-white px-2.5 py-1 text-xs text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={customWordInput.trim().length < 2}
                        onClick={handleAddCustomWordSubmit}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#0F766E] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0D625B] disabled:opacity-45"
                      >
                        <Plus className="h-3 w-3" />
                        ลบคำนี้
                      </button>
                    </div>

                    {customMaskedWords.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {customMaskedWords.map((word) => (
                          <span
                            key={word}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#E0E7FF] px-2 py-0.5 text-[11px] font-medium text-[#3730A3]"
                          >
                            <span>{word}</span>
                            {onRemoveCustomMaskWord && (
                              <button
                                type="button"
                                onClick={() => onRemoveCustomMaskWord(word)}
                                aria-label={`นำคำว่า ${word} ออก`}
                                className="hover:text-[#B91C1C]"
                              >
                                <X className="h-3 w-3" />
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
        )}

        {/* Low STT Confidence Review Prompt */}
        {lowConfidence && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-sm text-[#92400E]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <span className="font-medium">
                ความชัดของการถอดเสียงค่อนข้างต่ำ (ความมั่นใจ {Math.round((sttConfidence ?? 0) * 100)}%)
              </span>{' '}
              — กรุณาตรวจทานข้อความด้านบนก่อนกดวิเคราะห์
            </div>
          </div>
        )}

        {/* Parallel Safety Gate Feedback (Level 1 / Level 2 / Fail-Safe) */}
        {safetyResult && safetyResult.level === 1 && (
          <div className="mt-4 rounded-xl border border-[#C7D4F4] bg-[#EEF4FF] p-4 text-sm text-[#1E3A8A]">
            <p className="font-medium">รับรู้ความเหนื่อยล้าในใจของคุณ</p>
            <p className="mt-1 text-xs leading-relaxed">{safetyResult.guidanceMessage}</p>
          </div>
        )}

        {safetyResult && safetyResult.level === 2 && (
          <div className="mt-4 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-sm text-[#92400E]">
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

        {apiError && (
          <div
            role="alert"
            className="mt-4 flex flex-col gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B] sm:flex-row sm:items-center sm:justify-between"
          >
            <span>{apiError}</span>
            <button
              type="button"
              onClick={() => onUseLocalOnlyTemplate()}
              className="shrink-0 rounded-lg border border-[#991B1B]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
            >
              จัดโครงสร้างบนเครื่องเองทันที
            </button>
          </div>
        )}

        {/* Helper row + Direct One-Click Submit (Auto De-id, Zero Verify Prompt) */}
        <div className="mt-5 flex flex-col gap-4 border-t border-[#F3E6D8] pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A5873]">
            <span>ลองเติมตัวอย่าง:</span>
            {SAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  onTextChange(sample.text);
                  onInputMethodChange('text');
                  onSttConfidenceChange(null);
                }}
                className="rounded-lg border border-[#DCE4F2] bg-[#F8FAFD] px-2.5 py-1.5 text-xs text-[#334155] hover:bg-[#EEF4FF]"
              >
                {sample.label}
              </button>
            ))}
            <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#52607A]">
              <input
                type="checkbox"
                checked={simulateTimeoutError}
                onChange={(e) => setSimulateTimeoutError(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#94A3B8]"
              />
              <span>จำลอง Fail-Safe</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={text.trim().length < 5 || isAnalyzing}
              onClick={() => onUseLocalOnlyTemplate()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-white px-4 py-2.5 text-xs font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Cpu className="h-4 w-4 text-[#0F766E]" />
              จัดโครงสร้างบนเครื่องเอง
            </button>

            <ThoughtBubbleCircleButton
              disabled={text.trim().length < 5 || isAnalyzing}
              isAnalyzing={isAnalyzing}
              label={canUseCloud ? 'เรียบเรียงความคิดทันที' : 'เรียบเรียงความคิดบนเครื่องทันที'}
              onClick={() => onAutoReflectSubmit()}
            />
          </div>
        </div>
        </div>
      </div>

      {/* Right 1/3: Compact Guided Helper + Direct Thought Record Box aligned with left card */}
      <aside className="lg:col-span-1 flex flex-col gap-4">
        <div className="rounded-3xl border border-[#F3D0AC] bg-gradient-to-br from-[#FFF6EC] to-[#FFFFFF] p-4 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#B45309]">
                <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[#C2410C]" />
                <span>ตัวช่วยเริ่มเล่าเรื่อง</span>
              </div>
              <h3 className="font-play mt-1 text-sm font-bold leading-snug text-[#162033]">
                หากไม่รู้ว่าจะเริ่มเล่ายังไง ให้กดปุ่มนี้
              </h3>
              <p className="mt-0.5 text-[11px] text-[#4A5873]">
                ตอบคำถามสั้นๆ 3 ข้อ แล้วสรุปให้ทันที
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setGuidedStep(1);
                setGuidedMode(true);
              }}
              aria-label="เริ่มเล่าทีละคำถาม"
              className="flex h-20 w-20 shrink-0 flex-col items-center justify-center gap-0.5 rounded-full bg-gradient-to-br from-[#F59E0B] via-[#EA580C] to-[#E11D48] p-1.5 text-center text-white shadow-md ring-4 ring-[#FFF1E6] transition-all duration-200 hover:scale-105 hover:shadow-lg active:scale-95"
            >
              <Mic className="h-4 w-4" />
              <span className="text-[11px] font-bold leading-tight">
                เริ่มเล่า
                <br />
                ทีละคำถาม
              </span>
            </button>
          </div>
        </div>

        {/* Direct Thought Record Box -> Pulled up & aligned to bottom of left card */}
        <div className="flex flex-1 flex-col rounded-3xl border border-[#BCE3D8] bg-gradient-to-b from-[#F0FDF9] to-[#FFFFFF] p-4 sm:p-5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#0F766E]">
              <ClipboardPenLine className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-play text-sm font-bold leading-snug text-[#162033]">
                บันทึก Thought Record โดยตรง
              </h3>
              <p className="text-[11px] text-[#4A5873]">
                บันทึกต่อท้ายแบบฟอร์มผู้บำบัดทันที
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitDirectThoughtRecord} className="mt-3 flex flex-1 flex-col space-y-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-[#162033]">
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
                className="mt-1 w-full rounded-xl border border-[#CBE7DF] bg-white px-2.5 py-1.5 text-xs text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold text-[#162033]">
                  2. ความคิดอัตโนมัติ
                </label>
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-[#4A5873]">เชื่อ</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={trBeliefPercent}
                    onChange={(e) => setTrBeliefPercent(e.target.value)}
                    placeholder="%"
                    aria-label="ระดับความเชื่อในความคิด (0-100%)"
                    className="w-12 rounded-lg border border-[#CBE7DF] bg-white px-1 py-0.5 text-center text-[11px] text-[#162033] focus:border-[#0F766E] focus:outline-none"
                  />
                  <span className="text-[10px] text-[#4A5873]">%</span>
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
                className="mt-1 w-full rounded-xl border border-[#CBE7DF] bg-white px-2.5 py-1.5 text-xs text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#162033]">
                อคติทางความคิด (ถ้าสังเกตเห็น)
              </label>
              <select
                value={trBiasName}
                onChange={(e) => setTrBiasName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBE7DF] bg-white px-2.5 py-1.5 text-xs text-[#162033] focus:border-[#0F766E] focus:outline-none"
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
                <label className="text-[11px] font-semibold text-[#162033]">
                  3. ความรู้สึก & คะแนน (/10)
                </label>
                <select
                  value={trEmotionScore10}
                  onChange={(e) => setTrEmotionScore10(e.target.value)}
                  aria-label="คะแนนความรู้สึกเต็ม 10"
                  className="rounded-lg border border-[#CBE7DF] bg-white px-2 py-0.5 text-[11px] font-medium text-[#162033] focus:border-[#0F766E] focus:outline-none"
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
                className="mt-1 w-full rounded-xl border border-[#CBE7DF] bg-white px-2.5 py-1.5 text-xs text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {['กังวล', 'เศร้า', 'โกรธ', 'กดดัน', 'เหนื่อยใจ'].map((emo) => (
                  <button
                    key={emo}
                    type="button"
                    onClick={() => setTrEmotionLabel(emo)}
                    className={`rounded-lg px-2 py-0.5 text-[11px] transition-colors ${
                      trEmotionLabel === emo
                        ? 'bg-[#0F766E] text-white'
                        : 'border border-[#CBE7DF] bg-white text-[#334155] hover:bg-[#ECFDF5]'
                    }`}
                  >
                    {emo}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#162033]">
                  4. อาการทางกาย
                </label>
                <input
                  type="text"
                  value={trPhysical}
                  onChange={(e) => setTrPhysical(e.target.value)}
                  placeholder="ใจเต้นเร็ว ตึงบ่า..."
                  className="mt-1 w-full rounded-xl border border-[#CBE7DF] bg-white px-2.5 py-1.5 text-xs text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#162033]">
                  5. พฤติกรรม / การรับมือ
                </label>
                <input
                  type="text"
                  value={trBehaviors}
                  onChange={(e) => setTrBehaviors(e.target.value)}
                  placeholder="เงียบ, พักหายใจ..."
                  className="mt-1 w-full rounded-xl border border-[#CBE7DF] bg-white px-2.5 py-1.5 text-xs text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#162033]">
                มุมมองสมดุล / บันทึกถึงผู้บำบัด
              </label>
              <textarea
                rows={2}
                value={trTherapistNote}
                onChange={(e) => setTrTherapistNote(e.target.value)}
                placeholder="สิ่งที่อยากปรับมุมมอง หรือประเด็นที่อยากคุยกับผู้บำบัด..."
                className="mt-1 w-full rounded-xl border border-[#CBE7DF] bg-white px-2.5 py-1.5 text-xs text-[#162033] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div className="mt-auto space-y-2 pt-1">
              {trError && <p className="text-xs font-medium text-[#B91C1C]">{trError}</p>}

              <button
                type="submit"
                disabled={!hasDirectTrContent || trSaving}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl bg-[#0F766E] px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0D625B] disabled:cursor-not-allowed disabled:bg-[#99C2BC]"
              >
                <ClipboardPenLine className="h-4 w-4" />
                {trSaving ? 'กำลังบันทึก...' : 'บันทึกไปท้ายแบบฟอร์มผู้บำบัด'}
              </button>

              {trSavedNotice && (
                <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-2.5 text-xs text-[#0F766E]">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    บันทึกไปท้ายสุดของแบบฟอร์มเรียบร้อยแล้ว
                  </p>
                  <button
                    type="button"
                    onClick={onOpenTherapistForm}
                    className="mt-1.5 inline-flex items-center gap-1 font-semibold text-[#0D625B] underline underline-offset-4 hover:opacity-80"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    เปิดดูแบบฟอร์มส่งผู้บำบัด →
                  </button>
                </div>
              )}
            </div>
          </form>
        </div>
      </aside>
    </div>
  );
};
