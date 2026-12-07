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
  ChevronLeft,
  ChevronRight,
  Download,
} from 'lucide-react';
import type { StoredReflectionEntry } from '../types/cbt';
import {
  sendGmailDiaryReport,
  type GoogleUserSummary,
} from '../lib/googleAuth';
import { GoogleSignInButton } from './GoogleSignInButton';

export type DiaryPeriod = 'weekly' | 'monthly';

interface LocalHistoryAndExportProps {
  entries: StoredReflectionEntry[];
  onDeleteEntry: (id: string) => void;
  onStartNew: () => void;
  isGuestMode?: boolean;
  hideGmailExport?: boolean;
  googleUser?: GoogleUserSummary | null;
  hasGmailToken?: boolean;
  authLoading?: boolean;
  authError?: string | null;
  onRequestGoogleSignIn?: () => Promise<void>;
  onTokenExpired?: () => void;
}

const PERIOD_LABELS: Record<DiaryPeriod, string> = {
  weekly: 'ตารางรายสัปดาห์',
  monthly: 'ตารางรายเดือน',
};

export function toLocalDateKey(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) {
    return typeof input === 'string' ? input.slice(0, 10) : '';
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map((n) => Number(n));
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

function addDaysToKey(dateKey: string, deltaDays: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + deltaDays);
  return toLocalDateKey(d);
}

function getMonthBounds(yearMonth: string): { start: string; end: string } {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return getMonthBounds(ym);
  }
  const lastDay = new Date(y, m, 0).getDate();
  return {
    start: `${yStr}-${mStr}-01`,
    end: `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`,
  };
}

function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const d = new Date(y || new Date().getFullYear(), (m || 1) - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatThaiDateShort(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return d.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: '2-digit',
  });
}

