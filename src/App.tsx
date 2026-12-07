import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Home,
  Info,
  PhoneCall,
  Save,
} from 'lucide-react';
import type {
  AiProcessingMode,
  BroadEmotionalNeed,
  CbtReflectionResult,
  ConsentSettings,
  LocalPrivacyStats,
  QuotaStatus,
  SafetyGateResult,
  StoredReflectionEntry,
} from './types/cbt';
import {
  deleteReflectionEntry,
  loadConsentSettings,
  loadEncryptedHistory,
  loadLocalPrivacyStats,
  recordLocalPrivacyEvent,
  saveConsentSettings,
  saveReflectionEntry,
  wipeAllLocalData,
} from './lib/cryptoStorage';
import {
  deidentifyCbtResult,
  deidentifyThaiText,
  rehydrateCbtResult,
} from './lib/deidentify';
import { detectLocalCognitiveBiases, COGNITIVE_BIAS_PRESETS } from './lib/cognitiveBiases';
import {
  authorizeAndWarmupDeviceGemini,
  composeVisualWithDeviceGemini,
  getDeviceGeminiStatus,
  reflectWithDeviceGemini,
  type DeviceGeminiAvailability,
} from './lib/deviceGemini';
import { evaluateLlmOutputSafety, runSafetyGateWithTimeout } from './lib/safetyGate';
import { getTrialHeaders } from './lib/trialClient';
import { OnboardingConsent } from './components/OnboardingConsent';
import { VoiceTextInput, type DirectThoughtRecordDraft } from './components/VoiceTextInput';
import { CbtCycleSvg } from './components/CbtCycleSvg';
import { inferStoryThemeFromText } from './components/StoryThemeVisual';
import {
  SafePlaceGachaSidebarCard,
  SafePlaceLargeModal,
  SafePlaceSection,
  useSafePlaceController,
} from './components/SafePlaceSection';
import { CrisisUi } from './components/CrisisUi';
import {
  LocalHistoryAndExport,
  downloadPlainText,
} from './components/LocalHistoryAndExport';
import { WhatWeStoreView } from './components/WhatWeStoreView';
import { OfflineIndicator } from './components/PWAControls';

type ActiveTab = 'reflect' | 'history' | 'privacy';
type PipelineStep = 'input' | 'result';

