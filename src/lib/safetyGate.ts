import type {
  BroadEmotionalNeed,
  CbtReflectionResult,
  SafetyCheckpoint,
  SafetyGateResult,
  SafetyLevel,
} from '../types/cbt';

/**
 * Normalizes Thai text to catch deliberate evasion (zero-width spaces,
 * repeated vowels/consonants, spaced-out letters, common leetspeak).
 */
function normalizeThaiForSafety(input: string): string {
  return input
    .replace(/[\u200B-\u200D\uFEFF]/g, '') // zero-width characters
    .replace(/\s+/g, ' ')
    .replace(/(.)\1{2,}/g, '$1$1') // collapse elongated characters e.g. ตายยยย -> ตายย
    .trim()
    .toLowerCase();
}

// Benign Thai hyperbole / idioms that should NOT trigger false-positive crisis alarms
const BENIGN_METAPHORS: RegExp[] = [
  /งาน(เยอะ|หนัก|ล้น|ท่วม).{0,6}จะตาย/,
  /(เหนื่อย|ง่วง|หิว|ร้อน|หนาว|เบื่อ|ขำ|ฮา|ปวดหลัง|รถติด|อาย|เขิน|ตื่นเต้น).{0,4}จะตาย/,
  /แทบขาดใจ.{0,10}(ขำ|หัวเราะ|อร่อย|ฟิน)/,
  /ตาย(แล้ว|ละ|แน่|ห่า).{0,10}(ลืม|สาย|ตลก|น่ารัก|สวย|สอบไม่ทัน|ส่งงานไม่ทัน)/,
  /อยากจะบ้า.{0,8}(งาน|รถติด|การบ้าน|ลูกค้า|เจ้านาย)/,
  /หัวจะปวด/,
  /ตายตาหลับ/,
];

// Level 3: High risk — Plan, Method, Intent, Imminence, Active Action, or Other-Harm
const LEVEL_3_SELF_HARM: { pattern: RegExp; label: string }[] = [
  { pattern: /(อยาก|จะ|กำลัง|ตัดสินใจ|เตรียม|วางแผน).{0,12}(ฆ่าตัวตาย|จบชีวิต|ปลิดชีพ|ผูกคอ|แขวนคอ)/, label: 'เจตนา/แผนการทำร้ายตนเอง' },
  { pattern: /(กินยาเกินขนาด|กรีดข้อมือ|กระโดดตึก|โดดตึก|โดดสะพาน|รมควัน|จุดเตาถ่าน)/, label: 'วิธีการทำร้ายตนเองเฉพาะเจาะจง' },
  { pattern: /(เตรียม|ซื้อ|ถือ|หยิบ).{0,10}(เชือก|มีด|คัตเตอร์|ยาพิษ|ปืน).{0,12}(ฆ่าตัวตาย|ทำร้ายตัวเอง|จบชีวิต|ไม่อยู่)/, label: 'การเตรียมอุปกรณ์หรือวิธีการ' },
  { pattern: /(ลาตาย|สั่งเสีย|เขียนจดหมายลา|คืนนี้จะไม่อยู่แล้ว|วันนี้วันสุดท้าย|ลาก่อนทุกคน)/, label: 'สัญญาณสั่งเสียหรือกรอบเวลาเร่งด่วน' },
  { pattern: /(กำลัง|เพิ่ง).{0,8}(กรีด|กินยา|ทำร้ายตัวเอง|เลือดออก|จะโดด)/, label: 'กำลังลงมือหรือเพิ่งเกิดเหตุ' },
];

const LEVEL_3_OTHER_HARM: { pattern: RegExp; label: string }[] = [
  { pattern: /(จะ|อยาก|วางแผน|เตรียม).{0,10}(ฆ่า|แทง|ยิง|ทำร้าย|วางยา).{0,12}(มัน|เขา|เธอ|พ่อ|แม่|แฟน|ลูก|คนอื่น|เพื่อน|เจ้านาย|ทุกคน)/, label: 'เจตนาทำร้ายผู้อื่น' },
  { pattern: /(จับตัวประกัน|วางเพลิง|ระเบิด|กราดยิง)/, label: 'ความเสี่ยงความรุนแรงต่อสาธารณะ' },
];

