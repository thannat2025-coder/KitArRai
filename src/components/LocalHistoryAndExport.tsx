import React, { useMemo, useState } from 'react';
import {
  FileText,
  Printer,
  Trash2,
  Lock,
  Calendar,
  BookOpen,
  Mail,
  X,
  CheckCircle2,
  AlertCircle,
  Send,
} from 'lucide-react';
import type { StoredReflectionEntry } from '../types/cbt';
import {
  sendGmailDiaryReport,
  type GoogleUserSummary,
} from '../lib/googleAuth';
import { GoogleSignInButton } from './GoogleSignInButton';

export type DiaryPeriod = 'daily' | 'weekly' | 'monthly';

interface LocalHistoryAndExportProps {
  entries: StoredReflectionEntry[];
  onDeleteEntry: (id: string) => void;
  onStartNew: () => void;
  googleUser: GoogleUserSummary | null;
  hasGmailToken: boolean;
  authLoading: boolean;
  authError: string | null;
  onRequestGoogleSignIn: () => Promise<void>;
  onTokenExpired: () => void;
}

const PERIOD_LABELS: Record<DiaryPeriod, string> = {
  daily: 'รายวัน (วันนี้ / ล่าสุด)',
  weekly: 'รายสัปดาห์ (7 วันล่าสุด)',
  monthly: 'รายเดือน (30 วันล่าสุด)',
};

function formatEmotionLabel(em: {
  label: string;
  intensity_10?: number | null;
  suggested_intensity: number;
}): string {
  if (typeof em.intensity_10 === 'number') {
    return `${em.label} (${em.intensity_10}/10)`;
  }
  if (em.suggested_intensity > 0) {
    return `${em.label} (${em.suggested_intensity}%)`;
  }
  return `${em.label} (ยังไม่ให้คะแนน)`;
}

export function buildPlainTextSummary(entry: StoredReflectionEntry): string {
  const dateStr = new Date(entry.createdAt).toLocaleString('th-TH', {
    dateStyle: 'long',
    timeStyle: 'short',
  });
  const emotions =
    entry.cbt.emotions.length > 0
      ? entry.cbt.emotions.map((e) => `- ${formatEmotionLabel(e)}`).join('\n')
      : '- ยังไม่ระบุ';

  const beliefText =
    entry.cbt.thought_belief_percent !== null &&
    entry.cbt.thought_belief_percent !== undefined
      ? ` (ระดับความเชื่อในความคิดนี้: ${entry.cbt.thought_belief_percent}%)`
      : '';

  const sourceLine =
    entry.entrySource === 'direct_thought_record'
      ? 'ประเภทบันทึก: บันทึก Thought Record โดยตรง (ท้ายแบบฟอร์มผู้บำบัด)'
      : 'ประเภทบันทึก: เรียบเรียงความคิดจากการสะท้อนใจ';

  const therapistNote = entry.noteForTherapist || entry.cbt.gentle_next_step || 'ยังไม่ระบุ';

  return [
    '=== บันทึกสะท้อนความคิด KitArRai (คิดอะไร) ===',
    'ลิขสิทธิ์จาก KitArRai-You (© KitArRai-You)',
    `วันที่บันทึก: ${dateStr}`,
    sourceLine,
    'หมายเหตุ: สรุปนี้จัดทำโดยผู้ใช้เพื่อช่วยเรียบเรียงความคิด ไม่ใช่เวชระเบียนหรือการวินิจฉัยโรค',
    '',
    '1. สถานการณ์:',
    entry.cbt.situation || 'ยังไม่ระบุ',
    '',
    `2. ความคิดที่ผุดขึ้น${beliefText}:`,
    entry.cbt.automatic_thoughts || 'ยังไม่ระบุ',
    '',
    '2.1 อคติทางความคิด (Cognitive Biases):',
    entry.cbt.cognitive_biases && entry.cbt.cognitive_biases.length > 0
      ? entry.cbt.cognitive_biases.map((b) => `- ${b.name_th}`).join('\n')
      : '- ยังไม่ระบุ',
    '',
    '3. ความรู้สึกและระดับความเข้มข้น:',
    emotions,
    '',
    '4. อาการทางกาย:',
    entry.cbt.physical_sensations || 'ยังไม่ระบุ',
    '',
    '5. พฤติกรรมหรือแรงกระตุ้น:',
    entry.cbt.behaviors_or_urges || 'ยังไม่ระบุ',
    '',
    '6. ข้อความสะท้อนความเข้าใจ:',
    entry.cbt.empathic_reflection || 'ยังไม่ระบุ',
    '',
    '7. มุมมองสมดุล / บันทึกถึงผู้บำบัด / ก้าวเล็กๆ:',
    therapistNote,
    '',
    '---',
    '© KitArRai-You · สงวนลิขสิทธิ์จาก KitArRai-You',
  ].join('\n');
}

