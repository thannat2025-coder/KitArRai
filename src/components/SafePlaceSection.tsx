import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  HeartHandshake,
  Mail,
  Maximize2,
  Palette,
  Pause,
  Play as PlayIcon,
  RefreshCw,
  Share2,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Wind,
  X,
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
  loadSeenSafeCardState,
  type SafePlaceGachaDraw,
  type VisualOverlayEffect,
} from '../lib/safePlaceCatalog';
import { evaluateVisualSafety } from '../lib/safetyGate';

const BASE_CAPSULE_DRAWS = 2;
const BODY_STEPS_PER_ROUND = 3;

type BreathPhase = 'inhale' | 'hold' | 'exhale';

const BREATH_CYCLE: Array<{
  phase: BreathPhase;
  label: string;
  seconds: number;
  scale: string;
}> = [
  { phase: 'inhale', label: 'หายใจเข้าทางจมูกช้าๆ', seconds: 4, scale: 'scale-110' },
  { phase: 'hold', label: 'พักลมหายใจเบาๆ', seconds: 2, scale: 'scale-110' },
  { phase: 'exhale', label: 'ผ่อนลมหายใจออกช้าๆ ยาวๆ', seconds: 6, scale: 'scale-90' },
];

const TOTAL_BREATH_CYCLE_SECONDS = BREATH_CYCLE.reduce((sum, p) => sum + p.seconds, 0);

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

interface BreathState {
  active: boolean;
  phaseIndex: number;
  remaining: number;
  completedRounds: number;
}

export interface SafePlaceController {
  currentDraw: SafePlaceGachaDraw | null;
  drawsUsed: number;
  bonusDrawsEarned: number;
  remainingDraws: number;
  isDrawing: boolean;
  isLargeModalOpen: boolean;
  setIsLargeModalOpen: (open: boolean) => void;
  useCanvasOptIn: boolean;
  setUseCanvasOptIn: React.Dispatch<React.SetStateAction<boolean>>;
  imageLoadFailed: boolean;
  setImageLoadFailed: (failed: boolean) => void;
  visualGate: SafetyGateResult;
  handleDrawCapsule: (forceNeed?: BroadEmotionalNeed) => void;
  breathState: BreathState;
  currentBreath: (typeof BREATH_CYCLE)[number];
  breathProgressPercent: number;
  toggleBreathing: () => void;
  bodyStepIndex: number;
  bodyRoundStep: number;
  bodyCompletedRounds: number;
  bodyFeelBetter: boolean;
  currentBodyPrompt: string;
  handleNextBodyStep: () => void;
  handlePrevBodyStep: () => void;
  handleCompleteBodyFeelBetter: () => void;
  handleContinueBodyPractice: () => void;
  bonusBannerMsg: string | null;
  clearBonusBanner: () => void;
  goToBreathingAndStart: () => void;
  goToBodyAwareness: () => void;
  goToGachaBox: () => void;
}

