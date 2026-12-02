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
import type { ConsentSettings, LocalPrivacyStats, QuotaStatus } from '../types/cbt';
import { getLocalStorageInspection } from '../lib/cryptoStorage';
import type { GoogleUserSummary } from '../lib/googleAuth';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PWAInstallButton } from './PWAControls';

interface WhatWeStoreViewProps {
  consent: ConsentSettings;
  onUpdateConsent: (next: ConsentSettings) => void;
  stats: LocalPrivacyStats;
  quota: QuotaStatus | null;
  onWipeAllData: () => Promise<void>;
  googleUser: GoogleUserSummary | null;
  hasGmailToken: boolean;
  authLoading: boolean;
  authError: string | null;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
}

const APP_FEATURES: {
  title: string;
  description: string;
  accentBg: string;
  accentText: string;
  icon: React.ReactNode;
}[] = [
  {
    title: 'บ่นและเล่าได้หลายรูปแบบ ทั้งพิมพ์ พูด หรือถามทีละขั้น',
    description:
      'พิมพ์ระบาย พูดด้วยเสียงภาษาไทย หรือกดโหมด “หากไม่รู้ว่าจะเริ่มเล่ายังไง” ให้แอปช่วยถามนำทีละ 3 ขั้นตอน พร้อมช่วยปิดบังชื่อบุคคลและเบอร์โทรบนเครื่องให้อัตโนมัติก่อนจัดระบบความคิด',
    accentBg: 'bg-[#EEF4FF]',
    accentText: 'text-[#2B4ACB]',
    icon: <Mic className="h-5 w-5" />,
  },
  {
    title: 'ภาพตามธีมเรื่อง & แผนภาพความคิด 5-Part CBT + อคติทางความคิด',
    description:
      'เปลี่ยนเรื่องที่สับสนให้เห็นเป็นภาพบรรยากาศตามเรื่องที่เล่า พร้อมแผนภาพเชื่อมโยงสถานการณ์ ความคิด อารมณ์ อาการทางกาย พฤติกรรม และเลนส์อคติทางความคิด โดยไม่แต่งเติมข้อมูลที่ไม่ได้เล่า',
    accentBg: 'bg-[#FFF1F2]',
    accentText: 'text-[#BE123C]',
    icon: <Compass className="h-5 w-5" />,
  },
  {
    title: 'ลูกบอลสุ่มพื้นที่ปลอดภัย & การฝึกผ่อนคลายรับสิทธิ์เพิ่ม',
    description:
      'สุ่มภาพพื้นที่ปลอดภัยขนาดใหญ่พร้อมข้อความให้กำลังใจตามสถานการณ์ที่เผชิญ และเลือกฝึกหายใจ 4-2-6 หรือรับรู้ร่างกายทีละประโยคเพื่อรับสิทธิ์สุ่มลูกบอลเพิ่มได้เรื่อยๆ',
    accentBg: 'bg-[#ECFDF5]',
    accentText: 'text-[#0F766E]',
    icon: <Sparkles className="h-5 w-5" />,
  },
  {
    title: 'Thought Record Diary & ส่งออกคุยกับผู้เชี่ยวชาญ',
    description:
      'รวบรวมบันทึกแบบเข้ารหัสบนเครื่อง สรุปแนวโน้มความเครียดและอารมณ์รายวัน รายสัปดาห์ และรายเดือน ส่งออกเป็นไฟล์ .TXT, PDF หรือส่งเข้า Gmail ได้ทันที',
    accentBg: 'bg-[#FFFBEB]',
    accentText: 'text-[#B45309]',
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
    title: 'ลงทะเบียนและยินยอมเริ่มใช้งาน',
    detail:
      'เปิดแอปหน้าแรก คุณสามารถเลือกเชื่อมต่อบัญชี Gmail ส่วนตัว (ผ่าน Google Sign-In เพื่อใช้ส่งรายงานเข้าอีเมลได้สะดวก หรือใช้งานแบบส่วนตัวบนเครื่องโดยไม่เชื่อมต่อก็ได้) ยืนยันอายุ 18 ปีขึ้นไป และกดเริ่มใช้งาน',
  },
  {
    step: '2',
    title: 'เล่าเรื่องที่คิดหรือสิ่งที่กำลังเครียด',
    detail:
      'เลือกพิมพ์เล่า พูดด้วยเสียงภาษาไทย หรือกดปุ่ม “หากไม่รู้ว่าจะเริ่มเล่ายังไง ให้กดปุ่มนี้” เพื่อตอบคำถามนำทีละข้อ (วันนี้เจออะไร → รู้สึก/คิดอะไร → จัดการไปยังไงบ้าง) แล้วกด “เรียบเรียงความคิดทันที”',
  },
  {
    step: '3',
    title: 'ดูแผนภาพความคิดและเติมส่วนที่ต้องการเพิ่ม',
    detail:
      'ชมภาพประกอบตามธีมเรื่องที่เล่า แผนภาพเชื่อมโยง 5-Part CBT และอคติทางความคิด (Cognitive Biases) หากมีส่วนใดที่ยังไม่ได้ระบุ (เช่น คะแนนความรู้สึกเต็ม 10 หรือระดับความเชื่อในความคิดเต็ม 100%) แอปจะถามก่อนว่าอยากบันทึกเพิ่มหรือไม่ แล้วจึงให้พิมพ์หรือพูดบันทึกเพิ่มได้ทันที',
  },
  {
    step: '4',
    title: 'สุ่มลูกบอลพื้นที่ปลอดภัย & ฝึกผ่อนคลายใจ',
    detail:
      'กดสุ่มลูกบอลพื้นที่ปลอดภัยด้านบนเพื่อเปิดภาพพักใจขนาดใหญ่พร้อมคำพูดให้กำลังใจ และสามารถเลือกฝึกหายใจหรือรับรู้ร่างกายต่อเพื่อพักใจและรับสิทธิ์สุ่มเพิ่มทีละ +1 ครั้ง',
  },
  {
    step: '5',
    title: 'บันทึกเป็น Thought Record Diary และ Export ออกไปใช้งาน',
    detail:
      'กด “บันทึกแบบเข้ารหัสบนเครื่อง” เพื่อเก็บลง Thought Record Diary จากนั้นไปที่แท็บ Thought Record เลือกดูสรุปรายวัน รายสัปดาห์ หรือรายเดือน แล้วกดส่งออกเป็นไฟล์ .TXT, พิมพ์ / บันทึก PDF หรือส่งสรุปเข้า Gmail เพื่อนำไปพูดคุยกับแพทย์ นักจิตวิทยา หรือผู้ช่วยเหลือได้ทันที',
  },
];

