import type {
  CbtReflectionResult,
  DeidEntity,
  DeidEntityType,
  DeidResult,
} from '../types/cbt';

interface MatchCandidate {
  start: number;
  end: number;
  original: string;
  type: DeidEntityType;
  pass: 1 | 2;
}

const REGEX_PATTERNS: { type: DeidEntityType; regex: RegExp; pass: 1 | 2 }[] = [
  // 13-digit Thai National ID (with or without dashes)
  {
    type: 'THAI_ID',
    regex: /\b\d{1}[-\s]?\d{4}[-\s]?\d{5}[-\s]?\d{2}[-\s]?\d{1}\b/g,
    pass: 1,
  },
  // Email addresses
  {
    type: 'EMAIL',
    regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    pass: 1,
  },
  // Thai Phone numbers (08x, 09x, 06x, 02x)
  {
    type: 'PHONE',
    regex: /(?:\+66|0)[-\s]?[2689]\d{1}[-\s]?\d{3,4}[-\s]?\d{4}/g,
    pass: 1,
  },
  // Line ID patterns
  {
    type: 'LINE_ID',
    regex: /(?:line\s*(?:id)?\s*[:：]?\s*|ไอดีไลน์\s*[:：]?\s*|ไลน์\s*[:：]\s*|@)[a-zA-Z0-9._-]{3,25}/gi,
    pass: 1,
  },
  // Thai Addresses (บ้านเลขที่, ซอย, ถนน, แขวง, เขต, ตำบล, อำเภอ, จังหวัด, รหัสไปรษณีย์)
  {
    type: 'ADDRESS',
    regex: /(?:บ้านเลขที่\s*\d+(?:\/\d+)?|(?:ซอย|ซ\.|ถนน|ถ\.|แขวง|เขต|ตำบล|ต\.|อำเภอ|อ\.|จังหวัด|จ\.)\s*[\u0E00-\u0E7F0-9a-zA-Z.-]{2,22})/g,
    pass: 1,
  },
  // Thai Organizations, Schools, Workplaces, Hospitals
  {
    type: 'ORG',
    regex: /(?:บริษัท|โรงเรียน|ร\.ร\.|มหาวิทยาลัย|ม\.|คณะ|แผนก|ฝ่าย|โรงพยาบาล|รพ\.|ห้าง|ธนาคาร)\s*[\u0E00-\u0E7FA-Za-z0-9.&-]{2,28}/g,
    pass: 1,
  },
  // Thai Locations / Condos / Villages
  {
    type: 'LOC',
    regex: /(?:คอนโด|หมู่บ้าน|หอพัก|อพาร์ตเมนต์|สถานี|ตลาด|สาขา)\s*[\u0E00-\u0E7FA-Za-z0-9.-]{2,24}/g,
    pass: 1,
  },
  // Thai Honorifics + Person Names (Pass 1 Thai NER heuristic)
  {
    type: 'PERSON',
    regex: /(?:คุณ|นาย|นางสาว|น\.ส\.|นาง|ดร\.|อาจารย์|อ\.|หมอ|พญ\.|นพ\.|พี่|น้อง|บอส|หัวหน้า|เพื่อนชื่อ|แฟนชื่อ|ชื่อเล่น)\s*[\u0E00-\u0E7FA-Za-z]{2,20}(?:\s+[\u0E00-\u0E7FA-Za-z]{2,20})?/g,
    pass: 1,
  },
  // Pass 2: Quasi-identifiers (specific age, birthday, unique job title)
  {
    type: 'QUASI',
    regex: /(?:อายุ\s*\d{1,3}\s*ปี|เกิดวันที่\s*\d{1,2}\s*[\u0E00-\u0E7F0-9/.-]{2,15}|ตำแหน่ง\s*[\u0E00-\u0E7FA-Za-z]{3,24})/g,
    pass: 2,
  },
];

/**
 * On-Device De-identification & Thai NER (Pass 1 + Pass 2 + Custom Words).
 * Stores pseudonym mapping strictly in RAM (returned object, never persisted to cloud).
 */