export function useSafePlaceController(params: {
  need: BroadEmotionalNeed;
  reflection?: CbtReflectionResult | null;
  onSelectNeed: (need: BroadEmotionalNeed) => void;
  safetyLevel: 0 | 1 | 2 | 3;
  lowStimulationMode: boolean;
}): SafePlaceController {
  const { need, reflection, onSelectNeed, safetyLevel, lowStimulationMode } = params;

  const [currentDraw, setCurrentDraw] = useState<SafePlaceGachaDraw | null>(null);
  const [drawsUsed, setDrawsUsed] = useState(0);
  const [seenCardIndexes, setSeenCardIndexes] = useState<number[]>(
    () => loadSeenSafeCardState().seenCardIndexes
  );
  const [isDrawing, setIsDrawing] = useState(false);
  const [isLargeModalOpen, setIsLargeModalOpen] = useState(false);
  const [useCanvasOptIn, setUseCanvasOptIn] = useState(false);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);

  // Breathing state (atomic to avoid StrictMode double-counting)
  const [breathState, setBreathState] = useState<BreathState>({
    active: false,
    phaseIndex: 0,
    remaining: BREATH_CYCLE[0].seconds,
    completedRounds: 0,
  });

  // Body awareness state
  const [bodyStepIndex, setBodyStepIndex] = useState(0);
  const [bodyRoundStepsDone, setBodyRoundStepsDone] = useState(0);
  const [bodyCompletedRounds, setBodyCompletedRounds] = useState(0);
  const [bodyFeelBetter, setBodyFeelBetter] = useState(false);
  const [roundAwardedOnFeelBetter, setRoundAwardedOnFeelBetter] = useState(false);
  const [bonusBannerMsg, setBonusBannerMsg] = useState<string | null>(null);

  const bonusDrawsEarned = breathState.completedRounds + bodyCompletedRounds;
  const remainingDraws = Math.max(0, BASE_CAPSULE_DRAWS + bonusDrawsEarned - drawsUsed);

  const prevBreathRoundsRef = useRef(0);
  useEffect(() => {
    if (breathState.completedRounds > prevBreathRoundsRef.current) {
      prevBreathRoundsRef.current = breathState.completedRounds;
      setBonusBannerMsg(
        `ฝึกหายใจครบ ${breathState.completedRounds} รอบแล้ว · ได้รับสิทธิ์สุ่มลูกบอลเพิ่ม +1 ครั้ง`
      );
    }
  }, [breathState.completedRounds]);

  // Reset per reflection session
  const reflectionSignature = `${reflection?.situation ?? ''}::${reflection?.automatic_thoughts ?? ''}`;
  useEffect(() => {
    setCurrentDraw(null);
    setDrawsUsed(0);
    setIsLargeModalOpen(false);
    setBodyStepIndex(0);
    setBodyRoundStepsDone(0);
    setBodyCompletedRounds(0);
    setBodyFeelBetter(false);
    setRoundAwardedOnFeelBetter(false);
    setBonusBannerMsg(null);
    prevBreathRoundsRef.current = 0;
    setBreathState({
      active: false,
      phaseIndex: 0,
      remaining: BREATH_CYCLE[0].seconds,
      completedRounds: 0,
    });
  }, [reflectionSignature]);

  // Breathing 4-2-6 timer
  useEffect(() => {
    if (!breathState.active) return;
    const timer = window.setInterval(() => {
      setBreathState((prev) => {
        if (!prev.active) return prev;
        if (prev.remaining > 1) {
          return { ...prev, remaining: prev.remaining - 1 };
        }
        const nextPhaseIndex = (prev.phaseIndex + 1) % BREATH_CYCLE.length;
        const finishedFullCycle = nextPhaseIndex === 0;
        return {
          ...prev,
          phaseIndex: nextPhaseIndex,
          remaining: BREATH_CYCLE[nextPhaseIndex].seconds,
          completedRounds: finishedFullCycle ? prev.completedRounds + 1 : prev.completedRounds,
        };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [breathState.active]);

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

  const handleDrawCapsule = useCallback(
    (forceNeed?: BroadEmotionalNeed) => {
      if (isDrawing || remainingDraws <= 0) return;
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      setIsDrawing(true);
      setImageLoadFailed(false);

      const finalizeDraw = () => {
        const nextDraw = createSafePlaceGachaDraw(
          need,
          reflection,
          currentDraw,
          forceNeed,
          seenCardIndexes
        );
        setCurrentDraw(nextDraw);
        setDrawsUsed((c) => c + 1);
        setSeenCardIndexes((prev) => {
          if (prev.length >= SAFE_PLACE_CARDS.length - 1) {
            return [nextDraw.card.cardIndex];
          }
          return prev.includes(nextDraw.card.cardIndex)
            ? prev
            : [...prev, nextDraw.card.cardIndex];
        });
        onSelectNeed(nextDraw.item.need);
        setIsDrawing(false);
        setIsLargeModalOpen(true);
      };

      if (prefersReducedMotion || forceNeed) {
        finalizeDraw();
      } else {
        window.setTimeout(finalizeDraw, 650);
      }
    },
    [currentDraw, isDrawing, need, onSelectNeed, reflection, remainingDraws, seenCardIndexes]
  );

  const toggleBreathing = useCallback(() => {
    setBreathState((prev) =>
      prev.active
        ? { ...prev, active: false }
        : {
            ...prev,
            active: true,
            phaseIndex: 0,
            remaining: BREATH_CYCLE[0].seconds,
          }
    );
  }, []);

  const handleNextBodyStep = useCallback(() => {
    setBodyStepIndex((idx) => idx + 1);
    setBodyFeelBetter(false);
    setRoundAwardedOnFeelBetter(false);
    setBodyRoundStepsDone((steps) => {
      const nextSteps = steps + 1;
      if (nextSteps >= BODY_STEPS_PER_ROUND) {
        setBodyCompletedRounds((r) => {
          const nextRound = r + 1;
          setBonusBannerMsg(
            `ฝึกรับรู้ร่างกายครบ ${nextRound} รอบแล้ว · ได้รับสิทธิ์สุ่มลูกบอลเพิ่ม +1 ครั้ง`
          );
          return nextRound;
        });
        return 0;
      }
      return nextSteps;
    });
  }, []);

  const handlePrevBodyStep = useCallback(() => {
    setBodyStepIndex((idx) => Math.max(0, idx - 1));
    setBodyFeelBetter(false);
  }, []);

  const handleCompleteBodyFeelBetter = useCallback(() => {
    setBodyFeelBetter(true);
    if (!roundAwardedOnFeelBetter) {
      setRoundAwardedOnFeelBetter(true);
      setBodyRoundStepsDone(0);
      setBodyCompletedRounds((r) => {
        const nextRound = r + 1;
        setBonusBannerMsg(
          `ดีใจด้วยนะที่ใจสบายขึ้นแล้ว · ได้รับสิทธิ์สุ่มลูกบอลเพิ่ม +1 ครั้ง`
        );
        return nextRound;
      });
    }
  }, [roundAwardedOnFeelBetter]);

  const handleContinueBodyPractice = useCallback(() => {
    setBodyFeelBetter(false);
    setRoundAwardedOnFeelBetter(false);
    setBodyRoundStepsDone(0);
    setBodyStepIndex((idx) => idx + 1);
  }, []);

  const scrollToElement = (id: string) => {
    if (typeof document === 'undefined') return;
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  const goToBreathingAndStart = useCallback(() => {
    setIsLargeModalOpen(false);
    setBreathState((prev) =>
      prev.active
        ? prev
        : {
            ...prev,
            active: true,
            phaseIndex: 0,
            remaining: BREATH_CYCLE[0].seconds,
          }
    );
    scrollToElement('safeplace-breathing-card');
  }, []);

  const goToBodyAwareness = useCallback(() => {
    setIsLargeModalOpen(false);
    setBodyFeelBetter(false);
    scrollToElement('safeplace-body-card');
  }, []);

  const goToGachaBox = useCallback(() => {
    scrollToElement('safeplace-gacha-sidebar');
  }, []);

  const currentBreath = BREATH_CYCLE[breathState.phaseIndex];
  const elapsedInCycle =
    BREATH_CYCLE.slice(0, breathState.phaseIndex).reduce((s, p) => s + p.seconds, 0) +
    (currentBreath.seconds - breathState.remaining);
  const breathProgressPercent = breathState.active
    ? Math.min(100, Math.round((elapsedInCycle / TOTAL_BREATH_CYCLE_SECONDS) * 100))
    : 0;

  return {
    currentDraw,
    drawsUsed,
    bonusDrawsEarned,
    remainingDraws,
    isDrawing,
    isLargeModalOpen,
    setIsLargeModalOpen,
    useCanvasOptIn,
    setUseCanvasOptIn,
    imageLoadFailed,
    setImageLoadFailed,
    visualGate,
    handleDrawCapsule,
    breathState,
    currentBreath,
    breathProgressPercent,
    toggleBreathing,
    bodyStepIndex,
    bodyRoundStep: bodyRoundStepsDone + 1,
    bodyCompletedRounds,
    bodyFeelBetter,
    currentBodyPrompt,
    handleNextBodyStep,
    handlePrevBodyStep,
    handleCompleteBodyFeelBetter,
    handleContinueBodyPractice,
    bonusBannerMsg,
    clearBonusBanner: () => setBonusBannerMsg(null),
    goToBreathingAndStart,
    goToBodyAwareness,
    goToGachaBox,
  };
}

function SafeWatercolorCanvas({
  draw,
  className,
}: {
  draw: SafePlaceGachaDraw;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const [c1, c2, c3] = draw.item.palette;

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
          Math.sin(x * 0.008 + layer * 1.4 + draw.card.cardIndex * 0.2) * 18 +
          Math.cos(x * 0.004 - layer) * 10;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = layer === 0 ? `${c3}33` : layer === 1 ? `${c3}55` : `${c1}CC`;
      ctx.fill();
    }
  }, [draw]);

  return (
    <canvas
      ref={canvasRef}
      width={800}
      height={450}
      className={className ?? 'block h-auto w-full'}
      aria-label={`ภาพสีน้ำผ่อนคลายบนเครื่อง: ${draw.item.titleTh}`}
    />
  );
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const lines: string[] = [];
  let current = '';
  for (const ch of text) {
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth) {
      lines.push(current);
      current = ch;
      if (lines.length >= maxLines) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

async function renderSafePlaceShareCard(
  draw: SafePlaceGachaDraw,
  useCanvasOptIn: boolean
): Promise<{ blob: Blob | null; dataUrl: string }> {
  const w = 1080;
  const h = 840;
  const heroH = 520;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { blob: null, dataUrl: '' };

  const [c1, c2, c3] = draw.item.palette;

  // Background fill
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  // Hero visual area (actual drawn Safe Place image or watercolor fallback)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, heroH);
  ctx.clip();

  const drawWatercolorBackdrop = () => {
    const grad = ctx.createLinearGradient(0, 0, 0, heroH);
    grad.addColorStop(0, c2);
    grad.addColorStop(0.58, c1);
    grad.addColorStop(1, '#F4F7FB');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, heroH);

    const sun = ctx.createRadialGradient(w * 0.72, heroH * 0.28, 12, w * 0.72, heroH * 0.28, 220);
    sun.addColorStop(0, 'rgba(255, 248, 231, 0.88)');
    sun.addColorStop(1, 'rgba(255, 248, 231, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, heroH);

    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      const baseY = heroH * (0.56 + layer * 0.12);
      ctx.moveTo(0, heroH);
      ctx.lineTo(0, baseY);
      for (let x = 0; x <= w; x += 28) {
        const y =
          baseY +
          Math.sin(x * 0.007 + layer * 1.4 + draw.card.cardIndex * 0.2) * 22 +
          Math.cos(x * 0.004 - layer) * 12;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, heroH);
      ctx.closePath();
      ctx.fillStyle = layer === 0 ? `${c3}33` : layer === 1 ? `${c3}55` : `${c1}CC`;
      ctx.fill();
    }
  };

  let drewPhoto = false;
  if (!useCanvasOptIn) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = draw.item.imageUrl;
      });
      ctx.save();
      if ('filter' in ctx && draw.card.vibe.cssFilter) {
        ctx.filter = draw.card.vibe.cssFilter;
      }
      const scale = Math.max(w / img.width, heroH / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (w - dw) / 2, (heroH - dh) / 2, dw, dh);
      ctx.restore();
      drewPhoto = true;
    } catch {
      // fallback to watercolor below
    }
  }

  if (!drewPhoto) {
    drawWatercolorBackdrop();
  }

  // Subtle hero bottom scrim for readable pill & watermark
  const heroScrim = ctx.createLinearGradient(0, heroH - 120, 0, heroH);
  heroScrim.addColorStop(0, 'rgba(15, 23, 42, 0)');
  heroScrim.addColorStop(1, 'rgba(15, 23, 42, 0.56)');
  ctx.fillStyle = heroScrim;
  ctx.fillRect(0, heroH - 120, w, 120);

  // Scene & vibe pill on hero
  const scenePillText = `พื้นที่ปลอดภัยของคุณ · ${draw.card.scene.baseTitleTh} · ${draw.card.vibe.vibeNameTh}`;
  ctx.font = '600 18px "Bai Jamjuree", sans-serif';
  const pillW = Math.min(720, ctx.measureText(scenePillText).width + 36);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath();
  ctx.roundRect(36, heroH - 58, pillW, 36, 14);
  ctx.fill();
  ctx.fillStyle = '#162033';
  ctx.fillText(scenePillText, 54, heroH - 34);

  // Copyright watermark on hero image
  ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.beginPath();
  ctx.roundRect(w - 224, heroH - 56, 188, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 17px "Bai Jamjuree", sans-serif';
  ctx.fillText('© KitArRai-You', w - 200, heroH - 33);

  ctx.restore();

  // Bottom encouragement text panel
  const textGrad = ctx.createLinearGradient(0, heroH, w, h);
  textGrad.addColorStop(0, '#FFFDF9');
  textGrad.addColorStop(1, '#F4F7FC');
  ctx.fillStyle = textGrad;
  ctx.fillRect(0, heroH, w, h - heroH);

  ctx.fillStyle = '#162033';
  ctx.font = 'bold 30px "Bai Jamjuree", sans-serif';
  ctx.fillText(draw.item.titleTh, 44, heroH + 54);

  ctx.fillStyle = '#2B4ACB';
  ctx.font = 'bold 22px "Bai Jamjuree", sans-serif';
  ctx.fillText(draw.encouragementTitleTh, 44, heroH + 96);

  ctx.fillStyle = '#334155';
  ctx.font = '20px "Bai Jamjuree", sans-serif';
  const bodyLines = wrapCanvasText(ctx, draw.encouragementBodyTh, w - 88, 4);
  bodyLines.forEach((line, i) => {
    ctx.fillText(line, 44, heroH + 136 + i * 32);
  });

  // Footer copyright line
  ctx.strokeStyle = '#DCE4F2';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(44, h - 52);
  ctx.lineTo(w - 44, h - 52);
  ctx.stroke();

  ctx.fillStyle = '#4A5873';
  ctx.font = '600 17px "Bai Jamjuree", sans-serif';
  ctx.fillText('KitArRai (คิดอะไร) · ลิขสิทธิ์จาก KitArRai-You (© KitArRai-You)', 44, h - 22);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  return { blob, dataUrl };
}

function useSafePlaceShare(
  currentDraw: SafePlaceGachaDraw | null,
  useCanvasOptIn: boolean
) {
  const [copiedShareText, setCopiedShareText] = useState(false);
  const [isExportingCard, setIsExportingCard] = useState(false);

  const sharePayload = useMemo(() => {
    if (!currentDraw) return null;
    const shareUrl =
      typeof window !== 'undefined' && window.location.origin.startsWith('http')
        ? window.location.origin
        : 'https://ais-pre-qqapvhwcxvxnjw6z6ved4s-609812952737.asia-southeast1.run.app';
    const text = `พื้นที่ปลอดภัยของคุณ: "${currentDraw.item.titleTh}"\n${currentDraw.encouragementTitleTh} — ${currentDraw.encouragementBodyTh}\n\n© KitArRai-You · ลิขสิทธิ์จาก KitArRai-You`;
    const subject = `พื้นที่ปลอดภัยของคุณ: ${currentDraw.item.titleTh} — KitArRai-You`;
    return {
      url: shareUrl,
      subject,
      text,
      lineUrl: `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(text)}`,
      facebookUrl: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(text)}`,
      xUrl: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`,
      mailtoUrl: `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${text}\n\n${shareUrl}`)}`,
    };
  }, [currentDraw]);

  const handleCopyShareText = async () => {
    if (!sharePayload) return;
    try {
      await navigator.clipboard.writeText(`${sharePayload.text}\n${sharePayload.url}`);
      setCopiedShareText(true);
      window.setTimeout(() => setCopiedShareText(false), 2200);
    } catch {
      // ignore clipboard error
    }
  };

  const handleNativeShareWithImage = async () => {
    if (!sharePayload || !currentDraw || typeof navigator === 'undefined' || !navigator.share) {
      return;
    }
    setIsExportingCard(true);
    try {
      const { blob } = await renderSafePlaceShareCard(currentDraw, useCanvasOptIn);
      if (blob && typeof File !== 'undefined') {
        const file = new File(
          [blob],
          `kitarrai-safeplace-${currentDraw.card.cardIndex + 1}.png`,
          { type: 'image/png' }
        );
        const navWithFiles = navigator as Navigator & {
          canShare?: (data: { files?: File[] }) => boolean;
        };
        if (navWithFiles.canShare?.({ files: [file] })) {
          await navigator.share({
            title: sharePayload.subject,
            text: sharePayload.text,
            files: [file],
          });
          return;
        }
      }
      await navigator.share({
        title: sharePayload.subject,
        text: sharePayload.text,
        url: sharePayload.url,
      });
    } catch {
      // ignore cancel
    } finally {
      setIsExportingCard(false);
    }
  };

  const handleDownloadSafeCardPng = async () => {
    if (!currentDraw) return;
    setIsExportingCard(true);
    try {
      const { dataUrl } = await renderSafePlaceShareCard(currentDraw, useCanvasOptIn);
      if (!dataUrl) return;
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `kitarrai-safeplace-${currentDraw.card.cardIndex + 1}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } finally {
      setIsExportingCard(false);
    }
  };

  return {
    sharePayload,
    copiedShareText,
    isExportingCard,
    handleCopyShareText,
    handleNativeShareWithImage,
    handleDownloadSafeCardPng,
  };
}

