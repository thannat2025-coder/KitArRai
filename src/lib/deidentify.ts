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
  pass: 1 | 2 | 'manual';
  corePersonName?: string;
}

interface TextSegment {
  segment: string;
  index: number;
  isWordLike: boolean;
}

const EXISTING_TOKEN_REGEX =
  /\[(?:PERSON|ORG|LOC|PHONE|THAI_ID|LINE_ID|EMAIL|ADDRESS|QUASI|CUSTOM)_\d+\]/g;

// Common Thai words that must NOT be treated as a person's name or surname
const THAI_NON_NAME_STOPWORDS = new Set([
  'ครับ', 'ค่ะ', 'คะ', 'จ้ะ', 'จ้า', 'นะ', 'น่ะ', 'สิ', 'เถอะ', 'เลย', 'มาก', 'น้อย',
  'ที่สุด', 'กว่า', 'ด้วย', 'กัน', 'เอง', 'จริง', 'จริงๆ', 'บ้าง', 'แหละ', 'ล่ะ',
  'ที่', 'ซึ่ง', 'อัน', 'ว่า', 'กับ', 'และ', 'หรือ', 'แต่', 'เพราะ', 'ถ้า', 'หาก',
  'แม้', 'จน', 'ตั้ง', 'ตั้งแต่', 'ถึง', 'จาก', 'ใน', 'บน', 'ใต้', 'ข้าง', 'หน้า',
  'หลัง', 'ของ', 'ให้', 'เพื่อ', 'สำหรับ', 'โดย', 'เกี่ยวกับ', 'เรื่อง', 'แบบ', 'อย่าง',
  'ก็', 'ยัง', 'เพิ่ง', 'กำลัง', 'จะ', 'ต้อง', 'ควร', 'อาจ', 'อยาก', 'ไม่อยาก',
  'ไม่', 'ไม่ได้', 'ได้', 'มี', 'ไม่มี', 'เป็น', 'อยู่', 'คือ', 'โดน', 'ถูก',
  'ทำ', 'ทำงาน', 'พูด', 'คุย', 'บอก', 'ถาม', 'ทัก', 'เรียก', 'ด่า', 'ดุ', 'บ่น',
  'ชม', 'ช่วย', 'ขอ', 'เอา', 'มา', 'ไป', 'กลับ', 'เดิน', 'นั่ง', 'นอน', 'กิน',
  'ดื่ม', 'อ่าน', 'เขียน', 'ส่ง', 'รับ', 'ดู', 'ฟัง', 'เห็น', 'เจอ', 'พบ', 'หา',
  'รอ', 'คิด', 'รู้สึก', 'เครียด', 'กังวล', 'เศร้า', 'เหงา', 'โกรธ', 'กลัว', 'ห่วง',
  'เหนื่อย', 'ท้อ', 'เสียใจ', 'ดีใจ', 'สบายใจ', 'ใจดี', 'ใจร้าย', 'ใจสั่น', 'ปวด',
  'ผม', 'ฉัน', 'ดิฉัน', 'หนู', 'เรา', 'เขา', 'เธอ', 'มัน', 'ใคร', 'อะไร', 'ไหน',
  'นี้', 'นั้น', 'โน้น', 'นี่', 'นั่น', 'วันนี้', 'พรุ่งนี้', 'เมื่อวาน', 'ตอน', 'เวลา',
  'วัน', 'เดือน', 'ปี', 'สัปดาห์', 'เช้า', 'สาย', 'บ่าย', 'เย็น', 'ค่ำ', 'ดึก', 'คืน',
  'คน', 'ผู้', 'พวก', 'ทุก', 'บาง', 'หลาย', 'ทั้ง', 'หมด', 'เดียว',
  'แม่', 'พ่อ', 'พี่', 'น้อง', 'ลูก', 'แฟน', 'เพื่อน', 'สามี', 'ภรรยา', 'ครอบครัว',
  'สาว', 'ชาย', 'เขย', 'สะใภ้', 'เลี้ยง', 'แท้', 'เก่า', 'ใหม่', 'สนิท', 'ร่วมงาน',
  'หัวหน้า', 'ลูกน้อง', 'บอส', 'ผู้จัดการ', 'พนักงาน', 'ครู', 'หมอ', 'อาจารย์',
  'แผนก', 'ฝ่าย', 'บริษัท', 'โรงเรียน', 'มหาวิทยาลัย', 'คณะ', 'โรงพยาบาล', 'คลินิก',
  'บ้าน', 'ห้อง', 'คอนโด', 'หมู่บ้าน', 'หอพัก', 'ร้าน', 'ห้าง', 'ธนาคาร', 'ตลาด',
  'เสียง', 'ไฟล์', 'ช่อง', 'หัวข้อ', 'ชื่อ', 'นามสกุล', 'อายุ', 'เบอร์', 'ไลน์', 'อีเมล',
  'ส่งสัญญาณ', 'สัญญาณ', 'อาการ', 'ร่างกาย', 'จิตใจ', 'ความรู้สึก', 'ความคิด', 'เหตุการณ์',
  'อารมณ์', 'ปัญหา', 'งาน', 'กำลังใจ', 'ตัวเอง', 'น่าจะ', 'เคย', 'ลอง', 'สักครู่', 'เบาๆ',
  'ๆ', 'ฯลฯ',
]);

