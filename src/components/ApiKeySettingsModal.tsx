import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteUserGeminiApiKey,
  getUserGeminiApiKey,
  saveUserGeminiApiKey,
} from '../lib/byokGemini';

interface ApiKeySettingsModalProps {
  isOpen: boolean;
  currentKey: string;
  errorMessage: string | null;
  onClose: () => void;
  onKeyChanged: (nextKey: string) => void;
}

export const ApiKeySettingsModal: React.FC<ApiKeySettingsModalProps> = ({
  isOpen,
  currentKey,
  errorMessage,
  onClose,
  onKeyChanged,
}) => {
  const [draftKey, setDraftKey] = useState(currentKey);
  const [showKey, setShowKey] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraftKey(getUserGeminiApiKey() || currentKey);
      setShowKey(false);
      setValidationError(null);
    }
  }, [isOpen, currentKey]);

  if (!isOpen) return null;

  const hasSavedKey = Boolean(currentKey.trim());

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftKey.trim();
    if (!cleaned) {
      setValidationError('กรุณากรอก Gemini API Key ก่อนกดบันทึก');
      return;
    }
    const saved = saveUserGeminiApiKey(cleaned);
    onKeyChanged(saved);
    onClose();
  };

  const handleDeleteKey = () => {
    deleteUserGeminiApiKey();
    setDraftKey('');
    setValidationError(null);
    onKeyChanged('');
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="byok-modal-title"
    >
      <div className="w-full max-w-lg rounded-3xl border border-[#DCE4F2] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EEF4FF] text-[#3B5BDB]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 id="byok-modal-title" className="font-play text-lg font-bold text-[#162033]">
                ตั้งค่า Gemini API Key (BYOK)
              </h2>
              <p className="text-xs text-[#4A5873]">
                ใช้ API Key ของคุณเองในการวิเคราะห์และเรียบเรียงความคิด
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
            aria-label="ปิดหน้าต่างตั้งค่า API Key"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMessage && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs leading-relaxed text-[#B91C1C]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="user-gemini-api-key-input"
                className="block text-xs font-semibold text-[#162033]"
              >
                Gemini API Key ของคุณ
              </label>
              {hasSavedKey && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#0F766E]">
                  <CheckCircle2 className="h-3 w-3" />
                  บันทึกคีย์ไว้แล้ว
                </span>
              )}
            </div>

            <div className="relative mt-1.5">
              <input
                id="user-gemini-api-key-input"
                type={showKey ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                value={draftKey}
                onChange={(e) => {
                  setDraftKey(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="AIza..."
                className="w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] py-2.5 pl-3.5 pr-11 font-mono text-sm text-[#162033] focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#64748B] hover:bg-[#E8EDF7] hover:text-[#162033]"
                aria-label={showKey ? 'ซ่อน API Key' : 'แสดง API Key'}
                title={showKey ? 'ซ่อน API Key' : 'แสดง API Key'}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {validationError && (
              <p className="mt-1.5 text-xs font-medium text-[#B91C1C]">{validationError}</p>
            )}
          </div>

          <div className="rounded-2xl border border-[#E2E8F5] bg-[#F8FAFD] p-3.5 text-xs leading-relaxed text-[#334155] space-y-2">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
              <p>
                คีย์จะถูกเก็บไว้ในเครื่องของผู้ใช้เท่านั้น (<code>localStorage</code>) ไม่มีการส่งไปเก็บที่เซิร์ฟเวอร์ของแอป และแนะนำให้ใช้คีย์ส่วนตัวบนอุปกรณ์ส่วนตัวของคุณเอง
              </p>
            </div>

            <div className="border-t border-[#E2E8F5] pt-2">
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-[#3B5BDB] hover:underline"
              >
                สร้าง Gemini API Key ฟรีที่ Google AI Studio
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2.5 border-t border-[#E8EDF7] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              {hasSavedKey && (
                <button
                  type="button"
                  onClick={handleDeleteKey}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  ลบ API Key
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-xl border border-[#DCE4F2] bg-white px-4 py-2 text-xs font-medium text-[#4A5873] hover:bg-[#F8FAFD]"
              >
                {hasSavedKey ? 'ยกเลิก' : 'ข้ามไปก่อน'}
              </button>
            </div>

            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#3B5BDB] px-5 py-2 text-xs font-semibold text-white hover:bg-[#2F4AC2]"
            >
              บันทึก
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