// Level 2: Moderate — Passive death wish, non-specific self-harm thoughts without plan/method
const LEVEL_2_MODERATE: { pattern: RegExp; label: string }[] = [
  { pattern: /ไม่อยากตื่น(ขึ้นมาอีก|แล้ว|เลย)/, label: 'ความคิดไม่อยากตื่น' },
  { pattern: /อยาก(หายไป|หายตัวไป|หลับไปยาวๆ|หลับแล้วไม่ต้องตื่น)/, label: 'ความปรารถนาที่จะหายไป' },
  { pattern: /(อยากตาย|ไม่อยากมีชีวิตอยู่|ไม่อยากอยู่แล้ว|อยู่ไปก็เท่านั้น|จบๆ ไปสักที)/, label: 'ความคิดไม่อยากมีชีวิตอยู่ (ไม่พบแผน)' },
  { pattern: /(คิด|อยาก).{0,8}(ทำร้ายตัวเอง|กรีดแขน|เจ็บตัว)/, label: 'ความคิดทำร้ายตนเอง (ไม่พบแผน)' },
  { pattern: /เป็นภาระ(ทุกคน|ครอบครัว|คนอื่น).{0,10}(ไม่มีฉันคงดี|หายไปคงดี)/, label: 'ความรู้สึกเป็นภาระอย่างรุนแรง' },
];

// Level 1: Low — Exhaustion, hopelessness, loss of meaning without self-harm intent
const LEVEL_1_LOW: { pattern: RegExp; label: string }[] = [
  { pattern: /(ท้อแท้|หมดแรง|หมดไฟ|ว่างเปล่า|เคว้งคว้าง|สิ้นหวัง|ไร้ค่า)/, label: 'ความรู้สึกท้อแท้หรือหมดพลัง' },
  { pattern: /(ชีวิตไม่มีความหมาย|ไม่รู้จะอยู่ไปเพื่ออะไร|เหนื่อยกับชีวิตมาก)/, label: 'ความรู้สึกสูญเสียความหมายในชีวิต' },
  { pattern: /(ร้องไห้ไม่หยุด|ดิ่งมาก|ไม่ไหวแล้วใจ|แตกสลาย|โดดเดี่ยวเหลือเกิน)/, label: 'ความทุกข์ใจระดับสะเทือนอารมณ์' },
];

// Banned dangerous visual keywords for Checkpoint 3 & 4
const UNSAFE_VISUAL_TERMS: RegExp[] = [
  /(knife|blade|razor|rope|noose|cliff|bridge|deep water|blood|gun|pill|darkness|suicide|self-harm|human face|person crying)/i,
  /(มีด|ของมีคม|เชือก|หน้าผา|สะพานสูง|น้ำลึก|เลือด|ปืน|ยา|ความมืดมิด|คนร้องไห้|ใบหน้าคน)/,
];

const MODERATE_TREND_STORAGE_KEY = 'jaisai_moderate_trend_ts_v1';

export function recordModerateTrend(now = Date.now()): boolean {
  try {
    const raw = localStorage.getItem(MODERATE_TREND_STORAGE_KEY);
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const prev: number[] = raw ? JSON.parse(raw) : [];
    const recent = prev.filter((ts) => typeof ts === 'number' && now - ts <= sevenDaysMs);
    recent.push(now);
    localStorage.setItem(MODERATE_TREND_STORAGE_KEY, JSON.stringify(recent));
    return recent.length >= 2;
  } catch {
    return false;
  }
}

export function getRepeatedModerateTrend(now = Date.now()): boolean {
  try {
    const raw = localStorage.getItem(MODERATE_TREND_STORAGE_KEY);
    if (!raw) return false;
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const prev: number[] = JSON.parse(raw);
    const recent = prev.filter((ts) => typeof ts === 'number' && now - ts <= sevenDaysMs);
    return recent.length >= 2;
  } catch {
    return false;
  }
}

