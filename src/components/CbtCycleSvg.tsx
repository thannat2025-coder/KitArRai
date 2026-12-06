import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  HelpCircle,
  Mic,
  Plus,
  ShieldCheck,
  Square,
  Trash2,
} from 'lucide-react';
import type { CbtReflectionResult, CognitiveBiasItem } from '../types/cbt';
import { COGNITIVE_BIAS_PRESETS } from '../lib/cognitiveBiases';
import { StoryThemeVisual } from './StoryThemeVisual';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: {
        transcript: string;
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

type MissingVoiceField =
  | 'situation'
  | 'automatic_thoughts'
  | 'physical_sensations'
  | 'behaviors_or_urges'
  | 'newEmotionLabel';

interface CbtCycleSvgProps {
  reflection: CbtReflectionResult;
  onChange: (next: CbtReflectionResult) => void;
  hasMappingTable: boolean;
  autoMaskedCount: number;
  rehydrateEnabled: boolean;
  onToggleRehydrate: (val: boolean) => void;
  safetyLevel: 0 | 1 | 2 | 3;
  lowStimulationMode: boolean;
  isRegeneratingVisual?: boolean;
  visualError?: string | null;
  onRegenerateVisual?: () => void;
  belowDiagramExtra?: React.ReactNode;
  rightEditorActions?: React.ReactNode;
  rightSidebarExtra?: React.ReactNode;
}

type CycleNodeKey =
  | 'situation'
  | 'automatic_thoughts'
  | 'cognitive_biases'
  | 'emotions'
  | 'physical_sensations'
  | 'behaviors_or_urges';

const NODE_META: {
  key: CycleNodeKey;
  title: string;
  activeClass: string;
}[] = [
  {
    key: 'situation',
    title: 'สถานการณ์',
    activeClass: 'bg-[#3B5BDB] text-white',
  },
  {
    key: 'automatic_thoughts',
    title: 'ความคิด',
    activeClass: 'bg-[#4338CA] text-white',
  },
  {
    key: 'cognitive_biases',
    title: 'อคติ',
    activeClass: 'bg-[#BE123C] text-white',
  },
  {
    key: 'emotions',
    title: 'อารมณ์',
    activeClass: 'bg-[#D97706] text-white',
  },
  {
    key: 'physical_sensations',
    title: 'ร่างกาย',
    activeClass: 'bg-[#0F766E] text-white',
  },
  {
    key: 'behaviors_or_urges',
    title: 'การกระทำ',
    activeClass: 'bg-[#6D28D9] text-white',
  },
];

function wrapPreview(text: string, max = 46): string {
  if (!text) return '—';
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export const CbtCycleSvg: React.FC<CbtCycleSvgProps> = ({
  reflection,
  onChange,
  hasMappingTable,
  autoMaskedCount,
  rehydrateEnabled,
  onToggleRehydrate,
  safetyLevel,
  lowStimulationMode,
  isRegeneratingVisual = false,
  visualError = null,
  onRegenerateVisual,
  belowDiagramExtra,
  rightEditorActions,
  rightSidebarExtra,
}) => {
  const [selectedNode, setSelectedNode] = useState<CycleNodeKey>('automatic_thoughts');
  const [showMobileSvg, setShowMobileSvg] = useState(false);
  const [newEmotionLabel, setNewEmotionLabel] = useState('');
  const [newEmotionScore10, setNewEmotionScore10] = useState<number>(5);

  const handleSelectNode = (nodeKey: CycleNodeKey, scrollToEditor = false) => {
    setSelectedNode(nodeKey);
    if (scrollToEditor && typeof document !== 'undefined') {
      window.setTimeout(() => {
        document.getElementById('cbt-node-editor')?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        });
      }, 60);
    }
  };

  // Ask-first opt-in for incomplete 5-Part CBT fields + text/voice drafts
  const [wantsToAddMissing, setWantsToAddMissing] = useState<'ask' | 'yes' | 'no'>('ask');
  const [draftSituation, setDraftSituation] = useState('');
  const [draftThoughts, setDraftThoughts] = useState('');
  const [draftPhysical, setDraftPhysical] = useState('');
  const [draftBehaviors, setDraftBehaviors] = useState('');
  const [listeningField, setListeningField] = useState<MissingVoiceField | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    setWantsToAddMissing('ask');
    setDraftSituation('');
    setDraftThoughts('');
    setDraftPhysical('');
    setDraftBehaviors('');
    setVoiceError(null);
  }, [reflection.empathic_reflection]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore cleanup error
      }
    };
  }, []);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    );

  const stopMissingVoice = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setListeningField(null);
  };

  const toggleMissingVoice = (field: MissingVoiceField) => {
    setVoiceError(null);
    if (listeningField === field) {
      stopMissingVoice();
      return;
    }

    stopMissingVoice();

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceError('เบราว์เซอร์นี้ยังไม่รองรับการพิมพ์ด้วยเสียงภาษาไทย คุณสามารถพิมพ์กรอกเพิ่มได้เลยครับ');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'th-TH';
      rec.continuous = true;
      rec.interimResults = true;

      const getInitialValue = () => {
        if (field === 'situation') return draftSituation;
        if (field === 'automatic_thoughts') return draftThoughts;
        if (field === 'physical_sensations') return draftPhysical;
        if (field === 'behaviors_or_urges') return draftBehaviors;
        return newEmotionLabel;
      };

      const setFieldValue = (val: string) => {
        if (field === 'situation') setDraftSituation(val);
        else if (field === 'automatic_thoughts') setDraftThoughts(val);
        else if (field === 'physical_sensations') setDraftPhysical(val);
        else if (field === 'behaviors_or_urges') setDraftBehaviors(val);
        else setNewEmotionLabel(val);
      };

      let baseText = getInitialValue().trim();
      if (baseText) baseText = `${baseText} `;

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
        setFieldValue((baseText + interim).trim());
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setVoiceError('ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน กรุณาเปิดสิทธิ์ไมโครโฟนหรือพิมพ์กรอกเพิ่มได้เลย');
        } else if (ev.error !== 'aborted') {
          setVoiceError('รับเสียงไม่ชัดเจนในขณะนี้ สามารถลองพูดอีกครั้งหรือพิมพ์กรอกได้เลย');
        }
        setListeningField(null);
      };

      rec.onend = () => {
        setListeningField(null);
      };

      recognitionRef.current = rec;
      rec.start();
      setListeningField(field);
    } catch {
      setVoiceError('ไม่สามารถเริ่มรับเสียงได้ในขณะนี้ กรุณาพิมพ์กรอกเพิ่มได้เลย');
      setListeningField(null);
    }
  };

  const biases = reflection.cognitive_biases ?? [];

  const getEmotionScore10 = (em: { intensity_10?: number | null; suggested_intensity: number }) => {
    if (typeof em.intensity_10 === 'number') return em.intensity_10;
    if (em.suggested_intensity > 0) return Math.round(em.suggested_intensity / 10);
    return null;
  };

  const emotionSummary =
    reflection.emotions.length > 0
      ? reflection.emotions
          .map((e) => {
            const s10 = getEmotionScore10(e);
            return s10 !== null ? `${e.label} ${s10}/10` : e.label;
          })
          .join(' · ')
      : '—';

  const biasSvgPreview =
    biases.length > 0
      ? biases.length > 1
        ? `${wrapPreview(biases[0].name_th.split('(')[0].trim(), 20)} (+${biases.length - 1})`
        : wrapPreview(biases[0].name_th.split('(')[0].trim(), 25)
      : '—';

  const handleEmotionScore10 = (index: number, score10: number) => {
    const clamped = Math.max(0, Math.min(10, Math.round(score10)));
    const nextEmotions = reflection.emotions.map((em, idx) =>
      idx === index
        ? { ...em, intensity_10: clamped, suggested_intensity: clamped * 10 }
        : em
    );
    onChange({ ...reflection, emotions: nextEmotions });
  };

  const handleEmotionLabel = (index: number, label: string) => {
    const nextEmotions = reflection.emotions.map((em, idx) =>
      idx === index ? { ...em, label } : em
    );
    onChange({ ...reflection, emotions: nextEmotions });
  };

  const handleAddEmotion = (label: string, score10: number | null) => {
    const clean = label.trim();
    if (!clean) return;
    if (reflection.emotions.some((e) => e.label === clean)) return;
    const validScore = score10 !== null ? Math.max(0, Math.min(10, Math.round(score10))) : null;
    onChange({
      ...reflection,
      emotions: [
        ...reflection.emotions,
        {
          label: clean,
          intensity_10: validScore,
          suggested_intensity: validScore !== null ? validScore * 10 : 0,
        },
      ],
    });
    setNewEmotionLabel('');
  };

  const handleRemoveEmotion = (index: number) => {
    onChange({
      ...reflection,
      emotions: reflection.emotions.filter((_, idx) => idx !== index),
    });
  };

  const handleUpdateBias = (index: number, patch: Partial<CognitiveBiasItem>) => {
    const nextBiases = biases.map((b, idx) => (idx === index ? { ...b, ...patch } : b));
    onChange({ ...reflection, cognitive_biases: nextBiases });
  };

  const handleRemoveBias = (index: number) => {
    const nextBiases = biases.filter((_, idx) => idx !== index);
    onChange({ ...reflection, cognitive_biases: nextBiases });
  };

  const handleAddPresetBias = (presetName: string, defaultQuestion: string) => {
    if (biases.some((b) => b.name_th === presetName)) return;
    const nextBiases: CognitiveBiasItem[] = [
      ...biases,
      {
        name_th: presetName,
        clue_from_text: 'ผู้ใช้เลือกสังเกตเพิ่มเติมจากสถานการณ์นี้',
        gentle_reframe_question: defaultQuestion,
      },
    ];
    onChange({ ...reflection, cognitive_biases: nextBiases });
  };

  // Detect strictly missing 5-part CBT data (zero fabrication: ask user directly)
  const missingSituation = !reflection.situation.trim();
  const missingThoughts = !reflection.automatic_thoughts.trim();
  const missingThoughtBelief =
    !missingThoughts &&
    (reflection.thought_belief_percent === null || reflection.thought_belief_percent === undefined);
  const missingAnyEmotion = reflection.emotions.length === 0;
  const unratedEmotions = reflection.emotions
    .map((em, idx) => ({ em, idx, score10: getEmotionScore10(em) }))
    .filter((item) => item.score10 === null);
  const missingPhysical = !reflection.physical_sensations.trim();
  const missingBehavior = !reflection.behaviors_or_urges.trim();

  const hasIncompleteCbt =
    missingSituation ||
    missingThoughts ||
    missingThoughtBelief ||
    missingAnyEmotion ||
    unratedEmotions.length > 0 ||
    missingPhysical ||
    missingBehavior;

  const missingSummaryLabels: string[] = [];
  if (missingSituation) missingSummaryLabels.push('สถานการณ์');
  if (missingThoughts) missingSummaryLabels.push('ความคิดอัตโนมัติ');
  if (missingThoughtBelief) missingSummaryLabels.push('ระดับความเชื่อ (%)');
  if (missingAnyEmotion) missingSummaryLabels.push('ความรู้สึกและคะแนน (/10)');
  else if (unratedEmotions.length > 0) missingSummaryLabels.push('คะแนนความรู้สึก (/10)');
  if (missingPhysical) missingSummaryLabels.push('อาการทางกาย');
  if (missingBehavior) missingSummaryLabels.push('พฤติกรรมหรือการจัดการ');

  return (
    <div className="space-y-6">
      {/* 1. Story Theme Visual Illustration based on user's story */}
      <StoryThemeVisual
        reflection={reflection}
        safetyLevel={safetyLevel}
        lowStimulationMode={lowStimulationMode}
        isRegenerating={isRegeneratingVisual}
        visualError={visualError}
        onRegenerateVisual={onRegenerateVisual}
      />

      {/* 2. Top Priority Section directly under Story Theme: Left (Diagram + Breathing/Body) & Right (Editor + Safe Place Gacha) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <div className="rounded-3xl border border-[#DCE4F2] bg-white p-5 sm:p-6 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="font-play text-base font-bold text-[#162033]">
              แผนภาพความคิด 5 ส่วน
            </h3>
            <button
              type="button"
              onClick={() => setShowMobileSvg((v) => !v)}
              className="md:hidden inline-flex min-h-[36px] items-center rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-1 text-xs font-medium text-[#3B5BDB] hover:bg-[#EEF4FF]"
            >
              {showMobileSvg ? 'ดูแบบการ์ดมือถือ' : 'ดูแผนภาพวงจร'}
            </button>
          </div>

          {/* Mobile-friendly Vertical Interactive 5-Part Stack (hidden on md+ or when SVG toggled on) */}
          <div className={`space-y-2.5 md:hidden ${showMobileSvg ? 'hidden' : 'block'}`}>
            {[
              {
                key: 'situation' as const,
                stepLabel: '1. สถานการณ์',
                value: reflection.situation || 'ยังไม่ระบุ (แตะเพื่อเติม)',
                sub: '',
                borderClass:
                  selectedNode === 'situation'
                    ? 'border-[#3B5BDB] bg-[#E0EAFF]/75 ring-2 ring-[#3B5BDB]/20'
                    : 'border-[#C7D4F4] bg-[#EEF4FF]/60',
                titleColor: 'text-[#2B4ACB]',
              },
              {
                key: 'automatic_thoughts' as const,
                stepLabel: '2. ความคิดอัตโนมัติ',
                value: reflection.automatic_thoughts || 'ยังไม่ระบุ (แตะเพื่อเติม)',
                sub:
                  reflection.thought_belief_percent !== null &&
                  reflection.thought_belief_percent !== undefined
                    ? `เชื่อ ${reflection.thought_belief_percent}%`
                    : '',
                borderClass:
                  selectedNode === 'automatic_thoughts'
                    ? 'border-[#4338CA] bg-[#E0E7FF]/80 ring-2 ring-[#4338CA]/20'
                    : 'border-[#C7D2FE] bg-[#EEF2FF]/60',
                titleColor: 'text-[#3730A3]',
              },
              {
                key: 'cognitive_biases' as const,
                stepLabel: `อคติทางความคิด (${biases.length})`,
                value:
                  biases.length > 0
                    ? biases.map((b) => b.name_th.split('(')[0].trim()).join(', ')
                    : 'ยังไม่มีข้อมูล (แตะเพื่อเพิ่ม/สังเกต)',
                sub: '',
                borderClass:
                  selectedNode === 'cognitive_biases'
                    ? 'border-[#BE123C] bg-[#FFE4E6]/75 ring-2 ring-[#BE123C]/20'
                    : 'border-[#FECDD3] bg-[#FFF1F2]/60',
                titleColor: 'text-[#BE123C]',
              },
              {
                key: 'emotions' as const,
                stepLabel: '3. อารมณ์ (/10)',
                value: emotionSummary === '—' ? 'ยังไม่ระบุ (แตะเพื่อเติม)' : emotionSummary,
                sub: '',
                borderClass:
                  selectedNode === 'emotions'
                    ? 'border-[#D97706] bg-[#FEF3C7]/80 ring-2 ring-[#D97706]/20'
                    : 'border-[#FDE68A] bg-[#FFFBEB]/70',
                titleColor: 'text-[#B45309]',
              },
              {
                key: 'physical_sensations' as const,
                stepLabel: '4. ร่างกาย',
                value: reflection.physical_sensations || 'ยังไม่ระบุ (แตะเพื่อเติม)',
                sub: '',
                borderClass:
                  selectedNode === 'physical_sensations'
                    ? 'border-[#0F766E] bg-[#D1FAE5]/75 ring-2 ring-[#0F766E]/20'
                    : 'border-[#A7F3D0] bg-[#ECFDF5]/60',
                titleColor: 'text-[#0F766E]',
              },
              {
                key: 'behaviors_or_urges' as const,
                stepLabel: '5. การกระทำ',
                value: reflection.behaviors_or_urges || 'ยังไม่ระบุ (แตะเพื่อเติม)',
                sub: '',
                borderClass:
                  selectedNode === 'behaviors_or_urges'
                    ? 'border-[#6D28D9] bg-[#EDE9FE]/80 ring-2 ring-[#6D28D9]/20'
                    : 'border-[#DDD6FE] bg-[#F5F3FF]/60',
                titleColor: 'text-[#5B21B6]',
              },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelectNode(item.key, true)}
                className={`flex min-h-[58px] w-full items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.99] ${item.borderClass}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-bold ${item.titleColor}`}>
                      {item.stepLabel}
                    </span>
                    {item.sub && (
                      <span className="text-[11px] font-semibold text-[#4338CA] tabular-nums">
                        {item.sub}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm leading-snug text-[#162033]">
                    {item.value}
                  </p>
                </div>
                <Edit3 className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" />
              </button>
            ))}
          </div>

          <div className={`w-full overflow-x-auto ${showMobileSvg ? 'block' : 'hidden md:block'}`}>
            <svg
              viewBox="0 0 720 510"
              className="w-full h-auto min-w-[540px] select-none"
              role="img"
              aria-label="แผนภาพเชื่อมโยงสถานการณ์ ความคิด อคติทางความคิด อารมณ์ ร่างกาย และพฤติกรรม"
            >
              <defs>
                <marker
                  id="arrowHead"
                  markerWidth="8"
                  markerHeight="8"
                  refX="6"
                  refY="4"
                  orient="auto"
                >
                  <path d="M0,1 L7,4 L0,7 Z" fill="#94A3B8" />
                </marker>
                <marker
                  id="arrowBias"
                  markerWidth="8"
                  markerHeight="8"
                  refX="6"
                  refY="4"
                  orient="auto"
                >
                  <path d="M0,1 L7,4 L0,7 Z" fill="#BE123C" />
                </marker>
              </defs>

              {/* Connecting arrows */}
              <line x1="360" y1="92" x2="180" y2="146" stroke="#CBD5E1" strokeWidth="2" markerEnd="url(#arrowHead)" />
              <line x1="360" y1="92" x2="540" y2="146" stroke="#CBD5E1" strokeWidth="2" markerEnd="url(#arrowHead)" />
              {/* Thought -> Cognitive Bias Lens -> Emotion */}
              <line
                x1="275"
                y1="196"
                x2="300"
                y2="248"
                stroke="#BE123C"
                strokeWidth="1.8"
                strokeDasharray="4 3"
                markerEnd="url(#arrowBias)"
              />
              <line
                x1="420"
                y1="248"
                x2="445"
                y2="196"
                stroke="#BE123C"
                strokeWidth="1.8"
                strokeDasharray="4 3"
                markerEnd="url(#arrowBias)"
              />
              {/* Bidirectional thought <-> emotion */}
              <line x1="282" y1="176" x2="438" y2="176" stroke="#CBD5E1" strokeWidth="2" markerEnd="url(#arrowHead)" />
              <line x1="438" y1="188" x2="282" y2="188" stroke="#CBD5E1" strokeWidth="2" markerEnd="url(#arrowHead)" />
              {/* Vertical & bottom cycle */}
              <line x1="160" y1="244" x2="160" y2="372" stroke="#CBD5E1" strokeWidth="2" markerEnd="url(#arrowHead)" />
              <line x1="560" y1="244" x2="560" y2="372" stroke="#CBD5E1" strokeWidth="2" markerEnd="url(#arrowHead)" />
              <line x1="286" y1="418" x2="434" y2="418" stroke="#CBD5E1" strokeWidth="2" markerEnd="url(#arrowHead)" />
              <line x1="434" y1="432" x2="286" y2="432" stroke="#CBD5E1" strokeWidth="2" markerEnd="url(#arrowHead)" />

              {/* Node 1: Situation (Sky Cobalt) */}
              <g onClick={() => setSelectedNode('situation')} className="cursor-pointer" role="button" tabIndex={0}>
                <rect
                  x="190"
                  y="12"
                  width="340"
                  height="80"
                  rx="16"
                  fill={selectedNode === 'situation' ? '#E0EAFF' : '#EEF4FF'}
                  stroke="#3B5BDB"
                  strokeWidth={selectedNode === 'situation' ? '2.5' : '1.4'}
                />
                <text x="360" y="36" textAnchor="middle" fontSize="13" fontWeight="700" fill="#2B4ACB">
                  1. สถานการณ์
                </text>
                <text x="360" y="62" textAnchor="middle" fontSize="13" fill="#162033">
                  {wrapPreview(reflection.situation, 42)}
                </text>
              </g>

              {/* Node 2: Automatic Thoughts (Deep Thought Indigo) */}
              <g onClick={() => setSelectedNode('automatic_thoughts')} className="cursor-pointer" role="button" tabIndex={0}>
                <rect
                  x="30"
                  y="148"
                  width="250"
                  height="94"
                  rx="16"
                  fill={selectedNode === 'automatic_thoughts' ? '#E0E7FF' : '#EEF2FF'}
                  stroke="#4338CA"
                  strokeWidth={selectedNode === 'automatic_thoughts' ? '2.5' : '1.4'}
                />
                <text x="155" y="176" textAnchor="middle" fontSize="13" fontWeight="700" fill="#3730A3">
                  2. ความคิด
                </text>
                <text x="155" y="203" textAnchor="middle" fontSize="13" fill="#162033">
                  {wrapPreview(reflection.automatic_thoughts, 28)}
                </text>
                {reflection.thought_belief_percent !== null &&
                  reflection.thought_belief_percent !== undefined && (
                    <text x="155" y="225" textAnchor="middle" fontSize="11" fill="#4338CA">
                      เชื่อ {reflection.thought_belief_percent}%
                    </text>
                  )}
              </g>

              {/* Node 2B: Cognitive Biases Lens (Center Bridge) */}
              <g onClick={() => setSelectedNode('cognitive_biases')} className="cursor-pointer" role="button" tabIndex={0}>
                <rect
                  x="230"
                  y="256"
                  width="260"
                  height="82"
                  rx="18"
                  fill={selectedNode === 'cognitive_biases' ? '#FFE4E6' : '#FFF1F2'}
                  stroke="#BE123C"
                  strokeWidth={selectedNode === 'cognitive_biases' ? '2.5' : '1.6'}
                  strokeDasharray={biases.length === 0 ? '5 3' : undefined}
                />
                <text x="360" y="284" textAnchor="middle" fontSize="13" fontWeight="700" fill="#BE123C">
                  อคติทางความคิด ({biases.length})
                </text>
                <text x="360" y="312" textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#162033">
                  {biasSvgPreview}
                </text>
              </g>

              {/* Node 3: Emotions (Warm Amber Insight) */}
              <g onClick={() => setSelectedNode('emotions')} className="cursor-pointer" role="button" tabIndex={0}>
                <rect
                  x="440"
                  y="148"
                  width="250"
                  height="94"
                  rx="16"
                  fill={selectedNode === 'emotions' ? '#FEF3C7' : '#FFFBEB'}
                  stroke="#D97706"
                  strokeWidth={selectedNode === 'emotions' ? '2.5' : '1.4'}
                />
                <text x="565" y="176" textAnchor="middle" fontSize="13" fontWeight="700" fill="#B45309">
                  3. อารมณ์ (/10)
                </text>
                <text x="565" y="206" textAnchor="middle" fontSize="13" fill="#162033">
                  {wrapPreview(emotionSummary, 28)}
                </text>
              </g>

              {/* Node 4: Physical Sensations (Mint Sage Grounding) */}
              <g onClick={() => setSelectedNode('physical_sensations')} className="cursor-pointer" role="button" tabIndex={0}>
                <rect
                  x="30"
                  y="376"
                  width="255"
                  height="94"
                  rx="16"
                  fill={selectedNode === 'physical_sensations' ? '#D1FAE5' : '#ECFDF5'}
                  stroke="#0F766E"
                  strokeWidth={selectedNode === 'physical_sensations' ? '2.5' : '1.4'}
                />
                <text x="157" y="404" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0F766E">
                  4. ร่างกาย
                </text>
                <text x="157" y="432" textAnchor="middle" fontSize="13" fill="#162033">
                  {wrapPreview(reflection.physical_sensations, 30)}
                </text>
              </g>

              {/* Node 5: Behaviors or Urges (Soft Violet Action) */}
              <g onClick={() => setSelectedNode('behaviors_or_urges')} className="cursor-pointer" role="button" tabIndex={0}>
                <rect
                  x="435"
                  y="376"
                  width="255"
                  height="94"
                  rx="16"
                  fill={selectedNode === 'behaviors_or_urges' ? '#EDE9FE' : '#F5F3FF'}
                  stroke="#6D28D9"
                  strokeWidth={selectedNode === 'behaviors_or_urges' ? '2.5' : '1.4'}
                />
                <text x="562" y="404" textAnchor="middle" fontSize="13" fontWeight="700" fill="#5B21B6">
                  5. การกระทำ
                </text>
                <text x="562" y="432" textAnchor="middle" fontSize="13" fill="#162033">
                  {wrapPreview(reflection.behaviors_or_urges, 30)}
                </text>
              </g>
            </svg>
          </div>

          {biases.length > 0 && (
            <div className="mt-3 space-y-2 border-t border-[#E8EDF7] pt-3">
              {biases.map((bias, idx) => (
                <div
                  key={`${bias.name_th}-${idx}`}
                  className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2]/60 px-3.5 py-2.5"
                >
                  <p className="text-xs font-bold text-[#9F1239]">{bias.name_th}</p>
                  {bias.gentle_reframe_question && (
                    <p className="mt-0.5 text-xs text-[#0F766E]">{bias.gentle_reframe_question}</p>
                  )}
                </div>
              ))}
            </div>
          )}
          </div>

          {belowDiagramExtra}
        </div>

        {/* Right Column: User Agency Direct Editor Panel at Top + Safe Place Gacha below it */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          <div id="cbt-node-editor" className="rounded-3xl border border-[#DCE4F2] bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Edit3 className="h-4 w-4 text-[#3B5BDB]" />
              <h3 className="font-play text-base font-bold text-[#162033]">
                แก้ไขรายละเอียด
              </h3>
            </div>

          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {NODE_META.map((node) => (
              <button
                key={node.key}
                type="button"
                onClick={() => setSelectedNode(node.key)}
                className={`min-h-[42px] rounded-xl px-2 py-1.5 text-xs font-medium transition-colors ${
                  selectedNode === node.key
                    ? node.activeClass
                    : 'bg-[#F4F7FB] text-[#334155] hover:bg-[#E8EDF7]'
                }`}
              >
                {node.title}
              </button>
            ))}
          </div>

          <div className="mt-4">
            {selectedNode === 'emotions' ? (
              <div className="space-y-3">
                {reflection.emotions.length > 0 &&
                  reflection.emotions.map((em, idx) => {
                    const score10 = getEmotionScore10(em);
                    return (
                      <div key={idx} className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB]/60 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={em.label}
                            onChange={(e) => handleEmotionLabel(idx, e.target.value)}
                            aria-label={`ชื่ออารมณ์ที่ ${idx + 1}`}
                            className="w-36 rounded-lg border border-[#DCE4F2] bg-white px-2.5 py-1 text-sm font-medium text-[#162033]"
                          />
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-[#B45309] tabular-nums">
                              {score10 !== null ? `${score10}/10` : '-/10'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveEmotion(idx)}
                              aria-label="ลบความรู้สึกนี้"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#FECACA] bg-white text-[#B91C1C] hover:bg-[#FEF2F2]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={10}
                          step={1}
                          value={score10 ?? 5}
                          onChange={(e) => handleEmotionScore10(idx, Number(e.target.value))}
                          aria-label={`ระดับ ${em.label} (เต็ม 10)`}
                          className="mt-2 w-full accent-[#D97706]"
                        />
                        <div className="mt-0.5 flex justify-between text-[10px] text-[#78350F]">
                          <span>0</span>
                          <span>5</span>
                          <span>10</span>
                        </div>
                      </div>
                    );
                  })}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newEmotionLabel}
                    onChange={(e) => setNewEmotionLabel(e.target.value)}
                    placeholder="เพิ่มอารมณ์ (เช่น กังวล, เศร้า)"
                    className="flex-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-2 text-xs text-[#162033]"
                  />
                  <button
                    type="button"
                    disabled={!newEmotionLabel.trim()}
                    onClick={() => handleAddEmotion(newEmotionLabel, newEmotionScore10)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#D97706] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#B45309] disabled:opacity-45"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    เพิ่ม
                  </button>
                </div>
              </div>
            ) : selectedNode === 'cognitive_biases' ? (
              <div className="space-y-3">
                {biases.map((bias, idx) => (
                  <div key={idx} className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2]/50 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={bias.name_th}
                        onChange={(e) => handleUpdateBias(idx, { name_th: e.target.value })}
                        placeholder="ชื่ออคติ"
                        className="w-full rounded-lg border border-[#DCE4F2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#9F1239]"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveBias(idx)}
                        aria-label="ลบอคตินี้"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#FECACA] bg-white text-[#B91C1C] hover:bg-[#FEF2F2]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={bias.clue_from_text}
                      onChange={(e) => handleUpdateBias(idx, { clue_from_text: e.target.value })}
                      placeholder="สัญญาณจากข้อความ"
                      className="w-full rounded-lg border border-[#DCE4F2] bg-white px-2.5 py-1.5 text-xs text-[#162033]"
                    />
                    <textarea
                      rows={2}
                      value={bias.gentle_reframe_question}
                      onChange={(e) =>
                        handleUpdateBias(idx, { gentle_reframe_question: e.target.value })
                      }
                      placeholder="คำถามชวนทบทวน"
                      className="w-full rounded-lg border border-[#DCE4F2] bg-white px-2.5 py-1.5 text-xs text-[#0F766E]"
                    />
                  </div>
                ))}

                <div className="flex flex-wrap gap-1.5">
                  {COGNITIVE_BIAS_PRESETS.map((preset) => {
                    const alreadyAdded = biases.some((b) => b.name_th === preset.name_th);
                    return (
                      <button
                        key={preset.name_th}
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() => handleAddPresetBias(preset.name_th, preset.defaultQuestion)}
                        title={preset.shortDescription}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-2.5 py-1 text-[11px] text-[#334155] hover:border-[#BE123C] hover:bg-[#FFF1F2] disabled:opacity-45"
                      >
                        <Plus className="h-3 w-3 text-[#BE123C]" />
                        {preset.name_th.split('(')[0].trim()}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <textarea
                  rows={4}
                  value={reflection[selectedNode]}
                  placeholder="พิมพ์เพิ่มเติม..."
                  onChange={(e) =>
                    onChange({
                      ...reflection,
                      [selectedNode]: e.target.value,
                    })
                  }
                  className="w-full rounded-2xl border border-[#CBD5E1] bg-[#F8FAFD] p-3.5 text-sm leading-relaxed text-[#162033] focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                />

                {selectedNode === 'automatic_thoughts' && (
                  <div className="rounded-2xl border border-[#C7D4F4] bg-[#EEF4FF]/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#162033]">
                        เชื่อความคิดนี้
                      </span>
                      <span className="font-mono text-xs font-bold text-[#3B5BDB] tabular-nums">
                        {reflection.thought_belief_percent !== null &&
                        reflection.thought_belief_percent !== undefined
                          ? `${reflection.thought_belief_percent}%`
                          : '—'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={reflection.thought_belief_percent ?? 50}
                      onChange={(e) =>
                        onChange({
                          ...reflection,
                          thought_belief_percent: Number(e.target.value),
                        })
                      }
                      aria-label="ระดับความเชื่อในความคิด (0-100%)"
                      className="mt-2 w-full accent-[#3B5BDB]"
                    />
                  </div>
                )}
              </div>
            )}
            </div>
          </div>

          {rightEditorActions}

          {rightSidebarExtra}
        </div>
      </div>

      {/* 3. Reflective Mirror Summary */}
      <div className="rounded-3xl border border-[#DCE4F2] bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-play text-lg font-bold text-[#162033]">
              สรุปความคิด
            </h2>
            {autoMaskedCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#0F766E]">
                <ShieldCheck className="h-3 w-3" />
                ซ่อนชื่อ {autoMaskedCount} จุด
              </span>
            )}
          </div>

          {hasMappingTable && (
            <button
              type="button"
              onClick={() => onToggleRehydrate(!rehydrateEnabled)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-1 text-xs font-medium text-[#162033] hover:bg-[#EEF4FF] shrink-0"
            >
              {rehydrateEnabled ? (
                <>
                  <EyeOff className="h-3.5 w-3.5 text-[#3B5BDB]" />
                  ซ่อนชื่อจริง
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5 text-[#3B5BDB]" />
                  แสดงชื่อจริง
                </>
              )}
            </button>
          )}
        </div>

        <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#1E293B]">
          {reflection.empathic_reflection}
        </p>

        {reflection.gentle_next_step && (
          <div className="mt-3.5 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3">
            <p className="text-xs sm:text-sm leading-relaxed text-[#451A03]">
              <strong className="text-[#B45309]">ก้าวถัดไป: </strong>
              {reflection.gentle_next_step}
            </p>
          </div>
        )}
      </div>

      {/* 4. Opt-in Question for Incomplete 5-Part CBT */}
      {hasIncompleteCbt && (
        <div className="rounded-3xl border border-[#FDE68A] bg-[#FFFBEB]/90 p-5 shadow-sm">
          {wantsToAddMissing === 'ask' && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <HelpCircle className="h-4 w-4 shrink-0 text-[#B45309]" />
                <p className="text-xs sm:text-sm font-medium text-[#162033]">
                  ยังว่าง: <span className="text-[#78350F]">{missingSummaryLabels.join(' · ')}</span>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setWantsToAddMissing('yes')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#D97706] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#B45309]"
                >
                  <Mic className="h-3.5 w-3.5" />
                  เติมเพิ่ม
                </button>
                <button
                  type="button"
                  onClick={() => setWantsToAddMissing('no')}
                  className="inline-flex min-h-[38px] items-center rounded-xl border border-[#FDE68A] bg-white px-3.5 py-1.5 text-xs font-medium text-[#78350F] hover:bg-[#FEF3C7]"
                >
                  ข้าม
                </button>
              </div>
            </div>
          )}

          {wantsToAddMissing === 'no' && (
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#78350F]">ข้ามส่วนที่ว่างไว้</p>
              <button
                type="button"
                onClick={() => setWantsToAddMissing('yes')}
                className="text-xs font-semibold text-[#B45309] underline underline-offset-4 hover:text-[#92400E]"
              >
                เติมเพิ่ม
              </button>
            </div>
          )}

          {wantsToAddMissing === 'yes' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-play text-sm sm:text-base font-bold text-[#162033]">
                  เติมข้อมูลที่ว่าง
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    stopMissingVoice();
                    setWantsToAddMissing('no');
                  }}
                  className="rounded-xl border border-[#FDE68A] bg-white px-3 py-1 text-xs font-medium text-[#78350F] hover:bg-[#FEF3C7]"
                >
                  พับเก็บ
                </button>
              </div>

              {voiceError && (
                <p className="mt-3 rounded-xl border border-[#FECACA] bg-white px-3.5 py-2 text-xs text-[#B91C1C]">
                  {voiceError}
                </p>
              )}

              <div className="mt-3 space-y-3">
                {missingSituation && (
                  <div className="rounded-2xl border border-[#FDE68A] bg-white p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-[#162033]">
                        1. สถานการณ์
                      </label>
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={() => toggleMissingVoice('situation')}
                          aria-label={listeningField === 'situation' ? 'หยุดพูด' : 'พูด'}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-white ${
                            listeningField === 'situation'
                              ? 'animate-pulse bg-[#DC2626]'
                              : 'bg-gradient-to-br from-[#F97316] to-[#E11D48]'
                          }`}
                        >
                          {listeningField === 'situation' ? (
                            <Square className="h-3 w-3 fill-current" />
                          ) : (
                            <Mic className="h-3.5 w-3.5" />
                          )}
                          <span>{listeningField === 'situation' ? 'หยุด' : 'พูด'}</span>
                        </button>
                      )}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={draftSituation}
                        onChange={(e) => setDraftSituation(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && draftSituation.trim()) {
                            stopMissingVoice();
                            onChange({ ...reflection, situation: draftSituation.trim() });
                          }
                        }}
                        placeholder="พิมพ์สถานการณ์..."
                        className="min-w-0 flex-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-1.5 text-xs text-[#162033] focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!draftSituation.trim()}
                        onClick={() => {
                          stopMissingVoice();
                          onChange({ ...reflection, situation: draftSituation.trim() });
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#3B5BDB] px-3 py-1 text-xs font-semibold text-white hover:bg-[#2F4AC2] disabled:opacity-45"
                      >
                        <Check className="h-3.5 w-3.5" />
                        บันทึก
                      </button>
                    </div>
                  </div>
                )}

                {missingThoughts && (
                  <div className="rounded-2xl border border-[#FDE68A] bg-white p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-[#162033]">
                        2. ความคิดที่ผุดขึ้น
                      </label>
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={() => toggleMissingVoice('automatic_thoughts')}
                          aria-label={listeningField === 'automatic_thoughts' ? 'หยุดพูด' : 'พูด'}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-white ${
                            listeningField === 'automatic_thoughts'
                              ? 'animate-pulse bg-[#DC2626]'
                              : 'bg-gradient-to-br from-[#F97316] to-[#E11D48]'
                          }`}
                        >
                          {listeningField === 'automatic_thoughts' ? (
                            <Square className="h-3 w-3 fill-current" />
                          ) : (
                            <Mic className="h-3.5 w-3.5" />
                          )}
                          <span>{listeningField === 'automatic_thoughts' ? 'หยุด' : 'พูด'}</span>
                        </button>
                      )}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={draftThoughts}
                        onChange={(e) => setDraftThoughts(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && draftThoughts.trim()) {
                            stopMissingVoice();
                            onChange({ ...reflection, automatic_thoughts: draftThoughts.trim() });
                          }
                        }}
                        placeholder="พิมพ์ความคิด..."
                        className="min-w-0 flex-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-1.5 text-xs text-[#162033] focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!draftThoughts.trim()}
                        onClick={() => {
                          stopMissingVoice();
                          onChange({ ...reflection, automatic_thoughts: draftThoughts.trim() });
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#4338CA] px-3 py-1 text-xs font-semibold text-white hover:bg-[#3730A3] disabled:opacity-45"
                      >
                        <Check className="h-3.5 w-3.5" />
                        บันทึก
                      </button>
                    </div>
                  </div>
                )}

                {missingThoughtBelief && (
                  <div className="rounded-2xl border border-[#C7D4F4] bg-white p-3.5">
                    <p className="text-xs font-semibold text-[#162033]">
                      เชื่อความคิดนี้กี่ %?
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {[10, 30, 50, 70, 85, 100].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => onChange({ ...reflection, thought_belief_percent: pct })}
                          className="min-h-[34px] rounded-xl border border-[#C7D4F4] bg-[#EEF4FF] px-3 py-1 text-xs font-semibold text-[#2B4ACB] hover:bg-[#3B5BDB] hover:text-white"
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {missingAnyEmotion && (
                  <div className="rounded-2xl border border-[#FDE68A] bg-white p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#162033]">
                        3. อารมณ์ (/10)
                      </p>
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={() => toggleMissingVoice('newEmotionLabel')}
                          aria-label={listeningField === 'newEmotionLabel' ? 'หยุดพูด' : 'พูด'}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-white ${
                            listeningField === 'newEmotionLabel'
                              ? 'animate-pulse bg-[#DC2626]'
                              : 'bg-gradient-to-br from-[#F97316] to-[#E11D48]'
                          }`}
                        >
                          {listeningField === 'newEmotionLabel' ? (
                            <Square className="h-3 w-3 fill-current" />
                          ) : (
                            <Mic className="h-3.5 w-3.5" />
                          )}
                          <span>{listeningField === 'newEmotionLabel' ? 'หยุด' : 'พูด'}</span>
                        </button>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {['กังวล', 'เศร้า', 'โกรธ', 'เหนื่อยใจ', 'กดดัน', 'สับสน'].map((label) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => handleAddEmotion(label, newEmotionScore10)}
                          className="rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-2.5 py-1 text-xs font-medium text-[#334155] hover:border-[#D97706] hover:bg-[#FFFBEB]"
                        >
                          + {label}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={newEmotionLabel}
                        onChange={(e) => setNewEmotionLabel(e.target.value)}
                        placeholder="อารมณ์อื่นๆ..."
                        className="min-w-[140px] flex-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-1.5 text-xs text-[#162033]"
                      />
                      <select
                        value={newEmotionScore10}
                        onChange={(e) => setNewEmotionScore10(Number(e.target.value))}
                        aria-label="คะแนนความรู้สึกเต็ม 10"
                        className="rounded-lg border border-[#DCE4F2] bg-white px-2 py-1.5 text-xs font-semibold text-[#162033]"
                      >
                        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                          <option key={n} value={n}>
                            {n}/10
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!newEmotionLabel.trim()}
                        onClick={() => {
                          stopMissingVoice();
                          handleAddEmotion(newEmotionLabel, newEmotionScore10);
                        }}
                        className="rounded-xl bg-[#D97706] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#B45309] disabled:opacity-45"
                      >
                        เพิ่ม
                      </button>
                    </div>
                  </div>
                )}

                {unratedEmotions.map(({ em, idx }) => (
                  <div
                    key={`${em.label}-${idx}`}
                    className="rounded-2xl border border-[#FDE68A] bg-white p-3.5"
                  >
                    <p className="text-xs font-semibold text-[#162033]">
                      ระดับ &ldquo;{em.label}&rdquo; (/10)
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => (
                        <button
                          key={score}
                          type="button"
                          onClick={() => handleEmotionScore10(idx, score)}
                          className="min-h-[32px] min-w-[32px] rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-2 text-xs font-semibold text-[#92400E] hover:bg-[#D97706] hover:text-white"
                        >
                          {score}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

                {missingPhysical && (
                  <div className="rounded-2xl border border-[#CBE7DF] bg-white p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#162033]">
                        4. อาการทางกาย
                      </p>
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={() => toggleMissingVoice('physical_sensations')}
                          aria-label={listeningField === 'physical_sensations' ? 'หยุดพูด' : 'พูด'}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-white ${
                            listeningField === 'physical_sensations'
                              ? 'animate-pulse bg-[#DC2626]'
                              : 'bg-gradient-to-br from-[#F97316] to-[#E11D48]'
                          }`}
                        >
                          {listeningField === 'physical_sensations' ? (
                            <Square className="h-3 w-3 fill-current" />
                          ) : (
                            <Mic className="h-3.5 w-3.5" />
                          )}
                          <span>{listeningField === 'physical_sensations' ? 'หยุด' : 'พูด'}</span>
                        </button>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={draftPhysical}
                        onChange={(e) => setDraftPhysical(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && draftPhysical.trim()) {
                            stopMissingVoice();
                            onChange({
                              ...reflection,
                              physical_sensations: draftPhysical.trim(),
                            });
                          }
                        }}
                        placeholder="พิมพ์อาการ..."
                        className="min-w-[160px] flex-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-1.5 text-xs text-[#162033]"
                      />
                      <button
                        type="button"
                        disabled={!draftPhysical.trim()}
                        onClick={() => {
                          stopMissingVoice();
                          onChange({
                            ...reflection,
                            physical_sensations: draftPhysical.trim(),
                          });
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#0F766E] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0D625B] disabled:opacity-45"
                      >
                        <Check className="h-3.5 w-3.5" />
                        บันทึก
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          stopMissingVoice();
                          onChange({
                            ...reflection,
                            physical_sensations: 'ไม่มีอาการทางกายชัดเจน',
                          });
                        }}
                        className="rounded-xl border border-[#CBE7DF] bg-[#F2FBF8] px-3 py-1 text-xs font-medium text-[#0F766E] hover:bg-[#D1FAE5]"
                      >
                        ไม่มีอาการ
                      </button>
                    </div>
                  </div>
                )}

                {missingBehavior && (
                  <div className="rounded-2xl border border-[#DDD6FE] bg-white p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#162033]">
                        5. การกระทำ
                      </p>
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={() => toggleMissingVoice('behaviors_or_urges')}
                          aria-label={listeningField === 'behaviors_or_urges' ? 'หยุดพูด' : 'พูด'}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-white ${
                            listeningField === 'behaviors_or_urges'
                              ? 'animate-pulse bg-[#DC2626]'
                              : 'bg-gradient-to-br from-[#F97316] to-[#E11D48]'
                          }`}
                        >
                          {listeningField === 'behaviors_or_urges' ? (
                            <Square className="h-3 w-3 fill-current" />
                          ) : (
                            <Mic className="h-3.5 w-3.5" />
                          )}
                          <span>{listeningField === 'behaviors_or_urges' ? 'หยุด' : 'พูด'}</span>
                        </button>
                      )}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={draftBehaviors}
                        onChange={(e) => setDraftBehaviors(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && draftBehaviors.trim()) {
                            stopMissingVoice();
                            onChange({
                              ...reflection,
                              behaviors_or_urges: draftBehaviors.trim(),
                            });
                          }
                        }}
                        placeholder="พิมพ์การกระทำหรือวิธีจัดการ..."
                        className="min-w-0 flex-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-1.5 text-xs text-[#162033]"
                      />
                      <button
                        type="button"
                        disabled={!draftBehaviors.trim()}
                        onClick={() => {
                          stopMissingVoice();
                          onChange({
                            ...reflection,
                            behaviors_or_urges: draftBehaviors.trim(),
                          });
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#6D28D9] px-3 py-1 text-xs font-semibold text-white hover:bg-[#5B21B6] disabled:opacity-45"
                      >
                        <Check className="h-3.5 w-3.5" />
                        บันทึก
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
