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
} from 'lucide-react';
import type { QuotaStatus, SafetyGateResult } from '../types/cbt';
import { runSafetyGateWithTimeout } from '../lib/safetyGate';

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

interface VoiceTextInputProps {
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
  onAutoReflectSubmit: (overrideText?: string) => void;
  onUseLocalOnlyTemplate: (overrideText?: string) => void;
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

export const VoiceTextInput: React.FC<VoiceTextInputProps> = ({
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
  onAutoReflectSubmit,
  onUseLocalOnlyTemplate,
}) => {
  const [isListeningOnDevice, setIsListeningOnDevice] = useState(false);
  const [isRecordingFallback, setIsRecordingFallback] = useState(false);
  const [isTranscribingCloud, setIsTranscribingCloud] = useState(false);
  const [showCloudSttNotice, setShowCloudSttNotice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [simulateTimeoutError, setSimulateTimeoutError] = useState(false);

  // 3-step guided story mode ("หากไม่รู้ว่าจะเริ่มเล่ายังไงให้กดปุ่มนี้")
  const [guidedMode, setGuidedMode] = useState(false);
  const [guidedStep, setGuidedStep] = useState<1 | 2 | 3>(1);
  const [stepSituation, setStepSituation] = useState('');
  const [stepFeelThink, setStepFeelThink] = useState('');
  const [stepCoping, setStepCoping] = useState('');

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

  const effectiveTextForSafety = guidedMode ? assembledGuidedText : text;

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
    const combined = assembledGuidedText.trim();
    if (combined.length < 5) return;
    onTextChange(combined);
    onInputMethodChange('text');
    if (useLocalOnly || !canUseCloud) {
      onUseLocalOnlyTemplate(combined);
    } else {
      onAutoReflectSubmit(combined);
    }
  };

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
              <p className="mt-1 text-xs sm:text-sm text-[#4A5873]">
                {guidedStep === 1
                  ? 'เล่าเหตุการณ์ที่เกิดขึ้นคร่าวๆ ได้เลย ระบบจะปิดบังชื่อบุคคลและข้อมูลส่วนตัวให้อัตโนมัติ'
                  : guidedStep === 2
                    ? 'บอกความรู้สึกที่มี (เช่น กังวล เศร้า โกรธ เต็ม 10 กี่คะแนน) และความคิดที่ผุดขึ้นมาในใจ (เชื่อกี่เปอร์เซ็นต์)'
                    : 'เล่าว่าได้ทำอะไรลงไป พยายามรับมือแบบไหน หรือหากยังไม่ได้ทำอะไรก็พิมพ์บอกตามจริงได้เลย'}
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
            <div className="mt-4 rounded-2xl border border-[#E2E8F5] bg-[#F8FAFD] p-4">
              <p className="text-xs font-semibold text-[#162033]">
                สรุปเรื่องราวที่คุณตอบมาทั้ง 3 คำถาม:
              </p>
              <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#334155]">
                {assembledGuidedText}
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
                  <button
                    type="button"
                    disabled={assembledGuidedText.trim().length < 5 || isAnalyzing}
                    onClick={() => handleGuidedSubmitNow(false)}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#3B5BDB] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#2F4AC2] disabled:cursor-not-allowed disabled:bg-[#B4C0DB]"
                  >
                    <Sparkles className="h-4 w-4" />
                    {isAnalyzing ? 'กำลังปิดบังข้อมูล & เรียบเรียงความคิด...' : 'เรียบเรียงความคิดทันที'}
                  </button>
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
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-start">
      {/* Left 2/3: Warm Venting-Ready Visual + Voice/Text Input Card */}
      <div className="lg:col-span-2 rounded-3xl border border-[#F3D9B8] bg-white p-6 sm:p-8 shadow-sm">
        {/* Warm, Inviting Illustration: Ready to Listen to Talking, Venting & Deep Thoughts */}
        {showWarmVisual && (
          <div className="mb-6 overflow-hidden rounded-2xl border border-[#FCD9B6] bg-gradient-to-br from-[#FFF4E6] via-[#FFE8D1] to-[#EEF4FF] p-4 sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-md space-y-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-[#B45309] shadow-2xs">
                  <Sparkles className="h-3.5 w-3.5 text-[#C2410C]" />
                  <span>พร้อมรับฟังทุกคำพูด คำบ่น และเรื่องที่วนในหัว</span>
                </div>
                <h2 className="font-play text-xl sm:text-2xl font-bold leading-snug text-[#1E1B18]">
                  ตอนนี้คุณกำลังคิดอะไร เครียดอะไร บ่นกับเราได้นะ
                </h2>
                <p className="text-xs sm:text-sm leading-relaxed text-[#573B26]">
                  ไม่ต้องเรียบเรียงให้สวยหรือเกรงใจใคร ระบายออกมาได้ทั้งเสียงพูดและตัวหนังสือ พื้นที่ตรงนี้เปิดรับฟังคุณอย่างปลอดภัย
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
            <p className="text-xs sm:text-sm text-[#4A5873]">
              เล่าออกมาได้เลยทั้งเสียงและข้อความ เราจะช่วยจัดระบบความคิดให้ และสรุปเป็นบันทึกประจำวันให้คุณไว้ดูหรือส่งต่อให้ผู้เชี่ยวชาญ (ปิดบังชื่อจริงให้อัตโนมัติและไม่เก็บไฟล์เสียง)
            </p>
          </div>
          <div className="text-xs text-[#52607A] tabular-nums shrink-0">
            {text.length} / 4,000 ตัวอักษร
          </div>
        </div>

        {/* Voice Controls */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {speechSupported && (
            <button
              type="button"
              onClick={isListeningOnDevice ? stopOnDeviceVoice : startOnDeviceVoice}
              disabled={isRecordingFallback || isTranscribingCloud || isAnalyzing}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                isListeningOnDevice
                  ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
                  : 'border border-[#FCD9B6] bg-[#FFF4E6] text-[#9A3412] hover:bg-[#FFE8D1]'
              }`}
            >
              {isListeningOnDevice ? (
                <>
                  <Square className="h-4 w-4" />
                  หยุดพูด (กำลังรับเสียงภาษาไทย)
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4 text-[#C2410C]" />
                  พูดระบายด้วยเสียง (บนอุปกรณ์)
                </>
              )}
            </button>
          )}

          {!isRecordingFallback ? (
            <button
              type="button"
              onClick={() => setShowCloudSttNotice((v) => !v)}
              disabled={isListeningOnDevice || isTranscribingCloud || isAnalyzing}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DCE4F2] bg-white px-4 py-2 text-sm font-medium text-[#334155] transition-colors hover:bg-[#F4F7FB]"
            >
              <UploadCloud className="h-4 w-4 text-[#3B5BDB]" />
              ตัวเลือกสำรอง: อัดเสียงสั้นๆ ถอดความแบบไม่เก็บไฟล์
              {quota && (
                <span className="text-xs text-[#52607A] tabular-nums">
                  ({quota.cloudSttUsedToday}/{quota.cloudSttDailyLimit})
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCloudFallbackRecording}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B91C1C] px-4 py-2 text-sm font-medium text-white hover:bg-[#991B1B]"
            >
              <Square className="h-4 w-4" />
              หยุดอัดเสียงและถอดความทันที
            </button>
          )}

          {isTranscribingCloud && (
            <span className="text-sm font-medium text-[#3B5BDB]">
              กำลังถอดความเสียงและลบไฟล์ชั่วคราว...
            </span>
          )}
        </div>

        {/* Pre-flight Zero-Retention Notice for Cloud STT Fallback */}
        {showCloudSttNotice && !isRecordingFallback && (
          <div className="mt-3 rounded-2xl border border-[#DCE4F2] bg-[#F8FAFD] p-4 text-sm text-[#162033]">
            <p className="font-medium">แจ้งเตือนก่อนใช้การถอดความบน Cloud (Zero Audio Retention)</p>
            <p className="mt-1 text-xs leading-relaxed text-[#4A5873]">
              ใช้เฉพาะกรณีไมโครโฟนบนเบราว์เซอร์ไม่รองรับ เสียงจะถูกส่งไปถอดความชั่วคราวและลบทิ้งจากหน่วยความจำทันทีโดยไม่จัดเก็บ
              (จำกัด {quota?.cloudSttDailyLimit ?? 5} ครั้ง/วัน)
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={startCloudFallbackRecording}
                className="min-h-[40px] rounded-xl bg-[#3B5BDB] px-4 py-2 text-xs font-medium text-white hover:bg-[#2F4AC2]"
              >
                รับทราบ และเริ่มอัดเสียง
              </button>
              <button
                type="button"
                onClick={() => setShowCloudSttNotice(false)}
                className="min-h-[40px] rounded-xl border border-[#DCE4F2] bg-white px-4 py-2 text-xs font-medium text-[#334155] hover:bg-[#F4F7FB]"
              >
                ยกเลิก · พิมพ์ข้อความแทน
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
          placeholder="บ่นหรือเล่าออกมาได้เลย... วันนี้เจอเหตุการณ์อะไรมา กำลังคิดวนเรื่องไหน หรือรู้สึกอย่างไรในใจและร่างกาย"
          className="mt-4 w-full rounded-2xl border border-[#E6C7A8] bg-[#FFFBF6] p-4 text-[15px] leading-relaxed text-[#162033] placeholder:text-[#785C45] focus:border-[#D97706] focus:bg-white focus:outline-none"
        />

        {/* Quiet live auto-deid reassurance */}
        {text.trim().length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[#0F766E]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              ระบบปิดบังข้อมูลส่วนตัวอัตโนมัติพร้อมทำงานทันที
              {autoDeidPreviewCount > 0
                ? ` (ตรวจพบข้อมูลที่กำลังจะซ่อนให้อัตโนมัติ ${autoDeidPreviewCount} รายการ เช่น ชื่อ/เบอร์โทร/สถานที่)`
                : ' (ยังไม่พบชื่อหรือข้อมูลระบุตัวตนในข้อความนี้)'}
            </span>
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
          <div className="mt-4 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-sm text-[#92400E]">
            <p className="font-semibold">โหมดดูแลความปลอดภัยระดับกลาง (Safety Gate ระดับ 2)</p>
            <p className="mt-1 text-xs leading-relaxed">{safetyResult.guidanceMessage}</p>
            <p className="mt-2 text-xs">
              คุณยังสามารถเรียบเรียงความคิดแบบสั้นและสงบต่อได้ (ระบบจะปิดภาพและงดคำถามเจาะลึก) หรือโทรพูดคุยกับสายด่วน{' '}
              <a href="tel:1323" className="font-semibold underline">
                1323
              </a>{' '}
              และคนใกล้ชิดที่ไว้ใจได้เสมอ
            </p>
            {safetyResult.repeatedModerateTrend && (
              <p className="mt-2 border-t border-[#FDE68A] pt-2 text-xs font-medium">
                สังเกตว่าช่วงสัปดาห์นี้คุณมีความรู้สึกหนักใจในระดับนี้ซ้ำกันหลายครั้ง หากสะดวกอยากชวนลองพูดคุยกับแพทย์ นักจิตวิทยา หรือสายด่วน 1323 เพื่อรับการดูแลที่ใกล้ชิดขึ้นนะ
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

            {canUseCloud ? (
              <button
                type="button"
                disabled={text.trim().length < 5 || isAnalyzing}
                onClick={() => onAutoReflectSubmit()}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#C2410C] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#9A3412] disabled:cursor-not-allowed disabled:bg-[#E5B89B] whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4" />
                {isAnalyzing ? 'กำลังปิดบังข้อมูล & เรียบเรียงความคิด...' : 'เรียบเรียงความคิดทันที'}
              </button>
            ) : (
              <button
                type="button"
                disabled={text.trim().length < 5 || isAnalyzing}
                onClick={() => onUseLocalOnlyTemplate()}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#C2410C] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#9A3412] disabled:cursor-not-allowed disabled:bg-[#E5B89B] whitespace-nowrap"
              >
                เรียบเรียงความคิดบนเครื่องทันที
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right 1/3 Top: Guided Step-by-Step Story Builder */}
      <aside className="lg:col-span-1">
        <div className="rounded-3xl border border-[#F3D0AC] bg-gradient-to-b from-[#FFF6EC] to-[#FFFFFF] p-5 sm:p-6 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FFEDD5] text-[#C2410C]">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#B45309]">
                ตัวช่วยเริ่มเล่าเรื่อง
              </span>
              <h3 className="font-play text-base font-bold leading-snug text-[#162033]">
                หากไม่รู้ว่าจะเริ่มเล่ายังไง ให้กดปุ่มนี้
              </h3>
            </div>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#4A5873]">
            ถ้าในหัวตีกันจนไม่รู้จะพิมพ์ประโยคแรกยังไง ไม่ต้องกังวลครับ เราจะค่อยๆ ชวนคุยทีละคำถามสั้นๆ แล้วเรียบเรียงความคิดให้ทันที
          </p>

          <ol className="mt-4 space-y-2 text-xs text-[#334155]">
            <li className="flex items-center gap-2 rounded-xl border border-[#F7E0C6] bg-white/90 px-3 py-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFEDD5] text-[11px] font-bold text-[#C2410C]">
                1
              </span>
              <span>วันนี้เจออะไรมาบ้าง?</span>
            </li>
            <li className="flex items-center gap-2 rounded-xl border border-[#F7E0C6] bg-white/90 px-3 py-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFEDD5] text-[11px] font-bold text-[#C2410C]">
                2
              </span>
              <span>รู้สึกอะไร และคิดอะไรอยู่?</span>
            </li>
            <li className="flex items-center gap-2 rounded-xl border border-[#F7E0C6] bg-white/90 px-3 py-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFEDD5] text-[11px] font-bold text-[#C2410C]">
                3
              </span>
              <span>จัดการความคิดอารมณ์ไปยังไงบ้าง?</span>
            </li>
          </ol>

          <button
            type="button"
            onClick={() => {
              setGuidedStep(1);
              setGuidedMode(true);
            }}
            className="mt-4 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#3B5BDB] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#2F4AC2]"
          >
            เริ่มเล่าทีละคำถาม
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </aside>
    </div>
  );
};
