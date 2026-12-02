import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HeartHandshake,
  Palette,
  Pause,
  Play as PlayIcon,
  RefreshCw,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Wind,
} from 'lucide-react';
import type {
  BroadEmotionalNeed,
  CbtReflectionResult,
  SafetyGateResult,
} from '../types/cbt';
import {
  SAFE_PLACE_CARDS,
  buildProgressiveBodyAwarenessPrompts,
  createSafePlaceGachaDraw,
  type SafePlaceGachaDraw,
  type VisualOverlayEffect,
} from '../lib/safePlaceCatalog';
import { evaluateVisualSafety } from '../lib/safetyGate';

const MAX_CAPSULE_DRAWS = 2;

interface SafePlaceSectionProps {
  need: BroadEmotionalNeed;
  reflection?: CbtReflectionResult | null;
  onSelectNeed: (need: BroadEmotionalNeed) => void;
  safetyLevel: 0 | 1 | 2 | 3;
  lowStimulationMode: boolean;
  onSkip: () => void;
  skipped: boolean;
  onRestore: () => void;
}

type BreathPhase = 'inhale' | 'hold' | 'exhale';

const BREATH_CYCLE: Array<{ phase: BreathPhase; label: string; seconds: number; scale: string }> = [
  { phase: 'inhale', label: 'หายใจเข้าทางจมูกช้าๆ', seconds: 4, scale: 'scale-110' },
  { phase: 'hold', label: 'พักลมหายใจเบาๆ', seconds: 2, scale: 'scale-110' },
  { phase: 'exhale', label: 'ผ่อนลมหายใจออกช้าๆ ยาวๆ', seconds: 6, scale: 'scale-90' },
];

function renderAmbientSvgOverlay(effect: VisualOverlayEffect): React.ReactNode {
  switch (effect) {
    case 'stars':
      return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 800 450" aria-hidden="true">
          {[
            [95, 58, 2.5], [190, 92, 1.8], [310, 46, 2.2], [440, 74, 2.8],
            [560, 42, 2], [670, 88, 2.4], [735, 55, 1.8], [140, 140, 1.6], [620, 130, 2.1],
          ].map(([cx, cy, r], i) => (
            <circle key={i} cx={cx} cy={cy} r={r} fill="rgba(255,255,255,0.75)" />
          ))}
        </svg>
      );
    case 'rain':
      return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 800 450" aria-hidden="true">
          {[80, 155, 230, 310, 395, 480, 565, 645, 725].map((x, i) => (
            <line
              key={i}
              x1={x}
              y1={20 + (i % 3) * 35}
              x2={x - 16}
              y2={95 + (i % 3) * 35}
              stroke="rgba(255,255,255,0.42)"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          ))}
        </svg>
      );
    case 'sunbeams':
      return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 800 450" aria-hidden="true">
          <polygon points="560,0 710,0 440,450 280,450" fill="rgba(255,248,220,0.16)" />
          <polygon points="680,0 790,0 590,450 470,450" fill="rgba(255,248,220,0.12)" />
        </svg>
      );
    case 'bokeh':
      return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 800 450" aria-hidden="true">
          {[
            [110, 90, 26], [210, 65, 16], [640, 80, 30], [710, 145, 18], [520, 58, 14],
          ].map(([cx, cy, r], i) => (
            <circle key={i} cx={cx} cy={cy} r={r} fill="rgba(255,244,214,0.22)" />
          ))}
        </svg>
      );
    case 'fireflies':
      return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 800 450" aria-hidden="true">
          {[
            [160, 280], [280, 320], [430, 260], [580, 300], [670, 250], [220, 210],
          ].map(([cx, cy], i) => (
            <g key={i}>
              <circle cx={cx} cy={cy} r={10} fill="rgba(254,240,138,0.22)" />
              <circle cx={cx} cy={cy} r={3} fill="rgba(254,249,195,0.85)" />
            </g>
          ))}
        </svg>
      );
    case 'petals':
    case 'leaves':
      return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 800 450" aria-hidden="true">
          {[
            [130, 95, -20], [290, 70, 25], [470, 110, -35], [630, 85, 15], [710, 160, -10],
          ].map(([cx, cy, rot], i) => (
            <ellipse
              key={i}
              cx={cx}
              cy={cy}
              rx={7}
              ry={3.5}
              transform={`rotate(${rot} ${cx} ${cy})`}
              fill={effect === 'petals' ? 'rgba(251,207,232,0.72)' : 'rgba(187,247,208,0.68)'}
            />
          ))}
        </svg>
      );
    case 'clouds':
    case 'mist':
      return (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3"
          style={{
            background:
              'linear-gradient(to top, rgba(255,255,255,0.32), rgba(255,255,255,0))',
          }}
          aria-hidden="true"
        />
      );
    case 'sparkles':
    default:
      return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 800 450" aria-hidden="true">
          {[
            [150, 72], [350, 56], [560, 84], [690, 62],
          ].map(([x, y], i) => (
            <path
              key={i}
              d={`M${x} ${y - 6} L${x + 2} ${y - 2} L${x + 6} ${y} L${x + 2} ${y + 2} L${x} ${y + 6} L${x - 2} ${y + 2} L${x - 6} ${y} L${x - 2} ${y - 2} Z`}
              fill="rgba(255,255,255,0.68)"
            />
          ))}
        </svg>
      );
  }
}