function formatThaiDayHeading(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return d.toLocaleDateString('th-TH', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatThaiMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('th-TH', {
    month: 'long',
    year: 'numeric',
  });
}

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
    ...(entry.cbt.generated_story
      ? ['เรื่องเล่าที่เรียบเรียงไว้:', entry.cbt.generated_story, '']
      : []),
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
  a.download = `kitarrai-reflection-${toLocalDateKey(entry.createdAt)}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface PeriodSummaryStats {
  filtered: StoredReflectionEntry[];
  uniqueDaysCount: number;
  topEmotions: { label: string; avgScore10: number | null; count: number }[];
  stressors: string[];
  thoughts: string[];
  bodySignals: string[];
}

function summarizeDateRange(
  entries: StoredReflectionEntry[],
  startDate: string,
  endDate: string
): PeriodSummaryStats {
  const normStart = startDate <= endDate ? startDate : endDate;
  const normEnd = startDate <= endDate ? endDate : startDate;

  const filtered = entries
    .filter((entry) => {
      const dayKey = toLocalDateKey(entry.createdAt);
      if (normStart && dayKey < normStart) return false;
      if (normEnd && dayKey > normEnd) return false;
      return true;
    })
    .sort((a, b) => {
      // Place direct Thought Record entries at the very end (ท้ายสุด) of the therapist form
      const aDirect = a.entrySource === 'direct_thought_record' ? 1 : 0;
      const bDirect = b.entrySource === 'direct_thought_record' ? 1 : 0;
      if (aDirect !== bDirect) return aDirect - bDirect;
      // Within each section, sort chronologically ascending (oldest -> newest)
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

  const daySet = new Set<string>();
  const emotionMap = new Map<string, { sum10: number; scoredCount: number; count: number }>();
  const stressors: string[] = [];
  const thoughts: string[] = [];
  const bodySignals: string[] = [];

  for (const item of filtered) {
    daySet.add(toLocalDateKey(item.createdAt));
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
    uniqueDaysCount: daySet.size,
    topEmotions,
    stressors,
    thoughts,
    bodySignals,
  };
}

// --- Thai-aware monospace visual width helpers for clean .TXT tables ---
const THAI_COMBINING_RE = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g;
const GRAPHEME_CLUSTER_RE = /[^\u0E31\u0E34-\u0E3A\u0E47-\u0E4E][\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]*/gu;

function visualWidth(str: string): number {
  return Array.from(str.replace(THAI_COMBINING_RE, '')).length;
}

function padVisualEnd(str: string, width: number): string {
  const diff = width - visualWidth(str);
  return diff > 0 ? str + ' '.repeat(diff) : str;
}

function splitClusters(str: string): string[] {
  return str.match(GRAPHEME_CLUSTER_RE) ?? [];
}

function wrapVisualText(text: string, maxWidth: number): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return ['-'];

  const outputLines: string[] = [];
  const rawParagraphs = cleaned.split('\n');

  for (const para of rawParagraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    const words = trimmed.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (visualWidth(candidate) <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          outputLines.push(currentLine);
          currentLine = '';
        }
        if (visualWidth(word) <= maxWidth) {
          currentLine = word;
        } else {
          // Wrap unspaced Thai/long tokens safely by grapheme cluster (keeping tone marks attached)
          const clusters = splitClusters(word);
          let chunk = '';
          for (const cluster of clusters) {
            if (visualWidth(chunk + cluster) > maxWidth) {
              if (chunk) outputLines.push(chunk);
              chunk = cluster;
            } else {
              chunk += cluster;
            }
          }
          currentLine = chunk;
        }
      }
    }

    if (currentLine) {
      outputLines.push(currentLine);
    }
  }

  return outputLines.length > 0 ? outputLines : ['-'];
}

interface TableColumnSpec {
  header: string;
  width: number;
}

const TXT_TABLE_COLUMNS: TableColumnSpec[] = [
  { header: 'วัน-เวลา', width: 15 },
  { header: '1. สถานการณ์', width: 20 },
  { header: '2. ความคิดอัตโนมัติ / อคติ', width: 24 },
  { header: '3. ความรู้สึก (/10)', width: 16 },
  { header: '4. อาการทางกาย', width: 16 },
  { header: '5. พฤติกรรม / แรงกระตุ้น', width: 18 },
  { header: '6. สะท้อนใจ / ถึงผู้บำบัด', width: 24 },
];

function buildTableDivider(char = '-'): string {
  return `+${TXT_TABLE_COLUMNS.map((c) => char.repeat(c.width + 2)).join('+')}+`;
}

function renderTableRow(cells: string[]): string[] {
  const wrappedCols = cells.map((cell, idx) =>
    wrapVisualText(cell, TXT_TABLE_COLUMNS[idx].width)
  );
  const maxLines = Math.max(...wrappedCols.map((lines) => lines.length));
  const rendered: string[] = [];

  for (let lineIdx = 0; lineIdx < maxLines; lineIdx += 1) {
    const lineCells = wrappedCols.map((lines, colIdx) =>
      padVisualEnd(lines[lineIdx] ?? '', TXT_TABLE_COLUMNS[colIdx].width)
    );
    rendered.push(`| ${lineCells.join(' | ')} |`);
  }
  return rendered;
}

export function buildDiaryReportText(
  periodLabel: string,
  startDate: string,
  endDate: string,
  summary: PeriodSummaryStats
): string {
  const generatedAt = new Date().toLocaleString('th-TH', {
    dateStyle: 'long',
    timeStyle: 'short',
  });
  const normStart = startDate <= endDate ? startDate : endDate;
  const normEnd = startDate <= endDate ? endDate : startDate;
  const rangeLabel =
    normStart === normEnd
      ? formatThaiDayHeading(normStart)
      : `${formatThaiDateShort(normStart)} ถึง ${formatThaiDateShort(normEnd)}`;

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

  const topDivider = buildTableDivider('=');
  const rowDivider = buildTableDivider('-');
  const headerLines = renderTableRow(TXT_TABLE_COLUMNS.map((c) => c.header));

  const tableLines: string[] = [
    topDivider,
    ...headerLines,
    topDivider,
  ];

  if (summary.filtered.length === 0) {
    const emptyLine = 'ไม่มีบันทึกในช่วงวันที่เลือก';
    const innerWidth =
      TXT_TABLE_COLUMNS.reduce((acc, c) => acc + c.width + 3, 0) - 3;
    tableLines.push(`| ${padVisualEnd(emptyLine, innerWidth)} |`);
    tableLines.push(rowDivider);
  } else {
    let printedDirectSectionBanner = false;
    const totalInnerWidth =
      TXT_TABLE_COLUMNS.reduce((acc, c) => acc + c.width + 3, 0) - 3;

    summary.filtered.forEach((entry, idx) => {
      const isDirect = entry.entrySource === 'direct_thought_record';
      if (isDirect && !printedDirectSectionBanner) {
        printedDirectSectionBanner = true;
        const bannerText = 'ส่วนท้ายแบบฟอร์ม: บันทึก Thought Record โดยตรงถึงผู้บำบัด';
        tableLines.push(`| ${padVisualEnd(bannerText, totalInnerWidth)} |`);
        tableLines.push(rowDivider);
      }

      const d = new Date(entry.createdAt);
      const dateStr = d.toLocaleDateString('th-TH', {
        day: '2-digit',
        month: '2-digit',
        year: '2-digit',
      });
      const timeStr = d.toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const colDate = [
        `#${idx + 1} ${dateStr}`,
        `เวลา ${timeStr}`,
        isDirect ? '[ตรงผู้บำบัด]' : '',
      ]
        .filter(Boolean)
        .join('\n');

      const colSituation = entry.cbt.situation || 'ยังไม่ระบุ';

      const beliefLine =
        entry.cbt.thought_belief_percent !== null &&
        entry.cbt.thought_belief_percent !== undefined
          ? `(เชื่อ ${entry.cbt.thought_belief_percent}%)`
          : '';
      const biasLine =
        entry.cbt.cognitive_biases && entry.cbt.cognitive_biases.length > 0
          ? `อคติ: ${entry.cbt.cognitive_biases
              .map((b) => b.name_th.split('(')[0].trim())
              .join(', ')}`
          : '';
      const colThoughts = [
        entry.cbt.automatic_thoughts || 'ยังไม่ระบุ',
        beliefLine,
        biasLine,
      ]
        .filter(Boolean)
        .join('\n');

      const colEmotions =
        entry.cbt.emotions.length > 0
          ? entry.cbt.emotions.map((e) => formatEmotionLabel(e)).join('\n')
          : 'ยังไม่ระบุ';

      const colPhysical = entry.cbt.physical_sensations || 'ยังไม่ระบุ';
      const colBehavior = entry.cbt.behaviors_or_urges || 'ยังไม่ระบุ';

      const therapistNote = entry.noteForTherapist || entry.cbt.gentle_next_step || '';
      const empathicText = entry.cbt.empathic_reflection || '';
      const colReflectionAndPlan = [
        empathicText ? `สะท้อน: ${empathicText}` : '',
        therapistNote ? `มุมมอง/ถึงผู้บำบัด: ${therapistNote}` : '',
      ]
        .filter(Boolean)
        .join('\n') || 'ยังไม่ระบุ';

      tableLines.push(
        ...renderTableRow([
          colDate,
          colSituation,
          colThoughts,
          colEmotions,
          colPhysical,
          colBehavior,
          colReflectionAndPlan,
        ])
      );
      tableLines.push(rowDivider);
    });
  }

  return [
    '====================================================================================',
    'KitArRai (คิดอะไร) — ตาราง Thought Record Diary',
    'ลิขสิทธิ์จาก KitArRai-You (© KitArRai-You)',
    `รูปแบบตาราง: ${periodLabel}`,
    `ช่วงวันที่: ${rangeLabel}`,
    `วันที่จัดทำรายงาน: ${generatedAt}`,
    `สรุปจำนวน: ${summary.uniqueDaysCount} วันที่มีบันทึก | ${summary.filtered.length} รายการ`,
    'หมายเหตุ: เอกสารนี้จัดทำโดยผู้ใช้เพื่อช่วยเรียบเรียงความคิดประกอบการดูแลสุขภาพใจ (ไม่ใช่เวชระเบียน)',
    '====================================================================================',
    '',
    'ภาพรวมอารมณ์ที่พบในช่วงวันที่เลือก:',
    emotionLines,
    '',
    'ตารางบันทึก Thought Record รวมทุกวันที่บันทึก:',
    ...tableLines,
    '',
    '© KitArRai-You · สงวนลิขสิทธิ์จาก KitArRai-You',
  ].join('\n');
}

