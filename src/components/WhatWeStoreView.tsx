import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  FileDown,
  Lock,
  LogOut,
  Mail,
  Mic,
  Server,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  AiProcessingMode,
  ConsentSettings,
  LocalPrivacyStats,
  QuotaStatus,
} from '../types/cbt';
import { getLocalStorageInspection } from '../lib/cryptoStorage';
import type { GoogleUserSummary } from '../lib/googleAuth';
import type { DeviceGeminiAvailability } from '../lib/deviceGemini';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PWAInstallButton } from './PWAControls';

interface WhatWeStoreViewProps {
  consent: ConsentSettings;
  onUpdateConsent: (next: ConsentSettings) => void;
  aiMode?: AiProcessingMode;
  onChangeAiMode?: (mode: AiProcessingMode) => void;
  deviceGeminiStatus?: DeviceGeminiAvailability;
  stats: LocalPrivacyStats;
  quota: QuotaStatus | null;
  onWipeAllData: () => Promise<void>;
  isGuestMode?: boolean;
  hideGoogleAccount?: boolean;
  onExitGuestMode?: () => void;
  googleUser?: GoogleUserSummary | null;
  hasGmailToken?: boolean;
  authLoading?: boolean;
  authError?: string | null;
  onGoogleSignIn?: () => Promise<void>;
  onAuthorizeGmail?: () => Promise<void>;
  onGoogleSignOut?: () => Promise<void>;
}

const APP_FEATURES: {
  title: string;
  description: string;
  accentBg: string;
  accentText: string;
  icon: React.ReactNode;
}[] = [
  {
    title: 'เล่าได้ทั้งพิมพ์ พูด หรือถามนำ 3 ขั้น',
    description: 'ระบายได้ทันที ซ่อนชื่อและเบอร์โทรอัตโนมัติบนเครื่อง',
    accentBg: 'bg-[#EEF2FF]',
    accentText: 'text-[#4F46E5]',
    icon: <Mic className="h-5 w-5" />,
  },
  {
    title: 'ภาพตามธีม & แผนภาพ 5-Part CBT',
    description: 'แยกเหตุการณ์ ความคิด อคติ อารมณ์ กาย และพฤติกรรม โดยไม่แต่งเติม',
    accentBg: 'bg-[#FFF1F2]',
    accentText: 'text-[#E11D48]',
    icon: <Compass className="h-5 w-5" />,
  },
  {
    title: 'ลูกบอลพื้นที่ปลอดภัย & ฝึกพักใจ',
    description: 'สุ่มภาพพักใจ ฝึกหายใจ 4-2-6 และรับรู้ร่างกายเพื่อสุ่มเพิ่ม',
    accentBg: 'bg-[#F0FDFA]',
    accentText: 'text-[#0D9488]',
    icon: <Sparkles className="h-5 w-5" />,
  },
  {
    title: 'Thought Record Diary & ส่งออก',
    description: 'สรุปรายวัน/สัปดาห์/เดือน ส่งออก .TXT หรือพิมพ์ PDF',
    accentBg: 'bg-[#FFFBEB]',
    accentText: 'text-[#D97706]',
    icon: <BookOpen className="h-5 w-5" />,
  },
];

const USAGE_STEPS: {
  step: string;
  title: string;
  detail: string;
}[] = [
  {
    step: '1',
    title: 'เล่าเรื่อง',
    detail:
      'เลือกพูดบ่น ตอบคำถาม 3 ข้อ หรือบันทึกด้วยการพิมพ์ ระบบซ่อนชื่อและเบอร์โทรให้อัตโนมัติบนเครื่อง',
  },
  {
    step: '2',
    title: 'เรียบเรียง',
    detail:
      'จัดโครงสร้างเป็นแผนภาพ 5 ส่วน (สถานการณ์ ความคิด อคติ อารมณ์ อาการกาย และพฤติกรรม) แก้ไขและให้คะแนน (/10) ได้เอง',
  },
  {
    step: '3',
    title: 'บันทึก Diary',
    detail:
      'กดบันทึกลง Thought Record Diary เข้ารหัสบนเครื่องนี้เท่านั้น พร้อมดูกราฟแนวโน้มอารมณ์รายสัปดาห์และรายเดือน',
  },
  {
    step: '4',
    title: 'นำไปพบผู้เชี่ยวชาญ',
    detail:
      'ส่งออกเป็นไฟล์ .TXT หรือพิมพ์/บันทึกเป็น PDF เพื่อนำไปพูดคุยกับแพทย์ นักจิตวิทยา หรือผู้เชี่ยวชาญได้ตรงจุดขึ้น',
  },
];

