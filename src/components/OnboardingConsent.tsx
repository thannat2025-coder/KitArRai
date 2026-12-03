import React, { useState } from 'react';
import {
  PhoneCall,
  Sparkles,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Mail,
  CheckCircle2,
  LogOut,
} from 'lucide-react';
import type { ConsentSettings } from '../types/cbt';
import type { GoogleUserSummary } from '../lib/googleAuth';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PWAInstallButton } from './PWAControls';

interface OnboardingConsentProps {
  onComplete: (settings: ConsentSettings) => void;
  onOpenEmergency: () => void;
  googleUser: GoogleUserSummary | null;
  hasGmailToken: boolean;
  authLoading: boolean;
  authError: string | null;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
}

export const OnboardingConsent: React.FC<OnboardingConsentProps> = ({
  onComplete,
  onOpenEmergency,
  googleUser,
  hasGmailToken,
  authLoading,
  authError,
  onGoogleSignIn,
  onGoogleSignOut,
}) => {
  // Combined consent checkbox (single unified consent on first screen)
  const [acceptedAllTerms, setAcceptedAllTerms] = useState(false);
  const [showBoundaryOptions, setShowBoundaryOptions] = useState(false);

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
      consentCloudAnonymizedCbt: true,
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
      <div className="mb-8 rounded-3xl border border-[#DCE4F2] bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-[#4A5873]">
              <span>พื้นที่สะท้อนความคิดและดูแลใจเบื้องต้น</span>
              <span aria-hidden="true">·</span>
              <span>อายุ 18 ปีขึ้นไป</span>
              <span aria-hidden="true">·</span>
              <span>ใช้งานฟรี</span>
            </div>

            <div className="mt-3 flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#3B5BDB]">
                <Sparkles className="h-6 w-6" />
              </div>
              <div>
                <h1 className="font-play text-3xl font-bold tracking-tight text-[#162033] sm:text-4xl">
                  KitArRai <span className="font-normal text-[#3B5BDB]">(คิดอะไร)</span>
                </h1>
              </div>
            </div>

            <p className="mt-4 text-base font-semibold leading-relaxed text-[#162033]">
              ตอนนี้คุณกำลังคิดอะไร เครียดอะไร บ่นกับเราได้ เราช่วยจัดระบบความคิดให้คุณ
            </p>
            <p className="mt-1.5 text-[15px] leading-relaxed text-[#334155]">
              เล่าเรื่องที่ค้างคาใจได้ทั้งเสียงและข้อความ ระบบจะ<strong>ปิดบังชื่อและข้อมูลส่วนตัวบนเครื่องให้อัตโนมัติ</strong>
              แล้วเรียบเรียงเป็นแผนภาพความคิด พร้อมสรุปให้คุณเห็นประจำวันว่าช่วงนี้เครียดเรื่องอะไรบ้าง
              เพื่อเก็บเป็น <strong>Thought Record Diary</strong> รายวัน รายสัปดาห์ และรายเดือน สำหรับนำไปพูดคุยกับผู้เชี่ยวชาญหรือคนที่ช่วยเหลือคุณได้ตรงจุดขึ้น
            </p>
            <p className="mt-2.5 text-xs leading-relaxed text-[#52607A]">
              ข้อจำกัดสำคัญ: แอปนี้เป็นเครื่องมือช่วยสะท้อนความคิดด้วยตนเองเท่านั้น <strong>ไม่ใช่การวินิจฉัยโรค การบำบัดรักษาทางการแพทย์
              หรือบริการช่วยเหลือฉุกเฉิน</strong>
            </p>
          </div>

          <div className="flex flex-col gap-2.5 shrink-0 sm:items-end">
            <button
              type="button"
              onClick={onOpenEmergency}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#991B1B] whitespace-nowrap"
            >
              <PhoneCall className="h-4 w-4" />
              ต้องการความช่วยเหลือด่วน (1323 / 1669 / 191)
            </button>
            <PWAInstallButton />
          </div>
        </div>

        {/* 3 Visual Meaning Highlights reflecting Venting, Organizing, and Thought Record Diary */}
        <div className="mt-6 grid grid-cols-1 gap-3 border-t border-[#E8EDF7] pt-6 sm:grid-cols-3">
          <div className="rounded-2xl bg-[#EEF4FF] p-4">
            <div className="text-xs font-semibold text-[#2B4ACB]">1. บ่นได้เต็มที่ (Vent Freely)</div>
            <p className="mt-1 text-xs leading-relaxed text-[#334155]">
              กำลังคิดอะไรหรือเครียดเรื่องไหน เล่าออกมาได้เลย ระบบปิดบังชื่อจริงและเบอร์โทรบนเครื่องให้อัตโนมัติ
            </p>
          </div>
          <div className="rounded-2xl bg-[#FFFBEB] p-4">
            <div className="text-xs font-semibold text-[#B45309]">2. จัดระบบความคิด (Organize)</div>
            <p className="mt-1 text-xs leading-relaxed text-[#334155]">
              แยกแยะสถานการณ์ ความคิด อารมณ์ อาการทางกาย และการกระทำเป็นแผนภาพที่มองเห็นชัดและแก้ไขได้เอง
            </p>
          </div>
          <div className="rounded-2xl bg-[#ECFDF5] p-4">
            <div className="text-xs font-semibold text-[#0F766E]">3. Thought Record Diary</div>
            <p className="mt-1 text-xs leading-relaxed text-[#334155]">
              สรุปให้เห็นประจำวัน รายสัปดาห์ และรายเดือนว่าเครียดเรื่องอะไรบ้าง พร้อมส่งออกไฟล์หรือส่งเข้า Gmail ไปคุยกับผู้เชี่ยวชาญ
            </p>
          </div>
        </div>
      </div>

      {/* Google / Gmail Account Connection Card */}
      <section className="mb-5 rounded-3xl border border-[#DCE4F2] bg-white p-6 sm:p-7 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EEF4FF] text-[#3B5BDB]">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-play text-lg font-bold text-[#162033]">
                ลงทะเบียนและเชื่อมต่อด้วยบัญชี Gmail ของคุณ
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#4A5873]">
                เชื่อมต่อบัญชี Gmail ของคุณผ่าน Google OAuth เพื่อยืนยันตัวตนผู้ใช้งานและเปิดสิทธิ์ส่งสรุป <strong>Thought Record Diary</strong> เข้า Gmail ของคุณหรือผู้ช่วยเหลือได้โดยตรง
                โดยระบบช่วยจัดระบบความคิดจะใช้ <strong>Gemini บนอุปกรณ์ของคุณก่อน</strong> (เมื่อเบราว์เซอร์/อุปกรณ์รองรับ) และสำรองผ่านช่องทางเซิร์ฟเวอร์ที่ปลอดภัยอัตโนมัติ (Zero Data Retention หลังปิดบังตัวตน) โดยไม่ต้องกรอก API Key
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-[#E2E8F5] bg-[#F8FAFD] p-4">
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
                      {hasGmailToken ? 'เชื่อมต่อ Gmail พร้อมส่งรายงานแล้ว' : 'ลงชื่อเข้าใช้แล้ว'}
                    </span>
                  </div>
                  <div className="text-xs text-[#4A5873]">{googleUser.email}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!hasGmailToken && (
                  <GoogleSignInButton
                    onClick={onGoogleSignIn}
                    disabled={authLoading}
                    label={authLoading ? 'กำลังยืนยันสิทธิ์...' : 'ยืนยันสิทธิ์ส่ง Gmail'}
                  />
                )}
                <button
                  type="button"
                  onClick={onGoogleSignOut}
                  disabled={authLoading}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-white px-3.5 py-2 text-xs font-medium text-[#4A5873] hover:bg-[#F1F5F9] disabled:opacity-60"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  ออกจากระบบ
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-[#334155]">
                <div className="font-semibold text-[#162033]">เชื่อมต่อ Gmail ส่วนตัวของคุณ (ไม่บังคับ)</div>
                <p className="mt-0.5 text-[#4A5873]">
                  ระบบจะเก็บสิทธิ์ส่งอีเมลไว้เฉพาะในหน่วยความจำชั่วคราว (RAM) เท่านั้น หรือคุณสามารถเริ่มใช้งานแบบออฟไลน์บนเครื่องได้ทันที
                </p>
              </div>
              <div className="shrink-0">
                <GoogleSignInButton
                  onClick={onGoogleSignIn}
                  disabled={authLoading}
                  label={authLoading ? 'กำลังเชื่อมต่อ Google...' : 'ลงชื่อเข้าใช้ด้วย Google (Gmail)'}
                />
              </div>
            </div>
          )}

          {authError && (
            <p className="mt-2.5 text-xs font-medium text-[#B91C1C]">{authError}</p>
          )}
        </div>
      </section>

      {/* Unified Consent Form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        <section className="rounded-3xl border border-[#DCE4F2] bg-white p-6 sm:p-7 shadow-sm">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#3B5BDB]" />
            <div>
              <h2 className="font-play text-lg font-bold text-[#162033]">
                ความยินยอมและข้อตกลงก่อนเริ่มใช้งาน KitArRai (คิดอะไร)
              </h2>
              <p className="mt-1 text-sm text-[#4A5873]">
                สรุปเงื่อนไขสำคัญเพื่อให้คุณใช้งานได้อย่างสบายใจและปลอดภัยในขั้นตอนเดียว
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-[#E2E8F5] bg-[#F8FAFD] p-4 text-xs leading-relaxed text-[#334155]">
            <ul className="space-y-1.5 list-disc list-inside">
              <li>ยืนยันว่าผู้ใช้งานมีอายุ <strong>18 ปีขึ้นไป</strong> และเข้าใจว่าแอปนี้ไม่ใช่บริการรักษาหรือแจ้งเหตุฉุกเฉินแบบเรียลไทม์</li>
              <li>ระบบจะ<strong>ปิดบังตัวตนอัตโนมัติบนเครื่อง</strong> (ชื่อบุคคล เบอร์โทร ที่อยู่ ฯลฯ) ก่อนส่งข้อความไปช่วยเรียบเรียงความคิดโดยไม่เก็บข้อมูลฝึกโมเดล</li>
              <li>บันทึกของคุณจะถูกเข้ารหัสด้วย <strong>AES-GCM</strong> เก็บไว้เฉพาะบนอุปกรณ์นี้เท่านั้น และลบทั้งหมดได้ทันที</li>
            </ul>
          </div>

          {/* Combined Single Consent Checkbox */}
          <label className="mt-4 flex min-h-[54px] cursor-pointer items-start gap-3.5 rounded-2xl border border-[#C7D4F4] bg-[#EEF4FF]/60 p-4 transition-colors hover:border-[#3B5BDB]">
            <input
              type="checkbox"
              checked={acceptedAllTerms}
              onChange={(e) => setAcceptedAllTerms(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#94A3B8] text-[#3B5BDB] focus:ring-[#3B5BDB]"
            />
            <span className="text-sm font-semibold text-[#162033]">
              ฉันมีอายุ 18 ปีขึ้นไป รับทราบขอบเขตการใช้งาน และยินยอมให้แอปปิดบังตัวตนอัตโนมัติพร้อมเก็บบันทึกแบบเข้ารหัสบนเครื่องนี้
            </span>
          </label>

          {/* Optional Low-Stimulation Mode / Boundary Check-in */}
          <div className="mt-5 border-t border-[#E8EDF7] pt-4">
            <button
              type="button"
              onClick={() => setShowBoundaryOptions((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3B5BDB] hover:underline"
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
                    className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border border-[#DCE4F2] p-3 text-xs text-[#334155] hover:bg-[#F8FAFD]"
                  >
                    <input
                      type="checkbox"
                      checked={boundaryFlags[item.key]}
                      onChange={(e) =>
                        setBoundaryFlags((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#94A3B8] text-[#3B5BDB]"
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
          <p className="text-xs text-[#52607A]">
            ไม่มีระบบสะสมแต้ม ไม่มีการแจ้งเตือนเร่งเร้า — ใช้งานเมื่อคุณพร้อมเท่านั้น
          </p>
          <button
            type="submit"
            disabled={!acceptedAllTerms}
            className="min-h-[50px] rounded-2xl bg-[#3B5BDB] px-7 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#2F4AC2] disabled:cursor-not-allowed disabled:bg-[#B4C0DB]"
          >
            เริ่มเล่าเรื่องกับ KitArRai (คิดอะไร)
          </button>
        </div>
      </form>
    </div>
  );
};
