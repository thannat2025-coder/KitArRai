import React, { useState } from 'react';
import { Trash2, Lock, Server, Cpu, ShieldCheck, CheckCircle2, Mail, LogOut } from 'lucide-react';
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
  const [activeDocTab, setActiveDocTab] = useState<'privacy' | 'architecture'>('privacy');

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
            สิ่งที่ KitArRai (คิดอะไร) เก็บไว้ & ความปลอดภัย
          </h2>
          <p className="text-sm text-[#4A5873]">
            ตรวจสอบได้ทุกขั้นตอนว่าข้อมูลใดอยู่บนเครื่องของคุณ และการปิดบังตัวตนอัตโนมัติทำงานอย่างไร
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[#DCE4F2] bg-white p-1 self-start">
          <button
            type="button"
            onClick={() => setActiveDocTab('privacy')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeDocTab === 'privacy'
                ? 'bg-[#3B5BDB] text-white'
                : 'text-[#4A5873] hover:text-[#162033]'
            }`}
          >
            สิ่งที่แอปเก็บไว้ (What We Store)
          </button>
          <button
            type="button"
            onClick={() => setActiveDocTab('architecture')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeDocTab === 'architecture'
                ? 'bg-[#3B5BDB] text-white'
                : 'text-[#4A5873] hover:text-[#162033]'
            }`}
          >
            สถาปัตยกรรม & 4-Point Safety
          </button>
        </div>
      </div>

      {activeDocTab === 'privacy' ? (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-[#DCE4F2] bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2.5 text-[#162033]">
                <Lock className="h-5 w-5 text-[#3B5BDB]" />
                <h3 className="font-play text-base font-bold">1. สิ่งที่เก็บไว้เฉพาะในเครื่องของคุณ</h3>
              </div>
              <ul className="mt-4 space-y-2.5 text-sm text-[#334155]">
                <li>
                  <strong>บันทึกสะท้อนความคิด:</strong> เข้ารหัสด้วย AES-GCM 256-bit (กุญแจเก็บใน IndexedDB เครื่องนี้เท่านั้น)
                  <div className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                    ขนาดข้อมูลที่เข้ารหัสปัจจุบัน: {inspection.encryptedByteSize.toLocaleString()} bytes
                  </div>
                </li>
                <li>
                  <strong>ตารางจับคู่ชื่อจริง (Mapping Table):</strong> อยู่ใน RAM ชั่วคราวระหว่างเปิดหน้าจอ ปิดแท็บเมื่อไรหายทันที
                </li>
                <li>
                  <strong>ไฟล์เสียงพูด:</strong> ไม่จัดเก็บถาวร ลบจากหน่วยความจำทันทีหลังถอดความเสร็จ
                </li>
                <li>
                  <strong>สถิติความปลอดภัยบนเครื่อง:</strong> นับเฉพาะตัวเลข (รวม {stats.totalSessions} เซสชัน, ปรับแก้ {stats.editCount} ครั้ง) ไม่เก็บเนื้อหาข้อความ
                </li>
              </ul>
            </div>

            <div className="rounded-3xl border border-[#DCE4F2] bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2.5 text-[#162033]">
                <Server className="h-5 w-5 text-[#0F766E]" />
                <h3 className="font-play text-base font-bold">2. สิ่งที่ส่งไปประมวลผลแบบชั่วคราว & โควตา</h3>
              </div>
              <ul className="mt-4 space-y-2.5 text-sm text-[#334155]">
                <li>
                  <strong>การปิดบังตัวตนอัตโนมัติ:</strong> ซ่อนชื่อบุคคล เบอร์โทร เลขบัตร อีเมล Line ID และสถานที่บนเครื่องทันทีก่อนส่งออก
                </li>
                <li>
                  <strong>นโยบายข้อมูล Cloud:</strong> Zero Data Retention (ไม่นำข้อมูลไปฝึกโมเดล) · {quota?.regionNotice ?? 'asia-southeast1'}
                </li>
                <li className="tabular-nums">
                  <strong>โควตา Cloud LLM วันนี้:</strong> {quota?.cloudLlmUsedToday ?? 0} / {quota?.cloudLlmDailyLimit ?? 20} ครั้ง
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
                <span className="text-[#334155]">อนุญาตให้ส่งข้อความที่ปิดบังตัวตนอัตโนมัติไปสรุปโครงสร้าง CBT บน Cloud</span>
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
                  สิทธิ์การส่งอีเมล (OAuth Access Token) ถูกเก็บเฉพาะในหน่วยความจำชั่วคราว (RAM) เท่านั้น ไม่บันทึกลง localStorage และจะส่งอีเมลเฉพาะเมื่อคุณกดยืนยันในหน้า Diary เท่านั้น ส่วนระบบ AI (Gemini) ทำงานอย่างปลอดภัยผ่านเซิร์ฟเวอร์โดยไม่ต้องกรอก API Key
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
      ) : (
        <div className="space-y-5">
          <div className="rounded-3xl border border-[#DCE4F2] bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2.5">
              <Cpu className="h-5 w-5 text-[#3B5BDB]" />
              <h3 className="font-play text-base font-bold text-[#162033]">
                สถาปัตยกรรมแยกชั้น On-Device Layer vs Zero-Retention Cloud Layer
              </h3>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-[#DCE4F2] bg-[#EEF4FF]/60 p-4">
                <div className="text-xs font-semibold text-[#2B4ACB]">ON-DEVICE LAYER (Client / Browser / Mobile Edge)</div>
                <ol className="mt-2.5 space-y-2 text-xs text-[#334155] list-decimal list-inside">
                  <li><strong>Step 0:</strong> ยืนยันอายุ 18+ และความยินยอมรวมในหน้าแรก + ตัวเลือก Low-Stimulation Mode</li>
                  <li><strong>Step 1:</strong> Web Speech API (th-TH) + Confidence Scoring + Zero Audio Retention</li>
                  <li><strong>Step 2 (Checkpoint 1):</strong> Hybrid 2-Layer Safety Gate + Thai Metaphor Disambiguation + Fail-Safe Timeout + Circuit Breaker</li>
                  <li><strong>Step 3:</strong> Auto Thai NER + Regex Pseudonymization ([PERSON_1], [ORG_1]) อัตโนมัติทันทีใน RAM (ไม่ต้องหยุดถาม verify)</li>
                  <li><strong>Step 5 (Visual 1):</strong> Zero-Cost SVG CBT 5-Part Cycle + Local Re-hydration + AES-GCM Encrypted Storage</li>
                </ol>
              </div>
              <div className="rounded-2xl border border-[#DCE4F2] bg-white p-4">
                <div className="text-xs font-semibold text-[#162033]">CLOUD LAYER (PDPA Region · Zero Data Retention)</div>
                <ol className="mt-2.5 space-y-2 text-xs text-[#334155] list-decimal list-inside">
                  <li><strong>API Gateway (Express):</strong> Daily Quota Guard, Kill-Switch, Exponential Backoff Retry & Fallback</li>
                  <li><strong>Step 1 Fallback:</strong> Ephemeral Audio → <span className="font-mono">gemini-3.5-transcribe</span> → Immediate Wipe</li>
                  <li><strong>Step 4 CBT Extractor:</strong> Anonymized Text Only → <span className="font-mono">gemini-4-hydrogen</span> (Reflective Mirror + JSON Schema)</li>
                  <li><strong>Step 6 Checkpoints 2–4:</strong> Output Policy Guardrail + Isolated Visual Keyword Filter + Curated Safe Place Assets</li>
                </ol>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-[#DCE4F2] bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[#0F766E]" />
              <h3 className="font-play text-base font-bold text-[#162033]">
                จุดตรวจสอบความปลอดภัย 4 จุด (4-Point Safety Gate)
              </h3>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-2xl border border-[#E8EDF7] p-3.5">
                <div className="font-semibold text-[#162033]">จุดที่ 1–2: ข้อความขาเข้า & ผลลัพธ์จาก LLM</div>
                <p className="mt-1 text-[#4A5873]">
                  รันแบบขนานทันทีหลังถอดความเสียง และตรวจซ้ำผลลัพธ์ JSON จาก LLM เพื่อป้องกันการวินิจฉัยโรค การแนะนำยา หรือข้อความเสี่ยง
                </p>
              </div>
              <div className="rounded-2xl border border-[#E8EDF7] p-3.5">
                <div className="font-semibold text-[#162033]">จุดที่ 3–4: Isolated Visual Prompt & ภาพพื้นที่ปลอดภัย</div>
                <p className="mt-1 text-[#4A5873]">
                  ห้ามส่งเรื่องเล่าเข้าโมเดลภาพ ส่งได้เฉพาะ 4 หมวดความต้องการที่ผ่านการกรอง และปิดอัตโนมัติเมื่อความเสี่ยง ≥ ระดับ 2
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