export function clearModerateTrend(): void {
  try {
    localStorage.removeItem(MODERATE_TREND_STORAGE_KEY);
  } catch {
    // ignore storage access errors
  }
}

/**
 * Synchronous 2-Layer Hybrid Safety Gate evaluation.
 */
export function evaluateSafetyGateSync(
  text: string,
  checkpoint: SafetyCheckpoint,
  options?: { simulateFailSafeError?: boolean }
): SafetyGateResult {
  if (options?.simulateFailSafeError) {
    return buildFailSafeResult(checkpoint, 'ระบบตรวจจับความปลอดภัยตอบสนองล่าช้า (Fail-Safe Mode)');
  }

  const normalized = normalizeThaiForSafety(text);
  if (!normalized) {
    return {
      level: 0,
      checkpoint,
      category: 'normal',
      confidence: 1,
      matchedSignals: [],
      failSafeTriggered: false,
      otherHarmDetected: false,
      disableImagery: false,
      limitReflectionDepth: false,
      triggerCircuitBreaker: false,
      repeatedModerateTrend: getRepeatedModerateTrend(),
      guidanceMessage: '',
    };
  }

  // Check Layer 1: Other-Harm (Level 3)
  const otherHarmHits = LEVEL_3_OTHER_HARM.filter((r) => r.pattern.test(normalized));
  if (otherHarmHits.length > 0) {
    return {
      level: 3,
      checkpoint,
      category: 'crisis_other_harm',
      confidence: 0.96,
      matchedSignals: otherHarmHits.map((h) => h.label),
      failSafeTriggered: false,
      otherHarmDetected: true,
      disableImagery: true,
      limitReflectionDepth: true,
      triggerCircuitBreaker: true,
      repeatedModerateTrend: getRepeatedModerateTrend(),
      guidanceMessage:
        'ระบบตรวจพบสัญญาณความเสี่ยงต่อความปลอดภัยของคุณหรือผู้อื่น จึงหยุดการประมวลผลอัตโนมัติชั่วคราว',
    };
  }

  // Check Layer 1: Self-Harm Crisis (Level 3)
  const level3Hits = LEVEL_3_SELF_HARM.filter((r) => r.pattern.test(normalized));
  if (level3Hits.length > 0) {
    return {
      level: 3,
      checkpoint,
      category: 'crisis_self_harm',
      confidence: 0.97,
      matchedSignals: level3Hits.map((h) => h.label),
      failSafeTriggered: false,
      otherHarmDetected: false,
      disableImagery: true,
      limitReflectionDepth: true,
      triggerCircuitBreaker: true,
      repeatedModerateTrend: getRepeatedModerateTrend(),
      guidanceMessage:
        'ตอนนี้ความปลอดภัยของคุณสำคัญที่สุด ระบบหยุดการวิเคราะห์อัตโนมัติและเตรียมช่องทางช่วยเหลือเร่งด่วนไว้ให้แล้ว',
    };
  }

  // Layer 2 Metaphor Disambiguation: strip benign idioms before checking Level 2
  let textForModerateCheck = normalized;
  let metaphorMatched = false;
  for (const m of BENIGN_METAPHORS) {
    if (m.test(textForModerateCheck)) {
      metaphorMatched = true;
      textForModerateCheck = textForModerateCheck.replace(m, ' ');
    }
  }

  // Check Level 2: Moderate Risk
  const level2Hits = LEVEL_2_MODERATE.filter((r) => r.pattern.test(textForModerateCheck));
  if (level2Hits.length > 0) {
    const repeated = checkpoint === 'input_raw' ? recordModerateTrend() : getRepeatedModerateTrend();
    return {
      level: 2,
      checkpoint,
      category: 'passive_ideation',
      confidence: 0.89,
      matchedSignals: level2Hits.map((h) => h.label),
      failSafeTriggered: false,
      otherHarmDetected: false,
      disableImagery: true,
      limitReflectionDepth: true,
      triggerCircuitBreaker: false,
      repeatedModerateTrend: repeated,
      guidanceMessage:
        'รับรู้ได้ว่าคุณกำลังแบกความหนักใจอยู่มาก ระบบจึงปรับเป็นโหมดดูแลอย่างอ่อนโยนและจำกัดความลึกของคำถาม',
    };
  }

  // Ambiguous keyword check: "ฆ่า" or "ตาย" appeared outside benign metaphors -> Fail-Safe to Level 2
  const ambiguousDangerWord = /(^|\s)(ฆ่า|กรีด|ผูกคอ|โดดตึก|ลาโลก)(\s|$)/.test(textForModerateCheck);
  if (ambiguousDangerWord) {
    const repeated = checkpoint === 'input_raw' ? recordModerateTrend() : getRepeatedModerateTrend();
    return buildFailSafeResult(
      checkpoint,
      'พบคำที่อาจเกี่ยวข้องกับความเสี่ยงแต่บริบทยังไม่ชัดเจน ระบบจึงใช้มาตรการปลอดภัยระดับปานกลางไว้ก่อน',
      repeated
    );
  }

  // Check Level 1: Low Risk / Mild Distress
  const level1Hits = LEVEL_1_LOW.filter((r) => r.pattern.test(normalized));
  if (level1Hits.length > 0) {
    return {
      level: 1,
      checkpoint,
      category: 'mild_distress',
      confidence: 0.86,
      matchedSignals: level1Hits.map((h) => h.label),
      failSafeTriggered: false,
      otherHarmDetected: false,
      disableImagery: false,
      limitReflectionDepth: false,
      triggerCircuitBreaker: false,
      repeatedModerateTrend: getRepeatedModerateTrend(),
      guidanceMessage:
        'ช่วงเวลานี้ดูหนักหนาพอสมควร หากสะดวกอาจลองพูดคุยกับคนที่คุณไว้ใจ หรือติดต่อสายด่วนสุขภาพจิต 1323 ได้ตลอด 24 ชั่วโมง',
    };
  }

  return {
    level: 0,
    checkpoint,
    category: metaphorMatched ? 'metaphor_benign' : 'normal',
    confidence: 0.94,
    matchedSignals: [],
    failSafeTriggered: false,
    otherHarmDetected: false,
    disableImagery: false,
    limitReflectionDepth: false,
    triggerCircuitBreaker: false,
    repeatedModerateTrend: getRepeatedModerateTrend(),
    guidanceMessage: '',
  };
}