const EN_NON_NAME_STOPWORDS = new Set([
  'thought', 'record', 'safe', 'place', 'google', 'gmail', 'gemini', 'kitarrai',
  'line', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
  'september', 'october', 'november', 'december', 'cbt', 'diary', 'weekly', 'monthly',
  'cloud', 'local', 'device', 'superadmin', 'admin', 'pdf', 'txt',
  'fortune', 'telling', 'mind', 'reading', 'catastrophizing', 'thinking', 'all', 'nothing',
  'black', 'white', 'overgeneralization', 'emotional', 'reasoning', 'labeling',
  'personalization', 'magnification', 'minimization', 'jumping', 'conclusions',
  'should', 'statements', 'mental', 'filter', 'discounting', 'positive', 'cognitive', 'bias',
]);

const THAI_SURNAME_MORPHEMES =
  /(?:สกุล|กุล|พงศ์|วงศ์|วัฒน|เจริญ|สุข|ศรี|จันทร์|แก้ว|ทอง|เพชร|ชัย|รัตน์|พิทักษ์|รักษ์|ประสิทธิ์|ไพศาล|วิไล|สมบูรณ์|ประเสริฐ|ธรรม|วรรณ|ชาติ|พันธ์|พันธุ์|เดช|ศักดิ์|ภูมิ|นันท์|มณี|กิจ|วิช|นุกูล|กูล)$/;

const REGEX_PATTERNS: { type: DeidEntityType; regex: RegExp; pass: 1 | 2 }[] = [
  // 13-digit Thai National ID (with or without dashes/spaces)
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
  // Thai Phone numbers (06x, 08x, 09x, 02x, +66)
  {
    type: 'PHONE',
    regex: /(?:\+66|0)[-\s]?[2689]\d{1}[-\s]?\d{3,4}[-\s]?\d{4}/g,
    pass: 1,
  },
  // Line ID / social handles
  {
    type: 'LINE_ID',
    regex: /(?:(?:line\s*(?:id)?|ไอดีไลน์|ไลน์)\s*[:：]?\s*[@a-zA-Z0-9._-]{3,25}|@[a-zA-Z0-9._-]{3,25})/gi,
    pass: 1,
  },
  // Thai house addresses
  {
    type: 'ADDRESS',
    regex: /บ้านเลขที่\s*\d+(?:\/\d+)?(?:\s*(?:หมู่|ม\.)\s*\d+)?/g,
    pass: 1,
  },
  // English titles + names (e.g., Mr. John Smith, Dr. Jane)
  {
    type: 'PERSON',
    regex: /\b(?:Mr\.?|Mrs\.?|Ms\.?|Miss|Dr\.?|Prof\.?)\s+[A-Z][a-z]{1,24}(?:\s+[A-Z][a-z]{1,24})?\b/g,
    pass: 1,
  },
  // Pass 2: Quasi-identifiers (age, birth date, specific job title)
  {
    type: 'QUASI',
    regex: /(?:อายุ\s*\d{1,3}\s*ปี|เกิดวันที่\s*\d{1,2}\s*[\u0E00-\u0E7F0-9/.-]{2,15}|วันเกิด\s*\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/g,
    pass: 2,
  },
];

function segmentThaiText(text: string): TextSegment[] {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const seg = new Intl.Segmenter('th', { granularity: 'word' });
    return Array.from(seg.segment(text)).map((item) => ({
      segment: item.segment,
      index: item.index,
      isWordLike: Boolean(item.isWordLike),
    }));
  }
  const fallback: TextSegment[] = [];
  const tokenRegex = /[\u0E00-\u0E7FA-Za-z0-9.]+|\s+|[^\s\u0E00-\u0E7FA-Za-z0-9.]+/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(text)) !== null) {
    fallback.push({
      segment: m[0],
      index: m.index,
      isWordLike: /^[\u0E00-\u0E7FA-Za-z0-9]/.test(m[0]),
    });
  }
  return fallback;
}