export function downloadPlainText(entry: StoredReflectionEntry): void {
  const content = buildPlainTextSummary(entry);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kitarrai-reflection-${entry.createdAt.slice(0, 10)}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface PeriodSummaryStats {
  filtered: StoredReflectionEntry[];
  topEmotions: { label: string; avgScore10: number | null; count: number }[];
  stressors: string[];
  thoughts: string[];
  bodySignals: string[];
}

function summarizeDiaryPeriod(
  entries: StoredReflectionEntry[],
  period: DiaryPeriod,
  selectedDate: string
): PeriodSummaryStats {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const targetDay = selectedDate || todayStr;

  const filtered = entries
    .filter((entry) => {
      const entryDate = new Date(entry.createdAt);
      const entryDayStr = entry.createdAt.slice(0, 10);
      if (period === 'daily') {
        return entryDayStr === targetDay;
      }
      const diffDays = (now.getTime() - entryDate.getTime()) / (1000 * 60 * 60 * 24);
      if (period === 'weekly') {
        return diffDays <= 7 && diffDays >= -1;
      }
      return diffDays <= 30 && diffDays >= -1;
    })
    .sort((a, b) => {
      // Place direct Thought Record entries at the very end (ท้ายสุด) of the therapist form
      const aDirect = a.entrySource === 'direct_thought_record' ? 1 : 0;
      const bDirect = b.entrySource === 'direct_thought_record' ? 1 : 0;
      if (aDirect !== bDirect) return aDirect - bDirect;
      // Within each section, sort chronologically ascending (oldest -> newest) so new records append to the bottom
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

  const emotionMap = new Map<string, { sum10: number; scoredCount: number; count: number }>();
  const stressors: string[] = [];
  const thoughts: string[] = [];
  const bodySignals: string[] = [];

  for (const item of filtered) {
    if (item.cbt.situation) stressors.push(item.cbt.situation);
    if (item.cbt.automatic_thoughts) thoughts.push(item.cbt.automatic_thoughts);
    if (item.cbt.physical_sensations) bodySignals.push(item.cbt.physical_sensations);

    for (const em of item.cbt.emotions) {
      const label = em.label.trim();
      if (!label) continue;
      const prev = emotionMap.get(label) ?? { sum10: 0, scoredCount: 0, count: 0 };
      const score10 =
        typeof em.intensity_10 === 'number'
          ? em.intensity_10
          : em.suggested_intensity > 0
            ? Math.round(em.suggested_intensity / 10)
            : null;
      emotionMap.set(label, {
        sum10: prev.sum10 + (score10 ?? 0),
        scoredCount: prev.scoredCount + (score10 !== null ? 1 : 0),
        count: prev.count + 1,
      });
    }
  }

  const topEmotions = Array.from(emotionMap.entries())
    .map(([label, v]) => ({
      label,
      avgScore10: v.scoredCount > 0 ? Math.round((v.sum10 / v.scoredCount) * 10) / 10 : null,
      count: v.count,
    }))
    .sort((a, b) => b.count - a.count || (b.avgScore10 ?? 0) - (a.avgScore10 ?? 0));

  return {
    filtered,
    topEmotions,
    stressors,
    thoughts,
    bodySignals,
  };
}

export function buildDiaryReportText(
  period: DiaryPeriod,
  selectedDate: string,
  summary: PeriodSummaryStats
): string {
  const generatedAt = new Date().toLocaleString('th-TH', {
    dateStyle: 'long',
    timeStyle: 'short',
  });
  const periodTitle =
    period === 'daily'
      ? `สรุป Thought Record Diary รายวัน (${selectedDate})`
      : period === 'weekly'
        ? 'สรุป Thought Record Diary รายสัปดาห์ (7 วันล่าสุด)'
        : 'สรุป Thought Record Diary รายเดือน (30 วันล่าสุด)';

  const emotionLines =
    summary.topEmotions.length > 0
      ? summary.topEmotions
          .map((e) =>
            e.avgScore10 !== null
              ? `- ${e.label}: เฉลี่ย ${e.avgScore10}/10 (พบ ${e.count} ครั้ง)`
              : `- ${e.label}: ยังไม่ให้คะแนน (พบ ${e.count} ครั้ง)`
          )
          .join('\n')
      : '- ยังไม่มีข้อมูลอารมณ์ในช่วงเวลานี้';

  const rowLines = summary.filtered
    .map((entry, idx) => {
      const dt = new Date(entry.createdAt).toLocaleString('th-TH', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
      const ems =
        entry.cbt.emotions.length > 0
          ? entry.cbt.emotions.map((e) => formatEmotionLabel(e)).join(', ')
          : 'ยังไม่ระบุ';
      const beliefSuffix =
        entry.cbt.thought_belief_percent !== null &&
        entry.cbt.thought_belief_percent !== undefined
          ? ` (เชื่อ ${entry.cbt.thought_belief_percent}%)`
          : '';
      const biasesText =
        entry.cbt.cognitive_biases && entry.cbt.cognitive_biases.length > 0
          ? entry.cbt.cognitive_biases.map((b) => b.name_th).join(', ')
          : 'ยังไม่ระบุ';
      const sourceTag =
        entry.entrySource === 'direct_thought_record' ? ' [บันทึก Thought Record โดยตรง]' : '';
      const therapistNoteText =
        entry.noteForTherapist || entry.cbt.gentle_next_step || 'ยังไม่ระบุ';
      return [
        `[${idx + 1}] วันที่: ${dt}${sourceTag}`,
        `  สถานการณ์ / เรื่องที่เครียด: ${entry.cbt.situation || 'ยังไม่ระบุ'}`,
        `  ความคิดอัตโนมัติ${beliefSuffix}: ${entry.cbt.automatic_thoughts || 'ยังไม่ระบุ'}`,
        `  อคติทางความคิด: ${biasesText}`,
        `  อารมณ์: ${ems}`,
        `  อาการทางกาย: ${entry.cbt.physical_sensations || 'ยังไม่ระบุ'}`,
        `  การกระตุ้น / พฤติกรรม: ${entry.cbt.behaviors_or_urges || 'ยังไม่ระบุ'}`,
        `  มุมมองสมดุล / บันทึกถึงผู้บำบัด / ก้าวเล็กๆ: ${therapistNoteText}`,
      ].join('\n');
    })
    .join('\n\n');

  return [
    '====================================================',
    'KitArRai (คิดอะไร) — Thought Record Diary Report',
    'ลิขสิทธิ์จาก KitArRai-You (© KitArRai-You)',
    periodTitle,
    `วันที่จัดทำรายงาน: ${generatedAt}`,
    `จำนวนบันทึกทั้งหมดในช่วงเวลานี้: ${summary.filtered.length} รายการ`,
    'หมายเหตุสำคัญ: เอกสารนี้สรุปจากบันทึกสะท้อนความคิดของผู้ใช้บนเครื่องตนเอง',
    'เพื่อใช้เป็นข้อมูลประกอบการพูดคุยกับแพทย์ นักจิตวิทยา หรือผู้ช่วยเหลือ (ไม่ใช่การวินิจฉัยโรค)',
    '====================================================',
    '',
    '1. ภาพรวมอารมณ์ที่พบบ่อยในช่วงเวลานี้:',
    emotionLines,
    '',
    '2. รายละเอียด Thought Record Diary ตามลำดับเวลา:',
    rowLines || 'ยังไม่มีบันทึกในช่วงเวลานี้',
    '',
    '====================================================',
    '© KitArRai-You · ลิขสิทธิ์จาก KitArRai-You',
  ].join('\n');
}

export function downloadDiaryReport(
  period: DiaryPeriod,
  selectedDate: string,
  summary: PeriodSummaryStats
): void {
  const content = buildDiaryReportText(period, selectedDate, summary);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kitarrai-thought-record-${period}-${selectedDate}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const LocalHistoryAndExport: React.FC<LocalHistoryAndExportProps> = ({
  entries,
  onDeleteEntry,
  onStartNew,
  googleUser,
  hasGmailToken,
  authLoading,
  authError,
  onRequestGoogleSignIn,
  onTokenExpired,
}) => {
  const latestDay = useMemo(() => {
    if (entries.length === 0) return new Date().toISOString().slice(0, 10);
    let newest = entries[0].createdAt;
    for (const e of entries) {
      if (e.createdAt > newest) newest = e.createdAt;
    }
    return newest.slice(0, 10);
  }, [entries]);
  const [period, setPeriod] = useState<DiaryPeriod>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(latestDay);

  // Explicit Gmail export confirmation modal state
  const [showGmailModal, setShowGmailModal] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [sendingGmail, setSendingGmail] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [gmailSuccessMsg, setGmailSuccessMsg] = useState<string | null>(null);

  const summary = useMemo(
    () => summarizeDiaryPeriod(entries, period, selectedDate),
    [entries, period, selectedDate]
  );

  const reportBodyText = useMemo(
    () => buildDiaryReportText(period, selectedDate, summary),
    [period, selectedDate, summary]
  );

  const openGmailConfirmModal = () => {
    const periodTag =
      period === 'daily'
        ? `รายวัน (${selectedDate})`
        : period === 'weekly'
          ? 'รายสัปดาห์ (7 วันล่าสุด)'
          : 'รายเดือน (30 วันล่าสุด)';
    setRecipientEmail(googleUser?.email || '');
    setEmailSubject(`KitArRai (คิดอะไร) — สรุป Thought Record Diary ${periodTag}`);
    setGmailError(null);
    setGmailSuccessMsg(null);
    setShowGmailModal(true);
  };

  const handleConfirmSendGmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setGmailError(null);
    setSendingGmail(true);
    try {
      await sendGmailDiaryReport({
        to: recipientEmail,
        subject: emailSubject.trim() || 'KitArRai (คิดอะไร) — สรุป Thought Record Diary',
        bodyText: reportBodyText,
      });
      setGmailSuccessMsg(`ส่งสรุป Thought Record Diary ไปยัง ${recipientEmail.trim()} ผ่าน Gmail เรียบร้อยแล้ว`);
      setShowGmailModal(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการส่งอีเมล';
      if (msg === 'TOKEN_MISSING' || msg === 'TOKEN_EXPIRED') {
        onTokenExpired();
        setGmailError('สิทธิ์การส่ง Gmail หมดอายุหรือยังไม่ได้ยืนยันในเซสชันนี้ กรุณากดยืนยันบัญชี Google ด้านล่างแล้วลองส่งอีกครั้ง');
      } else {
        setGmailError(msg);
      }
    } finally {
      setSendingGmail(false);
    }
  };

  if (entries.length === 0) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-[#DCE4F2] bg-white p-8 text-center shadow-sm">
        <Lock className="mx-auto h-7 w-7 text-[#3B5BDB]" />
        <h2 className="font-play mt-3 text-lg font-bold text-[#162033]">
          ยังไม่มีบันทึกใน Thought Record Diary
        </h2>
        <p className="mt-1.5 text-sm text-[#4A5873]">
          บันทึกเรื่องที่คิดเพื่อสรุปรายวัน สัปดาห์ และเดือนสำหรับส่งต่อให้ผู้เชี่ยวชาญ
        </p>
        <button
          type="button"
          onClick={onStartNew}
          className="mt-5 min-h-[44px] rounded-xl bg-[#3B5BDB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#2F4AC2]"
        >
          เริ่มบันทึกแรก
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Thought Record Diary Period Header + Export Controls */}
      <section className="rounded-3xl border border-[#DCE4F2] bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#3B5BDB]">
              <BookOpen className="h-4 w-4" />
              <span>Thought Record Diary (เข้ารหัส AES-GCM)</span>
            </div>
            <h2 className="font-play mt-1 text-2xl font-bold text-[#162033]">
              สรุป Thought Record สำหรับผู้เชี่ยวชาญ
            </h2>
            <p className="mt-1 text-sm text-[#4A5873]">
              ดูสรุปรายวัน/สัปดาห์/เดือน และส่งออกเป็นไฟล์หรือ Gmail
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadDiaryReport(period, selectedDate, summary)}
              disabled={summary.filtered.length === 0}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#3B5BDB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2F4AC2] disabled:cursor-not-allowed disabled:bg-[#B4C0DB]"
            >
              <FileText className="h-4 w-4" />
              ส่งออกรายงาน {period === 'daily' ? 'รายวัน' : period === 'weekly' ? 'รายสัปดาห์' : 'รายเดือน'} (.TXT)
            </button>
            <button
              type="button"
              onClick={openGmailConfirmModal}
              disabled={summary.filtered.length === 0}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#3B5BDB]/30 bg-[#EEF4FF] px-4 py-2 text-xs font-semibold text-[#2B4ACB] hover:bg-[#E0E7FF] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Mail className="h-4 w-4" />
              ส่งสรุปเข้า Gmail
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={summary.filtered.length === 0}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-4 py-2 text-xs font-medium text-[#162033] hover:bg-[#EEF4FF] disabled:opacity-50"
            >
              <Printer className="h-4 w-4 text-[#3B5BDB]" />
              พิมพ์ / บันทึก PDF
            </button>
          </div>
        </div>

        {gmailSuccessMsg && (
          <div className="no-print mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs font-medium text-[#0F766E]">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {gmailSuccessMsg}
            </span>
            <button
              type="button"
              onClick={() => setGmailSuccessMsg(null)}
              className="text-[#0F766E] hover:opacity-75"
              aria-label="ปิดข้อความแจ้งเตือน"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Interactive Period Switcher + Date Picker */}
        <div className="no-print mt-5 flex flex-col gap-3 border-t border-[#E8EDF7] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] p-1">
            {(['daily', 'weekly', 'monthly'] as DiaryPeriod[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  period === key
                    ? 'bg-[#3B5BDB] text-white'
                    : 'text-[#4A5873] hover:text-[#162033]'
                }`}
              >
                {PERIOD_LABELS[key]}
              </button>
            ))}
          </div>

          {period === 'daily' && (
            <label className="inline-flex items-center gap-2 text-xs text-[#4A5873]">
              <Calendar className="h-4 w-4 text-[#3B5BDB]" />
              <span>เลือกวันที่:</span>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="min-h-[38px] rounded-lg border border-[#DCE4F2] bg-white px-2.5 text-xs text-[#162033]"
              />
            </label>
          )}
        </div>

        {/* Aggregated Insights Overview */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-[#EEF4FF] p-4">
            <div className="text-xs font-semibold text-[#2B4ACB]">จำนวนบันทึกในช่วงนี้</div>
            <div className="font-play mt-1 text-2xl font-bold text-[#162033] tabular-nums">
              {summary.filtered.length} <span className="text-sm font-normal text-[#4A5873]">รายการ</span>
            </div>
          </div>

          <div className="rounded-2xl bg-[#FFFBEB] p-4">
            <div className="text-xs font-semibold text-[#B45309]">อารมณ์ที่พบบ่อย & คะแนนเฉลี่ย</div>
            {summary.topEmotions.length > 0 ? (
              <div className="mt-1.5 space-y-1 text-xs text-[#334155] tabular-nums">
                {summary.topEmotions.slice(0, 3).map((e) => (
                  <div key={e.label} className="flex justify-between gap-2">
                    <span className="font-medium">{e.label}</span>
                    <span>
                      {e.avgScore10 !== null ? `เฉลี่ย ${e.avgScore10}/10` : 'ยังไม่ให้คะแนน'} ({e.count} ครั้ง)
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-[#64748B]">ยังไม่มีข้อมูลในช่วงเวลานี้</p>
            )}
          </div>

          <div className="rounded-2xl bg-[#ECFDF5] p-4">
            <div className="text-xs font-semibold text-[#0F766E]">ประเด็นความเครียดหลักที่พบ</div>
            {summary.stressors.length > 0 ? (
              <ul className="mt-1.5 space-y-1 text-xs text-[#334155] list-disc list-inside">
                {summary.stressors.slice(0, 2).map((s, idx) => (
                  <li key={idx} className="truncate">
                    {s}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-xs text-[#64748B]">ยังไม่มีข้อมูลในช่วงเวลานี้</p>
            )}
          </div>
        </div>
      </section>

      {/* Structured Thought Record Diary Table */}
      {summary.filtered.length === 0 ? (
        <div className="rounded-3xl border border-[#DCE4F2] bg-white p-6 text-center text-sm text-[#4A5873]">
          ไม่พบบันทึกในวันที่เลือก ({selectedDate}) — ลองเปลี่ยนเป็นดูแบบรายสัปดาห์หรือรายเดือนด้านบน
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-3xl border border-[#DCE4F2] bg-white shadow-sm">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-[#E8EDF7] bg-[#F8FAFD] text-[#4A5873]">
                <tr>
                  <th className="px-4 py-3.5 font-semibold">วัน-เวลา</th>
                  <th className="px-4 py-3.5 font-semibold">สถานการณ์ / เรื่องที่เครียด</th>
                  <th className="px-4 py-3.5 font-semibold">ความคิดอัตโนมัติ</th>
                  <th className="px-4 py-3.5 font-semibold">อารมณ์ (/10)</th>
                  <th className="px-4 py-3.5 font-semibold">ร่างกาย & พฤติกรรม</th>
                  <th className="px-4 py-3.5 font-semibold">มุมมองสมดุล / ถึงผู้บำบัด</th>
                  <th className="no-print px-4 py-3.5 text-right font-semibold">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F7] text-[#1E293B]">
                {summary.filtered.map((entry, idx) => {
                  const dateLabel = new Date(entry.createdAt).toLocaleString('th-TH', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  });
                  const isDirect = entry.entrySource === 'direct_thought_record';
                  const therapistNote = entry.noteForTherapist || entry.cbt.gentle_next_step;
                  return (
                    <tr
                      key={entry.id}
                      className={`align-top ${isDirect ? 'bg-[#F0FDF9]/55 hover:bg-[#ECFDF5]/80' : 'hover:bg-[#F8FAFD]'}`}
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap tabular-nums text-[#4A5873]">
                        <div>
                          <span className="mr-1 font-semibold text-[#64748B]">#{idx + 1}</span>
                          {dateLabel}
                        </div>
                        {isDirect && (
                          <div className="mt-1 inline-block rounded-md bg-[#D1FAE5] px-1.5 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                            บันทึกตรงถึงผู้บำบัด
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 max-w-[180px] leading-relaxed">
                        {entry.cbt.situation || <span className="text-[#94A3B8]">ยังไม่ระบุ</span>}
                      </td>
                      <td className="px-4 py-3.5 max-w-[200px] leading-relaxed">
                        <div>
                          {entry.cbt.automatic_thoughts || (
                            <span className="text-[#94A3B8]">ยังไม่ระบุ</span>
                          )}
                        </div>
                        {entry.cbt.thought_belief_percent !== null &&
                          entry.cbt.thought_belief_percent !== undefined && (
                            <div className="mt-1 text-[11px] font-medium text-[#3B5BDB]">
                              เชื่อความคิดนี้ {entry.cbt.thought_belief_percent}%
                            </div>
                          )}
                        {entry.cbt.cognitive_biases && entry.cbt.cognitive_biases.length > 0 && (
                          <div className="mt-1 text-[11px] font-medium text-[#BE123C]">
                            เลนส์ความคิด:{' '}
                            {entry.cbt.cognitive_biases
                              .map((b) => b.name_th.split('(')[0].trim())
                              .join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 tabular-nums whitespace-nowrap">
                        {entry.cbt.emotions.length > 0 ? (
                          entry.cbt.emotions.map((e, i) => (
                            <div key={i}>{formatEmotionLabel(e)}</div>
                          ))
                        ) : (
                          <span className="text-[#94A3B8]">ยังไม่ระบุ</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 max-w-[180px] leading-relaxed text-[#4A5873]">
                        <div>
                          {entry.cbt.physical_sensations || (
                            <span className="text-[#94A3B8]">ยังไม่ระบุอาการทางกาย</span>
                          )}
                        </div>
                        <div className="mt-1 text-[#162033]">
                          {entry.cbt.behaviors_or_urges || (
                            <span className="text-[#94A3B8]">ยังไม่ระบุพฤติกรรม</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 max-w-[190px] leading-relaxed text-[#162033]">
                        {therapistNote || <span className="text-[#94A3B8]">ยังไม่ระบุ</span>}
                      </td>
                      <td className="no-print px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => downloadPlainText(entry)}
                            title="ส่งออกรายการนี้เป็น .TXT"
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#DCE4F2] bg-white px-2.5 py-1 text-xs text-[#162033] hover:bg-[#EEF4FF]"
                          >
                            <FileText className="h-3.5 w-3.5 text-[#3B5BDB]" />
                            .TXT
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEntry(entry.id)}
                            aria-label="ลบบันทึกนี้"
                            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#FECACA] bg-white text-[#B91C1C] hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="hidden print-only border-t border-[#DCE4F2] pt-3 text-right text-xs font-medium text-[#4A5873]">
            © KitArRai-You · ลิขสิทธิ์จาก KitArRai-You
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal for Gmail Send */}
      {showGmailModal && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gmail-confirm-title"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#DCE4F2] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EEF4FF] text-[#3B5BDB]">
                  <Mail className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="gmail-confirm-title" className="font-play text-lg font-bold text-[#162033]">
                    ส่งรายงานผ่าน Gmail
                  </h3>
                  <p className="text-xs text-[#4A5873]">
                    ตรวจสอบอีเมลผู้รับและเนื้อหาก่อนส่ง
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGmailModal(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {(!googleUser || !hasGmailToken) && (
              <div className="mt-4 rounded-2xl border border-[#C7D4F4] bg-[#EEF4FF]/70 p-4">
                <p className="text-xs font-medium text-[#162033]">
                  {googleUser
                    ? `ลงชื่อเข้าใช้ด้วย ${googleUser.email} อยู่แล้ว — กรุณากดยืนยันสิทธิ์ส่ง Gmail ในเซสชันนี้ก่อนส่งอีเมล`
                    : 'กรุณาลงชื่อเข้าใช้ด้วยบัญชี Google (Gmail) ของคุณก่อนส่งรายงาน'}
                </p>
                <div className="mt-3">
                  <GoogleSignInButton
                    onClick={async () => {
                      await onRequestGoogleSignIn();
                      setGmailError(null);
                    }}
                    disabled={authLoading}
                    label={
                      authLoading
                        ? 'กำลังเชื่อมต่อ Gmail...'
                        : googleUser
                          ? 'ยืนยันสิทธิ์ส่ง Gmail ด้วย Google'
                          : 'ลงชื่อเข้าใช้ด้วย Google (Gmail)'
                    }
                  />
                </div>
                {authError && (
                  <p className="mt-2 text-xs text-[#B91C1C]">{authError}</p>
                )}
              </div>
            )}

            <form onSubmit={handleConfirmSendGmail} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#162033]">
                  ผู้รับอีเมล (ถึงตัวคุณเอง หรืออีเมลผู้เชี่ยวชาญ)
                </label>
                <input
                  type="email"
                  required
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="example@gmail.com"
                  className="mt-1.5 w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3.5 py-2.5 text-sm text-[#162033] focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#162033]">
                  หัวข้ออีเมล (Subject)
                </label>
                <input
                  type="text"
                  required
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-3.5 py-2.5 text-sm text-[#162033] focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-[#162033]">
                  <span>ตัวอย่างข้อความที่จะส่ง</span>
                  <span className="font-normal text-[#64748B]">
                    ส่งจาก: {googleUser?.email || 'ยังไม่ได้ลงชื่อเข้าใช้'}
                  </span>
                </div>
                <pre className="mt-1.5 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#E2E8F5] bg-[#F8FAFD] p-3 font-sans text-xs leading-relaxed text-[#334155]">
                  {reportBodyText}
                </pre>
              </div>

              {gmailError && (
                <div className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{gmailError}</span>
                </div>
              )}

              <div className="flex flex-col-reverse gap-2.5 border-t border-[#E8EDF7] pt-4 sm:flex-row sm:items-center sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowGmailModal(false)}
                  className="min-h-[44px] rounded-xl border border-[#DCE4F2] bg-white px-4 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFD]"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={!hasGmailToken || sendingGmail || !recipientEmail.trim()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#3B5BDB] px-5 py-2 text-xs font-semibold text-white hover:bg-[#2F4AC2] disabled:cursor-not-allowed disabled:bg-[#B4C0DB]"
                >
                  <Send className="h-3.5 w-3.5" />
                  {sendingGmail ? 'กำลังส่งอีเมล...' : 'ยืนยันส่งอีเมลผ่าน Gmail'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
