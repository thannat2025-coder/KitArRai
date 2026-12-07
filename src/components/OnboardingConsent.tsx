import React, { useEffect, useState } from 'react';
import {
  PhoneCall,
  Sparkles,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Mail,
  CheckCircle2,
  LogOut,
  Cpu,
} from 'lucide-react';
import type { ConsentSettings } from '../types/cbt';
import type { GoogleUserSummary } from '../lib/googleAuth';
import {
  authorizeAndWarmupDeviceGemini,
  getDeviceGeminiStatus,
  type DeviceGeminiAvailability,
} from '../lib/deviceGemini';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PWAInstallButton } from './PWAControls';

interface OnboardingConsentProps {
  onComplete: (settings: ConsentSettings) => void;
  onOpenEmergency: () => void;
  isGuestMode?: boolean;
  onExitGuestMode?: () => void;
  googleUser?: GoogleUserSummary | null;
  hasGmailToken?: boolean;
  authLoading?: boolean;
  authError?: string | null;
  onGoogleSignIn?: () => Promise<void>;
  onAuthorizeGmail?: () => Promise<void>;
  onGoogleSignOut?: () => Promise<void>;
}

export const OnboardingConsent: React.FC<OnboardingConsentProps> = ({
  onComplete,
  onOpenEmergency,
  isGuestMode = false,
  onExitGuestMode,
  googleUser = null,
  hasGmailToken = false,
  authLoading = false,
  authError = null,
  onGoogleSignIn,
  onAuthorizeGmail,
  onGoogleSignOut,
}) => {
  // Combined consent checkbox (single unified consent on first screen)
  const [acceptedAllTerms, setAcceptedAllTerms] = useState(false);
  const [showBoundaryOptions, setShowBoundaryOptions] = useState(false);

  // Device owner's Account + Device Gemini permission state
  const [deviceGeminiAllowed, setDeviceGeminiAllowed] = useState(false);
  const [deviceGeminiStatus, setDeviceGeminiStatus] =
    useState<DeviceGeminiAvailability>('unsupported');
  const [geminiAuthorizing, setGeminiAuthorizing] = useState(false);
  const [geminiDownloadPct, setGeminiDownloadPct] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    getDeviceGeminiStatus().then((status) => {
      if (active) setDeviceGeminiStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAuthorizeAccountDeviceGemini = async () => {
    setGeminiAuthorizing(true);
    setGeminiDownloadPct(null);
    try {
      if (!googleUser && onGoogleSignIn) {
        await onGoogleSignIn();
      }
      setDeviceGeminiAllowed(true);
      const status = await authorizeAndWarmupDeviceGemini((pct) => {
        setGeminiDownloadPct(pct);
      });
      setDeviceGeminiStatus(status);
    } finally {
      setGeminiAuthorizing(false);
    }
  };

  const [boundaryFlags, setBoundaryFlags] = useState({
    hallucinationOrDelusion: false,
    extremeAgitation: false,
    severeSubstanceUse: false,
    activeTraumaTreatment: false,
  });

  const anyBoundaryChecked = Object.values(boundaryFlags).some(Boolean);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptedAllTerms) return;
    onComplete({
      ageConfirmed18Plus: true,
      aiMode: isGuestMode ? 'manual_diary' : deviceGeminiAllowed ? 'own_device' : 'developer_trial',
      consentCloudAnonymizedCbt: isGuestMode ? false : !deviceGeminiAllowed,
      consentDeviceGemini: isGuestMode ? false : deviceGeminiAllowed,
      consentLocalEncryptedHistory: true,
      consentResearchAnonymousStats: false,
      lowStimulationMode: anyBoundaryChecked,
      boundaryFlags,
      consentedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:py-12">
      {/* First-Screen Hero & Emergency Safety Access */}
      <div className="mb-8 rounded-3xl border border-[#E4E8F2] bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-[#4E5A78]">
              <span>อายุ 18 ปีขึ้นไป</span>
              <span aria-hidden="true">·</span>
              <span>ใช้งานฟรี</span>
              <span aria-hidden="true">·</span>
              <span>เก็บข้อมูลบนเครื่องนี้เท่านั้น</span>
            </div>

            <div className="mt-3 flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4F46E5] to-[#7C3AED] text-white shadow-xs">
                <Sparkles className="h-6 w-6" />
              </div>
              <div>
                <h1 className="font-play text-3xl font-bold tracking-tight text-[#171D2E] sm:text-4xl">
                  KitArRai <span className="font-normal text-[#4F46E5]">(คิดอะไร)</span>
                </h1>
              </div>
            </div>

            <p className="mt-4 text-base font-semibold leading-relaxed text-[#171D2E]">
              คิดอะไรหรือเครียดเรื่องไหน บ่นให้ฟังได้ เราช่วยจัดระบบความคิดให้
            </p>
            <p className="mt-1 text-sm leading-relaxed text-[#334155]">
              เล่าได้ทั้งเสียงและข้อความ ระบบซ่อนชื่อจริงให้อัตโนมัติและสรุปเป็น Thought Record Diary ไว้คุยกับผู้เชี่ยวชาญ
            </p>
            <p className="mt-2 text-xs text-[#4E5A78]">
              * ใช้สะท้อนความคิดด้วยตนเองเท่านั้น <strong>ไม่ใช่การวินิจฉัยโรคหรือบริการฉุกเฉิน</strong>
            </p>
          </div>

          <div className="flex flex-col gap-2.5 shrink-0 sm:items-end">
            <button
              type="button"
              onClick={onOpenEmergency}
              className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#991B1B]"
            >
              <PhoneCall className="h-4 w-4 shrink-0" />
              <span>ขอความช่วยเหลือด่วน (1323 / 1669)</span>
            </button>
            <PWAInstallButton />
          </div>
        </div>

        {/* 3 Visual Meaning Highlights */}
        <div className="mt-6 grid grid-cols-1 gap-3 border-t border-[#E8EDF7] pt-6 sm:grid-cols-3">
          {isGuestMode ? (
            <>
              <div className="rounded-2xl bg-[#F0FDF9] p-3.5">
                <div className="text-xs font-semibold text-[#0F766E]">1. บันทึก Thought Record เอง</div>
                <p className="mt-0.5 text-xs text-[#334155]">
                  กรอกสถานการณ์ ความคิด ความรู้สึก อาการกาย และพฤติกรรมด้วยตนเอง
                </p>
              </div>
              <div className="rounded-2xl bg-[#EEF4FF] p-3.5">
                <div className="text-xs font-semibold text-[#2B4ACB]">2. เก็บบนเครื่องนี้เท่านั้น</div>
                <p className="mt-0.5 text-xs text-[#334155]">
                  เข้ารหัส AES-GCM ในอุปกรณ์ของคุณ ปิดการเชื่อมต่อระบบ AI ทั้งหมด
                </p>
              </div>
              <div className="rounded-2xl bg-[#FFFBEB] p-3.5">
                <div className="text-xs font-semibold text-[#B45309]">3. ส่งออก .TXT / พิมพ์ PDF</div>
                <p className="mt-0.5 text-xs text-[#334155]">
                  ดูตารางรายสัปดาห์และรายเดือนเพื่อนำไปคุยกับผู้เชี่ยวชาญ
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-2xl bg-[#EEF4FF] p-3.5">
                <div className="text-xs font-semibold text-[#2B4ACB]">1. บ่นได้เต็มที่</div>
                <p className="mt-0.5 text-xs text-[#334155]">
                  พิมพ์หรือพูดระบายได้เลย ซ่อนชื่อ/เบอร์โทรอัตโนมัติ
                </p>
              </div>
              <div className="rounded-2xl bg-[#FFFBEB] p-3.5">
                <div className="text-xs font-semibold text-[#B45309]">2. จัดระบบความคิด</div>
                <p className="mt-0.5 text-xs text-[#334155]">
                  แยกสถานการณ์ ความคิด อารมณ์ กาย และการกระทำเป็นแผนภาพ
                </p>
              </div>
              <div className="rounded-2xl bg-[#ECFDF5] p-3.5">
                <div className="text-xs font-semibold text-[#0F766E]">3. Thought Record Diary</div>
                <p className="mt-0.5 text-xs text-[#334155]">
                  สรุปรายวัน/สัปดาห์/เดือน ส่งออกไฟล์หรือ Gmail ไปคุยกับผู้เชี่ยวชาญ
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Google Account & Device Gemini Connection Card (Hidden when login is disabled or in Guest Mode) */}
      {isGuestMode ? (
        <section className="mb-5 rounded-3xl border border-[#BCE3D8] bg-[#F0FDF9] p-5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-play text-base font-bold text-[#0F766E]">
                กำลังใช้งานในโหมด Guest (ไม่เชื่อมต่อ AI และ Cloud)
              </h2>
              <p className="mt-0.5 text-xs text-[#334155]">
                โหมดนี้ใช้บันทึกและส่งออก Thought Record ด้วยตนเองบนเครื่องนี้เท่านั้น หากต้องการใช้ระบบที่เชื่อม AI กรุณาเข้าสู่ระบบด้วย Google
              </p>
            </div>
            {onExitGuestMode && (
              <button
                type="button"
                onClick={onExitGuestMode}
                className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-[#3B5BDB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2F4AC2]"
              >
                เข้าสู่ระบบด้วย Google
              </button>
            )}
          </div>
        </section>
      ) : onGoogleSignIn ? (
      <section className="mb-5 rounded-3xl border border-[#DCE4F2] bg-white p-6 sm:p-7 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EEF4FF] text-[#3B5BDB]">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-play text-lg font-bold text-[#162033]">
                เชื่อมต่อบัญชี Google & อนุญาตใช้ Gemini ของเครื่อง
              </h2>
              <p className="mt-0.5 text-xs text-[#4A5873]">
                เชื่อมบัญชีเจ้าของอุปกรณ์เพื่อใช้ Gemini ประจำเครื่อง และส่งสรุปทาง Gmail (ไม่บังคับ)
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-3 rounded-2xl border border-[#E2E8F5] bg-[#F8FAFD] p-4">
          {googleUser ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                {googleUser.photoURL ? (
                  <img
                    src={googleUser.photoURL}
                    alt={googleUser.displayName}
                    className="h-10 w-10 rounded-full border border-[#DCE4F2] object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#3B5BDB] text-sm font-bold text-white">
                    {googleUser.displayName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#162033]">
                      {googleUser.displayName}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#0F766E]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {hasGmailToken ? 'เชื่อมบัญชี & Gmail แล้ว' : 'ลงชื่อเข้าใช้แล้ว'}
                    </span>
                  </div>
                  <div className="text-xs text-[#4A5873]">{googleUser.email}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!hasGmailToken && onAuthorizeGmail && (
                  <GoogleSignInButton
                    onClick={onAuthorizeGmail}
                    disabled={authLoading}
                    label={authLoading ? 'กำลังยืนยันสิทธิ์...' : 'ยืนยันสิทธิ์ส่ง Gmail'}
                  />
                )}
                {onGoogleSignOut && (
                  <button
                    type="button"
                    onClick={onGoogleSignOut}
                    disabled={authLoading}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-white px-3.5 py-2 text-xs font-medium text-[#4A5873] hover:bg-[#F1F5F9] disabled:opacity-60"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    ออกจากระบบ
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-[#334155]">
                <div className="font-semibold text-[#162033]">บัญชี Google เจ้าของอุปกรณ์</div>
                <p className="mt-0.5 text-[#4A5873]">
                  ลงชื่อเข้าใช้เพื่อเชื่อมบัญชีเจ้าของเครื่องและส่งรายงาน Gmail
                </p>
              </div>
              {onGoogleSignIn && (
                <div className="shrink-0">
                  <GoogleSignInButton
                    onClick={onGoogleSignIn}
                    disabled={authLoading || geminiAuthorizing}
                    label={authLoading ? 'กำลังเชื่อมต่อ Google...' : 'ลงชื่อเข้าใช้ด้วย Google'}
                  />
                </div>
              )}
            </div>
          )}

          {/* Account & Device Gemini Permission Button */}
          <div className="border-t border-[#DCE4F2] pt-3">
            {deviceGeminiAllowed ? (
              <div className="flex flex-col gap-2.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
                  <div className="text-xs">
                    <div className="font-semibold text-[#0F766E]">
                      อนุญาตเชื่อมใช้ Gemini ของบัญชี & อุปกรณ์นี้แล้ว
                      {googleUser?.email ? ` (${googleUser.email})` : ''}
                    </div>
                    <p className="mt-0.5 text-[#115E59]">
                      {deviceGeminiStatus === 'ready'
                        ? 'พร้อมประมวลผลด้วย Gemini บนอุปกรณ์นี้ทันที'
                        : deviceGeminiStatus === 'downloadable' || deviceGeminiStatus === 'downloading'
                          ? `กำลังเตรียมโมเดล Gemini บนเครื่อง${geminiDownloadPct !== null ? ` (${geminiDownloadPct}%)` : '...'}`
                          : 'อุปกรณ์นี้ใช้โหมดเชื่อม Gemini ฟรีของระบบให้อัตโนมัติ'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDeviceGeminiAllowed(false)}
                  className="self-start rounded-lg border border-[#A7F3D0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F766E] hover:bg-[#F0FDF4] sm:self-center shrink-0"
                >
                  ยกเลิกสิทธิ์
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-xs text-[#334155]">
                  <div className="font-semibold text-[#162033]">
                    สิทธิ์ใช้ Gemini ของบัญชีเจ้าของอุปกรณ์
                  </div>
                  <p className="mt-0.5 text-[#4A5873]">
                    {deviceGeminiStatus === 'ready'
                      ? 'พบ Gemini บนอุปกรณ์นี้พร้อมใช้งาน กดอนุญาตเพื่อเชื่อมต่อ'
                      : 'กดอนุญาตเพื่อเชื่อมบัญชีและเปิดใช้ Gemini ประจำอุปกรณ์นี้'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAuthorizeAccountDeviceGemini}
                  disabled={geminiAuthorizing || authLoading}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#3B5BDB] to-[#5B21B6] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-60"
                >
                  <Cpu className="h-4 w-4 shrink-0" />
                  <span>
                    {geminiAuthorizing
                      ? geminiDownloadPct !== null
                        ? `กำลังเชื่อม Gemini (${geminiDownloadPct}%)...`
                        : 'กำลังขออนุญาตเชื่อม Gemini...'
                      : 'อนุญาตเชื่อมใช้ Gemini ของบัญชี & เครื่องนี้'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {authError && (
            <p className="text-xs font-medium text-[#B91C1C]">{authError}</p>
          )}
        </div>
      </section>
      ) : null}

      {/* Unified Consent Form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        <section className="rounded-3xl border border-[#E4E8F2] bg-white p-6 sm:p-7 shadow-sm">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#4F46E5]" />
            <div>
              <h2 className="font-play text-lg font-bold text-[#171D2E]">
                ข้อตกลงก่อนเริ่มใช้งาน
              </h2>
            </div>
          </div>

          <div className="mt-3 rounded-2xl border border-[#EAEEF8] bg-[#F8F9FE] p-3.5 text-xs leading-relaxed text-[#334155]">
            <ul className="space-y-1 list-disc list-inside">
              <li>สำหรับผู้มีอายุ <strong>18 ปีขึ้นไป</strong> · ไม่ใช่บริการรักษาหรือรับแจ้งเหตุฉุกเฉิน</li>
              <li><strong>ซ่อนชื่อ/เบอร์โทรอัตโนมัติบนเครื่อง</strong> ก่อนจัดระบบความคิด (ไม่นำข้อมูลไปฝึกโมเดล)</li>
              <li>บันทึกทั้งหมดเข้ารหัส <strong>AES-GCM บนเครื่องนี้เท่านั้น</strong> ลบทิ้งได้ตลอดเวลา</li>
            </ul>
          </div>

          {/* Combined Single Consent Checkbox */}
          <label className="mt-4 flex min-h-[50px] cursor-pointer items-start gap-3.5 rounded-2xl border border-[#C7D2FE] bg-[#EEF2FF]/65 p-3.5 transition-colors hover:border-[#4F46E5]">
            <input
              type="checkbox"
              checked={acceptedAllTerms}
              onChange={(e) => setAcceptedAllTerms(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#94A3B8] accent-[#4F46E5] focus:ring-[#4F46E5]"
            />
            <span className="text-sm font-semibold text-[#171D2E]">
              รับทราบเงื่อนไข ยืนยันอายุ 18+ และยินยอมให้เก็บบันทึกเข้ารหัสบนเครื่องนี้
            </span>
          </label>

          {/* Optional Low-Stimulation Mode / Boundary Check-in */}
          <div className="mt-5 border-t border-[#EAEEF8] pt-4">
            <button
              type="button"
              onClick={() => setShowBoundaryOptions((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4F46E5] hover:underline"
            >
              {showBoundaryOptions ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
              ตัวเลือกเพิ่มเติม: ปรับเป็นโหมดลดสิ่งกระตุ้น (Low-Stimulation Mode)
            </button>

            {showBoundaryOptions && (
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {[
                  {
                    key: 'hallucinationOrDelusion' as const,
                    label: 'กำลังมีอาการเห็นภาพหลอน ได้ยินเสียง หรือสับสนรุนแรง',
                  },
                  {
                    key: 'extremeAgitation' as const,
                    label: 'กำลังมีอารมณ์พลุ่งพล่านหรือกระวนกระวายมาก',
                  },
                  {
                    key: 'severeSubstanceUse' as const,
                    label: 'กำลังเผชิญภาวะใช้สารเสพติดหรือแอลกอฮอล์อย่างรุนแรง',
                  },
                  {
                    key: 'activeTraumaTreatment' as const,
                    label: 'อยู่ระหว่างรับการรักษาเรื่องบาดแผลทางใจกับผู้เชี่ยวชาญ',
                  },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border border-[#E4E8F2] p-3 text-xs text-[#334155] hover:bg-[#F8F9FE]"
                  >
                    <input
                      type="checkbox"
                      checked={boundaryFlags[item.key]}
                      onChange={(e) =>
                        setBoundaryFlags((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#94A3B8] accent-[#4F46E5]"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            )}

            {anyBoundaryChecked && (
              <div className="mt-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E]">
                แนะนำให้ปรึกษาแพทย์หรือนักจิตวิทยาโดยตรง (โทร 1323 ได้ตลอด 24 ชม.) และระบบได้เปิด <strong>Low-Stimulation Mode</strong> เพื่อปิดภาพและลดสิ่งกระตุ้นให้อัตโนมัติแล้ว
              </div>
            )}
          </div>
        </section>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[#4E5A78]">
            ไม่มีการสะสมแต้มหรือแจ้งเตือนเร่งเร้า
          </p>
          <button
            type="submit"
            disabled={!acceptedAllTerms}
            className="min-h-[50px] rounded-2xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-7 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:opacity-95 disabled:cursor-not-allowed disabled:bg-[#CBD5E1] disabled:from-[#CBD5E1] disabled:to-[#CBD5E1]"
          >
            {isGuestMode
              ? 'เริ่มบันทึก Thought Record (Guest Mode)'
              : 'เริ่มเล่าเรื่องกับ KitArRai (คิดอะไร)'}
          </button>
        </div>
      </form>
    </div>
  );
};