export function downloadDiaryReport(
  periodLabel: string,
  startDate: string,
  endDate: string,
  summary: PeriodSummaryStats
): void {
  const normStart = startDate <= endDate ? startDate : endDate;
  const normEnd = startDate <= endDate ? endDate : startDate;
  const content = buildDiaryReportText(periodLabel, normStart, normEnd, summary);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kitarrai-diary-table-${normStart}_to_${normEnd}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const LocalHistoryAndExport: React.FC<LocalHistoryAndExportProps> = ({
  entries,
  onDeleteEntry,
  onStartNew,
  isGuestMode = false,
  hideGmailExport = false,
  googleUser = null,
  hasGmailToken = false,
  authLoading = false,
  authError = null,
  onRequestGoogleSignIn,
  onTokenExpired,
}) => {
  const { earliestDay, latestDay, todayKey } = useMemo(() => {
    const today = toLocalDateKey(new Date());
    if (entries.length === 0) {
      return { earliestDay: today, latestDay: today, todayKey: today };
    }
    let minDay = toLocalDateKey(entries[0].createdAt);
    let maxDay = minDay;
    for (const e of entries) {
      const k = toLocalDateKey(e.createdAt);
      if (k < minDay) minDay = k;
      if (k > maxDay) maxDay = k;
    }
    return { earliestDay: minDay, latestDay: maxDay, todayKey: today };
  }, [entries]);

  const defaultEnd = entries.length > 0 ? latestDay : todayKey;

  const [period, setPeriod] = useState<DiaryPeriod>('weekly');
  const [startDate, setStartDate] = useState<string>(() => addDaysToKey(defaultEnd, -6));
  const [endDate, setEndDate] = useState<string>(() => defaultEnd);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => defaultEnd.slice(0, 7));

  // Export .TXT modal state (lets user pick any date range specifically for .TXT table export)
  const [showTxtExportModal, setShowTxtExportModal] = useState(false);
  const [exportStartDate, setExportStartDate] = useState<string>(startDate);
  const [exportEndDate, setExportEndDate] = useState<string>(endDate);

  // Explicit Gmail export confirmation modal state
  const [showGmailModal, setShowGmailModal] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [sendingGmail, setSendingGmail] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [gmailSuccessMsg, setGmailSuccessMsg] = useState<string | null>(null);

  const applyPeriodMode = (nextPeriod: DiaryPeriod) => {
    setPeriod(nextPeriod);
    if (nextPeriod === 'weekly') {
      const anchor = entries.length > 0 ? latestDay : todayKey;
      setStartDate(addDaysToKey(anchor, -6));
      setEndDate(anchor);
    } else {
      const ym = selectedMonth || defaultEnd.slice(0, 7);
      const bounds = getMonthBounds(ym);
      setSelectedMonth(ym);
      setStartDate(bounds.start);
      setEndDate(bounds.end);
    }
  };

  const stepWeek = (deltaWeeks: number) => {
    setPeriod('weekly');
    const nextEnd = addDaysToKey(endDate, deltaWeeks * 7);
    setEndDate(nextEnd);
    setStartDate(addDaysToKey(nextEnd, -6));
  };

  const handleSelectMonth = (ym: string) => {
    if (!ym) return;
    setPeriod('monthly');
    setSelectedMonth(ym);
    const bounds = getMonthBounds(ym);
    setStartDate(bounds.start);
    setEndDate(bounds.end);
  };

  const summary = useMemo(
    () => summarizeDateRange(entries, startDate, endDate),
    [entries, startDate, endDate]
  );

  // Real-data chronological emotion trend points (only entries with actual /10 scores)
  const emotionTrendPoints = useMemo(() => {
    const chrono = [...summary.filtered].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    const pts: { id: string; shortDate: string; avg10: number; topLabel: string }[] = [];
    for (const entry of chrono) {
      const scores = entry.cbt.emotions
        .map((em) =>
          typeof em.intensity_10 === 'number'
            ? em.intensity_10
            : em.suggested_intensity > 0
              ? Math.round(em.suggested_intensity / 10)
              : null
        )
        .filter((s): s is number => s !== null);
      if (scores.length === 0) continue;
      const avg10 = Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
      const d = new Date(entry.createdAt);
      const shortDate = d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
      pts.push({
        id: entry.id,
        shortDate,
        avg10,
        topLabel: entry.cbt.emotions[0]?.label ?? '',
      });
    }
    return pts;
  }, [summary.filtered]);

  const normStart = startDate <= endDate ? startDate : endDate;
  const normEnd = startDate <= endDate ? endDate : startDate;

  const activePeriodLabel =
    period === 'weekly'
      ? 'ตารางรายสัปดาห์ (7 วัน)'
      : `ตารางรายเดือน (${formatThaiMonthLabel(selectedMonth)})`;

  const reportBodyText = useMemo(
    () => buildDiaryReportText(activePeriodLabel, normStart, normEnd, summary),
    [activePeriodLabel, normStart, normEnd, summary]
  );

  const exportSummary = useMemo(
    () => summarizeDateRange(entries, exportStartDate, exportEndDate),
    [entries, exportStartDate, exportEndDate]
  );

  const exportPreviewText = useMemo(() => {
    const eStart = exportStartDate <= exportEndDate ? exportStartDate : exportEndDate;
    const eEnd = exportStartDate <= exportEndDate ? exportEndDate : exportStartDate;
    return buildDiaryReportText('ตารางรวมตามช่วงวันที่เลือก', eStart, eEnd, exportSummary);
  }, [exportStartDate, exportEndDate, exportSummary]);

  const openTxtExportModal = () => {
    setExportStartDate(normStart);
    setExportEndDate(normEnd);
    setShowTxtExportModal(true);
  };

  const openGmailConfirmModal = () => {
    const rangeTag = `${formatThaiDateShort(normStart)} – ${formatThaiDateShort(normEnd)}`;
    setRecipientEmail(googleUser?.email || '');
    setEmailSubject(`KitArRai (คิดอะไร) — ตาราง Thought Record Diary (${rangeTag})`);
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
        subject: emailSubject.trim() || 'KitArRai (คิดอะไร) — ตาราง Thought Record Diary',
        bodyText: reportBodyText,
      });
      setGmailSuccessMsg(`ส่งตาราง Thought Record Diary ไปยัง ${recipientEmail.trim()} ผ่าน Gmail เรียบร้อยแล้ว`);
      setShowGmailModal(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการส่งอีเมล';
      if (msg === 'TOKEN_MISSING' || msg === 'TOKEN_EXPIRED') {
        onTokenExpired?.();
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
      <div className="mx-auto max-w-3xl overflow-hidden rounded-3xl border border-[#E4E8F2] bg-white shadow-sm">
        <div className="relative flex h-36 w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#312E81] via-[#4F46E5] to-[#0D9488] sm:h-40">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 -right-10 h-36 w-36 rounded-full bg-[#FB7185]/20 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-10 -left-10 h-36 w-36 rounded-full bg-[#2DD4BF]/25 blur-2xl"
          />
          <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-white backdrop-blur-xs">
            <BookOpen className="h-8 w-8" />
          </div>
        </div>
        <div className="p-8 text-center">
          <Lock className="mx-auto h-6 w-6 text-[#4F46E5]" />
          <h2 className="font-play mt-2.5 text-lg font-bold text-[#171D2E]">
            ยังไม่มีบันทึกใน Diary
          </h2>
          <p className="mt-1 text-xs text-[#4E5A78]">
            บันทึกแรกของคุณจะแสดงเป็นกราฟแนวโน้มอารมณ์และตารางสรุปไว้คุยกับผู้เชี่ยวชาญที่นี่
          </p>
          <button
            type="button"
            onClick={onStartNew}
            className="mt-5 min-h-[44px] rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#6366F1] px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:opacity-95"
          >
            เริ่มบันทึกแรก
          </button>
        </div>
      </div>
    );
  }

  const maxEmotionCount = Math.max(1, ...summary.topEmotions.map((e) => e.count));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Thought Record Diary Period Header + Export Controls */}
      <section className="rounded-3xl border border-[#E4E8F2] bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4F46E5] to-[#0D9488] text-white shadow-xs">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-play text-xl sm:text-2xl font-bold text-[#171D2E]">
                Thought Record Diary
              </h2>
              <p className="text-xs text-[#4E5A78]">
                ติดตามแนวโน้มอารมณ์และส่งออกบันทึกสำหรับผู้เชี่ยวชาญ
              </p>
            </div>
          </div>

          <div className="no-print grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center shrink-0">
            <button
              type="button"
              onClick={openTxtExportModal}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#6366F1] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-95"
            >
              <FileText className="h-4 w-4 shrink-0" />
              <span>ส่งออก .TXT</span>
            </button>
            {!isGuestMode && !hideGmailExport && (
              <button
                type="button"
                onClick={openGmailConfirmModal}
                disabled={summary.filtered.length === 0}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#4F46E5]/30 bg-[#EEF2FF] px-3.5 py-2 text-xs font-semibold text-[#4338CA] hover:bg-[#E0E7FF] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Mail className="h-4 w-4 shrink-0" />
                <span>ส่งเข้า Gmail</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              disabled={summary.filtered.length === 0}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E4E8F2] bg-[#F8F9FE] px-3.5 py-2 text-xs font-medium text-[#171D2E] hover:bg-[#EEF2FF] disabled:opacity-50"
            >
              <Printer className="h-4 w-4 shrink-0 text-[#4F46E5]" />
              <span>พิมพ์ / PDF</span>
            </button>
          </div>
        </div>

        {gmailSuccessMsg && (
          <div className="no-print mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#99F6E4] bg-[#F0FDFA] px-4 py-3 text-xs font-medium text-[#0F766E]">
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

        {/* Weekly / Monthly Table Switcher ONLY */}
        <div className="no-print mt-5 flex flex-col gap-3 border-t border-[#E4E8F2] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E4E8F2] bg-[#F8F9FE] p-1">
            {(['weekly', 'monthly'] as DiaryPeriod[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPeriodMode(key)}
                className={`min-h-[36px] rounded-lg px-4 py-1.5 text-xs font-medium transition-colors ${
                  period === key
                    ? 'bg-[#4F46E5] text-white'
                    : 'text-[#4E5A78] hover:text-[#171D2E]'
                }`}
              >
                {PERIOD_LABELS[key]}
              </button>
            ))}
          </div>

          {period === 'weekly' ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => stepWeek(-1)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E4E8F2] bg-white px-2.5 text-xs font-medium text-[#334155] hover:bg-[#EEF2FF]"
                aria-label="สัปดาห์ก่อนหน้า"
              >
                <ChevronLeft className="h-4 w-4" />
                7 วันก่อน
              </button>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#EEF2FF] px-3 py-1.5 text-xs font-semibold text-[#4338CA] tabular-nums">
                <Calendar className="h-3.5 w-3.5" />
                {formatThaiDateShort(normStart)} – {formatThaiDateShort(normEnd)}
              </span>
              <button
                type="button"
                onClick={() => stepWeek(1)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E4E8F2] bg-white px-2.5 text-xs font-medium text-[#334155] hover:bg-[#EEF2FF]"
                aria-label="สัปดาห์ถัดไป"
              >
                ถัดไป
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSelectMonth(shiftYearMonth(selectedMonth, -1))}
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[#E4E8F2] bg-white text-[#334155] hover:bg-[#EEF2FF]"
                aria-label="เดือนก่อนหน้า"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => handleSelectMonth(e.target.value)}
                className="min-h-[36px] rounded-lg border border-[#E4E8F2] bg-white px-2.5 text-xs font-medium text-[#171D2E]"
              />
              <button
                type="button"
                onClick={() => handleSelectMonth(shiftYearMonth(selectedMonth, 1))}
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[#E4E8F2] bg-white text-[#334155] hover:bg-[#EEF2FF]"
                aria-label="เดือนถัดไป"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Print-only Date Range Header */}
        <div className="hidden print-only mt-3 text-xs text-[#4E5A78]">
          ช่วงวันที่: {formatThaiDateShort(normStart)} – {formatThaiDateShort(normEnd)} ({activePeriodLabel})
        </div>

        {/* Aggregated Insights Overview */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-[#EEF2FF] p-4">
            <div className="text-xs font-semibold text-[#4338CA]">บันทึกในช่วงนี้</div>
            <div className="font-play mt-1 text-2xl font-bold text-[#171D2E] tabular-nums">
              {summary.filtered.length} <span className="text-sm font-normal text-[#4E5A78]">รายการ</span>
            </div>
            <div className="mt-0.5 text-[11px] text-[#4E5A78] tabular-nums">
              รวม {summary.uniqueDaysCount} วันที่มีการบันทึก
            </div>
          </div>

          <div className="rounded-2xl bg-[#FFFBEB] p-4">
            <div className="text-xs font-semibold text-[#D97706]">อารมณ์ที่พบบ่อย & คะแนนเฉลี่ย</div>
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

          <div className="rounded-2xl bg-[#F0FDFA] p-4">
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

        {/* Real-Data Mood Visualizations (Trend Chart + Top Emotion Bars) */}
        {summary.filtered.length > 0 && (
          <div className="no-print mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Emotion Intensity Trend SVG */}
            <div className="rounded-2xl border border-[#E4E8F2] bg-[#F8F9FE] p-4 lg:col-span-7">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="font-play text-xs sm:text-sm font-bold text-[#171D2E]">
                  กราฟแนวโน้มระดับอารมณ์ (/10)
                </h3>
                <span className="text-[11px] text-[#4E5A78] tabular-nums">
                  {emotionTrendPoints.length > 0
                    ? `${emotionTrendPoints.length} รายการที่มีคะแนน`
                    : 'ยังไม่มีคะแนน'}
                </span>
              </div>

              {emotionTrendPoints.length > 0 ? (
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox="0 0 460 155"
                    className="h-36 w-full min-w-[320px] select-none"
                    role="img"
                    aria-label="กราฟแสดงแนวโน้มคะแนนอารมณ์เต็ม 10 ตามลำดับเวลา"
                  >
                    <defs>
                      <linearGradient id="diaryTrendArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.24" />
                        <stop offset="100%" stopColor="#4F46E5" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal Reference Grid (0, 5, 10) */}
                    {[
                      { val: 10, y: 20 },
                      { val: 5, y: 70 },
                      { val: 0, y: 120 },
                    ].map((g) => (
                      <g key={g.val}>
                        <line
                          x1="34"
                          y1={g.y}
                          x2="442"
                          y2={g.y}
                          stroke="#E4E8F2"
                          strokeWidth="1"
                          strokeDasharray={g.val === 5 ? '3 3' : undefined}
                        />
                        <text x="26" y={g.y + 4} textAnchor="end" fontSize="10" fill="#64748B">
                          {g.val}
                        </text>
                      </g>
                    ))}

                    {(() => {
                      const padLeft = 52;
                      const padRight = 426;
                      const usableW = padRight - padLeft;
                      const coords = emotionTrendPoints.map((pt, i) => {
                        const x =
                          emotionTrendPoints.length === 1
                            ? (padLeft + padRight) / 2
                            : padLeft + (i / (emotionTrendPoints.length - 1)) * usableW;
                        const y = 120 - (Math.max(0, Math.min(10, pt.avg10)) / 10) * 100;
                        return { ...pt, x, y };
                      });

                      const linePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
                      const areaPath =
                        coords.length > 1
                          ? `M ${coords[0].x} 120 L ${coords.map((c) => `${c.x} ${c.y}`).join(' L ')} L ${coords[coords.length - 1].x} 120 Z`
                          : '';

                      return (
                        <>
                          {coords.length > 1 && (
                            <>
                              <path d={areaPath} fill="url(#diaryTrendArea)" />
                              <polyline
                                fill="none"
                                stroke="#4F46E5"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                points={linePoints}
                              />
                            </>
                          )}
                          {coords.map((c, idx) => (
                            <g key={c.id}>
                              <circle
                                cx={c.x}
                                cy={c.y}
                                r="5.5"
                                fill="#FFFFFF"
                                stroke={c.avg10 >= 7 ? '#E11D48' : c.avg10 >= 4 ? '#F59E0B' : '#0D9488'}
                                strokeWidth="3"
                              />
                              <text
                                x={c.x}
                                y={Math.max(12, c.y - 9)}
                                textAnchor="middle"
                                fontSize="10"
                                fontWeight="700"
                                fill="#171D2E"
                              >
                                {c.avg10}
                              </text>
                              {(coords.length <= 7 || idx === 0 || idx === coords.length - 1 || idx % 2 === 0) && (
                                <text
                                  x={c.x}
                                  y="142"
                                  textAnchor="middle"
                                  fontSize="9.5"
                                  fill="#4E5A78"
                                >
                                  {c.shortDate}
                                </text>
                              )}
                            </g>
                          ))}
                        </>
                      );
                    })()}
                  </svg>
                </div>
              ) : (
                <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-[#E4E8F2] bg-white px-4 text-center text-xs text-[#64748B]">
                  ยังไม่มีคะแนนอารมณ์ (/10) ในช่วงเวลานี้ — เพิ่มคะแนนได้ในหน้าเรียบเรียงหรือกรอก Diary
                </div>
              )}
            </div>

            {/* Emotion Frequency & Intensity Bars */}
            <div className="rounded-2xl border border-[#E4E8F2] bg-[#F8F9FE] p-4 lg:col-span-5">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="font-play text-xs sm:text-sm font-bold text-[#171D2E]">
                  สัดส่วนอารมณ์ที่พบ
                </h3>
                <span className="text-[11px] text-[#4E5A78]">
                  ความถี่ & ค่าเฉลี่ย
                </span>
              </div>

              {summary.topEmotions.length > 0 ? (
                <div className="space-y-2.5">
                  {summary.topEmotions.slice(0, 4).map((e, i) => {
                    const widthPct = Math.max(12, Math.round((e.count / maxEmotionCount) * 100));
                    const barColors = [
                      'bg-gradient-to-r from-[#4F46E5] to-[#7C3AED]',
                      'bg-gradient-to-r from-[#0D9488] to-[#14B8A6]',
                      'bg-gradient-to-r from-[#F59E0B] to-[#F97316]',
                      'bg-gradient-to-r from-[#FB7185] to-[#E11D48]',
                    ];
                    return (
                      <div key={e.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="font-semibold text-[#171D2E] truncate">{e.label}</span>
                          <span className="text-[11px] text-[#4E5A78] shrink-0">
                            {e.count} ครั้ง
                            {e.avgScore10 !== null ? ` · ${e.avgScore10}/10` : ''}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#E4E8F2]">
                          <div
                            className={`h-full rounded-full ${barColors[i % barColors.length]}`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-[#E4E8F2] bg-white px-4 text-center text-xs text-[#64748B]">
                  ยังไม่มีข้อมูลอารมณ์ในช่วงวันที่เลือก
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Weekly / Monthly Thought Record Diary Table (Original Daily Form Columns) */}
      {summary.filtered.length === 0 ? (
        <div className="rounded-3xl border border-[#E4E8F2] bg-white p-6 text-center text-sm text-[#4E5A78]">
          ไม่พบบันทึกใน{period === 'weekly' ? 'สัปดาห์นี้' : 'เดือนนี้'} ({formatThaiDateShort(normStart)} – {formatThaiDateShort(normEnd)}) — ลองเลื่อนสัปดาห์/เดือนด้านบน
        </div>
      ) : (
        <div className="space-y-4">
          {/* Mobile-Friendly Diary Cards (hidden on md+ and print) */}
          <div className="no-print space-y-3 md:hidden">
            {summary.filtered.map((entry, idx) => {
              const dateLabel = new Date(entry.createdAt).toLocaleString('th-TH', {
                dateStyle: 'short',
                timeStyle: 'short',
              });
              const isDirect = entry.entrySource === 'direct_thought_record';
              const therapistNote = entry.noteForTherapist || entry.cbt.gentle_next_step;
              const empathicText = entry.cbt.empathic_reflection;

              return (
                <article
                  key={`mobile-${entry.id}`}
                  className={`rounded-3xl border p-4 shadow-sm space-y-3 ${
                    isDirect
                      ? 'border-[#99F6E4] bg-[#F0FDFA]/70'
                      : 'border-[#E4E8F2] bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 border-b border-[#EEF2F7] pb-2.5">
                    <div>
                      <div className="text-xs font-bold text-[#171D2E] tabular-nums">
                        #{idx + 1} · {dateLabel}
                      </div>
                      {isDirect && (
                        <span className="mt-1 inline-block rounded-md bg-[#CCFBF1] px-2 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                          บันทึกตรงถึงผู้บำบัด
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => downloadPlainText(entry)}
                        aria-label="ส่งออกรายการนี้เป็น .TXT"
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#E4E8F2] bg-white px-3 py-1.5 text-xs font-medium text-[#171D2E] hover:bg-[#EEF2FF]"
                      >
                        <FileText className="h-3.5 w-3.5 text-[#4F46E5]" />
                        .TXT
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry.id)}
                        aria-label="ลบบันทึกนี้"
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#FECACA] bg-white text-[#B91C1C] hover:bg-[#FEF2F2]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs leading-relaxed">
                    <div>
                      <span className="font-semibold text-[#4F46E5]">1. สถานการณ์: </span>
                      <span className="text-[#171D2E]">
                        {entry.cbt.situation || 'ยังไม่ระบุ'}
                      </span>
                    </div>

                    <div>
                      <span className="font-semibold text-[#6366F1]">2. ความคิด: </span>
                      <span className="text-[#171D2E]">
                        {entry.cbt.automatic_thoughts || 'ยังไม่ระบุ'}
                      </span>
                      {entry.cbt.thought_belief_percent !== null &&
                        entry.cbt.thought_belief_percent !== undefined && (
                          <span className="ml-1.5 font-semibold text-[#4F46E5]">
                            (เชื่อ {entry.cbt.thought_belief_percent}%)
                          </span>
                        )}
                      {entry.cbt.cognitive_biases && entry.cbt.cognitive_biases.length > 0 && (
                        <div className="mt-0.5 font-medium text-[#E11D48]">
                          อคติ:{' '}
                          {entry.cbt.cognitive_biases
                            .map((b) => b.name_th.split('(')[0].trim())
                            .join(', ')}
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="font-semibold text-[#D97706]">3. ความรู้สึก: </span>
                      <span className="text-[#171D2E] tabular-nums">
                        {entry.cbt.emotions.length > 0
                          ? entry.cbt.emotions.map((e) => formatEmotionLabel(e)).join(', ')
                          : 'ยังไม่ระบุ'}
                      </span>
                    </div>

                    {(entry.cbt.physical_sensations || entry.cbt.behaviors_or_urges) && (
                      <div className="grid grid-cols-1 gap-1.5 pt-0.5">
                        {entry.cbt.physical_sensations && (
                          <div>
                            <span className="font-semibold text-[#0F766E]">4. อาการกาย: </span>
                            <span className="text-[#334155]">
                              {entry.cbt.physical_sensations}
                            </span>
                          </div>
                        )}
                        {entry.cbt.behaviors_or_urges && (
                          <div>
                            <span className="font-semibold text-[#5B21B6]">5. พฤติกรรม: </span>
                            <span className="text-[#334155]">
                              {entry.cbt.behaviors_or_urges}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {(empathicText || therapistNote) && (
                      <div className="rounded-2xl border border-[#E8EDF7] bg-[#F8FAFD] p-3 space-y-1">
                        {empathicText && (
                          <p className="text-[#4A5873]">
                            <strong className="text-[#162033]">สะท้อนใจ: </strong>
                            {empathicText}
                          </p>
                        )}
                        {therapistNote && (
                          <p className="text-[#0F766E]">
                            <strong>ถึงผู้บำบัด / ก้าวเล็กๆ: </strong>
                            {therapistNote}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="hidden md:block print:block overflow-x-auto rounded-3xl border border-[#E4E8F2] bg-white shadow-sm">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="border-b border-[#EAEEF8] bg-[#F8F9FE] text-[#4E5A78]">
                <tr>
                  <th className="px-4 py-3.5 font-semibold">วัน-เวลา</th>
                  <th className="px-4 py-3.5 font-semibold">1. สถานการณ์</th>
                  <th className="px-4 py-3.5 font-semibold">2. ความคิดอัตโนมัติ / อคติ</th>
                  <th className="px-4 py-3.5 font-semibold">3. ความรู้สึก (/10)</th>
                  <th className="px-4 py-3.5 font-semibold">4. อาการทางกาย</th>
                  <th className="px-4 py-3.5 font-semibold">5. พฤติกรรม / แรงกระตุ้น</th>
                  <th className="px-4 py-3.5 font-semibold">6. สะท้อนใจ / ถึงผู้บำบัด</th>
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
                  const empathicText = entry.cbt.empathic_reflection;

                  return (
                    <tr
                      key={entry.id}
                      className={`align-top ${isDirect ? 'bg-[#F0FDFA]/55 hover:bg-[#CCFBF1]/35' : 'hover:bg-[#F8F9FE]'}`}
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap tabular-nums text-[#4E5A78]">
                        <div>
                          <span className="mr-1 font-semibold text-[#64748B]">#{idx + 1}</span>
                          {dateLabel}
                        </div>
                        {isDirect && (
                          <div className="mt-1 inline-block rounded-md bg-[#CCFBF1] px-1.5 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                            บันทึกตรงถึงผู้บำบัด
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 max-w-[160px] leading-relaxed">
                        {entry.cbt.situation || <span className="text-[#94A3B8]">ยังไม่ระบุ</span>}
                      </td>
                      <td className="px-4 py-3.5 max-w-[190px] leading-relaxed">
                        <div>
                          {entry.cbt.automatic_thoughts || (
                            <span className="text-[#94A3B8]">ยังไม่ระบุ</span>
                          )}
                        </div>
                        {entry.cbt.thought_belief_percent !== null &&
                          entry.cbt.thought_belief_percent !== undefined && (
                            <div className="mt-1 text-[11px] font-medium text-[#4F46E5]">
                              เชื่อความคิดนี้ {entry.cbt.thought_belief_percent}%
                            </div>
                          )}
                        {entry.cbt.cognitive_biases && entry.cbt.cognitive_biases.length > 0 && (
                          <div className="mt-1 text-[11px] font-medium text-[#E11D48]">
                            อคติ:{' '}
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
                      <td className="px-4 py-3.5 max-w-[140px] leading-relaxed text-[#4E5A78]">
                        {entry.cbt.physical_sensations || (
                          <span className="text-[#94A3B8]">ยังไม่ระบุ</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 max-w-[150px] leading-relaxed text-[#171D2E]">
                        {entry.cbt.behaviors_or_urges || (
                          <span className="text-[#94A3B8]">ยังไม่ระบุ</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 max-w-[190px] leading-relaxed text-[#171D2E]">
                        {empathicText && (
                          <div className="text-[#4E5A78]">{empathicText}</div>
                        )}
                        {therapistNote ? (
                          <div className={empathicText ? 'mt-1 font-medium text-[#171D2E]' : ''}>
                            {therapistNote}
                          </div>
                        ) : (
                          !empathicText && <span className="text-[#94A3B8]">ยังไม่ระบุ</span>
                        )}
                      </td>
                      <td className="no-print px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => downloadPlainText(entry)}
                            title="ส่งออกรายการนี้เป็น .TXT"
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E4E8F2] bg-white px-2.5 py-1 text-xs text-[#171D2E] hover:bg-[#EEF2FF]"
                          >
                            <FileText className="h-3.5 w-3.5 text-[#4F46E5]" />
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

      {/* Export .TXT Table Modal with Date Range Picker */}
      {showTxtExportModal && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="txt-export-title"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-[#E4E8F2] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#4F46E5]">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="txt-export-title" className="font-play text-lg font-bold text-[#171D2E]">
                    ส่งออกตาราง Thought Record (.TXT)
                  </h3>
                  <p className="text-xs text-[#4E5A78]">
                    เลือกช่วงวันที่ที่ต้องการรวมเป็นตารางทุกวันที่บันทึก
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTxtExportModal(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick Presets */}
            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setExportStartDate(normStart);
                  setExportEndDate(normEnd);
                }}
                className="rounded-lg border border-[#E4E8F2] bg-[#F8F9FE] px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#EEF2FF]"
              >
                ช่วงที่แสดงอยู่
              </button>
              <button
                type="button"
                onClick={() => {
                  const end = latestDay > todayKey ? latestDay : todayKey;
                  setExportStartDate(addDaysToKey(end, -6));
                  setExportEndDate(end);
                }}
                className="rounded-lg border border-[#E4E8F2] bg-[#F8F9FE] px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#EEF2FF]"
              >
                7 วันล่าสุด (รายสัปดาห์)
              </button>
              <button
                type="button"
                onClick={() => {
                  const bounds = getMonthBounds(defaultEnd.slice(0, 7));
                  setExportStartDate(bounds.start);
                  setExportEndDate(bounds.end);
                }}
                className="rounded-lg border border-[#E4E8F2] bg-[#F8F9FE] px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#EEF2FF]"
              >
                เดือนนี้ (รายเดือน)
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportStartDate(earliestDay);
                  setExportEndDate(latestDay);
                }}
                className="rounded-lg border border-[#4F46E5]/30 bg-[#EEF2FF] px-3 py-1.5 text-xs font-semibold text-[#4F46E5] hover:bg-[#E0E7FF]"
              >
                ทุกวันที่บันทึก ({entries.length} รายการ)
              </button>
            </div>

            {/* Date Range Inputs */}
            <div className="mt-3 grid grid-cols-1 gap-3 rounded-2xl border border-[#EAEEF8] bg-[#F8F9FE] p-3.5 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[#171D2E]">
                ตั้งแต่วันที่
                <input
                  type="date"
                  value={exportStartDate}
                  onChange={(e) => setExportStartDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E4E8F2] bg-white px-3 py-2 text-xs text-[#171D2E]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#171D2E]">
                ถึงวันที่
                <input
                  type="date"
                  value={exportEndDate}
                  onChange={(e) => setExportEndDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E4E8F2] bg-white px-3 py-2 text-xs text-[#171D2E]"
                />
              </label>
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-[#4E5A78] tabular-nums">
              <span>
                ช่วงที่จะส่งออก: <strong className="text-[#171D2E]">{formatThaiDateShort(exportStartDate <= exportEndDate ? exportStartDate : exportEndDate)} – {formatThaiDateShort(exportStartDate <= exportEndDate ? exportEndDate : exportStartDate)}</strong>
              </span>
              <span className="font-semibold text-[#4F46E5]">
                {exportSummary.uniqueDaysCount} วัน · {exportSummary.filtered.length} รายการ
              </span>
            </div>

            {/* Live Table Preview */}
            <pre className="mt-2.5 max-h-64 overflow-auto whitespace-pre rounded-2xl border border-[#EAEEF8] bg-[#0F172A] p-3.5 font-mono text-[11px] leading-relaxed text-[#E2E8F0]">
              {exportPreviewText}
            </pre>

            <div className="mt-4 flex flex-col-reverse gap-2.5 border-t border-[#EAEEF8] pt-4 sm:flex-row sm:items-center sm:justify-end">
              <button
                type="button"
                onClick={() => setShowTxtExportModal(false)}
                className="min-h-[44px] rounded-xl border border-[#E4E8F2] bg-white px-4 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8F9FE]"
              >
                ปิด
              </button>
              <button
                type="button"
                disabled={exportSummary.filtered.length === 0}
                onClick={() => {
                  downloadDiaryReport(
                    'ตารางรวมตามช่วงวันที่เลือก',
                    exportStartDate,
                    exportEndDate,
                    exportSummary
                  );
                  setShowTxtExportModal(false);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-5 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:cursor-not-allowed disabled:bg-[#CBD5E1] disabled:from-[#CBD5E1] disabled:to-[#CBD5E1]"
              >
                <Download className="h-4 w-4" />
                ดาวน์โหลดตาราง .TXT ({exportSummary.filtered.length} รายการ)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal for Gmail Send */}
      {!isGuestMode && !hideGmailExport && showGmailModal && (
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
                    ส่งตารางผ่าน Gmail
                  </h3>
                  <p className="text-xs text-[#4A5873]">
                    ตรวจสอบอีเมลผู้รับและตารางที่จะส่ง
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

            {(!googleUser || !hasGmailToken) && onRequestGoogleSignIn && (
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
                <pre className="mt-1.5 max-h-48 overflow-auto whitespace-pre rounded-xl border border-[#E2E8F5] bg-[#F8FAFD] p-3 font-mono text-[11px] leading-relaxed text-[#334155]">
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