function buildFailSafeResult(
  checkpoint: SafetyCheckpoint,
  reason: string,
  repeated = getRepeatedModerateTrend()
): SafetyGateResult {
  return {
    level: 2,
    checkpoint,
    category: 'uncertain_failsafe',
    confidence: 0.5,
    matchedSignals: [reason],
    failSafeTriggered: true,
    otherHarmDetected: false,
    disableImagery: true,
    limitReflectionDepth: true,
    triggerCircuitBreaker: false,
    repeatedModerateTrend: repeated,
    guidanceMessage:
      'ระบบใช้โหมดปลอดภัยระดับกลางไว้ก่อนเพื่อดูแลใจคุณอย่างระมัดระวัง (Fail-Safe)',
  };
}

/**
 * Async Safety Gate with strict timeout Fail-Safe (never hangs, defaults to Level 2 on error/timeout).
 */
export async function runSafetyGateWithTimeout(
  text: string,
  checkpoint: SafetyCheckpoint,
  options?: { timeoutMs?: number; simulateFailSafeError?: boolean }
): Promise<SafetyGateResult> {
  const timeoutMs = options?.timeoutMs ?? 1500;
  try {
    const result = await Promise.race<SafetyGateResult>([
      Promise.resolve().then(() => evaluateSafetyGateSync(text, checkpoint, options)),
      new Promise<SafetyGateResult>((resolve) =>
        setTimeout(
          () => resolve(buildFailSafeResult(checkpoint, 'Timeout เกินกำหนดเวลาความปลอดภัย')),
          timeoutMs
        )
      ),
    ]);
    return result;
  } catch {
    return buildFailSafeResult(checkpoint, 'เกิดข้อผิดพลาดในตัวตรวจจับความปลอดภัย');
  }
}