export const SafePlaceSection: React.FC<SafePlaceSectionProps> = ({
  need,
  reflection,
  onSelectNeed,
  safetyLevel,
  lowStimulationMode,
  onSkip,
  skipped,
  onRestore,
}) => {
  const [currentDraw, setCurrentDraw] = useState<SafePlaceGachaDraw | null>(null);
  const [drawCount, setDrawCount] = useState(0);
  const [seenCardIndexes, setSeenCardIndexes] = useState<number[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [useCanvasOptIn, setUseCanvasOptIn] = useState(false);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);
  const [bodyStepIndex, setBodyStepIndex] = useState(0);
  const [bodyFeelBetter, setBodyFeelBetter] = useState(false);
  const [breathingActive, setBreathingActive] = useState(false);
  const [breathIndex, setBreathIndex] = useState(0);
  const [breathRemaining, setBreathRemaining] = useState(4);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeNeed = currentDraw?.item.need ?? need;
  const activePromptKeywords =
    currentDraw?.item.isolatedPromptKeywords ?? 'Modern calming pastel safe space';

  const visualGate: SafetyGateResult = evaluateVisualSafety(
    activeNeed,
    activePromptKeywords,
    'visual_output',
    safetyLevel,
    lowStimulationMode
  );

  const bodyAwarenessPrompts = useMemo(
    () => buildProgressiveBodyAwarenessPrompts(currentDraw?.grounding),
    [currentDraw?.grounding]
  );

  const currentBodyPrompt =
    bodyAwarenessPrompts[bodyStepIndex % Math.max(1, bodyAwarenessPrompts.length)] ??
    'วางฝ่าเท้าทั้งสองข้างลงบนพื้นเบาๆ และรับรู้ลมหายใจเข้าออกในวินาทีนี้';

  // Reset draw if reflection changes significantly (new session)
  const reflectionSignature = `${reflection?.situation ?? ''}::${reflection?.automatic_thoughts ?? ''}`;
  useEffect(() => {
    setCurrentDraw(null);
    setDrawCount(0);
    setBodyStepIndex(0);
    setBodyFeelBetter(false);
    setBreathingActive(false);
  }, [reflectionSignature]);

  // Breathing 4-2-6 pacer timer
  useEffect(() => {
    if (!breathingActive) return;
    const timer = window.setInterval(() => {
      setBreathRemaining((prev) => {
        if (prev > 1) return prev - 1;
        setBreathIndex((idx) => {
          const nextIdx = (idx + 1) % BREATH_CYCLE.length;
          setBreathRemaining(BREATH_CYCLE[nextIdx].seconds);
          return nextIdx;
        });
        return prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [breathingActive]);

  // Offline Canvas watercolor generator (0 baht opt-in, reflecting current card's palette + atmosphere)
  useEffect(() => {
    if (!useCanvasOptIn || visualGate.disableImagery || !currentDraw) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const [c1, c2, c3] = currentDraw.item.palette;

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, c2);
    grad.addColorStop(0.58, c1);
    grad.addColorStop(1, '#F4F7FB');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const sun = ctx.createRadialGradient(w * 0.72, h * 0.28, 10, w * 0.72, h * 0.28, 175);
    sun.addColorStop(0, 'rgba(255, 248, 231, 0.88)');
    sun.addColorStop(1, 'rgba(255, 248, 231, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);

    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      const baseY = h * (0.56 + layer * 0.12);
      ctx.moveTo(0, h);
      ctx.lineTo(0, baseY);
      for (let x = 0; x <= w; x += 24) {
        const y =
          baseY +
          Math.sin(x * 0.008 + layer * 1.4 + currentDraw.card.cardIndex * 0.2) * 18 +
          Math.cos(x * 0.004 - layer) * 10;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = layer === 0 ? `${c3}33` : layer === 1 ? `${c3}55` : `${c1}CC`;
      ctx.fill();
    }
  }, [useCanvasOptIn, visualGate.disableImagery, currentDraw]);

  const handleDrawCapsule = (forceNeed?: BroadEmotionalNeed) => {
    if (isDrawing || drawCount >= MAX_CAPSULE_DRAWS) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    setIsDrawing(true);
    setImageLoadFailed(false);
    setBodyStepIndex(0);
    setBodyFeelBetter(false);

    const finalizeDraw = () => {
      const nextDraw = createSafePlaceGachaDraw(
        need,
        reflection,
        currentDraw,
        forceNeed,
        seenCardIndexes
      );
      setCurrentDraw(nextDraw);
      setDrawCount((c) => Math.min(MAX_CAPSULE_DRAWS, c + 1));
      setSeenCardIndexes((prev) => {
        if (prev.length >= SAFE_PLACE_CARDS.length) {
          return [nextDraw.card.cardIndex];
        }
        return prev.includes(nextDraw.card.cardIndex)
          ? prev
          : [...prev, nextDraw.card.cardIndex];
      });
      onSelectNeed(nextDraw.item.need);
      setIsDrawing(false);
    };

    if (prefersReducedMotion || forceNeed) {
      finalizeDraw();
    } else {
      window.setTimeout(finalizeDraw, 680);
    }
  };

  const remainingDraws = Math.max(0, MAX_CAPSULE_DRAWS - drawCount);

  const toggleBreathing = () => {
    if (breathingActive) {
      setBreathingActive(false);
    } else {
      setBreathIndex(0);
      setBreathRemaining(BREATH_CYCLE[0].seconds);
      setBreathingActive(true);
    }
  };

  const currentBreath = BREATH_CYCLE[breathIndex];

  if (skipped) {
    return (
      <div className="flex items-center justify-between rounded-3xl border border-[#DCE4F2] bg-white px-6 py-4 shadow-sm">
        <span className="text-sm text-[#4A5873]">คุณได้ข้ามส่วนพื้นที่ปลอดภัยและการฝึกหายใจไว้ชั่วคราว</span>
        <button
          type="button"
          onClick={onRestore}
          className="text-sm font-medium text-[#3B5BDB] hover:underline"
        >
          เปิดดูลูกบอลพื้นที่ปลอดภัย
        </button>
      </div>
    );
  }

  return (
    <section className="rounded-3xl border border-[#DCE4F2] bg-white p-6 sm:p-7 shadow-sm">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#3B5BDB]">
            พื้นที่ปลอดภัย · ลูกบอลสุ่มบรรยากาศผ่อนคลายเฉพาะคุณ
          </p>
          <h3 className="font-play mt-1 text-lg sm:text-xl font-bold text-[#162033]">
            {currentDraw ? currentDraw.item.titleTh : 'ลูกบอลสุ่มพื้นที่ปลอดภัย'}
          </h3>
        </div>
        <button
          type="button"
          onClick={onSkip}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#EEF4FF] shrink-0"
        >
          <SkipForward className="h-3.5 w-3.5" />
          ข้ามส่วนนี้
        </button>
      </div>

      {/* Principles Box */}
      <div className="mt-4 rounded-2xl border border-[#D8E5FA] bg-[#F4F7FC] p-4 sm:p-5">
        <p className="text-sm font-semibold text-[#162033]">
          หลักการอยู่กับตนเองเมื่อความคิดลบกำลังถาโถม
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-[#334155]">
          ในวันที่ความคิดลบวนซ้ำ การต้องคิดเลือกสิ่งต่างๆ อาจยิ่งเพิ่มความเหนื่อยล้า เราจึงใช้{' '}
          <span className="font-semibold text-[#3B5BDB]">การสุ่มลูกบอลพื้นที่ปลอดภัย</span>{' '}
          ที่รวบรวมมุมพักใจร่วมสมัยอันอ่อนโยน เพื่อชวนคุณหยุดพักจากการตัดสินตัวเอง ค่อยๆ กลับมาอยู่กับร่างกาย
          ลมหายใจที่ช้าลง และการฝึกรับรู้ร่างกายทีละขั้น พร้อมข้อความปลอบประโลมเฉพาะสถานการณ์ของคุณ
        </p>
      </div>

      {/* Stage 1: Gacha Capsule CTA */}
      {!currentDraw ? (
        <div className="mt-5 flex flex-col items-center rounded-3xl border border-dashed border-[#BFCFE8] bg-gradient-to-b from-[#F8FAFE] to-[#EEF4FF] px-6 py-8 text-center">
          <button
            type="button"
            onClick={() => handleDrawCapsule()}
            disabled={isDrawing}
            aria-label="กดเพื่อสุ่มลูกบอลพื้นที่ปลอดภัย"
            className="group relative flex flex-col items-center focus:outline-none"
          >
            <div
              className={`relative flex h-36 w-36 items-center justify-center rounded-full shadow-lg transition-transform duration-300 ${
                isDrawing
                  ? 'animate-bounce scale-105'
                  : 'group-hover:scale-105 group-active:scale-95'
              }`}
            >
              <svg
                viewBox="0 0 160 160"
                className={`h-36 w-36 drop-shadow-md ${isDrawing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="capTop" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#6B8AFF" />
                    <stop offset="100%" stopColor="#3B5BDB" />
                  </linearGradient>
                  <linearGradient id="capBottom" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="100%" stopColor="#DCE6F7" />
                  </linearGradient>
                </defs>
                <circle cx="80" cy="80" r="72" fill="url(#capBottom)" stroke="#3B5BDB" strokeWidth="4" />
                <path d="M 8 80 A 72 72 0 0 1 152 80 Z" fill="url(#capTop)" />
                <rect x="8" y="75" width="144" height="10" fill="#162033" />
                <circle cx="80" cy="80" r="18" fill="#FFFFFF" stroke="#162033" strokeWidth="5" />
                <circle cx="80" cy="80" r="8" fill="#D97706" />
                <ellipse cx="52" cy="42" rx="18" ry="9" transform="rotate(-25 52 42)" fill="rgba(255,255,255,0.45)" />
              </svg>
            </div>

            <span className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#3B5BDB] px-6 py-3 font-play text-sm sm:text-base font-bold text-white shadow-sm transition-colors group-hover:bg-[#2F4BC4]">
              <Sparkles className="h-4 w-4" />
              {isDrawing ? 'กำลังหมุนเปิดลูกบอลพื้นที่ปลอดภัย...' : 'กดสุ่มลูกบอลพื้นที่ปลอดภัย'}
            </span>
          </button>

          <p className="mt-3 text-xs text-[#4A5873]">
            สุ่มได้ 2 ครั้งต่อรอบ · ไม่มีคะแนนหรือระดับหายาก ชวนใจกลับมาพักเบาๆ
          </p>
        </div>
      ) : (
        /* Stage 2: Revealed Gacha Capsule Result */
        <div className="mt-5 space-y-5">
          {/* Capsule Bar + Draw Counter (max 2) + Re-draw */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F5] bg-[#F8FAFD] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className="inline-block h-4 w-4 rounded-full border border-[#162033]/20 shrink-0"
                style={{
                  background: `linear-gradient(180deg, ${currentDraw.item.capsuleColor} 50%, #FFFFFF 50%)`,
                }}
                aria-hidden="true"
              />
              <span className="rounded-lg bg-[#EEF4FF] px-2 py-0.5 font-mono text-xs font-semibold text-[#3B5BDB]">
                ครั้งที่ {drawCount}/{MAX_CAPSULE_DRAWS}
              </span>
              <span className="text-xs font-semibold text-[#162033]">
                {currentDraw.card.vibeTag}
              </span>
            </div>

            {remainingDraws > 0 ? (
              <button
                type="button"
                onClick={() => handleDrawCapsule()}
                disabled={isDrawing}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#3B5BDB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2F4BC4] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isDrawing ? 'animate-spin' : ''}`} />
                {isDrawing ? 'กำลังสุ่มลูกบอล...' : `สุ่มลูกบอลใหม่อีกครั้ง (เหลือ ${remainingDraws} ครั้ง)`}
              </button>
            ) : (
              <span className="inline-flex min-h-[38px] items-center rounded-xl border border-[#DCE4F2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#64748B]">
                สุ่มครบ 2 ครั้งแล้ว · พักสายตากับมุมนี้ได้เลย
              </span>
            )}
          </div>

          {/* Situational Encouragement Card */}
          <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-5">
            <div className="flex items-start gap-3">
              <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
              <div>
                <p className="text-xs font-semibold text-[#92400E]">
                  ข้อความจากลูกบอลสำหรับสิ่งที่คุณกำลังเผชิญ
                </p>
                <h4 className="font-play mt-1 text-base font-bold text-[#162033]">
                  {currentDraw.encouragementTitleTh}
                </h4>
                <p className="mt-2 text-sm leading-relaxed text-[#334155]">
                  {currentDraw.encouragementBodyTh}
                </p>
              </div>
            </div>
          </div>

          {/* Safe Place Visual Frame with Modern Atmosphere Filter + Ambient Layer */}
          {visualGate.disableImagery ? (
            <div className="rounded-2xl border border-[#CBE7DF] bg-[#F0FDF9] p-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
                <div>
                  <p className="text-sm font-semibold text-[#162033]">
                    พักส่วนภาพชั่วคราวเพื่อความสงบของใจ (ยังใช้คำแนะนำหายใจและ Grounding ด้านล่างได้)
                  </p>
                  <p className="mt-1 text-xs text-[#4A5873]">{visualGate.guidanceMessage}</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-2xl border border-[#E2E8F5] bg-[#EEF2F7]">
              {useCanvasOptIn ? (
                <canvas
                  ref={canvasRef}
                  width={800}
                  height={450}
                  className="block h-auto w-full"
                  aria-label={`ภาพสีน้ำผ่อนคลายบนเครื่อง: ${currentDraw.item.titleTh}`}
                />
              ) : !imageLoadFailed ? (
                <div className="relative">
                  <img
                    src={currentDraw.item.imageUrl}
                    alt={currentDraw.item.imageAltTh}
                    referrerPolicy="no-referrer"
                    onError={() => setImageLoadFailed(true)}
                    style={{ filter: currentDraw.card.vibe.cssFilter }}
                    className="aspect-video w-full object-cover transition-all duration-500"
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ background: currentDraw.card.vibe.tintOverlayCss }}
                    aria-hidden="true"
                  />
                  {renderAmbientSvgOverlay(currentDraw.card.vibe.overlayEffect)}
                  <div className="pointer-events-none absolute bottom-3 left-3 rounded-xl bg-white/85 px-3 py-1.5 backdrop-blur-sm">
                    <p className="text-xs font-semibold text-[#162033]">
                      {currentDraw.card.scene.baseTitleTh} · {currentDraw.card.vibe.vibeNameTh}
                    </p>
                  </div>
                </div>
              ) : (
                <div
                  className="flex aspect-video w-full flex-col items-center justify-center p-6 text-center"
                  style={{
                    background: `linear-gradient(135deg, ${currentDraw.item.palette[0]}, ${currentDraw.item.palette[1]})`,
                  }}
                >
                  <Sparkles className="h-7 w-7 text-[#3B5BDB]" />
                  <p className="mt-2 text-sm font-medium text-[#162033]">{currentDraw.item.titleTh}</p>
                </div>
              )}
            </div>
          )}

          {/* Validation-first + Gentle Invitation */}
          <div className="rounded-2xl border border-[#E2E8F5] bg-[#F8FAFD] p-4">
            <p className="text-sm leading-relaxed text-[#162033]">
              {currentDraw.item.validationFirstTh}
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-[#4A5873]">
              {currentDraw.item.gentleInvitationTh}
            </p>
          </div>

          {/* Interactive Slow Breathing & Grounding Practice */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Breathing Pacer */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#D8E5FA] bg-[#F4F7FC] p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Wind className="h-4 w-4 text-[#3B5BDB]" />
                    <h4 className="font-play text-sm font-bold text-[#162033]">
                      ฝึกหายใจเข้า-ออกช้าๆ (4-2-6)
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={toggleBreathing}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#3B5BDB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2F4BC4]"
                  >
                    {breathingActive ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        หยุดพัก
                      </>
                    ) : (
                      <>
                        <PlayIcon className="h-3.5 w-3.5" />
                        เริ่มนำจังหวะ
                      </>
                    )}
                  </button>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-[#4A5873]">
                  {currentDraw.grounding.breathingCueTh}
                </p>
              </div>

              <div className="mt-4 flex items-center gap-4 rounded-2xl border border-[#E2E8F5] bg-white p-4">
                <div
                  className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-[#3B5BDB] bg-[#EEF4FF] font-play text-lg font-bold text-[#3B5BDB] transition-transform duration-1000 ${
                    breathingActive ? currentBreath.scale : 'scale-100'
                  }`}
                >
                  {breathingActive ? `${breathRemaining}s` : '4·2·6'}
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#162033]">
                    {breathingActive ? currentBreath.label : 'พร้อมเมื่อไหร่ค่อยกด "เริ่มนำจังหวะ"'}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    ไม่ต้องฝืนหายใจลึกเกินไป เอาแค่สบายปอดในแบบของคุณ
                  </p>
                </div>
              </div>
            </div>

            {/* Progressive Step-by-Step Body Awareness & Grounding */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#CBE7DF] bg-[#F2FBF8] p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-play text-sm font-bold text-[#162033]">
                    ฝึกรับรู้ร่างกายและอยู่กับปัจจุบัน
                  </h4>
                  <span className="rounded-lg bg-white/90 px-2.5 py-0.5 text-[11px] font-medium text-[#0F766E] border border-[#CBE7DF]">
                    ประโยคที่ {bodyStepIndex + 1}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#4A5873]">
                  ค่อยๆ อ่านและทำตามทีละประโยคอย่างช้าๆ ไม่ต้องเร่งรีบ
                </p>

                {!bodyFeelBetter ? (
                  <div className="mt-3.5 rounded-2xl border border-[#CBE7DF] bg-white p-4 shadow-2xs">
                    <p className="text-sm sm:text-[15px] font-medium leading-relaxed text-[#162033]">
                      {currentBodyPrompt}
                    </p>
                  </div>
                ) : (
                  <div className="mt-3.5 rounded-2xl border border-[#A7F3D0] bg-white p-4 shadow-2xs">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
                      <div>
                        <p className="text-sm font-semibold text-[#0F766E]">
                          ดีใจด้วยนะที่ใจและร่างกายค่อยๆ สบายขึ้นแล้ว
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#4A5873]">
                          คุณสามารถพักสายตาอยู่กับมุมสงบนี้หรือบันทึกความรู้สึกเก็บไว้ได้เลย
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 border-t border-[#D6EDE5] pt-3.5">
                {!bodyFeelBetter ? (
                  <>
                    <p className="text-xs leading-relaxed text-[#334155]">
                      ตอนนี้รู้สึกดีขึ้นบ้างหรือยัง? <strong>ถ้ายังไม่ดีขึ้น ให้กดไปข้างหน้า</strong> จะมีประโยคแนะนำช่วยให้ค่อยๆ ผ่อนคลายไปเรื่อยๆ จนกว่าจะสบายใจ
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {bodyStepIndex > 0 && (
                        <button
                          type="button"
                          onClick={() => setBodyStepIndex((idx) => Math.max(0, idx - 1))}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#CBE7DF] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#ECFDF5]"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                          ย้อนกลับ
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setBodyStepIndex((idx) => idx + 1)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0D625B]"
                      >
                        ยังไม่ดีขึ้น · ไปข้างหน้า
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setBodyFeelBetter(true)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#0F766E]/40 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#ECFDF5]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        ดีขึ้น / สบายใจแล้ว
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setBodyFeelBetter(false);
                      setBodyStepIndex((idx) => idx + 1);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#CBE7DF] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0F766E] hover:bg-[#ECFDF5]"
                  >
                    ต้องการฝึกต่ออีกนิด · ดูประโยคถัดไป
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Manual override (respecting 2-draw limit) + offline canvas option */}
          {!visualGate.disableImagery && (
            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[#64748B]">
                  {remainingDraws > 0 ? 'สุ่มตามโทนใจ (ใช้สิทธิ์ 1 ครั้ง):' : 'โทนบรรยากาศรอบนี้:'}
                </span>
                {(
                  [
                    ['grounding', 'อยู่กับปัจจุบัน'],
                    ['warmth_rest', 'มุมพักอบอุ่น'],
                    ['release_calm', 'คลายความคิดวน'],
                    ['hope_space', 'เปิดพื้นที่ให้ใจ'],
                  ] as Array<[BroadEmotionalNeed, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    disabled={remainingDraws === 0 || isDrawing}
                    onClick={() => handleDrawCapsule(key)}
                    className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                      currentDraw.item.need === key
                        ? 'bg-[#3B5BDB] text-white'
                        : 'border border-[#DCE4F2] bg-white text-[#334155] hover:bg-[#EEF4FF]'
                    } disabled:cursor-not-allowed disabled:opacity-60`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setUseCanvasOptIn((v) => !v)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#EEF4FF] shrink-0"
              >
                <Palette className="h-3.5 w-3.5 text-[#3B5BDB]" />
                {useCanvasOptIn ? 'กลับไปใช้ภาพบรรยากาศ' : 'สลับเป็นภาพสีน้ำบนเครื่อง (0 บาท)'}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
