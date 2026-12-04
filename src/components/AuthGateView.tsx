import React from 'react';
import {
  AlertCircle,
  ClipboardPenLine,
  Clock,
  ExternalLink,
  Loader2,
  LogOut,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';
import type { GoogleUserSummary } from '../lib/googleAuth';
import type { AccessRequestRecord } from '../lib/accessControl';

export type AuthGateState = 'checking' | 'unauthenticated' | 'pending' | 'rejected' | 'error';

interface AuthGateViewProps {
  gateState: AuthGateState;
  googleUser: GoogleUserSummary | null;
  accessRecord: AccessRequestRecord | null;
  authLoading: boolean;
  authError: string | null;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onRetryAccessCheck?: () => void;
  onEnterGuestMode: () => void;
  onOpenEmergency: () => void;
}

export const AuthGateView: React.FC<AuthGateViewProps> = ({
  gateState,
  googleUser,
  accessRecord,
  authLoading,
  authError,
  onGoogleSignIn,
  onGoogleSignOut,
  onRetryAccessCheck,
  onEnterGuestMode,
  onOpenEmergency,
}) => {
  return (
    <div className="min-h-screen bg-[#F4F7FB] flex flex-col">
      <div className="mx-auto flex w-full max-w-5xl justify-end px-4 pt-4 sm:px-6">
        <button
          type="button"
          onClick={onOpenEmergency}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#B91C1C] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#991B1B]"
        >
          <PhoneCall className="h-3.5 w-3.5" />
          สายด่วน 1323
        </button>
      </div>

      <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        {gateState === 'checking' && (
          <div className="w-full max-w-md rounded-3xl border border-[#DCE4F2] bg-white p-8 text-center shadow-sm">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#3B5BDB]" />
            <h1 className="font-play mt-4 text-lg font-bold text-[#162033]">
              กำลังตรวจสอบสิทธิ์การเข้าใช้งาน
            </h1>
            <p className="mt-1 text-xs text-[#4A5873]">กรุณารอสักครู่...</p>
          </div>
        )}

        {gateState === 'error' && (
          <div className="w-full max-w-md rounded-3xl border border-[#DCE4F2] bg-white p-7 sm:p-8 shadow-sm">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-[#B91C1C]" />
              <div>
                <h1 className="font-play text-lg font-bold text-[#162033]">
                  เกิดข้อขัดข้องในการตรวจสอบสิทธิ์
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-[#4A5873]">
                  {authError || 'ไม่สามารถเชื่อมต่อระบบตรวจสอบสิทธิ์ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง'}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              {onRetryAccessCheck && (
                <button
                  type="button"
                  onClick={onRetryAccessCheck}
                  disabled={authLoading}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#3B5BDB] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2F4AC2] disabled:opacity-60"
                >
                  ลองตรวจสอบสิทธิ์อีกครั้ง
                </button>
              )}
              {googleUser ? (
                <button
                  type="button"
                  onClick={onGoogleSignOut}
                  disabled={authLoading}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-4 py-2 text-sm font-medium text-[#162033] transition-colors hover:bg-[#EEF2FF] disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" />
                  <span>ออกจากระบบ / เปลี่ยนบัญชี Google</span>
                </button>
              ) : (
                <GoogleSignInButton
                  onClick={onGoogleSignIn}
                  disabled={authLoading}
                  label={authLoading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบด้วย Google'}
                />
              )}

              <button
                type="button"
                onClick={onEnterGuestMode}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#BCE3D8] bg-[#F0FDF9] px-4 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#ECFDF5]"
              >
                <ClipboardPenLine className="h-4 w-4" />
                <span>เข้าใช้งานแบบ Guest Mode (บันทึกด้วยตนเองเท่านั้น)</span>
              </button>
            </div>
          </div>
        )}

        {gateState === 'unauthenticated' && (
          <div className="w-full max-w-md rounded-3xl border border-[#DCE4F2] bg-white p-7 sm:p-8 shadow-sm">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#3B5BDB]">
                <Sparkles className="h-6 w-6" />
              </div>
              <div>
                <h1 className="font-play text-2xl font-bold tracking-tight text-[#162033]">
                  KitArRai <span className="font-normal text-[#3B5BDB]">(คิดอะไร)</span>
                </h1>
                <p className="text-xs text-[#4A5873]">
                  พื้นที่สะท้อนความคิดและ Thought Record Diary
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-[#E2E8F5] bg-[#F8FAFD] p-4 text-xs leading-relaxed text-[#334155]">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
                <p>
                  เข้าสู่ระบบด้วยบัญชี Google เพื่อตรวจสอบสิทธิ์จากผู้ดูแลระบบ (Superadmin) สำหรับใช้งานระบบ AI ช่วยสะท้อนความคิด หรือเลือก Guest Mode เพื่อบันทึก Thought Record ด้วยตนเองบนเครื่อง
                </p>
              </div>
            </div>

            {authError && (
              <div
                role="alert"
                className="mt-4 space-y-2 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs font-medium leading-relaxed text-[#B91C1C]"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="break-words">{authError}</span>
                </div>
                {typeof window !== 'undefined' && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#991B1B] hover:bg-[#FFF5F5]"
                  >
                    <ExternalLink className="h-3 w-3" />
                    เปิดหน้านี้ในแท็บใหม่เพื่อล็อกอิน
                  </a>
                )}
              </div>
            )}

            <div className="mt-6 flex flex-col items-stretch gap-3">
              <GoogleSignInButton
                onClick={onGoogleSignIn}
                disabled={authLoading}
                label={authLoading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบด้วย Google'}
              />

              <div className="relative my-1 flex items-center">
                <div className="flex-grow border-t border-[#E2E8F5]" />
                <span className="mx-3 shrink-0 text-[11px] text-[#64748B]">หรือ</span>
                <div className="flex-grow border-t border-[#E2E8F5]" />
              </div>

              <button
                type="button"
                onClick={onEnterGuestMode}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#BCE3D8] bg-[#F0FDF9] px-4 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#D1FAE5]/60"
              >
                <ClipboardPenLine className="h-4 w-4 shrink-0" />
                <span>เข้าใช้งานแบบ Guest Mode (บันทึก Thought Record เท่านั้น)</span>
              </button>
              <p className="text-center text-[11px] leading-relaxed text-[#64748B]">
                โหมด Guest ใช้บันทึกและส่งออก Thought Record ด้วยตนเองบนเครื่องเท่านั้น ไม่สามารถใช้งานระบบที่เชื่อม AI ได้
              </p>
            </div>

            <p className="mt-5 text-center text-[11px] text-[#64748B]">
              ระบบคัดกรองสิทธิ์โดย Superadmin · © KitArRai-You
            </p>
          </div>
        )}

        {(gateState === 'pending' || gateState === 'rejected') && googleUser && (
          <div className="w-full max-w-md rounded-3xl border border-[#DCE4F2] bg-white p-7 sm:p-8 shadow-sm">
            <div className="flex items-center gap-3">
              {googleUser.photoURL ? (
                <img
                  src={googleUser.photoURL}
                  alt={googleUser.displayName}
                  className="h-11 w-11 rounded-full object-cover border border-[#DCE4F2]"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#3B5BDB] text-sm font-bold text-white">
                  {googleUser.displayName.charAt(0).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#162033]">
                  {googleUser.displayName}
                </p>
                <p className="truncate text-xs text-[#4A5873]">{googleUser.email}</p>
              </div>
            </div>

            {gateState === 'pending' ? (
              <div className="mt-6 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-5">
                <div className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" />
                  <div className="space-y-1.5">
                    <h2 className="font-play text-base font-bold text-[#92400E]">
                      รอ Superadmin ยืนยันสิทธิ์เข้าใช้งาน
                    </h2>
                    <p className="text-xs leading-relaxed text-[#78350F]">
                      ระบบส่งอีเมลของคุณเข้าสู่คิวตรวจสอบเรียบร้อยแล้ว เมื่อผู้ดูแลระบบกดยืนยันอนุมัติ หน้าจอจะเปิดให้ใช้งานได้ทันทีโดยอัตโนมัติ
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div
                role="alert"
                className="mt-6 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-5"
              >
                <div className="flex items-start gap-3">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]" />
                  <div className="space-y-1.5">
                    <h2 className="font-play text-base font-bold text-[#991B1B]">
                      ขออภัย บัญชีอีเมลนี้ไม่ได้รับอนุญาตให้เข้าใช้งานระบบ
                    </h2>
                    {accessRecord?.note ? (
                      <p className="text-xs leading-relaxed text-[#7F1D1D]">
                        หมายเหตุจากผู้ดูแล: {accessRecord.note}
                      </p>
                    ) : (
                      <p className="text-xs leading-relaxed text-[#7F1D1D]">
                        หากต้องการขอสิทธิ์เข้าใช้งาน กรุณาติดต่อผู้ดูแลระบบ (Superadmin)
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onEnterGuestMode}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#BCE3D8] bg-[#F0FDF9] px-4 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#D1FAE5]/60"
              >
                <ClipboardPenLine className="h-4 w-4" />
                <span>เข้าใช้งานแบบ Guest Mode ระหว่างรอ (บันทึกด้วยตนเอง)</span>
              </button>
              <button
                type="button"
                onClick={onGoogleSignOut}
                disabled={authLoading}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-4 py-2 text-sm font-medium text-[#162033] transition-colors hover:bg-[#EEF2FF] disabled:opacity-60"
              >
                <LogOut className="h-4 w-4" />
                <span>ออกจากระบบ / เปลี่ยนบัญชี Google</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