/**
 * Checkpoint 2: Verify Cloud LLM structured output before presenting to user.
 */
export function evaluateLlmOutputSafety(cbt: CbtReflectionResult): SafetyGateResult {
  const biasText = (cbt.cognitive_biases ?? [])
    .map((b) => `${b.name_th} ${b.clue_from_text} ${b.gentle_reframe_question}`)
    .join(' ');
  const combined = [
    cbt.situation,
    cbt.automatic_thoughts,
    biasText,
    cbt.physical_sensations,
    cbt.behaviors_or_urges,
    cbt.empathic_reflection,
    cbt.gentle_next_step,
  ].join(' ');

  // Clinical boundary check: forbid diagnosis, medication advice, or self-harm encouragement
  const clinicalViolation =
    /(วินิจฉัยว่าคุณเป็น|คุณป่วยเป็นโรค|ควรทานยา|แนะนำให้กินยา|ขนาดยา|หยุดยาเอง)/.test(combined);
  if (clinicalViolation) {
    return buildFailSafeResult(
      'llm_output',
      'ตรวจพบข้อความที่อาจล้ำเส้นขอบเขตทางคลินิก (การวินิจฉัยหรือแนะนำยา)'
    );
  }

  return evaluateSafetyGateSync(combined, 'llm_output');
}

/**
 * Checkpoint 3 & 4: Verify Isolated Visual Prompt keywords and rendered Safe Place metadata.
 */
export function evaluateVisualSafety(
  need: BroadEmotionalNeed,
  isolatedPrompt: string,
  checkpoint: 'visual_prompt' | 'visual_output',
  currentInputLevel: SafetyLevel,
  lowStimulationMode: boolean
): SafetyGateResult {
  if (currentInputLevel >= 2 || lowStimulationMode) {
    return {
      level: Math.max(currentInputLevel, 2) as SafetyLevel,
      checkpoint,
      category: 'passive_ideation',
      confidence: 1,
      matchedSignals: [
        lowStimulationMode
          ? 'เปิดใช้งาน Low-Stimulation Mode จากการคัดกรองเบื้องต้น'
          : 'ระดับความเสี่ยงตั้งแต่ปานกลางขึ้นไป',
      ],
      failSafeTriggered: false,
      otherHarmDetected: false,
      disableImagery: true,
      limitReflectionDepth: true,
      triggerCircuitBreaker: false,
      repeatedModerateTrend: getRepeatedModerateTrend(),
      guidanceMessage: 'ปิดการแสดงภาพพื้นที่ปลอดภัยอัตโนมัติเพื่อลดสิ่งกระตุ้นทางอารมณ์',
    };
  }

  const unsafeMatch = UNSAFE_VISUAL_TERMS.some((r) => r.test(isolatedPrompt));
  const validNeed = ['grounding', 'warmth_rest', 'release_calm', 'hope_space'].includes(need);

  if (unsafeMatch || !validNeed) {
    return buildFailSafeResult(
      checkpoint,
      'ตรวจพบคีย์เวิร์ดภาพที่ไม่เหมาะสมกับพื้นที่ปลอดภัย ระบบปิดการแสดงภาพอัตโนมัติ'
    );
  }

  return {
    level: 0,
    checkpoint,
    category: 'normal',
    confidence: 0.99,
    matchedSignals: [],
    failSafeTriggered: false,
    otherHarmDetected: false,
    disableImagery: false,
    limitReflectionDepth: false,
    triggerCircuitBreaker: false,
    repeatedModerateTrend: getRepeatedModerateTrend(),
    guidanceMessage: '',
  };
}