export function deidentifyThaiText(
  rawText: string,
  options?: {
    customMaskedWords?: string[];
    ignoredOriginals?: string[];
    enableSecondPass?: boolean;
  }
): DeidResult {
  const enableSecondPass = options?.enableSecondPass ?? true;
  const ignoredSet = new Set((options?.ignoredOriginals ?? []).map((s) => s.trim()));
  const candidates: MatchCandidate[] = [];

  for (const rule of REGEX_PATTERNS) {
    if (rule.pass === 2 && !enableSecondPass) continue;
    const regex = new RegExp(rule.regex.source, rule.regex.flags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(rawText)) !== null) {
      const original = match[0].trim();
      if (!original || ignoredSet.has(original)) continue;
      candidates.push({
        start: match.index,
        end: match.index + match[0].length,
        original: match[0],
        type: rule.type,
        pass: rule.pass,
      });
    }
  }

  // Add user-selected custom words from Preview UI
  if (options?.customMaskedWords?.length) {
    for (const word of options.customMaskedWords) {
      const clean = word.trim();
      if (!clean || ignoredSet.has(clean)) continue;
      let idx = rawText.indexOf(clean);
      while (idx !== -1) {
        candidates.push({
          start: idx,
          end: idx + clean.length,
          original: clean,
          type: 'CUSTOM',
          pass: 1,
        });
        idx = rawText.indexOf(clean, idx + clean.length);
      }
    }
  }

  // Sort by start index, longest match first for overlaps
  candidates.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));

  const nonOverlapping: MatchCandidate[] = [];
  let lastEnd = 0;
  for (const c of candidates) {
    if (c.start >= lastEnd) {
      nonOverlapping.push(c);
      lastEnd = c.end;
    }
  }

  const counters: Record<DeidEntityType, number> = {
    PERSON: 0,
    ORG: 0,
    LOC: 0,
    PHONE: 0,
    THAI_ID: 0,
    LINE_ID: 0,
    EMAIL: 0,
    ADDRESS: 0,
    QUASI: 0,
    CUSTOM: 0,
  };

  const originalToToken = new Map<string, string>();
  const mappingTable: Record<string, string> = {};
  const entities: DeidEntity[] = [];

  let cursor = 0;
  let anonymizedText = '';

  for (const c of nonOverlapping) {
    anonymizedText += rawText.slice(cursor, c.start);
    const trimmedOrig = c.original.trim();
    let token = originalToToken.get(trimmedOrig);
    if (!token) {
      counters[c.type] += 1;
      token = `[${c.type}_${counters[c.type]}]`;
      originalToToken.set(trimmedOrig, token);
      mappingTable[token] = trimmedOrig;
    }

    const leadingSpace = c.original.match(/^\s*/)?.[0] ?? '';
    const trailingSpace = c.original.match(/\s*$/)?.[0] ?? '';
    anonymizedText += `${leadingSpace}${token}${trailingSpace}`;

    entities.push({
      id: `${c.type}_${c.start}_${c.end}`,
      token,
      type: c.type,
      original: trimmedOrig,
      start: c.start,
      end: c.end,
      pass: c.pass,
    });

    cursor = c.end;
  }

  anonymizedText += rawText.slice(cursor);

  return {
    anonymizedText,
    entities,
    mappingTable,
    piiCount: entities.length,
  };
}

/**
 * Local-only Re-hydration: replaces [PERSON_1], [ORG_1] etc. back into real words
 * ONLY inside the user's browser RAM/local encrypted view.
 */
export function rehydrateText(
  text: string,
  mappingTable: Record<string, string>
): string {
  let result = text;
  for (const [token, original] of Object.entries(mappingTable)) {
    result = result.split(token).join(original);
  }
  return result;
}

export function rehydrateCbtResult(
  cbt: CbtReflectionResult,
  mappingTable: Record<string, string>
): CbtReflectionResult {
  return {
    ...cbt,
    situation: rehydrateText(cbt.situation, mappingTable),
    automatic_thoughts: rehydrateText(cbt.automatic_thoughts, mappingTable),
    cognitive_biases: cbt.cognitive_biases?.map((b) => ({
      name_th: rehydrateText(b.name_th, mappingTable),
      clue_from_text: rehydrateText(b.clue_from_text, mappingTable),
      gentle_reframe_question: rehydrateText(b.gentle_reframe_question, mappingTable),
    })),
    physical_sensations: rehydrateText(cbt.physical_sensations, mappingTable),
    behaviors_or_urges: rehydrateText(cbt.behaviors_or_urges, mappingTable),
    empathic_reflection: rehydrateText(cbt.empathic_reflection, mappingTable),
    gentle_next_step: rehydrateText(cbt.gentle_next_step, mappingTable),
    story_theme: cbt.story_theme
      ? {
          ...cbt.story_theme,
          title_th: rehydrateText(cbt.story_theme.title_th, mappingTable),
          mood_caption_th: rehydrateText(cbt.story_theme.mood_caption_th, mappingTable),
        }
      : undefined,
    emotions: cbt.emotions.map((e) => ({
      ...e,
      label: rehydrateText(e.label, mappingTable),
    })),
  };
}

export const ENTITY_TYPE_LABELS_TH: Record<DeidEntityType, string> = {
  PERSON: 'ชื่อบุคคล',
  ORG: 'องค์กร/สถานศึกษา',
  LOC: 'สถานที่',
  PHONE: 'เบอร์โทรศัพท์',
  THAI_ID: 'เลขบัตรประชาชน',
  LINE_ID: 'Line ID',
  EMAIL: 'อีเมล',
  ADDRESS: 'ที่อยู่',
  QUASI: 'ข้อมูลกึ่งระบุตัวตน',
  CUSTOM: 'คำที่ปิดบังเพิ่ม',
};