export const WhatWeStoreView: React.FC<WhatWeStoreViewProps> = ({
  consent,
  onUpdateConsent,
  stats,
  quota,
  onWipeAllData,
  googleUser,
  hasGmailToken,
  authLoading,
  authError,
  onGoogleSignIn,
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
          <h2 className="font-play text-xl font-bold text-[#162033]">
            ข้อมูลเกี่ยวกับแอป KitArRai (คิดอะไร)
          </h2>
          <p className="text-sm text-[#4A5873]">
            รู้จักผู้พัฒนา วิธีใช้งานตั้งแต่เริ่มต้นจนถึงการส่งออก และจัดการความเป็นส่วนตัวของคุณได้ในหน้าเดียว
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[#DCE4F2] bg-white p-1 self-start">
          <button
            type="button"
            onClick={() => setActiveDocTab('about')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeDocTab === 'about'
                ? 'bg-[#3B5BDB] text-white'
                : 'text-[#4A5873] hover:text-[#162033]'
            }`}
          >
            ข้อมูลเกี่ยวกับแอป & วิธีใช้
          </button>
          <button
            type="button"
            onClick={() => setActiveDocTab('privacy')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeDocTab === 'privacy'
                ? 'bg-[#3B5BDB] text-white'
                : 'text-[#4A5873] hover:text-[#162033]'
            }`}
          >
            ตั้งค่าส่วนตัว & บัญชี Gmail
          </button>
        </div>
      </div>

      {activeDocTab === 'about' ? (
        <div className="space-y-6">
          {/* Developer Credit & App Mission */}
          <section className="rounded-3xl border border-[#DCE4F2] bg-white p-6 sm:p-7 shadow-sm">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#EEF4FF] px-3 py-1 text-xs font-semibold text-[#2B4ACB]">
                  <Sparkles className="h-3.5 w-3.5" />
                  เพื่อนช่วยจัดระบบความคิดเพื่อการดูแลใจเบื้องต้น
                </span>
                <h3 className="font-play text-xl font-bold text-[#162033]">
                  “ตอนนี้คุณกำลังคิดอะไร เครียดอะไร บ่นกับเราได้ เราช่วยจัดระบบความคิดให้คุณ”
                </h3>
                <p className="text-sm leading-relaxed text-[#334155]">
                  <strong>KitArRai (คิดอะไร)</strong> ออกแบบมาเพื่อให้คุณได้ระบายความอึดอัดใจอย่างปลอดภัย
                  เปลี่ยนเรื่องที่คิดวนในหัวให้กลายเป็นแผนภาพความคิดที่เข้าใจง่าย และรวบรวมเป็น{' '}
                  <strong>Thought Record Diary</strong> สำหรับนำไปพูดคุยกับผู้เชี่ยวชาญหรือผู้ช่วยเหลือได้อย่างตรงจุดมากขึ้น
                </p>
              </div>
              <div className="shrink-0">
                <PWAInstallButton />
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-[#C7D4F4] bg-[#F4F7FC] p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#3B5BDB] shadow-xs">
                  <UserCheck className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#2B4ACB]">ผู้พัฒนาแอปพลิเคชัน (Developer)</div>
                  <p className="font-play mt-0.5 text-base font-bold text-[#162033]">
                    นพ.ธันวรุจน์ บูรณสุขสกุล / Thanvaruj Booranasuksakul,MD.,MSc.
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#4A5873]">
                    หมายเหตุ: แอปนี้เป็นเครื่องมือช่วยสะท้อนความคิดด้วยตนเองเพื่อการดูแลใจเบื้องต้น ไม่ใช่การวินิจฉัยโรคหรือการรักษาทางการแพทย์
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Key Motivating Functions */}
          <section className="rounded-3xl border border-[#DCE4F2] bg-white p-6 sm:p-7 shadow-sm">
            <h3 className="font-play text-lg font-bold text-[#162033]">
              ฟังก์ชันหลักของ KitArRai ที่ช่วยให้คุณเข้าใจใจตัวเองมากขึ้น
            </h3>
            <p className="mt-1 text-xs text-[#4A5873]">
              ทุกฟังก์ชันถูกออกแบบให้ใช้งานง่าย เป็นส่วนตัว และช่วยเตรียมข้อมูลที่มีคุณค่าเมื่อต้องไปปรึกษาผู้เชี่ยวชาญ
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {APP_FEATURES.map((feat) => (
                <div
                  key={feat.title}
                  className="rounded-2xl border border-[#E8EDF7] bg-[#F8FAFD]/70 p-4"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${feat.accentBg} ${feat.accentText}`}
                    >
                      {feat.icon}
                    </div>
                    <div>
                      <h4 className="font-play text-sm font-bold text-[#162033]">{feat.title}</h4>
                      <p className="mt-1 text-xs leading-relaxed text-[#4A5873]">
                        {feat.description}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Step-by-Step Guide from Sign-up to Export */}
          <section className="rounded-3xl border border-[#DCE4F2] bg-white p-6 sm:p-7 shadow-sm">
            <div className="flex items-center gap-2.5">
              <FileDown className="h-5 w-5 text-[#3B5BDB]" />
              <h3 className="font-play text-lg font-bold text-[#162033]">
                ขั้นตอนการใช้งานตั้งแต่ลงทะเบียนจนถึงการ Export ออกไปใช้
              </h3>
            </div>
            <p className="mt-1 text-xs text-[#4A5873]">
              เริ่มต้นได้ภายในไม่กี่วินาทีและส่งออกบันทึกไปใช้งานต่อได้สะดวก
            </p>

            <ol className="mt-5 space-y-3.5">
              {USAGE_STEPS.map((item) => (
                <li
                  key={item.step}
                  className="flex items-start gap-3.5 rounded-2xl border border-[#E8EDF7] bg-[#F8FAFD] p-4"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#3B5BDB] text-xs font-bold text-white">
                    {item.step}
                  </span>
                  <div>
                    <h4 className="text-sm font-bold text-[#162033]">{item.title}</h4>
                    <p className="mt-1 text-xs leading-relaxed text-[#4A5873]">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-[#DCE4F2] bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2.5 text-[#162033]">
                <Lock className="h-5 w-5 text-[#3B5BDB]" />
                <h3 className="font-play text-base font-bold">1. ข้อมูลที่เก็บไว้เฉพาะในเครื่องของคุณ</h3>
              </div>
              <ul className="mt-4 space-y-2.5 text-sm text-[#334155]">
                <li>
                  <strong>บันทึกสะท้อนความคิด:</strong> เข้ารหัสด้วย AES-GCM 256-bit บนเบราว์เซอร์ของคุณเอง
                  <div className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                    ขนาดข้อมูลที่เข้ารหัสปัจจุบัน: {inspection.encryptedByteSize.toLocaleString()} bytes
                  </div>
                </li>
                <li>
                  <strong>ตารางจับคู่ชื่อจริง:</strong> อยู่ในหน่วยความจำชั่วคราว (RAM) ระหว่างเปิดหน้าจอ ปิดแท็บเมื่อไรหายทันที
                </li>
                <li>
                  <strong>ไฟล์เสียงพูด:</strong> ไม่จัดเก็บถาวร ลบจากหน่วยความจำทันทีหลังถอดความเสร็จ
                </li>
                <li>
                  <strong>สถิติการใช้งานบนเครื่อง:</strong> นับเฉพาะตัวเลข (รวม {stats.totalSessions} เซสชัน, ปรับแก้ {stats.editCount} ครั้ง)
                </li>
              </ul>
            </div>

            <div className="rounded-3xl border border-[#DCE4F2] bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2.5 text-[#162033]">
                <Server className="h-5 w-5 text-[#0F766E]" />
                <h3 className="font-play text-base font-bold">2. การประมวลผลข้อความ & โควตาใช้งานรายวัน</h3>
              </div>
              <ul className="mt-4 space-y-2.5 text-sm text-[#334155]">
                <li>
                  <strong>การปิดบังตัวตนอัตโนมัติ:</strong> ซ่อนชื่อบุคคล เบอร์โทร เลขบัตร อีเมล Line ID และสถานที่บนเครื่องก่อนประมวลผล
                </li>
                <li>
                  <strong>นโยบายข้อมูล Cloud:</strong> ไม่นำข้อมูลไปฝึกโมเดล · {quota?.regionNotice ?? 'asia-southeast1'}
                </li>
                <li className="tabular-nums">
                  <strong>โควตาเรียบเรียงความคิดวันนี้:</strong> {quota?.cloudLlmUsedToday ?? 0} / {quota?.cloudLlmDailyLimit ?? 20} ครั้ง
                </li>
                <li className="tabular-nums">
                  <strong>โควตาถอดความเสียงสำรองวันนี้:</strong> {quota?.cloudSttUsedToday ?? 0} / {quota?.cloudSttDailyLimit ?? 5} ครั้ง
                </li>
              </ul>
              <div className="mt-4 pt-3 border-t border-[#E8EDF7]">
                <PWAInstallButton />
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-[#DCE4F2] bg-white p-6 shadow-sm">
            <h3 className="font-play text-base font-bold text-[#162033]">จัดการการตั้งค่าความเป็นส่วนตัว</h3>
            <div className="mt-4 space-y-3 text-sm">
              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[#E8EDF7] p-3.5">
                <span className="text-[#334155]">อนุญาตให้ส่งข้อความที่ปิดบังตัวตนอัตโนมัติไปช่วยเรียบเรียงโครงสร้าง CBT</span>
                <input
                  type="checkbox"
                  checked={consent.consentCloudAnonymizedCbt}
                  onChange={(e) =>
                    onUpdateConsent({ ...consent, consentCloudAnonymizedCbt: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#3B5BDB]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[#E8EDF7] p-3.5">
                <span className="text-[#334155]">เก็บบันทึกการใช้งานแบบเข้ารหัสบนเครื่องนี้</span>
                <input
                  type="checkbox"
                  checked={consent.consentLocalEncryptedHistory}
                  onChange={(e) =>
                    onUpdateConsent({ ...consent, consentLocalEncryptedHistory: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#3B5BDB]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[#E8EDF7] p-3.5">
                <span className="text-[#334155]">เปิดโหมดลดสิ่งกระตุ้น (Low-Stimulation Mode — ปิดภาพอัตโนมัติ)</span>
                <input
                  type="checkbox"
                  checked={consent.lowStimulationMode}
                  onChange={(e) =>
                    onUpdateConsent({ ...consent, lowStimulationMode: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#3B5BDB]"
                />
              </label>
            </div>
          </div>

          <div className="rounded-3xl border border-[#DCE4F2] bg-white p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#3B5BDB]" />
              <div>
                <h3 className="font-play text-base font-bold text-[#162033]">
                  บัญชี Google (Gmail) สำหรับส่งสรุป Thought Record Diary
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#4A5873]">
                  สิทธิ์การส่งอีเมล (OAuth Access Token) ถูกเก็บเฉพาะในหน่วยความจำชั่วคราว (RAM) เท่านั้น ไม่บันทึกลง localStorage และจะส่งอีเมลเฉพาะเมื่อคุณกดยืนยันในหน้า Diary เท่านั้น
                </p>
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
                    {!hasGmailToken && (
                      <GoogleSignInButton
                        onClick={onGoogleSignIn}
                        disabled={authLoading}
                        label={authLoading ? 'กำลังยืนยัน...' : 'ยืนยันสิทธิ์ส่ง Gmail'}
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
                  <span className="text-xs text-[#4A5873]">
                    ยังไม่ได้เชื่อมต่อบัญชี Google (Gmail)
                  </span>
                  <GoogleSignInButton
                    onClick={onGoogleSignIn}
                    disabled={authLoading}
                    label={authLoading ? 'กำลังเชื่อมต่อ...' : 'ลงชื่อเข้าใช้ด้วย Google (Gmail)'}
                  />
                </div>
              )}

              {authError && (
                <p className="mt-2.5 text-xs font-medium text-[#B91C1C]">{authError}</p>
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-[#FECACA] bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-play text-base font-bold text-[#991B1B]">
                  ลบประวัติและข้อมูลทั้งหมดบนเครื่องทันที
                </h3>
                <p className="mt-1 text-xs text-[#4A5873]">
                  ล้างประวัติที่เข้ารหัส กุญแจ AES-GCM ใน IndexedDB ค่าความยินยอม และตัวนับสถิติทั้งหมดอย่างถาวร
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