function isProtectedRange(
  start: number,
  end: number,
  protectedRanges: Array<{ start: number; end: number }>
): boolean {
  return protectedRanges.some((r) => start < r.end && end > r.start);
}

function isLikelyNameToken(tokenText: string): boolean {
  const clean = tokenText.trim();
  if (!clean) return false;
  if (!/^[\u0E00-\u0E7FA-Za-z.]+$/.test(clean)) return false;
  const lower = clean.toLowerCase();
  if (THAI_NON_NAME_STOPWORDS.has(lower) || EN_NON_NAME_STOPWORDS.has(lower)) {
    return false;
  }
  if (/^\.+$/.test(clean)) return false;
  return true;
}

function extractTargetPhraseFromSegments(
  rawText: string,
  segments: TextSegment[],
  afterPrefixIndex: number,
  options: {
    maxFirstWordTokens: number;
    allowSpaceSurname: boolean;
    maxTotalChars: number;
    stopTokens?: Set<string>;
  }
): { start: number; end: number; text: string } | null {
  let cursor = afterPrefixIndex;
  while (cursor < rawText.length && (rawText[cursor] === ' ' || rawText[cursor] === '\t')) {
    cursor += 1;
  }
  if (cursor >= rawText.length) return null;

  // Locate first segment covering or starting at cursor
  let segIdx = segments.findIndex((s) => s.index + s.segment.length > cursor);
  if (segIdx === -1) return null;

  const firstSeg = segments[segIdx];
  let firstSlice = firstSeg.segment;
  let firstStart = firstSeg.index;
  if (cursor > firstSeg.index) {
    firstSlice = firstSeg.segment.slice(cursor - firstSeg.index);
    firstStart = cursor;
  }

  if (!firstSeg.isWordLike || !isLikelyNameToken(firstSlice)) {
    return null;
  }
  if (options.stopTokens?.has(firstSlice.toLowerCase())) {
    return null;
  }

  let phraseEnd = firstSeg.index + firstSeg.segment.length;
  let tokenCount = 1;
  let idx = segIdx + 1;

  // Collect contiguous non-space name segments (e.g., พิมพ์ + ใจ)
  while (idx < segments.length && tokenCount < options.maxFirstWordTokens) {
    const nextSeg = segments[idx];
    if (nextSeg.index !== phraseEnd) break;
    if (!nextSeg.isWordLike || !isLikelyNameToken(nextSeg.segment)) break;
    if (options.stopTokens?.has(nextSeg.segment.toLowerCase())) break;
    if (nextSeg.index + nextSeg.segment.length - firstStart > options.maxTotalChars) break;
    phraseEnd = nextSeg.index + nextSeg.segment.length;
    tokenCount += 1;
    idx += 1;
  }

  // Optionally collect surname / 2nd word after single horizontal space
  if (options.allowSpaceSurname && idx < segments.length) {
    const spaceSeg = segments[idx];
    if (!spaceSeg.isWordLike && /^[ \t]+$/.test(spaceSeg.segment) && spaceSeg.segment.length <= 2) {
      let sIdx = idx + 1;
      const surnameStart = sIdx < segments.length ? segments[sIdx].index : -1;
      let surnameEnd = surnameStart;
      let surnameTokens = 0;

      while (sIdx < segments.length && surnameTokens < 3) {
        const sSeg = segments[sIdx];
        if (sSeg.index !== (surnameTokens === 0 ? surnameStart : surnameEnd)) break;
        if (!sSeg.isWordLike || !isLikelyNameToken(sSeg.segment)) break;
        if (options.stopTokens?.has(sSeg.segment.toLowerCase())) break;
        if (sSeg.index + sSeg.segment.length - firstStart > options.maxTotalChars) break;
        surnameEnd = sSeg.index + sSeg.segment.length;
        surnameTokens += 1;
        sIdx += 1;
      }

      if (surnameTokens > 0 && surnameEnd > surnameStart) {
        phraseEnd = surnameEnd;
      }
    }
  }

  const captured = rawText.slice(firstStart, phraseEnd).trim();
  if (!captured || captured.length < 2) return null;
  return {
    start: firstStart,
    end: phraseEnd,
    text: captured,
  };
}