export default function App() {
  const [consent, setConsent] = useState<ConsentSettings | null>(() => loadConsentSettings());
  const [activeTab, setActiveTab] = useState<ActiveTab>('reflect');
  const [pipelineStep, setPipelineStep] = useState<PipelineStep>('input');
  const [homeResetKey, setHomeResetKey] = useState(0);
  const [preferHomeScreen, setPreferHomeScreen] = useState(false);

  const [showEmergencyModal, setShowEmergencyModal] = useState(false);

  // Step 1 Input state
  const [rawText, setRawText] = useState('');
  const [inputMethod, setInputMethod] = useState<
    'text' | 'voice_on_device' | 'voice_cloud_fallback'
  >('text');
  const [sttConfidence, setSttConfidence] = useState<number | null>(null);
  const [inputSafety, setInputSafety] = useState<SafetyGateResult | null>(null);

  // Step 4-6 Results state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isRegeneratingVisual, setIsRegeneratingVisual] = useState(false);
  const [visualError, setVisualError] = useState<string | null>(null);
  const [editedCbtResult, setEditedCbtResult] = useState<CbtReflectionResult | null>(null);
  const [rehydrateEnabled, setRehydrateEnabled] = useState(false);
  const [customMaskedWords, setCustomMaskedWords] = useState<string[]>([]);
  const [outputSafetyAlert, setOutputSafetyAlert] = useState<SafetyGateResult | null>(null);
  const [safePlaceSkipped, setSafePlaceSkipped] = useState(false);
  const [resonanceScore, setResonanceScore] = useState<number | null>(null);
  const [userEditedCbt, setUserEditedCbt] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Encrypted local history, quotas & stats
  const [history, setHistory] = useState<StoredReflectionEntry[]>([]);
  const [stats, setStats] = useState<LocalPrivacyStats>(() => loadLocalPrivacyStats());
  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [deviceGeminiStatus, setDeviceGeminiStatus] =
    useState<DeviceGeminiAvailability>('unsupported');

  useEffect(() => {
    loadEncryptedHistory().then(setHistory);
    getDeviceGeminiStatus().then(setDeviceGeminiStatus);
    fetch('/api/config/status', {
      credentials: 'include',
      headers: getTrialHeaders(),
    })
      .then((r) => r.json())
      .then((data: QuotaStatus) => setQuota(data))
      .catch(() => {
        // Offline fallback
      });
  }, []);

  const aiMode: AiProcessingMode = useMemo(() => {
    if (consent?.aiMode) return consent.aiMode;
    if (consent?.consentDeviceGemini && !consent?.consentCloudAnonymizedCbt) {
      return 'own_device';
    }
    if (consent && !consent.consentCloudAnonymizedCbt) {
      return 'manual_diary';
    }
    return 'developer_trial';
  }, [consent]);

  const handleChangeAiMode = (nextMode: AiProcessingMode) => {
    if (!consent) return;
    setApiError(null);
    setVisualError(null);
    const updated: ConsentSettings = {
      ...consent,
      aiMode: nextMode,
      consentCloudAnonymizedCbt: nextMode === 'developer_trial',
      consentDeviceGemini: nextMode === 'own_device',
    };
    saveConsentSettings(updated);
    setConsent(updated);
    if (nextMode === 'own_device') {
      void authorizeAndWarmupDeviceGemini().then(setDeviceGeminiStatus);
    }
  };

  const effectiveCustomMaskedWords = customMaskedWords;

  // Automatic On-Device De-identification in RAM (zero manual verification step)
  const deidResult = useMemo(
    () =>
      deidentifyThaiText(rawText, {
        enableSecondPass: true,
        customMaskedWords: effectiveCustomMaskedWords,
      }),
    [rawText, effectiveCustomMaskedWords]
  );

  // Displayed CBT result (anonymized by default; optional local-only RAM re-hydration)
  const displayedCbt = useMemo(() => {
    if (!editedCbtResult) return null;
    if (!rehydrateEnabled || Object.keys(deidResult.mappingTable).length === 0) {
      return editedCbtResult;
    }
    return rehydrateCbtResult(editedCbtResult, deidResult.mappingTable);
  }, [editedCbtResult, rehydrateEnabled, deidResult.mappingTable]);

  const handleCompleteOnboarding = (settings: ConsentSettings) => {
    saveConsentSettings(settings);
    setConsent(settings);
  };

  const handleUpdateConsent = (next: ConsentSettings) => {
    saveConsentSettings(next);
    setConsent(next);
  };

  const handleSafetyEvaluated = useCallback((res: SafetyGateResult) => {
    setInputSafety(res);
  }, []);

  const handleHotlineTap = () => {
    const nextStats = recordLocalPrivacyEvent({ hotlineTap: true });
    setStats(nextStats);
  };

  const handleUseLocalOnlyTemplate = (overrideText?: string) => {
    const effectiveRaw = typeof overrideText === 'string' ? overrideText : rawText;
    const effectiveDeid =
      typeof overrideText === 'string'
        ? deidentifyThaiText(effectiveRaw, {
            enableSecondPass: true,
            customMaskedWords: effectiveCustomMaskedWords,
          })
        : deidResult;

    const limited = (inputSafety?.level ?? 0) >= 2 || Boolean(consent?.lowStimulationMode);
    const anonText = effectiveDeid.anonymizedText.trim();

    let parsedSituation = anonText;
    let parsedThoughts = '';
    let parsedBehaviors = '';

    const hasGuidedMarkers =
      anonText.includes('วันนี้เจอเหตุการณ์:') ||
      anonText.includes('ความรู้สึกและความคิด:') ||
      anonText.includes('การจัดการความคิดและอารมณ์ที่ทำไปแล้ว:');

    if (hasGuidedMarkers) {
      const sitMatch = anonText.match(
        /วันนี้เจอเหตุการณ์:\s*([\s\S]*?)(?=\n(?:ความรู้สึกและความคิด:|การจัดการความคิดและอารมณ์ที่ทำไปแล้ว:)|$)/
      );
      const feelMatch = anonText.match(
        /ความรู้สึกและความคิด:\s*([\s\S]*?)(?=\nการจัดการความคิดและอารมณ์ที่ทำไปแล้ว:|$)/
      );
      const copeMatch = anonText.match(/การจัดการความคิดและอารมณ์ที่ทำไปแล้ว:\s*([\s\S]*)$/);

      parsedSituation = sitMatch?.[1]?.trim() ?? '';
      parsedThoughts = feelMatch?.[1]?.trim() ?? '';
      parsedBehaviors = copeMatch?.[1]?.trim() ?? '';
    }

    const localTemplate: CbtReflectionResult = {
      situation: parsedSituation,
      automatic_thoughts: parsedThoughts,
      thought_belief_percent: null,
      cognitive_biases: limited ? [] : detectLocalCognitiveBiases(effectiveRaw),
      emotions: [],
      physical_sensations: '',
      behaviors_or_urges: parsedBehaviors,
      empathic_reflection: limited
        ? 'พักหายใจสักครู่ ข้อมูลอยู่บนเครื่องนี้เท่านั้น'
        : 'จัดวางตามสิ่งที่คุณเล่าแล้ว แตะเติมหรือปรับคะแนนได้ด้านบน',
      broad_emotional_need: 'grounding',
      gentle_next_step: limited
        ? 'ดื่มน้ำอุ่นหรือพักสักครู่ โทร 1323 ได้เสมอ'
        : 'เติมช่องที่ยังว่างตามจริง แล้วกดบันทึก Diary',
      story_theme: inferStoryThemeFromText(anonText),
      ai_source: 'local_template',
      limitedMode: limited,
    };

    const nextStats = recordLocalPrivacyEvent({ safetyLevel: inputSafety?.level ?? 0 });
    setStats(nextStats);
    setEditedCbtResult(localTemplate);
    setOutputSafetyAlert(null);
    setSafePlaceSkipped(false);
    setResonanceScore(null);
    setUserEditedCbt(false);
    setSavedNotice(false);
    setApiError(null);
    setPreferHomeScreen(false);
    setPipelineStep('result');
  };

  // Direct submission: Auto Safety Gate + Auto On-Device De-id -> Device Gemini first, then Cloud Gemini fallback
  const handleAutoReflectSubmit = async (overrideText?: string) => {
    setApiError(null);
    const effectiveRaw = typeof overrideText === 'string' ? overrideText : rawText;
    const effectiveDeid =
      typeof overrideText === 'string'
        ? deidentifyThaiText(effectiveRaw, {
            enableSecondPass: true,
            customMaskedWords: effectiveCustomMaskedWords,
          })
        : deidResult;

    const latestSafety = await runSafetyGateWithTimeout(effectiveRaw, 'input_raw');
    setInputSafety(latestSafety);

    if (latestSafety.triggerCircuitBreaker) {
      return;
    }

    setIsAnalyzing(true);

    const mode: 'standard' | 'limited' =
      latestSafety.level >= 2 || consent?.lowStimulationMode ? 'limited' : 'standard';

    const applyReflectionResult = (reflectionRaw: CbtReflectionResult) => {
      const reflection = deidentifyCbtResult(reflectionRaw, {
        customMaskedWords: effectiveCustomMaskedWords,
      });
      const outCheck = evaluateLlmOutputSafety(reflection);
      if (outCheck.level >= 2) {
        setOutputSafetyAlert(outCheck);
        reflection.empathic_reflection =
          'ขอบคุณที่แบ่งปันเรื่องราวที่หนักใจนี้ออกมา ความรู้สึกของคุณมีความหมาย และคุณไม่จำเป็นต้องเร่งรีบแก้ไขทุกอย่างในทันที';
        reflection.limitedMode = true;
      } else {
        setOutputSafetyAlert(null);
      }

      const nextStats = recordLocalPrivacyEvent({ safetyLevel: latestSafety.level });
      setStats(nextStats);

      setEditedCbtResult(reflection);
      setSafePlaceSkipped(false);
      setResonanceScore(null);
      setUserEditedCbt(false);
      setSavedNotice(false);
      setPreferHomeScreen(false);
      setPipelineStep('result');
    };

    if (aiMode === 'manual_diary') {
      handleUseLocalOnlyTemplate(effectiveRaw);
      setIsAnalyzing(false);
      return;
    }

    try {
      // 1. User's own on-device Gemini mode (zero developer server tokens)
      if (aiMode === 'own_device') {
        const deviceReflection = await reflectWithDeviceGemini(
          effectiveDeid.anonymizedText,
          mode
        );
        if (deviceReflection) {
          applyReflectionResult(deviceReflection);
          return;
        }
        setApiError(
          'เบราว์เซอร์หรืออุปกรณ์นี้ยังไม่รองรับ AI บนอุปกรณ์ คุณสามารถเลือก “ทดลองใช้ 1 ครั้ง (AI ของนักพัฒนา)” หรือ “กรอก Diary เอง (ฟรีไม่จำกัด)” ได้ทันที'
        );
        return;
      }

      // 2. Developer 1-time free trial via server-side Gemini API (token-saving 1-shot story + 5-Part CBT)
      const resp = await fetch('/api/cbt/reflect', {
        method: 'POST',
        credentials: 'include',
        headers: getTrialHeaders(),
        body: JSON.stringify({
          anonymizedText: effectiveDeid.anonymizedText,
          mode,
        }),
      });
      const data = await resp.json();

      if (data.quota) {
        setQuota((prev) => (prev ? { ...prev, ...data.quota } : data.quota));
      }

      if (!resp.ok) {
        if (data.circuitBreaker) {
          setInputSafety({
            level: 3,
            checkpoint: 'input_raw',
            category: 'crisis_self_harm',
            confidence: 0.99,
            matchedSignals: ['Server secondary safety guard'],
            failSafeTriggered: false,
            otherHarmDetected: false,
            disableImagery: true,
            limitReflectionDepth: true,
            triggerCircuitBreaker: true,
            repeatedModerateTrend: false,
            guidanceMessage: data.error,
          });
          return;
        }
        setApiError(
          data.error ||
            'ไม่สามารถเชื่อมต่อระบบวิเคราะห์ได้ในขณะนี้ คุณยังเลือกจัดโครงสร้างบนเครื่องเองได้ทันที'
        );
        return;
      }

      const reflection = data.reflection as CbtReflectionResult;
      applyReflectionResult(reflection);
    } catch {
      setApiError(
        'ไม่สามารถเชื่อมต่ออินเทอร์เน็ตหรือเซิร์ฟเวอร์ได้ คุณยังกดจัดโครงสร้างบนเครื่องเองแบบออฟไลน์ได้'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleRegenerateVisual = async () => {
    if (!editedCbtResult) return;
    setVisualError(null);
    setIsRegeneratingVisual(true);

    const storySummaryRaw = [
      editedCbtResult.situation,
      editedCbtResult.automatic_thoughts,
      editedCbtResult.emotions.map((e) => e.label).join(' '),
      editedCbtResult.physical_sensations,
      editedCbtResult.behaviors_or_urges,
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    const safeSourceText =
      deidentifyThaiText(storySummaryRaw || rawText, {
        enableSecondPass: true,
        customMaskedWords: effectiveCustomMaskedWords,
      }).anonymizedText || 'กำลังต้องการพื้นที่สงบและกำลังใจ';

    if (aiMode === 'manual_diary') {
      setVisualError('กำลังใช้งานโหมดไม่ใช้ AI สามารถกด “เปลี่ยนฉาก” บนเครื่องได้ฟรีไม่จำกัด');
      setIsRegeneratingVisual(false);
      return;
    }

    try {
      if (aiMode === 'own_device') {
        const deviceTheme = await composeVisualWithDeviceGemini(
          safeSourceText,
          editedCbtResult.broad_emotional_need
        );
        if (deviceTheme) {
          setEditedCbtResult((prev) =>
            prev ? { ...prev, story_theme: deviceTheme, ai_source: 'device_gemini' } : prev
          );
          return;
        }
        setVisualError('อุปกรณ์นี้ยังไม่รองรับ AI บนอุปกรณ์ สามารถกด “เปลี่ยนฉาก” บนเครื่องได้ฟรีไม่จำกัด');
        return;
      }

      const resp = await fetch('/api/visual/compose', {
        method: 'POST',
        credentials: 'include',
        headers: getTrialHeaders(),
        body: JSON.stringify({
          anonymizedText: safeSourceText,
          broadEmotionalNeed: editedCbtResult.broad_emotional_need,
          previousSceneKey: editedCbtResult.story_theme?.scene_key,
        }),
      });
      const data = await resp.json();

      if (data.quota) {
        setQuota((prev) => (prev ? { ...prev, ...data.quota } : data.quota));
      }

      if (!resp.ok) {
        setVisualError(data.error || 'ไม่สามารถสร้างภาพด้วย Gemini ฟรีได้ในขณะนี้');
        return;
      }

      setEditedCbtResult((prev) =>
        prev
          ? {
              ...prev,
              story_theme: data.story_theme,
              ai_source: 'free_cloud_gemini',
            }
          : prev
      );
    } catch {
      setVisualError('ไม่สามารถเชื่อมต่อเพื่อสร้างภาพใหม่ได้ในขณะนี้ กรุณาลองอีกครั้ง');
    } finally {
      setIsRegeneratingVisual(false);
    }
  };

  const handleSaveToLocalEncryptedHistory = async () => {
    if (!displayedCbt) return;
    if (!consent?.consentLocalEncryptedHistory) {
      setApiError('คุณปิดการบันทึกบนเครื่องไว้ (สามารถเปิดใหม่ได้ในหน้า ข้อมูลเกี่ยวกับแอป)');
      return;
    }

    const entry: StoredReflectionEntry = {
      id: `ref_${Date.now()}`,
      createdAt: new Date().toISOString(),
      inputMethod,
      sttConfidence: sttConfidence ?? undefined,
      safetyLevel: inputSafety?.level ?? 0,
      cbt: displayedCbt,
      resonanceScore: resonanceScore ?? undefined,
      userEdited: userEditedCbt,
      safePlaceUsed:
        safePlaceSkipped || (inputSafety?.level ?? 0) >= 2 || consent.lowStimulationMode
          ? null
          : displayedCbt.broad_emotional_need,
    };

    const next = await saveReflectionEntry(entry);
    setHistory(next);
    setSavedNotice(true);
  };

  const handleSaveDirectThoughtRecord = async (draft: DirectThoughtRecordDraft) => {
    if (!consent?.consentLocalEncryptedHistory) {
      throw new Error('CONSENT_DISABLED');
    }

    const combinedForSafety = [
      draft.situation,
      draft.automaticThoughts,
      draft.emotionLabel,
      draft.physicalSensations,
      draft.behaviorsOrUrges,
      draft.noteForTherapist,
    ]
      .filter(Boolean)
      .join(' ');

    const latestSafety = await runSafetyGateWithTimeout(combinedForSafety, 'input_raw');
    setInputSafety(latestSafety);

    const nextStats = recordLocalPrivacyEvent({ safetyLevel: latestSafety.level });
    setStats(nextStats);

    if (latestSafety.triggerCircuitBreaker) {
      return;
    }

    const matchedPreset = draft.cognitiveBiasNameTh
      ? COGNITIVE_BIAS_PRESETS.find((p) => p.name_th === draft.cognitiveBiasNameTh)
      : undefined;

    const cognitiveBiases = matchedPreset
      ? [
          {
            name_th: matchedPreset.name_th,
            clue_from_text:
              draft.automaticThoughts || draft.situation || 'ระบุโดยผู้ใช้ใน Thought Record',
            gentle_reframe_question: matchedPreset.defaultQuestion,
          },
        ]
      : [];

    const emotions = draft.emotionLabel
      ? [
          {
            label: draft.emotionLabel,
            intensity_10: draft.emotionScore10,
            suggested_intensity:
              draft.emotionScore10 !== null ? draft.emotionScore10 * 10 : 0,
          },
        ]
      : [];

    const cbt: CbtReflectionResult = {
      situation: draft.situation,
      automatic_thoughts: draft.automaticThoughts,
      thought_belief_percent: draft.thoughtBeliefPercent,
      cognitive_biases: cognitiveBiases,
      emotions,
      physical_sensations: draft.physicalSensations,
      behaviors_or_urges: draft.behaviorsOrUrges,
      empathic_reflection:
        'บันทึก Thought Record โดยตรงจากผู้ใช้สำหรับนำไปพูดคุยกับผู้บำบัด',
      broad_emotional_need: 'grounding',
      gentle_next_step: draft.noteForTherapist,
      story_theme: inferStoryThemeFromText(combinedForSafety),
      limitedMode: latestSafety.level >= 2 || Boolean(consent.lowStimulationMode),
    };

    const entry: StoredReflectionEntry = {
      id: `ref_${Date.now()}`,
      createdAt: new Date().toISOString(),
      inputMethod: 'text',
      entrySource: 'direct_thought_record',
      safetyLevel: latestSafety.level,
      cbt,
      noteForTherapist: draft.noteForTherapist || undefined,
      userEdited: true,
      safePlaceUsed: null,
    };

    const next = await saveReflectionEntry(entry);
    setHistory(next);
  };

  const handleGoHome = () => {
    setActiveTab('reflect');
    setPipelineStep('input');
    setPreferHomeScreen(true);
    setHomeResetKey((k) => k + 1);
  };

  const handleResetSession = () => {
    setRawText('');
    setCustomMaskedWords([]);
    setInputMethod('text');
    setSttConfidence(null);
    setInputSafety(null);
    setEditedCbtResult(null);
    setOutputSafetyAlert(null);
    setApiError(null);
    setVisualError(null);
    setSavedNotice(false);
    setPipelineStep('input');
    setPreferHomeScreen(true);
    setHomeResetKey((k) => k + 1);
    setActiveTab('reflect');
  };

  const handleDeleteEntry = async (id: string) => {
    const next = await deleteReflectionEntry(id);
    setHistory(next);
  };

  const handleWipeAllData = async () => {
    await wipeAllLocalData();
    setHistory([]);
    setStats(loadLocalPrivacyStats());
    setConsent(null);
    handleResetSession();
  };

  const effectiveSafetyLevel = Math.max(
    inputSafety?.level ?? 0,
    outputSafetyAlert?.level ?? 0
  ) as 0 | 1 | 2 | 3;

  const handleSelectSafePlaceNeed = useCallback((need: BroadEmotionalNeed) => {
    setEditedCbtResult((prev) => (prev ? { ...prev, broad_emotional_need: need } : prev));
  }, []);

  const safePlaceController = useSafePlaceController({
    need: displayedCbt?.broad_emotional_need ?? 'grounding',
    reflection: displayedCbt,
    onSelectNeed: handleSelectSafePlaceNeed,
    safetyLevel: effectiveSafetyLevel,
    lowStimulationMode: Boolean(consent?.lowStimulationMode),
  });

  if (!consent) {
    return (
      <div className="min-h-screen bg-[#F6F7FB]">
        <OnboardingConsent
          onComplete={handleCompleteOnboarding}
          onOpenEmergency={() => setShowEmergencyModal(true)}
        />
        {showEmergencyModal && (
          <CrisisUi
            isModal
            onClose={() => setShowEmergencyModal(false)}
            onHotlineTap={handleHotlineTap}
          />
        )}
        <OfflineIndicator />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7FB] pb-20 md:pb-12">
      {/* Top Bar Contract: Compact h-14 on mobile for <=15% sticky height cap */}
      <header className="no-print sticky top-0 z-30 border-b border-[#E4E8F2] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 md:h-16 max-w-6xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6">
          {/* Zone 1: Single text element wordmark (returns Home) */}
          <button
            type="button"
            onClick={handleGoHome}
            className="font-play text-lg sm:text-xl font-bold tracking-tight text-[#171D2E] whitespace-nowrap shrink-0"
          >
            KitArRai <span className="font-normal text-[#4F46E5]">(คิดอะไร)</span>
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4E5A78]">
            <button
              type="button"
              onClick={handleGoHome}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'reflect'
                  ? 'text-[#171D2E] underline underline-offset-8 decoration-2 decoration-[#4F46E5]'
                  : 'hover:text-[#171D2E]'
              }`}
            >
              หน้าแรก
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'history'
                  ? 'text-[#171D2E] underline underline-offset-8 decoration-2 decoration-[#4F46E5]'
                  : 'hover:text-[#171D2E]'
              }`}
            >
              Diary ({history.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('privacy')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'privacy'
                  ? 'text-[#171D2E] underline underline-offset-8 decoration-2 decoration-[#4F46E5]'
                  : 'hover:text-[#171D2E]'
              }`}
            >
              เกี่ยวกับแอป
            </button>
          </nav>

          {/* Zone 3: Primary safety action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowEmergencyModal(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#E11D48] px-3 sm:px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#BE123C] whitespace-nowrap shrink-0"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              สายด่วน 1323
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:py-8">
        {activeTab === 'reflect' && (
          <>
            {inputSafety?.triggerCircuitBreaker ? (
              <CrisisUi
                safetyResult={inputSafety}
                onResetSession={handleResetSession}
                onHotlineTap={handleHotlineTap}
              />
            ) : (
              <div className="mx-auto max-w-5xl space-y-5">
                {/* Compact 3-Step Flow Breadcrumb */}
                <div className="no-print flex flex-wrap items-center justify-between gap-2 text-xs text-[#4E5A78]">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span
                      className={
                        pipelineStep === 'input'
                          ? 'font-semibold text-[#4F46E5]'
                          : 'text-[#0D9488] font-medium'
                      }
                    >
                      1. เล่าเรื่อง
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        pipelineStep === 'result' && !savedNotice
                          ? 'font-semibold text-[#4F46E5]'
                          : savedNotice
                            ? 'text-[#0D9488] font-medium'
                            : ''
                      }
                    >
                      2. เรียบเรียง
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        savedNotice ? 'font-semibold text-[#0D9488]' : ''
                      }
                    >
                      3. Diary
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {consent.lowStimulationMode && (
                      <span className="font-medium text-[#D97706]">โหมดสงบ</span>
                    )}
                    {pipelineStep === 'result' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setPreferHomeScreen(false);
                            setPipelineStep('input');
                          }}
                          className="min-h-[38px] rounded-lg px-2.5 text-xs font-medium text-[#4F46E5] hover:bg-[#EEF2FF]"
                        >
                          ← แก้ไข
                        </button>
                        <button
                          type="button"
                          onClick={handleGoHome}
                          aria-label="กลับหน้าแรก"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E4E8F2] bg-white px-3 text-xs font-semibold text-[#171D2E] hover:bg-[#EEF2FF]"
                        >
                          <Home className="h-3.5 w-3.5 text-[#4F46E5]" />
                          <span>Home</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {pipelineStep === 'input' && (
                  <VoiceTextInput
                    text={rawText}
                    onTextChange={setRawText}
                    inputMethod={inputMethod}
                    onInputMethodChange={setInputMethod}
                    sttConfidence={sttConfidence}
                    onSttConfidenceChange={setSttConfidence}
                    safetyResult={inputSafety}
                    onSafetyEvaluated={handleSafetyEvaluated}
                    quota={quota}
                    onQuotaUpdated={(partial) =>
                      setQuota((prev) => (prev ? { ...prev, ...partial } : prev))
                    }
                    canUseCloud={consent.consentCloudAnonymizedCbt}
                    isAnalyzing={isAnalyzing}
                    apiError={apiError}
                    autoDeidPreviewCount={deidResult.piiCount}
                    deidResult={deidResult}
                    customMaskedWords={customMaskedWords}
                    effectiveCustomMaskedWords={effectiveCustomMaskedWords}
                    onAddCustomMaskWord={(word) => {
                      const clean = word.trim();
                      if (clean.length >= 2) {
                        setCustomMaskedWords((prev) =>
                          prev.includes(clean) ? prev : [...prev, clean]
                        );
                      }
                    }}
                    onRemoveCustomMaskWord={(word) =>
                      setCustomMaskedWords((prev) => prev.filter((w) => w !== word))
                    }
                    onAutoReflectSubmit={handleAutoReflectSubmit}
                    onUseLocalOnlyTemplate={handleUseLocalOnlyTemplate}
                    canSaveHistory={Boolean(consent.consentLocalEncryptedHistory)}
                    onSaveDirectThoughtRecord={handleSaveDirectThoughtRecord}
                    onOpenTherapistForm={() => setActiveTab('history')}
                    savedEntriesCount={history.length}
                    homeResetKey={homeResetKey}
                    startAtHome={preferHomeScreen}
                    aiMode={aiMode}
                    onChangeAiMode={handleChangeAiMode}
                    deviceGeminiStatus={deviceGeminiStatus}
                  />
                )}

                {pipelineStep === 'result' && displayedCbt && editedCbtResult && (
                  <div className="space-y-5">
                    <CbtCycleSvg
                      reflection={displayedCbt}
                      onChange={(updated) => {
                        setEditedCbtResult(updated);
                        setRehydrateEnabled(false);
                        if (!userEditedCbt) {
                          setUserEditedCbt(true);
                          setStats(recordLocalPrivacyEvent({ edited: true }));
                        }
                      }}
                      hasMappingTable={Object.keys(deidResult.mappingTable).length > 0}
                      autoMaskedCount={deidResult.piiCount}
                      rehydrateEnabled={rehydrateEnabled}
                      onToggleRehydrate={setRehydrateEnabled}
                      safetyLevel={effectiveSafetyLevel}
                      lowStimulationMode={consent.lowStimulationMode}
                      isRegeneratingVisual={isRegeneratingVisual}
                      visualError={visualError}
                      onRegenerateVisual={handleRegenerateVisual}
                      aiTrialsRemaining={
                        aiMode === 'developer_trial'
                          ? quota
                            ? Math.max(
                                0,
                                (quota.aiTrialLimit ?? 1) - (quota.aiTrialUsed ?? 0)
                              )
                            : 1
                          : aiMode === 'own_device' && deviceGeminiStatus === 'ready'
                            ? 1
                            : 0
                      }
                      belowDiagramExtra={
                        <SafePlaceSection
                          controller={safePlaceController}
                          skipped={safePlaceSkipped}
                        />
                      }
                      rightEditorActions={
                        <div className="no-print rounded-3xl border border-[#E4E8F2] bg-white p-4 shadow-sm space-y-2.5">
                          <button
                            type="button"
                            onClick={handleSaveToLocalEncryptedHistory}
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#6366F1] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:opacity-95"
                          >
                            <Save className="h-4 w-4 shrink-0" />
                            บันทึก Diary
                          </button>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                downloadPlainText({
                                  id: 'preview',
                                  createdAt: new Date().toISOString(),
                                  inputMethod,
                                  safetyLevel: effectiveSafetyLevel,
                                  cbt: displayedCbt,
                                  userEdited: userEditedCbt,
                                })
                              }
                              className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-[#E4E8F2] bg-white px-3 py-1.5 text-xs font-medium text-[#171D2E] hover:bg-[#F6F7FB]"
                            >
                              .TXT
                            </button>

                            <button
                              type="button"
                              onClick={handleResetSession}
                              className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-[#E4E8F2] bg-[#F8F9FE] px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#EEF2FF]"
                            >
                              เริ่มใหม่
                            </button>
                          </div>

                          {savedNotice && (
                            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#99F6E4] bg-[#F0FDFA] px-3.5 py-2.5">
                              <span className="flex items-center gap-1.5 text-xs font-medium text-[#0F766E]">
                                <CheckCircle2 className="h-4 w-4 shrink-0" />
                                บันทึกแล้ว
                              </span>
                              <button
                                type="button"
                                onClick={() => setActiveTab('history')}
                                className="rounded-xl bg-[#0D9488] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0F766E]"
                              >
                                เปิด Diary →
                              </button>
                            </div>
                          )}

                          {apiError && (
                            <p className="text-xs text-[#E11D48]">{apiError}</p>
                          )}
                        </div>
                      }
                      rightSidebarExtra={
                        <SafePlaceGachaSidebarCard
                          controller={safePlaceController}
                          skipped={safePlaceSkipped}
                          onSkip={() => setSafePlaceSkipped(true)}
                          onRestore={() => setSafePlaceSkipped(false)}
                        />
                      }
                    />

                    <SafePlaceLargeModal controller={safePlaceController} />

                    {/* Step 6: Compact Resonance Feedback */}
                    <section className="no-print flex flex-col gap-3 rounded-3xl border border-[#E4E8F2] bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                      <h3 className="font-play text-sm sm:text-base font-bold text-[#171D2E]">
                        ตรงกับความรู้สึกแค่ไหน?
                      </h3>
                      <div className="grid grid-cols-5 gap-1.5">
                        {[
                          { score: 1, label: 'น้อยสุด' },
                          { score: 2, label: 'น้อย' },
                          { score: 3, label: 'กลาง' },
                          { score: 4, label: 'มาก' },
                          { score: 5, label: 'มากสุด' },
                        ].map((opt) => (
                          <button
                            key={opt.score}
                            type="button"
                            onClick={() => setResonanceScore(opt.score)}
                            className={`min-h-[42px] rounded-xl px-1.5 py-1 text-[11px] sm:text-xs font-medium transition-colors ${
                              resonanceScore === opt.score
                                ? 'bg-[#4F46E5] text-white'
                                : 'border border-[#E4E8F2] bg-[#F8F9FE] text-[#334155] hover:bg-[#EEF2FF]'
                            }`}
                          >
                            {opt.score} · {opt.label}
                          </button>
                        ))}
                      </div>
                    </section>

                    {/* Final Step 3: End at Diary Save */}
                    <section
                      id="final-diary-save-card"
                      className="no-print rounded-3xl border border-[#99F6E4] bg-gradient-to-br from-[#F0FDFA] via-white to-[#EEF2FF] p-5 sm:p-6 shadow-sm space-y-4"
                    >
                      <h3 className="font-play text-lg sm:text-xl font-bold text-[#171D2E]">
                        {savedNotice ? 'บันทึกเข้า Diary แล้ว' : '3. บันทึกลง Diary'}
                      </h3>

                      {savedNotice ? (
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                          <button
                            type="button"
                            onClick={() => setActiveTab('history')}
                            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0D9488] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#0F766E]"
                          >
                            <BookOpen className="h-4 w-4" />
                            เปิดดู Diary ({history.length}) →
                          </button>
                          <button
                            type="button"
                            onClick={handleResetSession}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-[#E4E8F2] bg-white px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#334155] hover:bg-[#F8F9FE]"
                          >
                            <Home className="h-4 w-4 text-[#4F46E5]" />
                            Home
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                          <button
                            type="button"
                            onClick={handleSaveToLocalEncryptedHistory}
                            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#4F46E5] to-[#6366F1] px-6 py-3 text-sm font-bold text-white shadow-md hover:opacity-95"
                          >
                            <Save className="h-4 w-4" />
                            บันทึก Diary
                          </button>
                          <div className="grid grid-cols-2 gap-2 sm:flex">
                            <button
                              type="button"
                              onClick={() =>
                                downloadPlainText({
                                  id: 'preview',
                                  createdAt: new Date().toISOString(),
                                  inputMethod,
                                  safetyLevel: effectiveSafetyLevel,
                                  cbt: displayedCbt,
                                  userEdited: userEditedCbt,
                                })
                              }
                              className="inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-[#E4E8F2] bg-white px-4 py-2 text-xs font-medium text-[#171D2E] hover:bg-[#F6F7FB]"
                            >
                              .TXT
                            </button>
                            <button
                              type="button"
                              onClick={handleResetSession}
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-[#E4E8F2] bg-white px-4 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8F9FE]"
                            >
                              <Home className="h-3.5 w-3.5 text-[#4F46E5]" />
                              Home
                            </button>
                          </div>
                        </div>
                      )}
                    </section>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {activeTab === 'history' && (
          <LocalHistoryAndExport
            entries={history}
            onDeleteEntry={handleDeleteEntry}
            onStartNew={handleGoHome}
            hideGmailExport
          />
        )}

        {activeTab === 'privacy' && (
          <WhatWeStoreView
            consent={consent}
            onUpdateConsent={handleUpdateConsent}
            aiMode={aiMode}
            onChangeAiMode={handleChangeAiMode}
            deviceGeminiStatus={deviceGeminiStatus}
            stats={stats}
            quota={quota}
            onWipeAllData={handleWipeAllData}
            hideGoogleAccount
          />
        )}
      </main>

      <footer className="no-print mx-auto mt-10 max-w-6xl border-t border-[#E4E8F2] px-4 pt-5 text-xs text-[#64748B] sm:px-6 hidden md:flex md:items-center md:justify-between">
        <span>
          KitArRai (คิดอะไร) · ไม่ใช่การวินิจฉัยหรือการรักษาทางการแพทย์
        </span>
        <span>
          สายด่วน 1323 · ฉุกเฉิน 1669 · แจ้งเหตุ 191 · © KitArRai-You
        </span>
      </footer>

      <div className="hidden print-only mx-auto mt-6 max-w-6xl border-t border-[#E4E8F2] px-4 pt-3 text-right text-xs font-medium text-[#4E5A78]">
        © KitArRai-You · ลิขสิทธิ์จาก KitArRai-You
      </div>

      <nav
        aria-label="เมนูหลักมือถือ"
        className="no-print fixed bottom-0 left-0 right-0 z-30 grid h-14 grid-cols-4 border-t border-[#E4E8F2] bg-white/95 backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => {
            if (activeTab === 'reflect') {
              handleGoHome();
            } else {
              setActiveTab('reflect');
            }
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'reflect' ? 'text-[#4F46E5]' : 'text-[#4E5A78]'
          }`}
        >
          <Home className="h-5 w-5" />
          <span>Home</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'history' ? 'text-[#4F46E5]' : 'text-[#4E5A78]'
          }`}
        >
          <BookOpen className="h-5 w-5" />
          <span>Diary ({history.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('privacy')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'privacy' ? 'text-[#4F46E5]' : 'text-[#4E5A78]'
          }`}
        >
          <Info className="h-5 w-5" />
          <span>เกี่ยวกับแอป</span>
        </button>
        <button
          type="button"
          onClick={() => setShowEmergencyModal(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[#E11D48]"
        >
          <Compass className="h-5 w-5" />
          <span>สายด่วน 1323</span>
        </button>
      </nav>

      {showEmergencyModal && (
        <CrisisUi
          isModal
          onClose={() => setShowEmergencyModal(false)}
          onHotlineTap={handleHotlineTap}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
