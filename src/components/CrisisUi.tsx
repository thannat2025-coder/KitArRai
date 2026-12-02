import React from 'react';
import { PhoneCall, ShieldAlert, HeartHandshake, X } from 'lucide-react';
import type { SafetyGateResult } from '../types/cbt';

interface CrisisUiProps {
  safetyResult?: SafetyGateResult | null;
  isModal?: boolean;
  onClose?: () => void;
  onResetSession?: () => void;
  onHotlineTap?: (number: string) => void;
}

export const CrisisUi: React.FC<CrisisUiProps> = ({
  safetyResult,
  isModal = false,
  onClose,
  onResetSession,
  onHotlineTap,
}) => {
  const otherHarm = Boolean(safetyResult?.otherHarmDetected);

  const content = (
    <div className="mx-auto max-w-2xl rounded-3xl border border-[#FECACA] bg-white p-6 sm:p-8 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#B91C1C]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-play text-xl font-bold text-[#162033]">
              ขออยู่เป็นเพื่อนคุณตรงนี้ก่อนนะ ความปลอดภัยของคุณสำคัญที่สุด
            </h2>
            <p className="mt-1 text-xs text-[#4A5873]">
              หยุดระบบวิเคราะห์อัตโนมัติชั่วคราว · ไม่มีข้อมูลถูกส่งออกไปภายนอก
            </p>
          </div>
        </div>
        {isModal && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างขอความช่วยเหลือ"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#4A5873] hover:bg-[#F4F7FB]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <p className="mt-5 text-[15px] leading-relaxed text-[#1E293B]">
        {otherHarm
          ? 'ช่วงเวลาที่อารมณ์ตึงเครียดหรือรู้สึกอยากทำร้ายตนเองหรือผู้อื่น คุณไม่จำเป็นต้องรับมือเพียงลำพัง ขอแนะนำให้ถอยห่างจากสถานการณ์ตึงเครียดและติดต่อผู้ช่วยเหลือทันที'
          : 'หากตอนนี้คุณกำลังรู้สึกหนักหนาจนไม่อยากอยู่ต่อ หรือกังวลว่าจะทำร้ายตัวเอง คุณไม่จำเป็นต้องแบกสิ่งนี้ไว้คนเดียว มีผู้เชี่ยวชาญที่พร้อมรับฟังโดยไม่ตัดสินตลอด 24 ชั่วโมง'}
      </p>

      <div className="mt-5 rounded-2xl border border-[#DCE4F2] bg-[#F8FAFD] p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-[#162033]">สิ่งที่ช่วยประคับประคองความปลอดภัยได้ทันที</h3>
        <ul className="mt-2.5 space-y-2 text-sm text-[#334155] list-disc list-inside">
          <li>ขยับตัวไปอยู่ในพื้นที่ที่มีคนอื่นอยู่ใกล้ๆ หรือติดต่อคนที่คุณไว้ใจให้มาอยู่เป็นเพื่อน</li>
          <li>วางหรือเก็บสิ่งของที่อาจนำมาใช้ทำร้ายตัวเองหรือผู้อื่นให้อยู่ห่างจากมือ</li>
          <li>ค่อยๆ หายใจเข้าลึกๆ และโทรขอคำปรึกษาจากสายด่วนด้านล่างทันที</li>
        </ul>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <a
          href="tel:1323"
          onClick={() => onHotlineTap?.('1323')}
          className="flex min-h-[52px] items-center justify-between rounded-2xl bg-[#B91C1C] px-5 py-3 text-white transition-colors hover:bg-[#991B1B]"
        >
          <div>
            <div className="text-sm font-semibold">สายด่วนสุขภาพจิต 1323</div>
            <div className="text-xs text-white/85">กรมสุขภาพจิต · ฟรี 24 ชั่วโมง</div>
          </div>
          <PhoneCall className="h-5 w-5 shrink-0" />
        </a>

        <a
          href="tel:1669"
          onClick={() => onHotlineTap?.('1669')}
          className="flex min-h-[52px] items-center justify-between rounded-2xl border border-[#B91C1C] bg-[#FEF2F2] px-5 py-3 text-[#991B1B] transition-colors hover:bg-[#FEE2E2]"
        >
          <div>
            <div className="text-sm font-semibold">การแพทย์ฉุกเฉิน 1669</div>
            <div className="text-xs text-[#991B1B]/80">กรณีเร่งด่วนทางการแพทย์ 24 ชม.</div>
          </div>
          <PhoneCall className="h-5 w-5 shrink-0" />
        </a>

        <a
          href="tel:191"
          onClick={() => onHotlineTap?.('191')}
          className={`flex min-h-[52px] items-center justify-between rounded-2xl border px-5 py-3 transition-colors sm:col-span-2 ${
            otherHarm
              ? 'border-[#B91C1C] bg-[#991B1B] text-white hover:bg-[#7F1D1D]'
              : 'border-[#DCE4F2] bg-white text-[#162033] hover:bg-[#F4F7FB]'
          }`}
        >
          <div>
            <div className="text-sm font-semibold">แจ้งเหตุด่วนเหตุร้าย 191</div>
            <div className={`text-xs ${otherHarm ? 'text-white/85' : 'text-[#4A5873]'}`}>
              กรณีมีความเสี่ยงความรุนแรงหรืออันตรายต่อผู้อื่นในขณะนี้
            </div>
          </div>
          <PhoneCall className="h-5 w-5 shrink-0" />
        </a>
      </div>

      <div className="mt-6 border-t border-[#E8EDF7] pt-4 text-xs leading-relaxed text-[#4A5873]">
        <p>
          <strong>ข้อจำกัดสำคัญ:</strong> แอป KitArRai (คิดอะไร) ทำงานบนอุปกรณ์ของคุณเป็นหลัก ไม่ได้เฝ้าระวังแบบเรียลไทม์
          และไม่สามารถแจ้งเหตุฉุกเฉินหรือส่งเจ้าหน้าที่แทนคุณได้ กรุณาโทรติดต่อหมายเลขข้างต้นหรือผู้ใกล้ชิดโดยตรง
        </p>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
        {onResetSession && (
          <button
            type="button"
            onClick={onResetSession}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DCE4F2] bg-white px-4 py-2 text-sm font-medium text-[#162033] hover:bg-[#F4F7FB]"
          >
            <HeartHandshake className="h-4 w-4 text-[#3B5BDB]" />
            ฉันอยู่กับคนที่ปลอดภัยแล้ว · ล้างข้อความและเริ่มใหม่
          </button>
        )}
        {isModal && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center rounded-xl bg-[#3B5BDB] px-5 py-2 text-sm font-medium text-white hover:bg-[#2F4AC2]"
          >
            กลับหน้าหลัก
          </button>
        )}
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div
        className="fixed inset-0 z-50 overflow-y-auto bg-black/45 p-4 backdrop-blur-xs flex items-center justify-center"
        role="dialog"
        aria-modal="true"
        aria-label="ช่องทางช่วยเหลือเร่งด่วน"
      >
        <div className="w-full max-w-2xl my-8">{content}</div>
      </div>
    );
  }

  return <section className="py-6">{content}</section>;
};
