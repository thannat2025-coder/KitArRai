import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Info,
  LogOut,
  PenLine,
  PhoneCall,
  Save,
  ShieldCheck,
} from 'lucide-react';
import type {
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
import { composeVisualWithDeviceGemini, reflectWithDeviceGemini } from './lib/deviceGemini';
import { evaluateLlmOutputSafety, runSafetyGateWithTimeout } from './lib/safetyGate';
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
import { AuthGateView, type AuthGateState } from './components/AuthGateView';
import { SuperadminPanel } from './components/SuperadminPanel';
import {
  authorizeGmailSend,
  formatFirebaseAuthError,
  googleSignIn,
  googleSignOut,
  initAuth,
  isSuperAdminUser,
  SUPERADMIN_EMAIL,
  type GoogleUserSummary,
} from './lib/googleAuth';
import {
  subscribeAllAccessRequests,
  subscribeApplicantAccess,
  type AccessRequestRecord,
  type AccessRequestStatus,
} from './lib/accessControl';

type ActiveTab = 'reflect' | 'history' | 'privacy' | 'superadmin';
type PipelineStep = 'input' | 'result';

export default function App() {
  const [consent, setConsent] = useState<ConsentSettings | null>(() => loadConsentSettings());
  const [activeTab, setActiveTab] = useState<ActiveTab>('reflect');
  const [pipelineStep, setPipelineStep] = useState<PipelineStep>('input');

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

  // Firebase Google Auth & Firestore Access Control state
  const [isGuestMode, setIsGuestMode] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [googleUser, setGoogleUser] = useState<GoogleUserSummary | null>(null);
  const [hasGmailToken, setHasGmailToken] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [accessStatus, setAccessStatus] = useState<'checking' | 'error' | AccessRequestStatus>(
    'checking'
  );
  const [accessRetryNonce, setAccessRetryNonce] = useState(0);
  const [accessRecord, setAccessRecord] = useState<AccessRequestRecord | null>(null);
  const [superadminRequests, setSuperadminRequests] = useState<AccessRequestRecord[]>([]);
  const [superadminLoadError, setSuperadminLoadError] = useState<string | null>(null);

  const isSuperAdmin = useMemo(
    () => Boolean(googleUser && isSuperAdminUser(googleUser.email, googleUser.emailVerified)),
    [googleUser]
  );

  const pendingRequestCount = useMemo(
    () => superadminRequests.filter((r) => r.status === 'pending').length,
    [superadminRequests]
  );

  useEffect(() => {
    loadEncryptedHistory().then(setHistory);
    fetch('/api/config/status')
      .then((r) => r.json())
      .then((data: QuotaStatus) => setQuota(data))
      .catch(() => {
        // Offline fallback
      });

    const unsubscribe = initAuth(
      (user, hasToken) => {
        setGoogleUser(user);
        setHasGmailToken(hasToken);
        setAuthError(null);
        setAuthChecking(false);
      },
      () => {
        setGoogleUser(null);
        setHasGmailToken(false);
        setAccessRecord(null);
        setAccessStatus('checking');
        setSuperadminRequests([]);
        setAuthChecking(false);
      },
      (initErrMsg) => {
        setAuthError(initErrMsg);
        setAuthChecking(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const authUid = googleUser?.uid ?? '';
  const authEmail = googleUser?.email ?? '';
  const authEmailVerified = googleUser?.emailVerified ?? false;

  useEffect(() => {
    if (!authUid) {
      setAccessRecord(null);
      setAccessStatus('checking');
      setSuperadminRequests([]);
      setSuperadminLoadError(null);
      return;
    }

    if (isSuperAdminUser(authEmail, authEmailVerified)) {
      setAccessStatus('approved');
      setAccessRecord(null);
      setSuperadminLoadError(null);
      const unsubList = subscribeAllAccessRequests(
        (items) => {
          setSuperadminRequests(items);
          setSuperadminLoadError(null);
        },
        (msg) => {
          setSuperadminLoadError(msg);
        }
      );
      return () => unsubList();
    }

    if (!googleUser) return;

    setAccessStatus('checking');
    setAuthError(null);
    const unsubApplicant = subscribeApplicantAccess(
      googleUser,
      (status, record) => {
        setAccessStatus(status);
        setAccessRecord(record);
        setAuthError(null);
      },
      (msg) => {
        setAuthError(msg);
        setAccessStatus('error');
      }
    );
    return () => unsubApplicant();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUid, authEmail, authEmailVerified, accessRetryNonce]);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await googleSignIn();
      setIsGuestMode(false);
      setGoogleUser((prev) => (prev?.uid === res.user.uid ? prev : res.user));
    } catch (err: unknown) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleEnterGuestMode = useCallback(() => {
    setIsGuestMode(true);
    setAuthError(null);
    setApiError(null);
    setVisualError(null);
    setEditedCbtResult(null);
    setPipelineStep('input');
    setActiveTab('reflect');
  }, []);

  const handleExitGuestMode = useCallback(() => {
    setIsGuestMode(false);
    setAuthError(null);
    setApiError(null);
    setVisualError(null);
    setPipelineStep('input');
    setActiveTab('reflect');
  }, []);

  const handleAuthorizeGmail = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await authorizeGmailSend();
      setGoogleUser((prev) => (prev?.uid === res.user.uid ? prev : res.user));
      setHasGmailToken(Boolean(res.accessToken));
    } catch (err: unknown) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleGoogleSignOut = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await googleSignOut();
      setGoogleUser(null);
      setHasGmailToken(false);
      setAccessRecord(null);
      setAccessStatus('checking');
      setSuperadminRequests([]);
      setActiveTab('reflect');
    } catch {
      setAuthError('ออกจากระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  // Derive the signed-in user's own name/email handle so self-mentions are always masked
  const profileMaskedWords = useMemo(() => {
    if (!googleUser) return [];
    const tokens = new Set<string>();
    const addToken = (val: string) => {
      const clean = val.trim();
      if (clean.length >= 2 && !['google', 'gmail', 'ผู้ใช้งาน'].includes(clean.toLowerCase())) {
        tokens.add(clean);
      }
    };
    if (googleUser.displayName) {
      for (const part of googleUser.displayName.split(/\s+/)) {
        addToken(part);
      }
    }
    if (googleUser.email) {
      const localPart = googleUser.email.split('@')[0] || '';
      addToken(localPart);
    }
    return Array.from(tokens);
  }, [googleUser]);

  const effectiveCustomMaskedWords = useMemo(
    () => Array.from(new Set([...profileMaskedWords, ...customMaskedWords])),
    [profileMaskedWords, customMaskedWords]
  );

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
        ? 'ขอบคุณที่อนุญาตให้ตัวเองได้หยุดพักและเขียนเรื่องราวนี้ออกมา ตอนนี้คุณกำลังอยู่บนเครื่องของคุณเองแบบส่วนตัวทั้งหมด'
        : 'เรานำเฉพาะสิ่งที่คุณเล่ามาจัดวางตามโครงสร้าง 5-Part CBT ให้ก่อนโดยไม่แต่งเติมข้อมูลใดๆ เพิ่มเติม คุณสามารถตอบคำถามสั้นๆ ด้านล่างเพื่อเติมคะแนนความรู้สึก (/10) ความเชื่อในความคิด (%) หรือส่วนที่ยังว่างให้ครบถ้วนได้ทันที',
      broad_emotional_need: 'grounding',
      gentle_next_step: limited
        ? 'ลองวางโทรศัพท์ลงสักครู่ ดื่มน้ำอุ่น หรืออยู่ใกล้คนที่คุณสบายใจ หากอยากมีคนรับฟังโทร 1323 ได้เสมอ'
        : 'ลองเลือก 1 จุดเล็กๆ ที่ยังว่างหรือยังไม่ได้ให้คะแนน แล้วค่อยๆ เติมตามจริงเพื่อดูภาพรวมใจตัวเองได้ชัดขึ้น',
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
    setPipelineStep('result');
  };

  // Direct submission: Auto Safety Gate + Auto On-Device De-id -> Device Gemini first, then Cloud Gemini fallback
  const handleAutoReflectSubmit = async (overrideText?: string) => {
    if (isGuestMode) {
      setApiError('โหมด Guest ใช้งานได้เฉพาะบันทึก Thought Record ด้วยตนเองเท่านั้น ไม่สามารถเชื่อม AI ได้');
      return;
    }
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
      setPipelineStep('result');
    };

    try {
      // 1. Prefer Gemini built directly into the user's device when permitted & available
      if (consent?.consentDeviceGemini !== false) {
        const deviceReflection = await reflectWithDeviceGemini(
          effectiveDeid.anonymizedText,
          mode
        );
        if (deviceReflection) {
          applyReflectionResult(deviceReflection);
          return;
        }
      }

      // 2. If Cloud processing is disabled and device Gemini isn't available, use local template
      if (!consent?.consentCloudAnonymizedCbt) {
        handleUseLocalOnlyTemplate(effectiveRaw);
        return;
      }

      // 3. Server-side Gemini API call
      const resp = await fetch('/api/cbt/reflect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          anonymizedText: effectiveDeid.anonymizedText,
          mode,
        }),
      });
      const data = await resp.json();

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
      if (data.quota) {
        setQuota((prev) => (prev ? { ...prev, ...data.quota } : prev));
      }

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
    if (isGuestMode) {
      setVisualError('โหมด Guest ไม่สามารถเชื่อมต่อระบบสร้างภาพด้วย AI ได้');
      return;
    }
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

    try {
      if (consent?.consentDeviceGemini !== false) {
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
      }

      if (!consent?.consentCloudAnonymizedCbt) {
        const localTheme = inferStoryThemeFromText(safeSourceText);
        setEditedCbtResult((prev) => (prev ? { ...prev, story_theme: localTheme } : prev));
        return;
      }

      const resp = await fetch('/api/visual/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          anonymizedText: safeSourceText,
          broadEmotionalNeed: editedCbtResult.broad_emotional_need,
          previousSceneKey: editedCbtResult.story_theme?.scene_key,
        }),
      });
      const data = await resp.json();

      if (!resp.ok) {
        setVisualError(data.error || 'ไม่สามารถสร้างภาพด้วย Gemini ฟรีได้ในขณะนี้');
        return;
      }

      if (data.quota) {
        setQuota((prev) => (prev ? { ...prev, ...data.quota } : prev));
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
    setActiveTab('reflect');
  };

  const handleDeleteEntry = async (id: string) => {
    const next = await deleteReflectionEntry(id);
    setHistory(next);
  };

  const handleWipeAllData = async () => {
    await wipeAllLocalData();
    await googleSignOut().catch(() => {});
    setGoogleUser(null);
    setHasGmailToken(false);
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

  if (!isGuestMode && (authChecking || !googleUser || (!isSuperAdmin && accessStatus !== 'approved'))) {
    const gateState: AuthGateState =
      authChecking || (googleUser && accessStatus === 'checking')
        ? 'checking'
        : !googleUser
          ? 'unauthenticated'
          : accessStatus === 'error'
            ? 'error'
            : accessStatus === 'rejected'
              ? 'rejected'
              : 'pending';

    return (
      <>
        <AuthGateView
          gateState={gateState}
          googleUser={googleUser}
          accessRecord={accessRecord}
          authLoading={authLoading}
          authError={authError}
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleSignOut={handleGoogleSignOut}
          onRetryAccessCheck={() => {
            setAuthError(null);
            setAccessStatus('checking');
            setAccessRetryNonce((n) => n + 1);
          }}
          onEnterGuestMode={handleEnterGuestMode}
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
      </>
    );
  }

  if (!consent) {
    return (
      <div className="min-h-screen bg-[#F4F7FB]">
        <div className="mx-auto flex max-w-4xl items-center justify-end gap-3 px-4 pt-4 sm:px-6">
          {isGuestMode ? (
            <>
              <span className="rounded-xl border border-[#BCE3D8] bg-[#F0FDF9] px-3 py-1.5 text-xs font-semibold text-[#0F766E]">
                Guest Mode (บันทึกเองเท่านั้น)
              </span>
              <button
                type="button"
                onClick={handleExitGuestMode}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-white px-3 py-1.5 text-xs font-medium text-[#3B5BDB] hover:bg-[#EEF4FF]"
              >
                เข้าสู่ระบบด้วย Google
              </button>
            </>
          ) : googleUser ? (
            <>
              <div className="flex items-center gap-2 rounded-xl border border-[#DCE4F2] bg-white px-3 py-1.5 text-xs text-[#162033]">
                {googleUser.photoURL ? (
                  <img
                    src={googleUser.photoURL}
                    alt={googleUser.displayName}
                    className="h-6 w-6 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3B5BDB] text-[11px] font-bold text-white">
                    {googleUser.displayName.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="max-w-[160px] truncate font-medium">{googleUser.displayName}</span>
              </div>

              <button
                type="button"
                onClick={handleGoogleSignOut}
                disabled={authLoading}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-white px-3 py-1.5 text-xs font-medium text-[#4A5873] hover:bg-[#F1F5F9] disabled:opacity-60"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>ออกจากระบบ</span>
              </button>
            </>
          ) : null}
        </div>

        <OnboardingConsent
          onComplete={handleCompleteOnboarding}
          onOpenEmergency={() => setShowEmergencyModal(true)}
          isGuestMode={isGuestMode}
          onExitGuestMode={handleExitGuestMode}
          googleUser={googleUser}
          hasGmailToken={hasGmailToken}
          authLoading={authLoading}
          authError={authError}
          onGoogleSignIn={handleGoogleSignIn}
          onAuthorizeGmail={handleAuthorizeGmail}
          onGoogleSignOut={handleGoogleSignOut}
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
    <div className="min-h-screen bg-[#F4F7FB] pb-24 md:pb-12">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="no-print sticky top-0 z-30 border-b border-[#DCE4F2] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('reflect')}
            className="font-play text-xl font-bold tracking-tight text-[#162033] whitespace-nowrap shrink-0"
          >
            KitArRai <span className="font-normal text-[#3B5BDB]">(คิดอะไร)</span>
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A5873]">
            <button
              type="button"
              onClick={() => setActiveTab('reflect')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'reflect'
                  ? 'text-[#162033] underline underline-offset-8 decoration-2 decoration-[#3B5BDB]'
                  : 'hover:text-[#162033]'
              }`}
            >
              {isGuestMode ? 'บันทึก Thought Record' : 'คิดและสะท้อนใจ'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'history'
                  ? 'text-[#162033] underline underline-offset-8 decoration-2 decoration-[#3B5BDB]'
                  : 'hover:text-[#162033]'
              }`}
            >
              Thought Record ({history.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('privacy')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'privacy'
                  ? 'text-[#162033] underline underline-offset-8 decoration-2 decoration-[#3B5BDB]'
                  : 'hover:text-[#162033]'
              }`}
            >
              ข้อมูลเกี่ยวกับแอป
            </button>
            {!isGuestMode && isSuperAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('superadmin')}
                className={`inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'superadmin'
                    ? 'text-[#162033] underline underline-offset-8 decoration-2 decoration-[#3B5BDB]'
                    : 'hover:text-[#162033]'
                }`}
              >
                <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
                <span>จัดการสิทธิ์</span>
                {pendingRequestCount > 0 && (
                  <span className="rounded-md bg-[#B45309] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {pendingRequestCount}
                  </span>
                )}
              </button>
            )}
          </nav>

          {/* Zone 3: User Profile / Guest Badge, Logout or Sign-In & Primary safety action */}
          <div className="flex items-center gap-2 shrink-0">
            {isGuestMode ? (
              <>
                <span className="hidden sm:inline-flex items-center rounded-xl border border-[#BCE3D8] bg-[#F0FDF9] px-2.5 py-1.5 text-xs font-semibold text-[#0F766E]">
                  Guest Mode
                </span>
                <button
                  type="button"
                  onClick={handleExitGuestMode}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-2 text-xs font-semibold text-[#3B5BDB] transition-colors hover:bg-[#EEF4FF] whitespace-nowrap shrink-0"
                >
                  เข้าสู่ระบบ Google
                </button>
              </>
            ) : googleUser ? (
              <>
                <div
                  className="hidden sm:flex items-center gap-2 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-2.5 py-1.5 text-xs text-[#162033]"
                  title={googleUser.email}
                >
                  {googleUser.photoURL ? (
                    <img
                      src={googleUser.photoURL}
                      alt={googleUser.displayName}
                      className="h-6 w-6 rounded-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3B5BDB] text-[11px] font-bold text-white">
                      {googleUser.displayName.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="max-w-[120px] truncate font-medium">
                    {googleUser.displayName}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleGoogleSignOut}
                  disabled={authLoading}
                  title="ออกจากระบบ"
                  aria-label="ออกจากระบบ"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-2 text-xs font-medium text-[#4A5873] transition-colors hover:bg-[#EEF4FF] hover:text-[#162033] disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">ออกจากระบบ</span>
                </button>
              </>
            ) : null}

            <button
              type="button"
              onClick={() => setShowEmergencyModal(true)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#B91C1C] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#991B1B] whitespace-nowrap shrink-0"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              สายด่วน 1323
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        {activeTab === 'reflect' && (
          <>
            {inputSafety?.triggerCircuitBreaker ? (
              <CrisisUi
                safetyResult={inputSafety}
                onResetSession={handleResetSession}
                onHotlineTap={handleHotlineTap}
              />
            ) : (
              <div className="mx-auto max-w-5xl space-y-6">
                {/* Quiet 2-Step Progress + Back action (hidden in Guest manual-only mode) */}
                {!isGuestMode && (
                  <div className="no-print flex flex-wrap items-center justify-between gap-2 text-xs text-[#4A5873]">
                    <div className="flex items-center gap-2">
                      <span className={pipelineStep === 'input' ? 'font-semibold text-[#3B5BDB]' : ''}>
                        1. เล่าเรื่อง
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={pipelineStep === 'result' ? 'font-semibold text-[#3B5BDB]' : ''}>
                        2. แผนภาพ & พื้นที่ปลอดภัย
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      {consent.lowStimulationMode && (
                        <span className="font-medium text-[#B45309]">โหมดสงบ</span>
                      )}
                      {pipelineStep === 'result' && (
                        <button
                          type="button"
                          onClick={() => setPipelineStep('input')}
                          className="font-medium text-[#3B5BDB] hover:underline"
                        >
                          ← แก้ไขเรื่องที่เล่า
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {(isGuestMode || pipelineStep === 'input') && (
                  <VoiceTextInput
                    isGuestMode={isGuestMode}
                    onExitGuestMode={handleExitGuestMode}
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
                    canUseCloud={!isGuestMode && consent.consentCloudAnonymizedCbt}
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
                  />
                )}

                {!isGuestMode && pipelineStep === 'result' && displayedCbt && editedCbtResult && (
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
                      belowDiagramExtra={
                        <SafePlaceSection
                          controller={safePlaceController}
                          skipped={safePlaceSkipped}
                        />
                      }
                      rightEditorActions={
                        <div className="no-print rounded-3xl border border-[#DCE4F2] bg-white p-4 shadow-sm space-y-2.5">
                          <button
                            type="button"
                            onClick={handleSaveToLocalEncryptedHistory}
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#3B5BDB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2F4AC2]"
                          >
                            <Save className="h-4 w-4 shrink-0" />
                            บันทึกเข้ารหัสบนเครื่อง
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
                              className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-[#DCE4F2] bg-white px-3 py-1.5 text-xs font-medium text-[#162033] hover:bg-[#F4F7FB]"
                            >
                              ส่งออก .TXT
                            </button>

                            <button
                              type="button"
                              onClick={handleResetSession}
                              className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#EEF4FF]"
                            >
                              บันทึกเรื่องใหม่
                            </button>
                          </div>

                          {savedNotice && (
                            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5">
                              <span className="flex items-center gap-1.5 text-xs font-medium text-[#0F766E]">
                                <CheckCircle2 className="h-4 w-4 shrink-0" />
                                บันทึกแล้ว
                              </span>
                              <button
                                type="button"
                                onClick={() => setActiveTab('history')}
                                className="rounded-xl bg-[#0F766E] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0D625B]"
                              >
                                เปิด Diary →
                              </button>
                            </div>
                          )}

                          {apiError && (
                            <p className="text-xs text-[#B91C1C]">{apiError}</p>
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
                    <section className="no-print flex flex-col gap-3 rounded-3xl border border-[#DCE4F2] bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                      <h3 className="font-play text-sm sm:text-base font-bold text-[#162033]">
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
                            className={`min-h-[38px] rounded-xl px-2.5 py-1 text-xs font-medium transition-colors ${
                              resonanceScore === opt.score
                                ? 'bg-[#3B5BDB] text-white'
                                : 'border border-[#DCE4F2] bg-[#F8FAFD] text-[#334155] hover:bg-[#EEF4FF]'
                            }`}
                          >
                            {opt.score} · {opt.label}
                          </button>
                        ))}
                      </div>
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
            onStartNew={() => {
              setActiveTab('reflect');
              setPipelineStep('input');
            }}
            isGuestMode={isGuestMode}
            googleUser={googleUser}
            hasGmailToken={hasGmailToken}
            authLoading={authLoading}
            authError={authError}
            onRequestGoogleSignIn={handleAuthorizeGmail}
            onTokenExpired={() => setHasGmailToken(false)}
          />
        )}

        {activeTab === 'privacy' && (
          <WhatWeStoreView
            consent={consent}
            onUpdateConsent={handleUpdateConsent}
            stats={stats}
            quota={quota}
            onWipeAllData={handleWipeAllData}
            isGuestMode={isGuestMode}
            onExitGuestMode={handleExitGuestMode}
            googleUser={googleUser}
            hasGmailToken={hasGmailToken}
            authLoading={authLoading}
            authError={authError}
            onGoogleSignIn={handleGoogleSignIn}
            onAuthorizeGmail={handleAuthorizeGmail}
            onGoogleSignOut={handleGoogleSignOut}
          />
        )}

        {!isGuestMode && activeTab === 'superadmin' && isSuperAdmin && googleUser && (
          <SuperadminPanel
            superadminEmail={googleUser.email || SUPERADMIN_EMAIL}
            requests={superadminRequests}
            loadError={superadminLoadError}
          />
        )}
      </main>

      <footer className="no-print mx-auto mt-10 max-w-6xl border-t border-[#DCE4F2] px-4 pt-5 text-xs text-[#64748B] sm:px-6 hidden md:flex md:items-center md:justify-between">
        <span>
          KitArRai (คิดอะไร) · ไม่ใช่การวินิจฉัยหรือการรักษาทางการแพทย์
        </span>
        <span>
          สายด่วน 1323 · ฉุกเฉิน 1669 · แจ้งเหตุ 191 · © KitArRai-You
        </span>
      </footer>

      <div className="hidden print-only mx-auto mt-6 max-w-6xl border-t border-[#DCE4F2] px-4 pt-3 text-right text-xs font-medium text-[#4A5873]">
        © KitArRai-You · ลิขสิทธิ์จาก KitArRai-You
      </div>

      <nav
        aria-label="เมนูหลักมือถือ"
        className={`no-print fixed bottom-0 left-0 right-0 z-30 grid h-16 ${
          !isGuestMode && isSuperAdmin ? 'grid-cols-5' : 'grid-cols-4'
        } border-t border-[#DCE4F2] bg-white/95 backdrop-blur-md md:hidden`}
      >
        <button
          type="button"
          onClick={() => setActiveTab('reflect')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
            activeTab === 'reflect' ? 'text-[#3B5BDB]' : 'text-[#4A5873]'
          }`}
        >
          <PenLine className="h-5 w-5" />
          <span>{isGuestMode ? 'บันทึกเอง' : 'คิดอะไร'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
            activeTab === 'history' ? 'text-[#3B5BDB]' : 'text-[#4A5873]'
          }`}
        >
          <BookOpen className="h-5 w-5" />
          <span>Diary ({history.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('privacy')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
            activeTab === 'privacy' ? 'text-[#3B5BDB]' : 'text-[#4A5873]'
          }`}
        >
          <Info className="h-5 w-5" />
          <span>เกี่ยวกับแอป</span>
        </button>
        {!isGuestMode && isSuperAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('superadmin')}
            className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              activeTab === 'superadmin' ? 'text-[#3B5BDB]' : 'text-[#0F766E]'
            }`}
          >
            <ShieldCheck className="h-5 w-5" />
            <span>
              อนุมัติ{pendingRequestCount > 0 ? ` (${pendingRequestCount})` : ''}
            </span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowEmergencyModal(true)}
          className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-[#B91C1C]"
        >
          <Compass className="h-5 w-5" />
          <span>ช่วยเหลือ 1323</span>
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