const SETTINGS_GUIDE: {
  title: string;
  detail: string;
}[] = [
  {
    title: 'เลือกได้ 3 โหมด: ทดลอง AI 1 ครั้ง / AI บนอุปกรณ์ / กรอก Diary เอง',
    detail:
      'ทดลองใช้ AI ของนักพัฒนาได้ฟรีคนละ 1 ครั้ง (แบบประหยัด Token) หรือเลือกใช้ AI บนอุปกรณ์ของคุณเอง รวมถึงกรอก Diary เองและทำบนเครื่องได้ฟรีไม่จำกัด',
  },
  {
    title: 'เก็บบันทึกเข้ารหัสบนเครื่องนี้',
    detail:
      'เปิด/ปิดการบันทึก Thought Record ลงในอุปกรณ์ของคุณด้วยการเข้ารหัส AES-GCM (ตั้งค่าได้ในแท็บ ความเป็นส่วนตัว & ตั้งค่า)',
  },
  {
    title: 'โหมดลดสิ่งกระตุ้น (Low-Stimulation Mode)',
    detail:
      'ปิดการแสดงภาพประกอบอัตโนมัติเพื่อให้หน้าจอเรียบสงบที่สุดในวันที่รู้สึกหนักใจมาก',
  },
  {
    title: 'ลบข้อมูลทั้งหมดบนเครื่อง',
    detail:
      'ล้างบันทึกย้อนหลัง กุญแจเข้ารหัส และค่าตั้งค่าทั้งหมดออกจากอุปกรณ์ได้ทันทีในแท็บ ความเป็นส่วนตัว & ตั้งค่า',
  },
];

