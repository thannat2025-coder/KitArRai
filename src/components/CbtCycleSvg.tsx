import React, { useEffect, useRef, useState } from 'react';
import {
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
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
  subtitle: string;
  activeClass: string;
}[] = [
  {
    key: 'situation',
    title: 'สถานการณ์',
    subtitle: 'สิ่งที่เกิดขึ้นรอบตัว',
    activeClass: 'bg-[#3B5BDB] text-white',
  },
  {
    key: 'automatic_thoughts',
    title: 'ความคิดที่ผุดขึ้น',
    subtitle: 'เสียงในใจหรือมุมมองแรก',
    activeClass: 'bg-[#4338CA] text-white',
  },
  {
    key: 'cognitive_biases',
    title: 'อคติทางความคิด',
    subtitle: 'ทางลัดความคิดที่อาจทำงานอยู่',
    activeClass: 'bg-[#BE123C] text-white',
  },
  {
    key: 'emotions',
    title: 'ความรู้สึกและระดับ',
    subtitle: 'ปรับระดับความเข้มข้นได้เอง',
    activeClass: 'bg-[#D97706] text-white',
  },
  {
    key: 'physical_sensations',
    title: 'อาการทางกาย',
    subtitle: 'สัญญาณที่ร่างกายบอก',
    activeClass: 'bg-[#0F766E] text-white',
  },
  {
    key: 'behaviors_or_urges',
    title: 'การกระทำ / แรงกระตุ้น',
    subtitle: 'สิ่งที่ทำลงไปหรืออยากทำ',
    activeClass: 'bg-[#6D28D9] text-white',
  },
];

