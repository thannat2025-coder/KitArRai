import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DCE4F2] bg-white px-4 py-2 text-sm font-medium text-[#162033] transition-colors hover:bg-[#EEF4FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B5BDB] whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4 text-[#3B5BDB]" />
        ติดตั้งแอป KitArRai (PWA)
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DCE4F2] bg-white px-4 py-2 text-sm font-medium text-[#162033] transition-colors hover:bg-[#EEF4FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B5BDB] whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4 text-[#3B5BDB]" />
          เพิ่ม KitArRai ลงหน้าจอโฮม
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-2xl border border-[#DCE4F2] bg-white p-6 shadow-xl">
              <div className="flex items-start justify-between gap-4">
                <h3 id="ios-install-title" className="font-play text-lg font-bold text-[#162033]">
                  ติดตั้ง KitArRai บน iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="ปิดหน้าต่างแนะนำการติดตั้ง"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#4A5873] hover:bg-[#EEF4FF]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-2 text-sm text-[#334155] list-decimal list-inside">
                <li>แตะปุ่ม <strong>แชร์ (Share)</strong> ที่แถบเครื่องมือของ Safari</li>
                <li>เลื่อนลงและเลือก <strong>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong></li>
                <li>แตะ <strong>เพิ่ม</strong> เพื่อเปิดใช้งาน KitArRai ได้จากหน้าจอหลัก</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full min-h-[44px] rounded-xl bg-[#3B5BDB] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#2F4AC2]"
              >
                เข้าใจแล้ว
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 z-40 flex items-center gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2 text-xs font-medium text-[#92400E] shadow-md md:bottom-6"
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>โหมดออฟไลน์ · ข้อมูลที่บันทึกไว้บนเครื่องยังเปิดดูและเขียนบันทึกได้ตามปกติ</span>
    </div>
  );
};