export const WhatWeStoreView: React.FC<WhatWeStoreViewProps> = ({
  consent,
  onUpdateConsent,
  aiMode = 'developer_trial',
  onChangeAiMode,
  deviceGeminiStatus = 'unsupported',
  stats,
  quota,
  onWipeAllData,
  isGuestMode = false,
  hideGoogleAccount = false,
  onExitGuestMode,
  googleUser = null,
  hasGmailToken = false,
  authLoading = false,
  authError = null,
  onGoogleSignIn,
  onAuthorizeGmail,
  onGoogleSignOut,
}) => {
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wipedDone, setWipedDone] = useState(false);
  const [activeDocTab, setActiveDocTab] = useState<'about' | 'privacy'>('about');

  const inspection = getLocalStorageInspection();

  const handleConfirmWipe = async () => {
    await onWipeAllData();
    setConfirmWipe(false);
    setWipedDone(true);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-play text-xl font-bold text-[#171D2E]">
            เกี่ยวกับ KitArRai (คิดอะไร)
          </h2>
          <p className="text-sm text-[#4E5A78]">
            ผู้พัฒนา วิธีใช้งาน และตั้งค่าความเป็นส่วนตัว
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[#E4E8F2] bg-white p-1 self-start">
          <button
            type="button"
            onClick={() => setActiveDocTab('about')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeDocTab === 'about'
                ? 'bg-[#4F46E5] text-white'
                : 'text-[#4E5A78] hover:text-[#171D2E]'
            }`}
          >
            วิธีใช้ & การตั้งค่า
          </button>
          <button
            type="button"
            onClick={() => setActiveDocTab('privacy')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeDocTab === 'privacy'
                ? 'bg-[#4F46E5] text-white'
                : 'text-[#4E5A78] hover:text-[#171D2E]'
            }`}
          >
            {hideGoogleAccount ? 'ความเป็นส่วนตัว & ตั้งค่า' : 'ความเป็นส่วนตัว & Gmail'}
          </button>
        </div>
      </div>

      {activeDocTab === 'about' ? (
        <div className="space-y-6">
          {/* Developer Credit & App Mission */}
          <section className="rounded-3xl border border-[#E4E8F2] bg-white p-6 sm:p-7 shadow-sm">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2">
                <h3 className="font-play text-xl font-bold text-[#171D2E]">
                  ช่วยจัดระบบความคิดและเก็บเป็น Thought Record Diary
                </h3>
                <p className="text-sm text-[#4E5A78]">
                  ระบายได้ทั้งเสียงและข้อความเพื่อนำไปคุยกับผู้เชี่ยวชาญได้ตรงจุดขึ้น
                </p>
              </div>
              <div className="shrink-0">
                <PWAInstallButton />
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-[#C7D2FE] bg-[#F5F7FF] p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#4F46E5] shadow-xs">
                  <UserCheck className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#4F46E5]">ผู้พัฒนา (Developer)</div>
                  <p className="font-play mt-0.5 text-base font-bold text-[#171D2E]">
                    นพ.ธันวรุจน์ บูรณสุขสกุล / Thanvaruj Booranasuksakul,MD.,MSc.
                  </p>
                  <p className="mt-1 text-xs text-[#4E5A78]">
                    เครื่องมือช่วยสะท้อนความคิดด้วยตนเอง ไม่ใช่การวินิจฉัยหรือการรักษาทางการแพทย์
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Key Motivating Functions */}
          <section className="rounded-3xl border border-[#E4E8F2] bg-white p-6 sm:p-7 shadow-sm">
            <h3 className="font-play text-lg font-bold text-[#171D2E]">
              ฟังก์ชันหลัก
            </h3>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {APP_FEATURES.map((feat) => (
                <div
                  key={feat.title}
                  className="rounded-2xl border border-[#EAEEF8] bg-[#F8F9FE] p-4"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${feat.accentBg} ${feat.accentText}`}
                    >
                      {feat.icon}
                    </div>
                    <div>
                      <h4 className="font-play text-sm font-bold text-[#171D2E]">{feat.title}</h4>
                      <p className="mt-1 text-xs leading-relaxed text-[#4E5A78]">
                        {feat.description}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Step-by-Step 4-Stage Summary */}
          <section className="rounded-3xl border border-[#E4E8F2] bg-white p-6 sm:p-7 shadow-sm">
            <div className="flex items-center gap-2.5">
              <FileDown className="h-5 w-5 text-[#4F46E5]" />
              <h3 className="font-play text-lg font-bold text-[#171D2E]">
                สรุปขั้นตอนใช้งานง่ายๆ
              </h3>
            </div>

            <ol className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {USAGE_STEPS.map((item) => (
                <li
                  key={item.step}
                  className="flex items-start gap-3.5 rounded-2xl border border-[#EAEEF8] bg-[#F8F9FE] p-4"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#4F46E5] to-[#7C3AED] text-xs font-bold text-white">
                    {item.step}
                  </span>
                  <div>
                    <h4 className="text-sm font-bold text-[#171D2E]">{item.title}</h4>
                    <p className="mt-1 text-xs leading-relaxed text-[#4E5A78]">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* How Settings Work */}
          <section className="rounded-3xl border border-[#E4E8F2] bg-white p-6 sm:p-7 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Lock className="h-5 w-5 text-[#0D9488]" />
                <h3 className="font-play text-lg font-bold text-[#171D2E]">
                  วิธีตั้งค่าต่างๆ ในแอป
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveDocTab('privacy')}
                className="min-h-[38px] rounded-xl border border-[#E4E8F2] bg-[#F8F9FE] px-3 py-1.5 text-xs font-semibold text-[#4F46E5] hover:bg-[#EEF2FF] shrink-0"
              >
                ไปหน้าตั้งค่า →
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {SETTINGS_GUIDE.map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#EAEEF8] bg-[#F8F9FE] p-4"
                >
                  <h4 className="text-sm font-bold text-[#171D2E]">{item.title}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-[#4E5A78]">{item.detail}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-[#E4E8F2] bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2.5 text-[#171D2E]">
                <Lock className="h-5 w-5 text-[#4F46E5]" />
                <h3 className="font-play text-base font-bold">1. ข้อมูลที่เก็บไว้เฉพาะในเครื่องของคุณ</h3>
              </div>
              <ul className="mt-4 space-y-2 text-xs text-[#334155]">
                <li>
                  <strong>บันทึก:</strong> เข้ารหัส AES-GCM บนเครื่อง ({inspection.encryptedByteSize.toLocaleString()} bytes)
                </li>
                <li>
                  <strong>ชื่อจริง:</strong> อยู่ใน RAM ชั่วคราว ปิดหน้าจอแล้วหายทันที
                </li>
                <li>
                  <strong>เสียงพูด:</strong> ไม่จัดเก็บ ลบทันทีหลังถอดความ
                </li>
                <li className="tabular-nums">
                  <strong>สถิติบนเครื่อง:</strong> {stats.totalSessions} เซสชัน · แก้ไข {stats.editCount} ครั้ง
                </li>
              </ul>
            </div>

            <div className="rounded-3xl border border-[#E4E8F2] bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2.5 text-[#171D2E]">
                <Server className="h-5 w-5 text-[#0D9488]" />
                <h3 className="font-play text-base font-bold">
                  {isGuestMode ? '2. โหมด Guest (ไม่เชื่อม AI)' : '2. การประมวลผล & โควตา'}
                </h3>
              </div>
              {isGuestMode ? (
                <ul className="mt-4 space-y-2 text-xs text-[#334155]">
                  <li>
                    <strong>สถานะ AI:</strong> ปิดการเชื่อมต่อ AI บนเซิร์ฟเวอร์และอุปกรณ์ทั้งหมด
                  </li>
                  <li>
                    <strong>การจัดเก็บ:</strong> บันทึก Thought Record และส่งออกเฉพาะบนเครื่องนี้
                  </li>
                </ul>
              ) : (
                <ul className="mt-4 space-y-2 text-xs text-[#334155]">
                  <li>
                    <strong>ซ่อนข้อมูลส่วนตัวอัตโนมัติ:</strong> ซ่อนชื่อ เบอร์โทร อีเมล Line ID ก่อนวิเคราะห์
                  </li>
                  <li>
                    <strong>Cloud:</strong> ไม่นำข้อมูลฝึกโมเดล · {quota?.regionNotice ?? 'asia-southeast1'}
                  </li>
                  <li className="tabular-nums">
                    <strong>ทดลอง AI ของนักพัฒนา:</strong>{' '}
                    {quota?.aiTrialUsed ?? quota?.cloudLlmUsedToday ?? 0}/
                    {quota?.aiTrialLimit ?? quota?.cloudLlmDailyLimit ?? 1} ครั้งต่อผู้ใช้
                  </li>
                  <li className="tabular-nums">
                    <strong>ถอดความเสียง:</strong> {quota?.cloudSttUsedToday ?? 0}/{quota?.cloudSttDailyLimit ?? 5} ครั้ง/วัน
                  </li>
                </ul>
              )}
              <div className="mt-4 pt-3 border-t border-[#EAEEF8]">
                <PWAInstallButton />
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-[#E4E8F2] bg-white p-6 shadow-sm">
            <h3 className="font-play text-base font-bold text-[#171D2E]">ตั้งค่าความเป็นส่วนตัว</h3>
            <div className="mt-4 space-y-2.5 text-sm">
              {!isGuestMode && (
                <>
                  <div className="space-y-2 rounded-2xl border border-[#EAEEF8] p-3.5">
                    <div className="text-xs font-semibold text-[#171D2E]">
                      โหมดช่วยเรียบเรียงและบันทึก Diary
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {[
                        {
                          key: 'developer_trial' as const,
                          title: 'ทดลองใช้ 1 ครั้ง (AI นักพัฒนา)',
                          sub: 'ทดลองช่วยเล่า & แยก 5 ส่วนฟรี 1 ครั้ง',
                        },
                        {
                          key: 'own_device' as const,
                          title: 'AI บนอุปกรณ์ของคุณ',
                          sub:
                            deviceGeminiStatus === 'ready'
                              ? 'พร้อมใช้งานบนอุปกรณ์นี้'
                              : 'ใช้ AI บนเบราว์เซอร์ที่รองรับ',
                        },
                        {
                          key: 'manual_diary' as const,
                          title: 'กรอก Diary เอง (ฟรีไม่จำกัด)',
                          sub: 'ไม่ใช้ AI จัดบนเครื่องหรือกรอกเอง',
                        },
                      ].map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => onChangeAiMode?.(item.key)}
                          className={`rounded-xl border p-2.5 text-left transition-colors ${
                            aiMode === item.key
                              ? 'border-[#4F46E5] bg-[#EEF2FF] text-[#312E81]'
                              : 'border-[#E4E8F2] bg-[#F8F9FE] text-[#334155] hover:border-[#C7D2FE]'
                          }`}
                        >
                          <div className="text-xs font-bold">{item.title}</div>
                          <div className="mt-0.5 text-[11px] text-[#4E5A78]">{item.sub}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[#EAEEF8] p-3.5">
                <span className="text-[#334155]">เก็บบันทึกเข้ารหัสบนเครื่องนี้</span>
                <input
                  type="checkbox"
                  checked={consent.consentLocalEncryptedHistory}
                  onChange={(e) =>
                    onUpdateConsent({ ...consent, consentLocalEncryptedHistory: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#4F46E5]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[#EAEEF8] p-3.5">
                <span className="text-[#334155]">โหมดลดสิ่งกระตุ้น (ปิดภาพอัตโนมัติ)</span>
                <input
                  type="checkbox"
                  checked={consent.lowStimulationMode}
                  onChange={(e) =>
                    onUpdateConsent({ ...consent, lowStimulationMode: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#4F46E5]"
                />
              </label>
            </div>
          </div>

          {!hideGoogleAccount && (
          <div className="rounded-3xl border border-[#DCE4F2] bg-white p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#3B5BDB]" />
              <div>
                <h3 className="font-play text-base font-bold text-[#162033]">
                  บัญชี Google (Gmail)
                </h3>
                <p className="mt-0.5 text-xs text-[#4A5873]">
                  {isGuestMode
                    ? 'โหมด Guest ไม่ได้เชื่อมต่อบัญชี Google, Gmail หรือระบบ AI'
                    : 'เก็บสิทธิ์ส่งอีเมลเฉพาะใน RAM ชั่วคราว และส่งเมื่อคุณกดยืนยันเท่านั้น'}
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-[#E2E8F5] bg-[#F8FAFD] p-4">
              {isGuestMode ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs text-[#4A5873]">
                    กำลังใช้งานในโหมด Guest (บันทึก Thought Record ด้วยตนเองเท่านั้น)
                  </span>
                  {onExitGuestMode && (
                    <button
                      type="button"
                      onClick={onExitGuestMode}
                      className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#3B5BDB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2F4AC2]"
                    >
                      เข้าสู่ระบบด้วย Google
                    </button>
                  )}
                </div>
              ) : googleUser ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    {googleUser.photoURL ? (
                      <img
                        src={googleUser.photoURL}
                        alt={googleUser.displayName}
                        className="h-9 w-9 rounded-full border border-[#DCE4F2] object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#3B5BDB] text-xs font-bold text-white">
                        {googleUser.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#162033]">
                        <span>{googleUser.displayName}</span>
                        <span className="rounded-lg bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#0F766E]">
                          {hasGmailToken ? 'พร้อมส่ง Gmail' : 'ลงชื่อเข้าใช้แล้ว'}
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
                        label={authLoading ? 'กำลังยืนยัน...' : 'ยืนยันสิทธิ์ส่ง Gmail'}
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
                  <span className="text-xs text-[#4A5873]">
                    ยังไม่ได้เชื่อมต่อบัญชี Google (Gmail)
                  </span>
                  {onGoogleSignIn && (
                    <GoogleSignInButton
                      onClick={onGoogleSignIn}
                      disabled={authLoading}
                      label={authLoading ? 'กำลังเชื่อมต่อ...' : 'ลงชื่อเข้าใช้ด้วย Google'}
                    />
                  )}
                </div>
              )}

              {authError && (
                <p className="mt-2.5 text-xs font-medium text-[#B91C1C]">{authError}</p>
              )}
            </div>
          </div>
          )}

          <div className="rounded-3xl border border-[#FECACA] bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-play text-base font-bold text-[#991B1B]">
                  ลบข้อมูลทั้งหมดบนเครื่อง
                </h3>
                <p className="mt-0.5 text-xs text-[#4A5873]">
                  ล้างบันทึก กุญแจเข้ารหัส และค่าตั้งค่าทั้งหมดถาวร
                </p>
              </div>

              {!confirmWipe ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmWipe(true);
                    setWipedDone(false);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#B91C1C] bg-[#FEF2F2] px-4 py-2 text-sm font-medium text-[#991B1B] hover:bg-[#FEE2E2] shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                  ลบข้อมูลทั้งหมด
                </button>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleConfirmWipe}
                    className="min-h-[44px] rounded-xl bg-[#B91C1C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#991B1B]"
                  >
                    ยืนยันลบถาวร
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmWipe(false)}
                    className="min-h-[44px] rounded-xl border border-[#DCE4F2] bg-white px-4 py-2 text-sm font-medium text-[#334155]"
                  >
                    ยกเลิก
                  </button>
                </div>
              )}
            </div>
            {wipedDone && (
              <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-[#0F766E]">
                <CheckCircle2 className="h-4 w-4" />
                ลบข้อมูลทั้งหมดบนเครื่องเรียบร้อยแล้ว
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
};