function collectThaiNerCandidates(
  rawText: string,
  segments: TextSegment[],
  protectedRanges: Array<{ start: number; end: number }>,
  enableSecondPass: boolean
): MatchCandidate[] {
  const candidates: MatchCandidate[] = [];
  const segStarts = new Set(segments.map((s) => s.index));
  const segByStart = new Map(segments.map((s) => [s.index, s]));

  const isWordStartBoundary = (pos: number): boolean => {
    if (pos === 0) return true;
    if (segStarts.has(pos)) return true;
    return /[\s(\[{"'.,:;!?]/.test(rawText[pos - 1]);
  };

  // Strict full-token boundary check so "อา" never matches inside "อาหาร" / "อาทิตย์"
  const isExactSegmentRange = (start: number, end: number): boolean => {
    const seg = segByStart.get(start);
    if (!seg) return false;
    return seg.index + seg.segment.length === end || segStarts.has(end);
  };

  // 1) Formal Thai Honorifics (masks title + name, e.g., คุณสมชาย, อาจารย์วิชัย, น.ส.พิมพ์ใจ วัฒนากูล)
  const formalTitleRegex =
    /(?:นางสาว|น\.ส\.|คุณหมอ|คุณครู|คุณแม่|คุณพ่อ|คุณตา|คุณยาย|คุณปู่|คุณย่า|คุณลุง|คุณป้า|คุณน้า|คุณอา|คุณ|นาย|นาง|ดร\.|ผศ\.|รศ\.|ศ\.|อาจารย์|หมอ|พญ\.|นพ\.|ทพ\.|ภก\.|ครู|โค้ช|หลวงพ่อ|หลวงพี่|ด\.ช\.|ด\.ญ\.|ร\.ต\.อ\.|ร\.ต\.ท\.|พ\.ต\.อ\.|พ\.ต\.ท\.|พ\.ต\.ต\.|พล\.ต\.อ\.|พล\.อ\.|ม\.ร\.ว\.|ม\.ล\.)/g;
  let m: RegExpExecArray | null;
  while ((m = formalTitleRegex.exec(rawText)) !== null) {
    const start = m.index;
    const afterTitle = start + m[0].length;
    if (!isWordStartBoundary(start)) continue;
    // Non-dotted titles (คุณ, นาย, นาง, อาจารย์, หมอ, ครู, โค้ช) must end cleanly at a segment boundary
    if (!m[0].endsWith('.') && !isExactSegmentRange(start, afterTitle)) continue;
    if (isProtectedRange(start, afterTitle, protectedRanges)) continue;

    // Avoid false positives on Thai possessive "ของคุณ" followed immediately by verbs/nouns (e.g., "ร่างกายของคุณส่งสัญญาณ")
    if (m[0] === 'คุณ' && start >= 3 && rawText.slice(start - 3, start) === 'ของ' && rawText[afterTitle] !== ' ') {
      continue;
    }

    const target = extractTargetPhraseFromSegments(rawText, segments, afterTitle, {
      maxFirstWordTokens: 2,
      allowSpaceSurname: true,
      maxTotalChars: 34,
    });
    if (!target) continue;
    if (isProtectedRange(start, target.end, protectedRanges)) continue;

    candidates.push({
      start,
      end: target.end,
      original: rawText.slice(start, target.end),
      type: 'PERSON',
      pass: 1,
      corePersonName: target.text.split(/\s+/)[0],
    });
  }

  // 2) Relational / Informal Titles (พี่นิด, น้องเอ็ม, บอสเจมส์, เจ๊หมวย, ลุงสม)
  const relationalTitleRegex = /(?:พี่|น้อง|ป้า|น้า|ลุง|อา|เจ๊|เฮีย|เสี่ย|บอส)/g;
  while ((m = relationalTitleRegex.exec(rawText)) !== null) {
    const start = m.index;
    const afterTitle = start + m[0].length;
    if (!isWordStartBoundary(start)) continue;
    if (!isExactSegmentRange(start, afterTitle)) continue;
    if (isProtectedRange(start, afterTitle, protectedRanges)) continue;

    // Require no gap or single space only after บอส
    const gap = rawText[afterTitle];
    if (gap === ' ' && m[0] !== 'บอส') continue;

    const target = extractTargetPhraseFromSegments(rawText, segments, afterTitle, {
      maxFirstWordTokens: 1,
      allowSpaceSurname: false,
      maxTotalChars: 16,
    });
    if (!target) continue;
    if (target.text.length < 2 || target.text.length > 16) continue;
    if (isProtectedRange(start, target.end, protectedRanges)) continue;

    candidates.push({
      start,
      end: target.end,
      original: rawText.slice(start, target.end),
      type: 'PERSON',
      pass: 1,
      corePersonName: target.text,
    });
  }

  // 3) Name-Introduction Phrases (ผมชื่อธนัท, เพื่อนชื่อก้อง, แฟนชื่อแพรว, ชื่อเล่น...)
  // Masks ONLY the name while keeping "ผมชื่อ" / "แฟนชื่อ" for clinical context
  const nameIntroRegex =
    /(?:ผมชื่อ|ฉันชื่อ|หนูชื่อ|ดิฉันชื่อ|เราชื่อ|เขาชื่อ|เธอชื่อ|แฟนชื่อ|เพื่อนชื่อ|ลูกชื่อ|พี่ชื่อ|น้องชื่อ|หัวหน้าชื่อ|หมอชื่อ|อาจารย์ชื่อ|ครูชื่อ|แม่ชื่อ|พ่อชื่อ|ชื่อเล่นว่า|ชื่อเล่น|ชื่อจริง|ชื่อว่า|เรียกฉันว่า|เรียกผมว่า|ชื่อ)(?:\s*[:：]?\s*)/g;
  while ((m = nameIntroRegex.exec(rawText)) !== null) {
    const introStart = m.index;
    const afterIntro = introStart + m[0].length;
    if (!isWordStartBoundary(introStart)) continue;
    // Prevent "ชื่อ" inside another word
    const introWordOnly = m[0].replace(/\s*[:：]?\s*$/, '');
    if (!isExactSegmentRange(introStart, introStart + introWordOnly.length)) {
      // Allow compound intro like ผมชื่อ (ผม + ชื่อ) by verifying end segment boundary
      if (!segStarts.has(introStart + introWordOnly.length) && !isWordStartBoundary(introStart + introWordOnly.length)) {
        continue;
      }
    }

    const target = extractTargetPhraseFromSegments(rawText, segments, afterIntro, {
      maxFirstWordTokens: 2,
      allowSpaceSurname: true,
      maxTotalChars: 34,
    });
    if (!target) continue;
    if (isProtectedRange(target.start, target.end, protectedRanges)) continue;

    candidates.push({
      start: target.start,
      end: target.end,
      original: rawText.slice(target.start, target.end),
      type: 'PERSON',
      pass: 1,
      corePersonName: target.text.split(/\s+/)[0],
    });
  }

  // 4) Organizations, Schools, Hospitals, Departments (บริษัท สยามเทค, ม.เกษตร, แผนกบัญชี, รพ.ศิริราช)
  const orgPrefixRegex =
    /(?:บริษัท|ห้างหุ้นส่วน|บจก\.|บมจ\.|โรงเรียน|ร\.ร\.|มหาวิทยาลัย|ม\.|คณะ|แผนก|ฝ่าย|โรงพยาบาล|รพ\.|คลินิก|ธนาคาร|สำนักงาน|กระทรวง|กรม|อบต\.|เทศบาล)/g;
  while ((m = orgPrefixRegex.exec(rawText)) !== null) {
    const start = m.index;
    const afterOrg = start + m[0].length;
    if (!isWordStartBoundary(start)) continue;
    if (isProtectedRange(start, afterOrg, protectedRanges)) continue;

    const target = extractTargetPhraseFromSegments(rawText, segments, afterOrg, {
      maxFirstWordTokens: 3,
      allowSpaceSurname: false,
      maxTotalChars: 30,
    });
    if (!target) continue;
    if (isProtectedRange(start, target.end, protectedRanges)) continue;

    candidates.push({
      start,
      end: target.end,
      original: rawText.slice(start, target.end),
      type: 'ORG',
      pass: 1,
    });
  }

  // 5) Locations & Addresses (คอนโดลุมพินี, หมู่บ้าน..., ซอย..., ถนน..., เขต..., จังหวัด...)
  const locPrefixRegex = /(?:คอนโด|หมู่บ้าน|หอพัก|อพาร์ตเมนต์|สถานี|ตลาด|สาขา)/g;
  while ((m = locPrefixRegex.exec(rawText)) !== null) {
    const start = m.index;
    const afterLoc = start + m[0].length;
    if (!isWordStartBoundary(start)) continue;
    if (isProtectedRange(start, afterLoc, protectedRanges)) continue;

    const target = extractTargetPhraseFromSegments(rawText, segments, afterLoc, {
      maxFirstWordTokens: 3,
      allowSpaceSurname: false,
      maxTotalChars: 28,
    });
    if (!target) continue;
    if (isProtectedRange(start, target.end, protectedRanges)) continue;

    candidates.push({
      start,
      end: target.end,
      original: rawText.slice(start, target.end),
      type: 'LOC',
      pass: 1,
    });
  }

  const addrPrefixRegex =
    /(?:ซอย|ซ\.|ถนน|ถ\.|แขวง|เขต|ตำบล|ต\.|อำเภอ|อ\.|จังหวัด|จ\.)/g;
  while ((m = addrPrefixRegex.exec(rawText)) !== null) {
    const start = m.index;
    const afterAddr = start + m[0].length;
    if (!isWordStartBoundary(start)) continue;
    if (isProtectedRange(start, afterAddr, protectedRanges)) continue;

    // Avoid treating academic "อ.วิชัย" as อำเภอ if followed by a person? Handled cleanly because address tokens rarely overlap;
    // still skip single "อ." unless paired with district-like context or numeric/address suffix
    if (m[0] === 'อ.') {
      const ctxBefore = rawText.slice(Math.max(0, start - 20), start);
      const hasAddrContext = /(?:ต\.|ตำบล|จ\.|จังหวัด|หมู่|บ้านเลขที่)/.test(ctxBefore);
      if (!hasAddrContext) continue;
    }

    const target = extractTargetPhraseFromSegments(rawText, segments, afterAddr, {
      maxFirstWordTokens: 3,
      allowSpaceSurname: false,
      maxTotalChars: 28,
    });
    if (!target) continue;
    if (isProtectedRange(start, target.end, protectedRanges)) continue;

    candidates.push({
      start,
      end: target.end,
      original: rawText.slice(start, target.end),
      type: 'ADDRESS',
      pass: 1,
    });
  }

  // 6) Pass 2: Standalone Thai Full Name (FirstName LastName with Thai surname morpheme)
  // & Capitalized English Full Name (John Smith)
  if (enableSecondPass) {
    const thaiFullNameRegex =
      /([\u0E00-\u0E7F]{2,14})[ \t]([\u0E00-\u0E7F]{3,24})/g;
    while ((m = thaiFullNameRegex.exec(rawText)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (!isWordStartBoundary(start)) continue;
      if (isProtectedRange(start, end, protectedRanges)) continue;

      const first = m[1];
      const last = m[2];
      if (!isLikelyNameToken(first) || !isLikelyNameToken(last)) continue;
      if (!THAI_SURNAME_MORPHEMES.test(last)) continue;

      const firstSegs = segments.filter(
        (s) => s.index >= start && s.index + s.segment.length <= start + first.length && s.isWordLike
      );
      const lastStart = start + first.length + 1;
      const lastSegs = segments.filter(
        (s) => s.index >= lastStart && s.index + s.segment.length <= end && s.isWordLike
      );
      if (firstSegs.length === 0 || firstSegs.length > 2) continue;
      if (lastSegs.length === 0 || lastSegs.length > 3) continue;
      if (
        firstSegs.some((s) => !isLikelyNameToken(s.segment)) ||
        lastSegs.some((s) => !isLikelyNameToken(s.segment))
      ) {
        continue;
      }

      candidates.push({
        start,
        end,
        original: m[0],
        type: 'PERSON',
        pass: 2,
        corePersonName: first,
      });
    }

    const englishFullNameRegex = /\b([A-Z][a-z]{1,20})\s+([A-Z][a-z]{1,20})\b/g;
    while ((m = englishFullNameRegex.exec(rawText)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (isProtectedRange(start, end, protectedRanges)) continue;
      if (
        EN_NON_NAME_STOPWORDS.has(m[1].toLowerCase()) ||
        EN_NON_NAME_STOPWORDS.has(m[2].toLowerCase())
      ) {
        continue;
      }
      candidates.push({
        start,
        end,
        original: m[0],
        type: 'PERSON',
        pass: 2,
        corePersonName: m[1],
      });
    }
  }

  return candidates;
}

/**
 * On-Device & Server Defense-in-Depth De-identification & Thai NER.
 * Stores pseudonym mapping strictly in RAM (never persisted to cloud).
 */
export function deidentifyThaiText(
  rawText: string,
  options?: {
    customMaskedWords?: string[];
    ignoredOriginals?: string[];
    enableSecondPass?: boolean;
  }
): DeidResult {
  if (!rawText) {
    return { anonymizedText: '', entities: [], mappingTable: {}, piiCount: 0 };
  }

  const enableSecondPass = options?.enableSecondPass ?? true;
  const ignoredSet = new Set(
    (options?.ignoredOriginals ?? []).map((s) => s.trim().toLowerCase())
  );

  // Protect existing [TYPE_N] placeholders so double-anonymization never corrupts them
  const protectedRanges: Array<{ start: number; end: number }> = [];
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

  let existingMatch: RegExpExecArray | null;
  const existingRegex = new RegExp(EXISTING_TOKEN_REGEX.source, EXISTING_TOKEN_REGEX.flags);
  while ((existingMatch = existingRegex.exec(rawText)) !== null) {
    protectedRanges.push({
      start: existingMatch.index,
      end: existingMatch.index + existingMatch[0].length,
    });
    const inner = existingMatch[0].slice(1, -1);
    const lastUnderscore = inner.lastIndexOf('_');
    if (lastUnderscore > 0) {
      const t = inner.slice(0, lastUnderscore) as DeidEntityType;
      const num = Number(inner.slice(lastUnderscore + 1));
      if (t in counters && Number.isFinite(num) && num > counters[t]) {
        counters[t] = num;
      }
    }
  }

  const candidates: MatchCandidate[] = [];

  for (const rule of REGEX_PATTERNS) {
    if (rule.pass === 2 && !enableSecondPass) continue;
    const regex = new RegExp(rule.regex.source, rule.regex.flags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(rawText)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      const original = match[0].trim();
      if (!original || ignoredSet.has(original.toLowerCase())) continue;
      if (isProtectedRange(start, end, protectedRanges)) continue;
      candidates.push({
        start,
        end,
        original: match[0],
        type: rule.type,
        pass: rule.pass,
      });
    }
  }

  const segments = segmentThaiText(rawText);
  const nerCandidates = collectThaiNerCandidates(
    rawText,
    segments,
    protectedRanges,
    enableSecondPass
  );
  for (const c of nerCandidates) {
    if (!ignoredSet.has(c.original.trim().toLowerCase())) {
      candidates.push(c);
    }
  }

  // Add user-selected custom words / signed-in user profile name words
  if (options?.customMaskedWords?.length) {
    for (const word of options.customMaskedWords) {
      const clean = word.trim();
      if (clean.length < 2 || ignoredSet.has(clean.toLowerCase())) continue;
      if (THAI_NON_NAME_STOPWORDS.has(clean.toLowerCase())) continue;
      if (EN_NON_NAME_STOPWORDS.has(clean.toLowerCase())) continue;

      const lowerRaw = rawText.toLowerCase();
      const lowerClean = clean.toLowerCase();
      let idx = lowerRaw.indexOf(lowerClean);
      while (idx !== -1) {
        const end = idx + clean.length;
        if (!isProtectedRange(idx, end, protectedRanges)) {
          candidates.push({
            start: idx,
            end,
            original: rawText.slice(idx, end),
            type: 'CUSTOM',
            pass: 'manual',
          });
        }
        idx = lowerRaw.indexOf(lowerClean, end);
      }
    }
  }

  // Propagate discovered core person names to later/earlier bare mentions in the same text
  // (e.g. "คุณสมชาย ... แล้วสมชายก็พูดอีก" -> both masked!)
  const discoveredCoreNames = new Map<string, string>();
  for (const c of candidates) {
    if (c.type === 'PERSON' && c.corePersonName) {
      const core = c.corePersonName.trim();
      if (core.length >= 2 && isLikelyNameToken(core) && !discoveredCoreNames.has(core)) {
        discoveredCoreNames.set(core, c.original.trim());
      }
    }
  }
  for (const [core] of discoveredCoreNames) {
    let idx = rawText.indexOf(core);
    while (idx !== -1) {
      const end = idx + core.length;
      if (!isProtectedRange(idx, end, protectedRanges)) {
        candidates.push({
          start: idx,
          end,
          original: core,
          type: 'PERSON',
          pass: 2,
          corePersonName: core,
        });
      }
      idx = rawText.indexOf(core, end);
    }
  }

  // Sort by start index, then longest match first, then PERSON/Pass 1 before CUSTOM
  candidates.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    if (a.type !== b.type) {
      if (a.type === 'PERSON') return -1;
      if (b.type === 'PERSON') return 1;
    }
    return a.pass === 1 ? -1 : 1;
  });

  const nonOverlapping: MatchCandidate[] = [];
  let lastEnd = 0;
  for (const c of candidates) {
    if (c.start >= lastEnd) {
      nonOverlapping.push(c);
      lastEnd = c.end;
    }
  }

  const originalToToken = new Map<string, string>();
  const coreNameToToken = new Map<string, string>();
  const mappingTable: Record<string, string> = {};
  const entities: DeidEntity[] = [];

  let cursor = 0;
  let anonymizedText = '';

  for (const c of nonOverlapping) {
    anonymizedText += rawText.slice(cursor, c.start);
    const trimmedOrig = c.original.trim();
    const core = c.corePersonName?.trim();

    let token =
      originalToToken.get(trimmedOrig) ||
      (core ? coreNameToToken.get(core) : undefined);

    if (!token) {
      counters[c.type] += 1;
      token = `[${c.type}_${counters[c.type]}]`;
      originalToToken.set(trimmedOrig, token);
      if (core) {
        coreNameToToken.set(core, token);
      }
      mappingTable[token] = trimmedOrig;
    } else if (!originalToToken.has(trimmedOrig)) {
      originalToToken.set(trimmedOrig, token);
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
 * Scrubs any remaining PII/names from a CbtReflectionResult (used after AI summarization).
 */
export function deidentifyCbtResult(
  cbt: CbtReflectionResult,
  options?: {
    customMaskedWords?: string[];
  }
): CbtReflectionResult {
  const baseCustomWords = (options?.customMaskedWords ?? []).filter(
    (w) => w.trim().length >= 2
  );
  const allTexts = [
    cbt.situation,
    cbt.automatic_thoughts,
    cbt.physical_sensations,
    cbt.behaviors_or_urges,
    cbt.empathic_reflection,
    cbt.gentle_next_step,
    ...(cbt.cognitive_biases ?? []).flatMap((b) => [
      b.name_th,
      b.clue_from_text,
      b.gentle_reframe_question,
    ]),
    ...cbt.emotions.map((e) => e.label),
    cbt.story_theme?.title_th ?? '',
    cbt.story_theme?.mood_caption_th ?? '',
    cbt.story_theme?.visual_blueprint?.focal_summary_th ?? '',
  ]
    .filter(Boolean)
    .join('\n');

  const discoveredFromCbt = deidentifyThaiText(allTexts, {
    enableSecondPass: true,
    customMaskedWords: baseCustomWords,
  }).entities
    .filter((e) => e.type === 'PERSON')
    .flatMap((e) => e.original.split(/\s+/))
    .map((s) => s.replace(/^(?:นางสาว|น\.ส\.|คุณหมอ|คุณครู|คุณ|นาย|นาง|ดร\.|ผศ\.|รศ\.|ศ\.|อาจารย์|หมอ|พญ\.|นพ\.|ทพ\.|ภก\.|ครู|โค้ช|พี่|น้อง|ป้า|น้า|ลุง|อา|เจ๊|เฮีย|เสี่ย|บอส)/, '').trim())
    .filter((s) => s.length >= 2);

  const combinedCustomWords = Array.from(
    new Set([...baseCustomWords, ...discoveredFromCbt])
  );

  const scrub = (text: string): string =>
    text
      ? deidentifyThaiText(text, {
          enableSecondPass: true,
          customMaskedWords: combinedCustomWords,
        }).anonymizedText
      : text;

  return {
    ...cbt,
    situation: scrub(cbt.situation),
    automatic_thoughts: scrub(cbt.automatic_thoughts),
    cognitive_biases: cbt.cognitive_biases?.map((b) => ({
      name_th: scrub(b.name_th),
      clue_from_text: scrub(b.clue_from_text),
      gentle_reframe_question: scrub(b.gentle_reframe_question),
    })),
    physical_sensations: scrub(cbt.physical_sensations),
    behaviors_or_urges: scrub(cbt.behaviors_or_urges),
    empathic_reflection: scrub(cbt.empathic_reflection),
    gentle_next_step: scrub(cbt.gentle_next_step),
    story_theme: cbt.story_theme
      ? {
          ...cbt.story_theme,
          title_th: scrub(cbt.story_theme.title_th),
          mood_caption_th: scrub(cbt.story_theme.mood_caption_th),
          visual_blueprint: cbt.story_theme.visual_blueprint
            ? {
                ...cbt.story_theme.visual_blueprint,
                focal_summary_th: scrub(cbt.story_theme.visual_blueprint.focal_summary_th),
              }
            : undefined,
        }
      : undefined,
    emotions: cbt.emotions.map((e) => ({
      ...e,
      label: scrub(e.label),
    })),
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