function wrapPreview(text: string, max = 46): string {
  if (!text) return 'ยังไม่ได้ระบุ';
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
  rightSidebarExtra,
}) => {
  const [selectedNode, setSelectedNode] = useState<CycleNodeKey>('automatic_thoughts');
  const [showLearnMore, setShowLearnMore] = useState(false);
  const [newEmotionLabel, setNewEmotionLabel] = useState('');
  const [newEmotionScore10, setNewEmotionScore10] = useState<number>(5);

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
            return s10 !== null ? `${e.label} (${s10}/10)` : `${e.label} (ยังไม่ให้คะแนน)`;
          })
          .join(' · ')
      : 'ยังไม่ได้ระบุอารมณ์';

  const biasSvgPreview =
    biases.length > 0
      ? biases.length > 1
        ? `${wrapPreview(biases[0].name_th.split('(')[0].trim(), 20)} (+${biases.length - 1})`
        : wrapPreview(biases[0].name_th.split('(')[0].trim(), 25)
      : 'ยังไม่พบเด่นชัด (แตะเพื่อเพิ่ม)';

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
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-play text-base font-bold text-[#162033]">
              แผนภาพเชื่อมโยงความคิด อคติทางความคิด อารมณ์ ร่างกาย และการกระทำ
            </h3>
            <span className="text-xs text-[#4A5873]">แตะที่แต่ละกล่องเพื่อแก้ไข</span>
          </div>

          <div className="w-full overflow-x-auto">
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
                  1. สถานการณ์ที่เกิดขึ้น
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
                <text x="155" y="174" textAnchor="middle" fontSize="13" fontWeight="700" fill="#3730A3">
                  2. ความคิดที่ผุดขึ้นในใจ
                </text>
                <text x="155" y="201" textAnchor="middle" fontSize="13" fill="#162033">
                  {wrapPreview(reflection.automatic_thoughts, 28)}
                </text>
                <text x="155" y="224" textAnchor="middle" fontSize="11" fill="#4338CA">
                  {reflection.thought_belief_percent !== null &&
                  reflection.thought_belief_percent !== undefined
                    ? `เชื่อความคิดนี้ ${reflection.thought_belief_percent}%`
                    : '(ยังไม่ระบุ % ความเชื่อ · แตะเพื่อเพิ่ม)'}
                </text>
              </g>

              {/* Node 2B: Cognitive Biases Lens (Center Bridge) */}
              <g onClick={() => setSelectedNode('cognitive_biases')} className="cursor-pointer" role="button" tabIndex={0}>
                <rect
                  x="230"
                  y="252"
                  width="260"
                  height="92"
                  rx="18"
                  fill={selectedNode === 'cognitive_biases' ? '#FFE4E6' : '#FFF1F2'}
                  stroke="#BE123C"
                  strokeWidth={selectedNode === 'cognitive_biases' ? '2.5' : '1.6'}
                  strokeDasharray={biases.length === 0 ? '5 3' : undefined}
                />
                <text x="360" y="277" textAnchor="middle" fontSize="13" fontWeight="700" fill="#BE123C">
                  เลนส์อคติทางความคิด ({biases.length})
                </text>
                <text x="360" y="303" textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#162033">
                  {biasSvgPreview}
                </text>
                <text x="360" y="326" textAnchor="middle" fontSize="11" fill="#9F1239">
                  Cognitive Biases · แตะเพื่อดูหรือปรับแก้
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
                <text x="565" y="174" textAnchor="middle" fontSize="13" fontWeight="700" fill="#B45309">
                  3. อารมณ์และคะแนน (เต็ม 10)
                </text>
                <text x="565" y="201" textAnchor="middle" fontSize="13" fill="#162033">
                  {wrapPreview(emotionSummary, 28)}
                </text>
                <text x="565" y="224" textAnchor="middle" fontSize="11" fill="#B45309">
                  (แตะเพื่อปรับคะแนน 0–10)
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
                <text x="157" y="402" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0F766E">
                  4. อาการทางร่างกาย
                </text>
                <text x="157" y="430" textAnchor="middle" fontSize="13" fill="#162033">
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
                <text x="562" y="402" textAnchor="middle" fontSize="13" fontWeight="700" fill="#5B21B6">
                  5. การกระทำหรือแรงกระตุ้น
                </text>
                <text x="562" y="430" textAnchor="middle" fontSize="13" fill="#162033">
                  {wrapPreview(reflection.behaviors_or_urges, 30)}
                </text>
              </g>
            </svg>
          </div>

          {/* Cognitive Biases Quick Strip directly visible under the diagram */}
          <div className="mt-4 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2]/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Brain className="h-4 w-4 text-[#BE123C]" />
                <h4 className="font-play text-sm font-bold text-[#162033]">
                  อคติทางความคิด (Cognitive Biases) ที่สังเกตได้จากเรื่องนี้
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNode('cognitive_biases')}
                className="text-xs font-semibold text-[#BE123C] hover:underline"
              >
                แก้ไข / เพิ่มเอง →
              </button>
            </div>

            {biases.length === 0 ? (
              <p className="mt-2 text-xs text-[#4A5873]">
                ยังไม่พบรูปแบบอคติทางความคิดเด่นชัดในข้อความนี้ หรือคุณสามารถกด &ldquo;แก้ไข / เพิ่มเอง&rdquo; เพื่อสำรวจรูปแบบความคิดที่ใช้บ่อยได้
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                {biases.map((bias, idx) => (
                  <div
                    key={`${bias.name_th}-${idx}`}
                    className="rounded-xl border border-[#FECDD3] bg-white p-3"
                  >
                    <p className="text-xs font-bold text-[#9F1239]">{bias.name_th}</p>
                    {bias.clue_from_text && (
                      <p className="mt-1 text-xs text-[#4A5873]">
                        <span className="font-semibold text-[#162033]">สัญญาณจากเรื่อง:</span>{' '}
                        {bias.clue_from_text}
                      </p>
                    )}
                    {bias.gentle_reframe_question && (
                      <p className="mt-1 text-xs text-[#0F766E]">
                        <span className="font-semibold">คำถามชวนสังเกต:</span>{' '}
                        {bias.gentle_reframe_question}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-3 border-t border-[#E8EDF7] pt-3">
            <button
              type="button"
              onClick={() => setShowLearnMore((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3B5BDB] hover:underline"
            >
              {showLearnMore ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              เรียนรู้เพิ่มเติมเกี่ยวกับหลักการของแผนภาพและอคติทางความคิด
            </button>
            {showLearnMore && (
              <p className="mt-2 text-xs leading-relaxed text-[#4A5873]">
                แผนภาพนี้อ้างอิงจากแนวคิด <strong>CBT 5-Part Model</strong> ที่มองว่าสถานการณ์ ความคิด อารมณ์ อาการทางกาย
                และพฤติกรรมเชื่อมโยงถึงกัน ส่วน <strong>อคติทางความคิด (Cognitive Biases)</strong> ไม่ใช่ความผิดพลาดของตัวคุณ
                แต่เป็น &ldquo;ทางลัดการคิดอัตโนมัติ&rdquo; ที่สมองสร้างขึ้นเวลาเครียด การรู้ทันชื่อของมันช่วยให้ใจถอยออกมาสังเกตได้ง่ายขึ้น
              </p>
            )}
          </div>
          </div>

          {belowDiagramExtra}
        </div>

        {/* Right Column: User Agency Direct Editor Panel at Top + Safe Place Gacha below it */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          <div className="rounded-3xl border border-[#DCE4F2] bg-white p-5 sm:p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <Edit3 className="h-4 w-4 text-[#3B5BDB]" />
              <h3 className="font-play text-base font-bold text-[#162033]">
                ปรับแก้ข้อความ อคติทางความคิด และระดับอารมณ์
              </h3>
            </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {NODE_META.map((node) => (
              <button
                key={node.key}
                type="button"
                onClick={() => setSelectedNode(node.key)}
                className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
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
              <div className="space-y-4">
                <p className="text-xs text-[#4A5873]">
                  ระบุความรู้สึกที่มีจริงและให้คะแนน 0–10 (เต็ม 10) ได้ตามความรู้สึกของคุณ
                </p>
                {reflection.emotions.length === 0 ? (
                  <p className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
                    ยังไม่ได้ระบุอารมณ์ในบันทึกนี้ คุณสามารถเพิ่มความรู้สึกด้านล่างได้เลย
                  </p>
                ) : (
                  reflection.emotions.map((em, idx) => {
                    const score10 = getEmotionScore10(em);
                    return (
                      <div key={idx} className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB]/60 p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={em.label}
                            onChange={(e) => handleEmotionLabel(idx, e.target.value)}
                            aria-label={`ชื่ออารมณ์ที่ ${idx + 1}`}
                            className="w-40 rounded-lg border border-[#DCE4F2] bg-white px-2.5 py-1 text-sm font-medium text-[#162033]"
                          />
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-[#B45309] tabular-nums">
                              {score10 !== null ? `${score10}/10` : 'ยังไม่ให้คะแนน'}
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
                          aria-label={`ระดับความเข้มข้นของ ${em.label} (เต็ม 10)`}
                          className="mt-2.5 w-full accent-[#D97706]"
                        />
                        <div className="mt-1 flex justify-between text-[10px] text-[#78350F]">
                          <span>0 (ไม่รู้สึก)</span>
                          <span>5 (ปานกลาง)</span>
                          <span>10 (มากที่สุด)</span>
                        </div>
                      </div>
                    );
                  })
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newEmotionLabel}
                    onChange={(e) => setNewEmotionLabel(e.target.value)}
                    placeholder="เพิ่มความรู้สึก (เช่น กังวล, เศร้า)..."
                    className="flex-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-1.5 text-xs text-[#162033]"
                  />
                  <button
                    type="button"
                    disabled={!newEmotionLabel.trim()}
                    onClick={() => handleAddEmotion(newEmotionLabel, newEmotionScore10)}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#D97706] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#B45309] disabled:opacity-45"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    เพิ่ม
                  </button>
                </div>
              </div>
            ) : selectedNode === 'cognitive_biases' ? (
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-[#4A5873]">
                  อคติทางความคิดเป็นเพียง &ldquo;ข้อสมมติฐาน&rdquo; ว่าสมองอาจกำลังมองผ่านเลนส์ใดอยู่ คุณแก้ไข ลบออก หรือเพิ่มรูปแบบที่ตรงกับตัวเองได้เลย
                </p>

                {biases.map((bias, idx) => (
                  <div key={idx} className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2]/50 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={bias.name_th}
                        onChange={(e) => handleUpdateBias(idx, { name_th: e.target.value })}
                        placeholder="ชื่ออคติทางความคิด"
                        className="w-full rounded-lg border border-[#DCE4F2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#9F1239]"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveBias(idx)}
                        aria-label="ลบอคติทางความคิดนี้"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#FECACA] bg-white text-[#B91C1C] hover:bg-[#FEF2F2]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={bias.clue_from_text}
                      onChange={(e) => handleUpdateBias(idx, { clue_from_text: e.target.value })}
                      placeholder="ประโยคหรือบริบทที่ชวนให้สังเกต"
                      className="w-full rounded-lg border border-[#DCE4F2] bg-white px-2.5 py-1.5 text-xs text-[#162033]"
                    />
                    <textarea
                      rows={2}
                      value={bias.gentle_reframe_question}
                      onChange={(e) =>
                        handleUpdateBias(idx, { gentle_reframe_question: e.target.value })
                      }
                      placeholder="คำถามชวนสำรวจมุมมองอย่างอ่อนโยน"
                      className="w-full rounded-lg border border-[#DCE4F2] bg-white px-2.5 py-1.5 text-xs text-[#0F766E]"
                    />
                  </div>
                ))}

                <div>
                  <p className="text-xs font-semibold text-[#162033]">
                    เพิ่มรูปแบบอคติทางความคิดที่พบบ่อย:
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {COGNITIVE_BIAS_PRESETS.map((preset) => {
                      const alreadyAdded = biases.some((b) => b.name_th === preset.name_th);
                      return (
                        <button
                          key={preset.name_th}
                          type="button"
                          disabled={alreadyAdded}
                          onClick={() => handleAddPresetBias(preset.name_th, preset.defaultQuestion)}
                          title={preset.shortDescription}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-2.5 py-1.5 text-xs text-[#334155] hover:border-[#BE123C] hover:bg-[#FFF1F2] disabled:opacity-45"
                        >
                          <Plus className="h-3 w-3 text-[#BE123C]" />
                          {preset.name_th.split('(')[0].trim()}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-semibold text-[#162033]">
                    {NODE_META.find((n) => n.key === selectedNode)?.title}
                  </label>
                  <p className="mt-0.5 text-xs text-[#4A5873]">
                    {NODE_META.find((n) => n.key === selectedNode)?.subtitle}
                  </p>
                  <textarea
                    rows={4}
                    value={reflection[selectedNode]}
                    placeholder="ยังไม่ได้ระบุในบันทึก (พิมพ์เพิ่มเติมตรงนี้ได้)"
                    onChange={(e) =>
                      onChange({
                        ...reflection,
                        [selectedNode]: e.target.value,
                      })
                    }
                    className="mt-2.5 w-full rounded-2xl border border-[#CBD5E1] bg-[#F8FAFD] p-3.5 text-sm leading-relaxed text-[#162033] focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                  />
                </div>

                {selectedNode === 'automatic_thoughts' && (
                  <div className="rounded-2xl border border-[#C7D4F4] bg-[#EEF4FF]/60 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#162033]">
                        เชื่อความคิดนี้กี่เปอร์เซ็นต์ (เต็ม 100%)
                      </span>
                      <span className="font-mono text-xs font-bold text-[#3B5BDB] tabular-nums">
                        {reflection.thought_belief_percent !== null &&
                        reflection.thought_belief_percent !== undefined
                          ? `${reflection.thought_belief_percent}%`
                          : 'ยังไม่ระบุ'}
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

          {rightSidebarExtra}
        </div>
      </div>

      {/* 3. Reflective Mirror Summary */}
      <div className="rounded-3xl border border-[#DCE4F2] bg-white p-6 sm:p-7 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A5873]">
              <span className="inline-flex items-center gap-1 font-medium text-[#0F766E]">
                <ShieldCheck className="h-3.5 w-3.5" />
                ปิดบังตัวตนอัตโนมัติก่อนวิเคราะห์ {autoMaskedCount} รายการ
              </span>
              <span aria-hidden="true">·</span>
              <span>สกัดเฉพาะสิ่งที่คุณเล่าจริง (ไม่แต่งเติมเพิ่มเอง)</span>
            </div>
            <h2 className="font-play mt-1.5 text-xl font-bold text-[#162033]">
              KitArRai เรียบเรียงความคิดจากเรื่องราวของคุณ
            </h2>
          </div>

          {hasMappingTable && (
            <button
              type="button"
              onClick={() => onToggleRehydrate(!rehydrateEnabled)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3.5 py-1.5 text-xs font-medium text-[#162033] hover:bg-[#EEF4FF] shrink-0"
            >
              {rehydrateEnabled ? (
                <>
                  <EyeOff className="h-3.5 w-3.5 text-[#3B5BDB]" />
                  แสดงเป็นรหัสปิดบังตัวตน
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5 text-[#3B5BDB]" />
                  แทนชื่อจริงคืนเฉพาะบนเครื่อง
                </>
              )}
            </button>
          )}
        </div>

        <p className="mt-4 text-base leading-relaxed text-[#1E293B]">
          {reflection.empathic_reflection}
        </p>

        {reflection.gentle_next_step && (
          <div className="mt-4 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4">
            <div className="text-xs font-semibold text-[#B45309]">
              ก้าวเล็กๆ ที่อาจช่วยประคับประคองใจ
            </div>
            <p className="mt-1 text-sm leading-relaxed text-[#451A03]">
              {reflection.gentle_next_step}
            </p>
          </div>
        )}
      </div>

      {/* 4. Opt-in Question for Incomplete 5-Part CBT (Ask First -> Then Type or Voice Record) */}
      {hasIncompleteCbt && (
        <div className="rounded-3xl border border-[#FDE68A] bg-[#FFFBEB]/90 p-5 sm:p-6 shadow-sm">
          {wantsToAddMissing === 'ask' && (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" />
                <div>
                  <h3 className="font-play text-base font-bold text-[#162033]">
                    มีข้อมูลบางส่วนใน 5-Part CBT ที่ยังไม่ได้ระบุ — คุณอยากบันทึกเพิ่มเติมไหม?
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#78350F]">
                    ระบบไม่แต่งเติมข้อมูลแทนคุณ ส่วนที่ยังว่างอยู่ตอนนี้: {missingSummaryLabels.join(' · ')}
                  </p>
                  <p className="mt-1 text-xs text-[#4A5873]">
                    หากอยากเติมให้ครบ คุณสามารถเลือก <strong>พิมพ์กรอกเพิ่ม</strong> หรือ <strong>พูดบันทึกเพิ่ม</strong> ได้เลย
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setWantsToAddMissing('yes')}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#D97706] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#B45309]"
                >
                  <Mic className="h-4 w-4" />
                  อยากบันทึกเพิ่ม (กรอก / พูด)
                </button>
                <button
                  type="button"
                  onClick={() => setWantsToAddMissing('no')}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#FDE68A] bg-white px-4 py-2 text-xs font-medium text-[#78350F] hover:bg-[#FEF3C7]"
                >
                  ยังไม่ต้องการ / ข้ามไว้ก่อน
                </button>
              </div>
            </div>
          )}

          {wantsToAddMissing === 'no' && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[#78350F]">
                ข้ามการบันทึกข้อมูลที่ยังไม่ได้ระบุไว้ก่อน (ส่วนที่ยังว่างจะแสดงเป็น “ยังไม่ระบุ”)
              </p>
              <button
                type="button"
                onClick={() => setWantsToAddMissing('yes')}
                className="self-start text-xs font-semibold text-[#B45309] underline underline-offset-4 hover:text-[#92400E] sm:self-auto"
              >
                เปลี่ยนใจ · เปิดบันทึกข้อมูลที่ขาดเพิ่ม
              </button>
            </div>
          )}

          {wantsToAddMissing === 'yes' && (
            <>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" />
                  <div>
                    <h3 className="font-play text-base font-bold text-[#162033]">
                      เติมข้อมูลที่ยังขาดใน 5-Part CBT (พิมพ์กรอกเพิ่ม หรือกดปุ่มไมโครโฟนเพื่อพูดบันทึกเพิ่ม)
                    </h3>
                    <p className="mt-0.5 text-xs text-[#78350F]">
                      เติมเฉพาะข้อที่คุณสะดวกได้เลย หรือกดหยุดไว้ก่อนเมื่อพูดเสร็จแล้วกดบันทึกข้อนั้นๆ
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopMissingVoice();
                    setWantsToAddMissing('no');
                  }}
                  className="self-start rounded-xl border border-[#FDE68A] bg-white px-3 py-1.5 text-xs font-medium text-[#78350F] hover:bg-[#FEF3C7] shrink-0"
                >
                  พับเก็บไว้ก่อน
                </button>
              </div>

              {voiceError && (
                <p className="mt-3 rounded-xl border border-[#FECACA] bg-white px-3.5 py-2 text-xs text-[#B91C1C]">
                  {voiceError}
                </p>
              )}

              <div className="mt-4 space-y-4">
                {missingSituation && (
                  <div className="rounded-2xl border border-[#FDE68A] bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-[#162033]">
                        1. วันนี้เจอสถานการณ์หรือเหตุการณ์อะไรมาบ้าง?
                      </label>
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={() => toggleMissingVoice('situation')}
                          className="inline-flex items-center gap-2 text-xs font-semibold"
                        >
                          <span
                            className={`flex h-10 w-10 items-center justify-center rounded-full text-white shadow-xs transition-all ${
                              listeningField === 'situation'
                                ? 'animate-pulse bg-[#DC2626] ring-3 ring-[#FECACA]'
                                : 'bg-gradient-to-br from-[#F97316] to-[#E11D48] ring-3 ring-[#FFEDD5] hover:scale-105'
                            }`}
                          >
                            {listeningField === 'situation' ? (
                              <Square className="h-3.5 w-3.5 fill-current" />
                            ) : (
                              <Mic className="h-4 w-4" />
                            )}
                          </span>
                          <span className={listeningField === 'situation' ? 'text-[#DC2626]' : 'text-[#9A3412]'}>
                            {listeningField === 'situation' ? 'กำลังฟัง... แตะหยุด' : 'กดพูดเพิ่ม'}
                          </span>
                        </button>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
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
                        placeholder="พิมพ์สถานการณ์ หรือกดปุ่มพูดบันทึกเพิ่ม..."
                        className="min-w-[200px] flex-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-2 text-sm text-[#162033] focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!draftSituation.trim()}
                        onClick={() => {
                          stopMissingVoice();
                          onChange({ ...reflection, situation: draftSituation.trim() });
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#3B5BDB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2F4AC2] disabled:opacity-45"
                      >
                        <Check className="h-3.5 w-3.5" />
                        บันทึกข้อนี้
                      </button>
                    </div>
                  </div>
                )}

                {missingThoughts && (
                  <div className="rounded-2xl border border-[#FDE68A] bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-[#162033]">
                        2. ตอนนั้นมีความคิดหรือเสียงในใจอะไรผุดขึ้นมาบ้าง?
                      </label>
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={() => toggleMissingVoice('automatic_thoughts')}
                          className="inline-flex items-center gap-2 text-xs font-semibold"
                        >
                          <span
                            className={`flex h-10 w-10 items-center justify-center rounded-full text-white shadow-xs transition-all ${
                              listeningField === 'automatic_thoughts'
                                ? 'animate-pulse bg-[#DC2626] ring-3 ring-[#FECACA]'
                                : 'bg-gradient-to-br from-[#F97316] to-[#E11D48] ring-3 ring-[#FFEDD5] hover:scale-105'
                            }`}
                          >
                            {listeningField === 'automatic_thoughts' ? (
                              <Square className="h-3.5 w-3.5 fill-current" />
                            ) : (
                              <Mic className="h-4 w-4" />
                            )}
                          </span>
                          <span
                            className={
                              listeningField === 'automatic_thoughts' ? 'text-[#DC2626]' : 'text-[#9A3412]'
                            }
                          >
                            {listeningField === 'automatic_thoughts' ? 'กำลังฟัง... แตะหยุด' : 'กดพูดเพิ่ม'}
                          </span>
                        </button>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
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
                        placeholder="เช่น กลัวว่าจะทำพลาด, คิดว่าตัวเองไม่เก่งพอ..."
                        className="min-w-[200px] flex-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-2 text-sm text-[#162033] focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!draftThoughts.trim()}
                        onClick={() => {
                          stopMissingVoice();
                          onChange({ ...reflection, automatic_thoughts: draftThoughts.trim() });
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#4338CA] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#3730A3] disabled:opacity-45"
                      >
                        <Check className="h-3.5 w-3.5" />
                        บันทึกข้อนี้
                      </button>
                    </div>
                  </div>
                )}

                {missingThoughtBelief && (
                  <div className="rounded-2xl border border-[#C7D4F4] bg-white p-4">
                    <p className="text-xs font-semibold text-[#162033]">
                      คุณเชื่อความคิดที่ผุดขึ้นนี้กี่เปอร์เซ็นต์ (เต็ม 100%)?
                    </p>
                    <p className="mt-0.5 text-xs text-[#4A5873]">
                      &ldquo;{reflection.automatic_thoughts}&rdquo;
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {[10, 30, 50, 70, 85, 100].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => onChange({ ...reflection, thought_belief_percent: pct })}
                          className="min-h-[36px] rounded-xl border border-[#C7D4F4] bg-[#EEF4FF] px-3 py-1 text-xs font-semibold text-[#2B4ACB] hover:bg-[#3B5BDB] hover:text-white"
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {missingAnyEmotion && (
                  <div className="rounded-2xl border border-[#FDE68A] bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#162033]">
                        3. ตอนนั้นคุณรู้สึกอะไร และความรู้สึกนั้นให้กี่คะแนน (เต็ม 10)?
                      </p>
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={() => toggleMissingVoice('newEmotionLabel')}
                          className="inline-flex items-center gap-2 text-xs font-semibold"
                        >
                          <span
                            className={`flex h-10 w-10 items-center justify-center rounded-full text-white shadow-xs transition-all ${
                              listeningField === 'newEmotionLabel'
                                ? 'animate-pulse bg-[#DC2626] ring-3 ring-[#FECACA]'
                                : 'bg-gradient-to-br from-[#F97316] to-[#E11D48] ring-3 ring-[#FFEDD5] hover:scale-105'
                            }`}
                          >
                            {listeningField === 'newEmotionLabel' ? (
                              <Square className="h-3.5 w-3.5 fill-current" />
                            ) : (
                              <Mic className="h-4 w-4" />
                            )}
                          </span>
                          <span
                            className={
                              listeningField === 'newEmotionLabel' ? 'text-[#DC2626]' : 'text-[#9A3412]'
                            }
                          >
                            {listeningField === 'newEmotionLabel' ? 'กำลังฟัง... แตะหยุด' : 'กดพูดชื่ออารมณ์'}
                          </span>
                        </button>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {['กังวล', 'เศร้า', 'โกรธ', 'เหนื่อยใจ', 'กดดัน', 'สับสน'].map((label) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => handleAddEmotion(label, newEmotionScore10)}
                          className="rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-1 text-xs font-medium text-[#334155] hover:border-[#D97706] hover:bg-[#FFFBEB]"
                        >
                          + {label} ({newEmotionScore10}/10)
                        </button>
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={newEmotionLabel}
                        onChange={(e) => setNewEmotionLabel(e.target.value)}
                        placeholder="หรือพิมพ์ / พูดความรู้สึกเอง..."
                        className="min-w-[160px] flex-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-1.5 text-xs text-[#162033]"
                      />
                      <label className="flex items-center gap-1.5 text-xs text-[#4A5873]">
                        <span>คะแนน:</span>
                        <select
                          value={newEmotionScore10}
                          onChange={(e) => setNewEmotionScore10(Number(e.target.value))}
                          className="rounded-lg border border-[#DCE4F2] bg-white px-2 py-1 text-xs font-semibold text-[#162033]"
                        >
                          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                            <option key={n} value={n}>
                              {n}/10
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        disabled={!newEmotionLabel.trim()}
                        onClick={() => {
                          stopMissingVoice();
                          handleAddEmotion(newEmotionLabel, newEmotionScore10);
                        }}
                        className="rounded-xl bg-[#D97706] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#B45309] disabled:opacity-45"
                      >
                        เพิ่มความรู้สึก
                      </button>
                    </div>
                  </div>
                )}

                {unratedEmotions.map(({ em, idx }) => (
                  <div
                    key={`${em.label}-${idx}`}
                    className="rounded-2xl border border-[#FDE68A] bg-white p-4"
                  >
                    <p className="text-xs font-semibold text-[#162033]">
                      ความรู้สึก &ldquo;{em.label}&rdquo; ตอนนี้ให้กี่คะแนน (เต็ม 10)?
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => (
                        <button
                          key={score}
                          type="button"
                          onClick={() => handleEmotionScore10(idx, score)}
                          className="min-h-[34px] min-w-[36px] rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-2 text-xs font-semibold text-[#92400E] hover:bg-[#D97706] hover:text-white"
                        >
                          {score}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

                {missingPhysical && (
                  <div className="rounded-2xl border border-[#CBE7DF] bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#162033]">
                        4. ตอนนั้นร่างกายมีอาการอะไรบ้างไหม (เช่น ใจเต้นเร็ว ตึงบ่า แน่นหน้าอก)?
                      </p>
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={() => toggleMissingVoice('physical_sensations')}
                          className="inline-flex items-center gap-2 text-xs font-semibold"
                        >
                          <span
                            className={`flex h-10 w-10 items-center justify-center rounded-full text-white shadow-xs transition-all ${
                              listeningField === 'physical_sensations'
                                ? 'animate-pulse bg-[#DC2626] ring-3 ring-[#FECACA]'
                                : 'bg-gradient-to-br from-[#F97316] to-[#E11D48] ring-3 ring-[#FFEDD5] hover:scale-105'
                            }`}
                          >
                            {listeningField === 'physical_sensations' ? (
                              <Square className="h-3.5 w-3.5 fill-current" />
                            ) : (
                              <Mic className="h-4 w-4" />
                            )}
                          </span>
                          <span
                            className={
                              listeningField === 'physical_sensations' ? 'text-[#DC2626]' : 'text-[#9A3412]'
                            }
                          >
                            {listeningField === 'physical_sensations' ? 'กำลังฟัง... แตะหยุด' : 'กดพูดเพิ่ม'}
                          </span>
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
                        placeholder="พิมพ์อาการทางกาย หรือกดปุ่มพูดบันทึกเพิ่ม..."
                        className="min-w-[200px] flex-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-2 text-xs text-[#162033]"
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
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D625B] disabled:opacity-45"
                      >
                        <Check className="h-3.5 w-3.5" />
                        บันทึกข้อนี้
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
                        className="rounded-xl border border-[#CBE7DF] bg-[#F2FBF8] px-3 py-1.5 text-xs font-medium text-[#0F766E] hover:bg-[#D1FAE5]"
                      >
                        ไม่มีอาการทางกายชัดเจน
                      </button>
                    </div>
                  </div>
                )}

                {missingBehavior && (
                  <div className="rounded-2xl border border-[#DDD6FE] bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#162033]">
                        5. ตอนนั้นคุณทำอะไรลงไป หรือจัดการความคิดและอารมณ์นั้นยังไงบ้าง?
                      </p>
                      {speechSupported && (
                        <button
                          type="button"
                          onClick={() => toggleMissingVoice('behaviors_or_urges')}
                          className="inline-flex items-center gap-2 text-xs font-semibold"
                        >
                          <span
                            className={`flex h-10 w-10 items-center justify-center rounded-full text-white shadow-xs transition-all ${
                              listeningField === 'behaviors_or_urges'
                                ? 'animate-pulse bg-[#DC2626] ring-3 ring-[#FECACA]'
                                : 'bg-gradient-to-br from-[#F97316] to-[#E11D48] ring-3 ring-[#FFEDD5] hover:scale-105'
                            }`}
                          >
                            {listeningField === 'behaviors_or_urges' ? (
                              <Square className="h-3.5 w-3.5 fill-current" />
                            ) : (
                              <Mic className="h-4 w-4" />
                            )}
                          </span>
                          <span
                            className={
                              listeningField === 'behaviors_or_urges' ? 'text-[#DC2626]' : 'text-[#9A3412]'
                            }
                          >
                            {listeningField === 'behaviors_or_urges' ? 'กำลังฟัง... แตะหยุด' : 'กดพูดเพิ่ม'}
                          </span>
                        </button>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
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
                        placeholder="เช่น นั่งเงียบๆ, โทรหาเพื่อน, เลี่ยงการคุย..."
                        className="min-w-[200px] flex-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-2 text-xs text-[#162033]"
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
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#6D28D9] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5B21B6] disabled:opacity-45"
                      >
                        <Check className="h-3.5 w-3.5" />
                        บันทึกข้อนี้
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