const SafePlaceShareTray: React.FC<{
  sharePayload: NonNullable<ReturnType<typeof useSafePlaceShare>['sharePayload']>;
  copiedShareText: boolean;
  isExportingCard: boolean;
  onCopy: () => void;
  onNativeShare: () => void;
  onDownloadPng: () => void;
  onClose?: () => void;
}> = ({
  sharePayload,
  copiedShareText,
  isExportingCard,
  onCopy,
  onNativeShare,
  onDownloadPng,
  onClose,
}) => (
  <div className="rounded-2xl border border-[#CBE7DF] bg-white p-3.5 shadow-xs space-y-2.5">
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11px] font-semibold text-[#0F766E]">
        แชร์ภาพพร้อมข้อความ · © KitArRai-You
      </span>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิดเมนูแชร์"
          className="rounded-lg p-0.5 text-[#64748B] hover:bg-[#F1F5F9]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>

    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
      <a
        href={sharePayload.lineUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-[34px] items-center justify-center rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 text-[11px] font-semibold text-[#15803D] hover:bg-[#DCFCE7]"
      >
        LINE
      </a>
      <a
        href={sharePayload.facebookUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-[34px] items-center justify-center rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
      >
        Facebook
      </a>
      <a
        href={sharePayload.xUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-[34px] items-center justify-center rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] hover:bg-[#E2E8F0]"
      >
        X (Twitter)
      </a>
      <a
        href={sharePayload.mailtoUrl}
        className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1 text-[11px] font-semibold text-[#B45309] hover:bg-[#FEF3C7]"
      >
        <Mail className="h-3 w-3" />
        อีเมล
      </a>
      <button
        type="button"
        onClick={onCopy}
        className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-2.5 py-1 text-[11px] font-semibold text-[#334155] hover:bg-[#EEF4FF]"
      >
        {copiedShareText ? (
          <>
            <Check className="h-3 w-3 text-[#0F766E]" />
            คัดลอกแล้ว
          </>
        ) : (
          <>
            <Copy className="h-3 w-3" />
            คัดลอกข้อความ
          </>
        )}
      </button>
      <button
        type="button"
        disabled={isExportingCard}
        onClick={onDownloadPng}
        className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border border-[#C7D4F4] bg-[#EEF4FF] px-2.5 py-1 text-[11px] font-semibold text-[#2B4ACB] hover:bg-[#E0E7FF] disabled:opacity-60"
      >
        <Download className="h-3 w-3" />
        {isExportingCard ? 'กำลังสร้าง...' : 'บันทึกภาพ+ข้อความ (.PNG)'}
      </button>
    </div>

    {typeof navigator !== 'undefined' && 'share' in navigator && (
      <button
        type="button"
        disabled={isExportingCard}
        onClick={onNativeShare}
        className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0D625B] disabled:opacity-60"
      >
        <Share2 className="h-3.5 w-3.5" />
        {isExportingCard ? 'กำลังเตรียมภาพ...' : 'แชร์ภาพพร้อมข้อความผ่านแอปบนเครื่อง'}
      </button>
    )}
  </div>
);

/**
 * Compact Safe Place Gacha card mounted on the right column directly below the CBT Edit Box
 */
export const SafePlaceGachaSidebarCard: React.FC<{
  controller: SafePlaceController;
  skipped: boolean;
  onSkip: () => void;
  onRestore: () => void;
}> = ({ controller, skipped, onSkip, onRestore }) => {
  const {
    currentDraw,
    drawsUsed,
    bonusDrawsEarned,
    remainingDraws,
    isDrawing,
    visualGate,
    handleDrawCapsule,
    setIsLargeModalOpen,
    useCanvasOptIn,
    imageLoadFailed,
    setImageLoadFailed,
    goToBreathingAndStart,
    goToBodyAwareness,
  } = controller;

  const [showShareTray, setShowShareTray] = useState(false);
  const {
    sharePayload,
    copiedShareText,
    isExportingCard,
    handleCopyShareText,
    handleNativeShareWithImage,
    handleDownloadSafeCardPng,
  } = useSafePlaceShare(currentDraw, useCanvasOptIn);

  if (skipped) {
    return (
      <div
        id="safeplace-gacha-sidebar"
        className="rounded-3xl border border-[#DCE4F2] bg-white p-5 shadow-sm"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-[#4A5873]">ซ่อนลูกบอลพื้นที่ปลอดภัยไว้ชั่วคราว</span>
          <button
            type="button"
            onClick={onRestore}
            className="text-xs font-semibold text-[#3B5BDB] hover:underline"
          >
            เปิดลูกบอลสุ่ม
          </button>
        </div>
      </div>
    );
  }

  return (
    <section
      id="safeplace-gacha-sidebar"
      className="flex flex-1 flex-col justify-between rounded-3xl border border-[#DCE4F2] bg-white p-5 sm:p-6 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#EEF4FF] px-2.5 py-1 text-[11px] font-semibold text-[#2B4ACB]">
            <Sparkles className="h-3.5 w-3.5" />
            สิทธิ์สุ่มคงเหลือ: {remainingDraws} ครั้ง
          </span>
          <h3 className="font-play mt-2 text-base font-bold text-[#162033]">
            ลูกบอลสุ่มพื้นที่ปลอดภัย
          </h3>
          <p className="mt-0.5 text-xs text-[#4A5873]">
            สุ่มภาพพักใจ · ฝึกหายใจหรือรับรู้ร่างกายเพื่อสุ่มเพิ่ม +1
          </p>
        </div>

        <button
          type="button"
          onClick={onSkip}
          title="ข้ามส่วนพื้นที่ปลอดภัย"
          className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F5] bg-[#F8FAFD] px-2.5 py-1.5 text-[11px] font-medium text-[#64748B] hover:text-[#162033] shrink-0"
        >
          <SkipForward className="h-3 w-3" />
          ข้าม
        </button>
      </div>

      {/* Draw Trigger / Capsule Area */}
      <div className="mt-4 flex flex-1 flex-col justify-center rounded-2xl border border-[#D8E5FA] bg-gradient-to-b from-[#F8FAFE] to-[#EEF4FF]/70 p-4">
        {!currentDraw ? (
          <div className="flex flex-col items-center py-2 text-center">
            <button
              type="button"
              onClick={() => handleDrawCapsule()}
              disabled={isDrawing || remainingDraws <= 0}
              aria-label="กดสุ่มลูกบอลพื้นที่ปลอดภัย"
              className={`group relative flex h-32 w-32 flex-col items-center justify-center gap-1 rounded-full bg-gradient-to-br from-[#0EA5E9] via-[#3B5BDB] to-[#14B8A6] p-2 text-white shadow-lg ring-8 ring-[#E0F2FE] transition-all duration-200 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                isDrawing ? 'animate-bounce scale-105' : 'hover:scale-105 hover:shadow-xl active:scale-95'
              }`}
            >
              <svg
                viewBox="0 0 160 160"
                className={`h-14 w-14 ${isDrawing ? 'animate-spin' : 'transition-transform group-hover:rotate-12'}`}
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="sideCapTop" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FDE68A" />
                    <stop offset="100%" stopColor="#F59E0B" />
                  </linearGradient>
                  <linearGradient id="sideCapBottom" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="100%" stopColor="#E0F2FE" />
                  </linearGradient>
                </defs>
                <circle cx="80" cy="80" r="70" fill="url(#sideCapBottom)" stroke="#FFFFFF" strokeWidth="6" />
                <path d="M 10 80 A 70 70 0 0 1 150 80 Z" fill="url(#sideCapTop)" />
                <rect x="10" y="75" width="140" height="10" fill="#1E293B" />
                <circle cx="80" cy="80" r="18" fill="#FFFFFF" stroke="#1E293B" strokeWidth="5" />
                <circle cx="80" cy="80" r="8" fill="#0EA5E9" />
              </svg>
              <span className="text-xs font-bold tracking-wide">
                {isDrawing ? 'กำลังสุ่ม...' : 'กดสุ่มลูกบอล'}
              </span>
            </button>
            <p className="mt-3 text-[11px] font-medium text-[#2B4ACB]">
              แตะเพื่อสุ่มภาพพักใจและกำลังใจ
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Compact Thumbnail Preview with Expand-to-Full-Screen */}
            {!visualGate.disableImagery && (
              <button
                type="button"
                onClick={() => setIsLargeModalOpen(true)}
                className="group relative block w-full overflow-hidden rounded-xl border border-[#DCE4F2] bg-white text-left focus:outline-none focus:ring-2 focus:ring-[#3B5BDB]"
              >
                {useCanvasOptIn ? (
                  <SafeWatercolorCanvas draw={currentDraw} className="aspect-video w-full object-cover" />
                ) : !imageLoadFailed ? (
                  <div className="relative">
                    <img
                      src={currentDraw.item.imageUrl}
                      alt={currentDraw.item.imageAltTh}
                      referrerPolicy="no-referrer"
                      onError={() => setImageLoadFailed(true)}
                      style={{ filter: currentDraw.card.vibe.cssFilter }}
                      className="aspect-video w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{ background: currentDraw.card.vibe.tintOverlayCss }}
                      aria-hidden="true"
                    />
                    {renderAmbientSvgOverlay(currentDraw.card.vibe.overlayEffect)}
                  </div>
                ) : (
                  <div
                    className="flex aspect-video w-full items-center justify-center p-4"
                    style={{
                      background: `linear-gradient(135deg, ${currentDraw.item.palette[0]}, ${currentDraw.item.palette[1]})`,
                    }}
                  >
                    <Sparkles className="h-6 w-6 text-[#3B5BDB]" />
                  </div>
                )}

                <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-lg bg-[#162033]/80 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                  <Maximize2 className="h-3 w-3" />
                  ขยายภาพใหญ่
                </span>
              </button>
            )}

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#162033]">{currentDraw.item.titleTh}</p>
                <span className="font-mono text-[11px] font-medium text-[#4A5873]">
                  สุ่มแล้ว {drawsUsed} ครั้ง
                  {bonusDrawsEarned > 0 ? ` (+${bonusDrawsEarned} จากการฝึก)` : ''}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#4A5873]">
                {currentDraw.encouragementTitleTh}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-1 flex-col gap-2">
                {!visualGate.disableImagery && (
                  <button
                    type="button"
                    onClick={() => setIsLargeModalOpen(true)}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#3B5BDB]/30 bg-white px-3 py-2 text-xs font-semibold text-[#2B4ACB] hover:bg-[#EEF4FF]"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    ดูภาพใหญ่ในจอ
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowShareTray((v) => !v)}
                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#CBE7DF] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#ECFDF5]"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  แชร์พื้นที่ปลอดภัย (โซเชียล / อีเมล)
                </button>
              </div>

              {remainingDraws > 0 ? (
                <button
                  type="button"
                  onClick={() => handleDrawCapsule()}
                  disabled={isDrawing}
                  aria-label={`สุ่มใหม่ เหลือ ${remainingDraws} ครั้ง`}
                  className="flex h-20 w-20 shrink-0 flex-col items-center justify-center gap-0.5 rounded-full bg-gradient-to-br from-[#0EA5E9] via-[#3B5BDB] to-[#0D9488] text-white shadow-md ring-4 ring-[#E0F2FE] transition-all duration-200 hover:scale-105 active:scale-95 disabled:opacity-60"
                >
                  <RefreshCw className={`h-4 w-4 ${isDrawing ? 'animate-spin' : ''}`} />
                  <span className="text-[11px] font-bold leading-tight">
                    {isDrawing ? 'กำลังสุ่ม' : 'สุ่มใหม่'}
                  </span>
                  <span className="text-[10px] opacity-90">เหลือ {remainingDraws}</span>
                </button>
              ) : (
                <span className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-[#DCE4F2] bg-white px-3 py-1.5 text-[11px] font-medium text-[#64748B]">
                  ฝึกด้านล่างเพื่อสุ่มเพิ่ม +1
                </span>
              )}
            </div>

            {showShareTray && sharePayload && (
              <SafePlaceShareTray
                sharePayload={sharePayload}
                copiedShareText={copiedShareText}
                isExportingCard={isExportingCard}
                onCopy={handleCopyShareText}
                onNativeShare={handleNativeShareWithImage}
                onDownloadPng={handleDownloadSafeCardPng}
                onClose={() => setShowShareTray(false)}
              />
            )}

            {/* Choice links right under the drawn gacha card */}
            <div className="border-t border-[#D8E5FA] pt-2.5">
              <p className="text-[11px] font-medium text-[#4A5873]">
                ฝึกพักใจรับสิทธิ์สุ่มเพิ่ม +1:
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={goToBreathingAndStart}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-[#C7D4F4] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#2B4ACB] hover:bg-[#EEF4FF]"
                >
                  <Wind className="h-3.5 w-3.5 shrink-0" />
                  ฝึกหายใจ (+1)
                </button>
                <button
                  type="button"
                  onClick={goToBodyAwareness}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-[#CBE7DF] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0F766E] hover:bg-[#ECFDF5]"
                >
                  <HeartHandshake className="h-3.5 w-3.5 shrink-0" />
                  รับรู้ร่างกาย (+1)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

/**
 * Large Full-Screen / Theater Modal when user draws a capsule or clicks "ดูภาพใหญ่ในจอ"
 */
export const SafePlaceLargeModal: React.FC<{
  controller: SafePlaceController;
}> = ({ controller }) => {
  const {
    currentDraw,
    remainingDraws,
    isDrawing,
    isLargeModalOpen,
    setIsLargeModalOpen,
    useCanvasOptIn,
    setUseCanvasOptIn,
    imageLoadFailed,
    setImageLoadFailed,
    visualGate,
    handleDrawCapsule,
    goToBreathingAndStart,
    goToBodyAwareness,
  } = controller;

  const [showModalShareTray, setShowModalShareTray] = useState(false);
  const {
    sharePayload,
    copiedShareText,
    isExportingCard,
    handleCopyShareText,
    handleNativeShareWithImage,
    handleDownloadSafeCardPng,
  } = useSafePlaceShare(currentDraw, useCanvasOptIn);

  useEffect(() => {
    setShowModalShareTray(false);
  }, [currentDraw?.card.cardIndex]);

  useEffect(() => {
    if (!isLargeModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsLargeModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLargeModalOpen, setIsLargeModalOpen]);

  if (!isLargeModalOpen || !currentDraw) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="safe-place-modal-title"
    >
      <div className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-[#DCE4F2] bg-white p-5 sm:p-7 shadow-2xl">
        {/* Modal Top Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#EEF4FF] px-2.5 py-0.5 font-semibold text-[#2B4ACB]">
                <Sparkles className="h-3.5 w-3.5" />
                พื้นที่ปลอดภัยของคุณ
              </span>
              <span className="font-medium text-[#4A5873]">{currentDraw.card.vibeTag}</span>
              <span className="text-[#64748B]">· สิทธิ์สุ่มคงเหลือ {remainingDraws} ครั้ง</span>
            </div>
            <h3
              id="safe-place-modal-title"
              className="font-play mt-1.5 text-xl sm:text-2xl font-bold text-[#162033]"
            >
              {currentDraw.item.titleTh}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setIsLargeModalOpen(false)}
            aria-label="ปิดหน้าต่างภาพใหญ่"
            className="rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] p-2 text-[#4A5873] hover:bg-[#EEF4FF] hover:text-[#162033]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Large Safe Place Visual */}
        {visualGate.disableImagery ? (
          <div className="mt-4 rounded-2xl border border-[#CBE7DF] bg-[#F0FDF9] p-5">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
              <div>
                <p className="text-sm font-semibold text-[#162033]">
                  พักส่วนภาพชั่วคราวเพื่อความสงบของใจ (ยังเลือกฝึกหายใจและรับรู้ร่างกายด้านล่างได้)
                </p>
                <p className="mt-1 text-xs text-[#4A5873]">{visualGate.guidanceMessage}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative mt-4 overflow-hidden rounded-2xl border border-[#E2E8F5] bg-[#EEF2F7] shadow-inner">
            {useCanvasOptIn ? (
              <SafeWatercolorCanvas draw={currentDraw} />
            ) : !imageLoadFailed ? (
              <div className="relative">
                <img
                  src={currentDraw.item.imageUrl}
                  alt={currentDraw.item.imageAltTh}
                  referrerPolicy="no-referrer"
                  onError={() => setImageLoadFailed(true)}
                  style={{ filter: currentDraw.card.vibe.cssFilter }}
                  className="aspect-video w-full max-h-[54vh] object-cover transition-all duration-500"
                />
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ background: currentDraw.card.vibe.tintOverlayCss }}
                  aria-hidden="true"
                />
                {renderAmbientSvgOverlay(currentDraw.card.vibe.overlayEffect)}
                <div className="pointer-events-none absolute bottom-3 left-3 rounded-xl bg-white/85 px-3.5 py-1.5 backdrop-blur-sm">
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
                <Sparkles className="h-8 w-8 text-[#3B5BDB]" />
                <p className="mt-2 text-base font-semibold text-[#162033]">
                  {currentDraw.item.titleTh}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Situational Encouragement + Grounding Invitation */}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4">
            <div className="flex items-start gap-2.5">
              <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
              <div>
                <p className="text-xs font-semibold text-[#92400E]">
                  ข้อความจากลูกบอลสำหรับสิ่งที่คุณกำลังเผชิญ
                </p>
                <h4 className="font-play mt-1 text-sm font-bold text-[#162033]">
                  {currentDraw.encouragementTitleTh}
                </h4>
                <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-[#334155]">
                  {currentDraw.encouragementBodyTh}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F5] bg-[#F8FAFD] p-4">
            <p className="text-xs sm:text-sm leading-relaxed text-[#162033]">
              {currentDraw.item.validationFirstTh}
            </p>
            <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-[#4A5873]">
              {currentDraw.item.gentleInvitationTh}
            </p>
          </div>
        </div>

        {/* Immediate Share Safe Place Image + Text directly in "พื้นที่ปลอดภัยของคุณ" modal */}
        {sharePayload && (
          <div className="mt-4 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowModalShareTray((v) => !v)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#CBE7DF] bg-[#ECFDF5] px-4 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#D1FAE5]"
              >
                <Share2 className="h-4 w-4" />
                แชร์ภาพพร้อมข้อความ (โซเชียล / อีเมล)
              </button>
              <button
                type="button"
                disabled={isExportingCard}
                onClick={handleDownloadSafeCardPng}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#C7D4F4] bg-[#EEF4FF] px-4 py-2 text-xs font-semibold text-[#2B4ACB] hover:bg-[#E0E7FF] disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                {isExportingCard ? 'กำลังสร้างภาพ...' : 'บันทึกภาพ+ข้อความ (.PNG)'}
              </button>
              <span className="text-[11px] text-[#64748B]">© KitArRai-You</span>
            </div>

            {showModalShareTray && (
              <SafePlaceShareTray
                sharePayload={sharePayload}
                copiedShareText={copiedShareText}
                isExportingCard={isExportingCard}
                onCopy={handleCopyShareText}
                onNativeShare={handleNativeShareWithImage}
                onDownloadPng={handleDownloadSafeCardPng}
                onClose={() => setShowModalShareTray(false)}
              />
            )}
          </div>
        )}

        {/* Choices right after drawing: Go to Breathing OR Body Awareness to earn +1 draw */}
        <div className="mt-4 rounded-2xl border border-[#D8E5FA] bg-[#F4F7FC] p-4">
          <p className="text-xs sm:text-sm font-semibold text-[#162033]">
            ฝึกครบ 1 รอบ รับสิทธิ์สุ่มเพิ่ม +1:
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={goToBreathingAndStart}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#3B5BDB] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#2F4BC4]"
            >
              <Wind className="h-4 w-4" />
              ไปฝึกหายใจ (4-2-6) · เพิ่มสิทธิ์สุ่ม +1
            </button>

            <button
              type="button"
              onClick={goToBodyAwareness}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#0D625B]"
            >
              <HeartHandshake className="h-4 w-4" />
              ไปฝึกรับรู้ร่างกาย · เพิ่มสิทธิ์สุ่ม +1
            </button>

            {remainingDraws > 0 && (
              <button
                type="button"
                onClick={() => handleDrawCapsule()}
                disabled={isDrawing}
                aria-label={`สุ่มลูกบอลอีกใบ เหลือ ${remainingDraws} ครั้ง`}
                className="flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-full bg-gradient-to-br from-[#0EA5E9] via-[#3B5BDB] to-[#0D9488] text-white shadow-md ring-4 ring-[#E0F2FE] transition-transform hover:scale-105 active:scale-95 disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${isDrawing ? 'animate-spin' : ''}`} />
                <span className="text-[10px] font-bold leading-none">สุ่มอีก</span>
                <span className="text-[9px] opacity-90">({remainingDraws})</span>
              </button>
            )}

            {!visualGate.disableImagery && (
              <button
                type="button"
                onClick={() => setUseCanvasOptIn((v) => !v)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-white px-3.5 py-2 text-xs font-medium text-[#334155] hover:bg-[#EEF4FF]"
              >
                <Palette className="h-3.5 w-3.5 text-[#3B5BDB]" />
                {useCanvasOptIn ? 'ใช้ภาพบรรยากาศ' : 'สลับเป็นภาพสีน้ำ (0 บาท)'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsLargeModalOpen(false)}
              className="ml-auto inline-flex min-h-[44px] items-center rounded-xl border border-[#DCE4F2] bg-white px-4 py-2 text-xs font-medium text-[#4A5873] hover:bg-[#F1F5F9]"
            >
              ปิดหน้าต่างนี้
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Full-width Breathing & Step-by-Step Body Awareness practice section
 * Always accessible below CbtCycleSvg so users can practice multiple rounds and earn +1 draw each time
 */
export const SafePlaceSection: React.FC<{
  controller: SafePlaceController;
  skipped: boolean;
}> = ({ controller, skipped }) => {
  const {
    currentDraw,
    remainingDraws,
    bonusDrawsEarned,
    isLargeModalOpen,
    setIsLargeModalOpen,
    breathState,
    currentBreath,
    breathProgressPercent,
    toggleBreathing,
    bodyStepIndex,
    bodyRoundStep,
    bodyCompletedRounds,
    bodyFeelBetter,
    currentBodyPrompt,
    handleNextBodyStep,
    handlePrevBodyStep,
    handleCompleteBodyFeelBetter,
    handleContinueBodyPractice,
    bonusBannerMsg,
    clearBonusBanner,
    goToGachaBox,
  } = controller;

  if (skipped) return null;

  return (
    <section className="flex flex-1 flex-col justify-between rounded-3xl border border-[#DCE4F2] bg-white p-5 sm:p-6 shadow-sm">
      <div>
        {/* Section Header + Practice Reward Counter */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[#0F766E]">
              ดูแลร่างกายและลมหายใจ · ครบ 1 รอบรับ +1 สิทธิ์สุ่ม
            </p>
            <h3 className="font-play mt-1 text-base sm:text-lg font-bold text-[#162033]">
              ฝึกหายใจและรับรู้ร่างกาย
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-1.5 text-xs font-semibold text-[#162033]">
              สิทธิ์สุ่มคงเหลือ: <span className="text-[#3B5BDB]">{remainingDraws} ครั้ง</span>
              {bonusDrawsEarned > 0 && (
                <span className="ml-1.5 text-[#0F766E]">(ได้เพิ่ม +{bonusDrawsEarned})</span>
              )}
            </span>

            {currentDraw && !isLargeModalOpen && (
              <button
                type="button"
                onClick={() => setIsLargeModalOpen(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#3B5BDB]/30 bg-[#EEF4FF] px-3 py-1.5 text-xs font-semibold text-[#2B4ACB] hover:bg-[#E0E7FF]"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                ดูภาพใหญ่
              </button>
            )}
          </div>
        </div>

        {/* Reward toast banner when +1 draw earned */}
        {bonusBannerMsg && (
          <div className="mt-4 flex flex-col gap-2.5 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0F766E]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{bonusBannerMsg}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={goToGachaBox}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#0F766E] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0D625B]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                ไปสุ่มลูกบอลเพิ่ม (เหลือ {remainingDraws})
              </button>
              <button
                type="button"
                onClick={clearBonusBanner}
                aria-label="ปิดการแจ้งเตือน"
                className="rounded-lg p-1 text-[#0F766E] hover:bg-[#D1FAE5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Slow Breathing & Step-by-Step Body Awareness */}
      <div className="mt-4 grid flex-1 gap-4 md:grid-cols-2">
        {/* Breathing Pacer */}
        <div
          id="safeplace-breathing-card"
          className="flex flex-col justify-between rounded-2xl border border-[#D8E5FA] bg-[#F4F7FC] p-4"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Wind className="h-4 w-4 shrink-0 text-[#3B5BDB]" />
                <h4 className="font-play text-sm font-bold text-[#162033]">
                  ฝึกหายใจเข้า-ออกช้าๆ (4-2-6)
                </h4>
              </div>
              <button
                type="button"
                onClick={toggleBreathing}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-[#3B5BDB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2F4BC4]"
              >
                {breathState.active ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    หยุดพัก
                  </>
                ) : (
                  <>
                    <PlayIcon className="h-3.5 w-3.5" />
                    เริ่มนำจังหวะ (+1 สิทธิ์/รอบ)
                  </>
                )}
              </button>
            </div>

            <p className="mt-2 text-xs text-[#4A5873]">
              {currentDraw?.grounding.breathingCueTh ??
                'เข้า 4 วิ · พัก 2 วิ · ออก 6 วิ'}
            </p>
          </div>

          <div className="mt-4 space-y-3">
            <div className="flex items-center gap-4 rounded-2xl border border-[#E2E8F5] bg-white p-4">
              <div
                className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-[#3B5BDB] bg-[#EEF4FF] font-play text-lg font-bold text-[#3B5BDB] transition-transform duration-1000 ${
                  breathState.active ? currentBreath.scale : 'scale-100'
                }`}
              >
                {breathState.active ? `${breathState.remaining}s` : '4·2·6'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#162033]">
                  {breathState.active
                    ? currentBreath.label
                    : 'กดเริ่มครบ 1 รอบ (12 วิ) รับ +1 สิทธิ์'}
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {breathState.completedRounds > 0
                    ? `สำเร็จ ${breathState.completedRounds} รอบ (+${breathState.completedRounds} สิทธิ์)`
                    : 'หายใจตามจังหวะที่สบาย'}
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[#4A5873]">
                <span>ความคืบหน้ารอบนี้</span>
                <span className="tabular-nums">{breathProgressPercent}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCE4F2]">
                <div
                  className="h-full rounded-full bg-[#3B5BDB] transition-all duration-700"
                  style={{ width: `${breathProgressPercent}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Progressive Step-by-Step Body Awareness & Grounding */}
        <div
          id="safeplace-body-card"
          className="flex flex-col justify-between rounded-2xl border border-[#CBE7DF] bg-[#F2FBF8] p-4"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-play text-sm font-bold text-[#162033]">
                รับรู้ร่างกายและปัจจุบัน
              </h4>
              <span className="rounded-lg border border-[#CBE7DF] bg-white/90 px-2.5 py-0.5 text-[11px] font-medium text-[#0F766E]">
                ขั้นที่ {bodyRoundStep}/{BODY_STEPS_PER_ROUND}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#4A5873]">
              ครบ 3 ขั้น (หรือกดดีขึ้นแล้ว) รับ +1 สิทธิ์
              {bodyCompletedRounds > 0 ? ` · ได้ +${bodyCompletedRounds}` : ''}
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
                      ดีใจด้วยนะที่ใจสบายขึ้นแล้ว
                    </p>
                    <p className="mt-0.5 text-xs text-[#4A5873]">
                      ฝึกต่อหรือกลับไปสุ่มภาพเพิ่มได้
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 border-t border-[#D6EDE5] pt-3.5">
            {!bodyFeelBetter ? (
              <>
                <p className="text-xs text-[#334155]">
                  ถ้ายังไม่ดีขึ้น กดไปข้างหน้าเพื่อดูขั้นถัดไป
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {bodyStepIndex > 0 && (
                    <button
                      type="button"
                      onClick={handlePrevBodyStep}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#CBE7DF] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#ECFDF5]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      ย้อนกลับ
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleNextBodyStep}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0D625B]"
                  >
                    ยังไม่ดีขึ้น · ไปข้างหน้า
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCompleteBodyFeelBetter}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#0F766E]/40 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#ECFDF5]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    ดีขึ้น / สบายใจแล้ว (+1 สิทธิ์)
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleContinueBodyPractice}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#CBE7DF] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0F766E] hover:bg-[#ECFDF5]"
                >
                  ฝึกรับรู้ร่างกายต่อ (สะสม +1 สิทธิ์อีก)
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                {remainingDraws > 0 && (
                  <button
                    type="button"
                    onClick={goToGachaBox}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#3B5BDB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2F4BC4]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    ไปสุ่มลูกบอล (เหลือ {remainingDraws})
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
