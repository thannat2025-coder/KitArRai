import type { BroadEmotionalNeed, CbtReflectionResult } from '../types/cbt';

export type VisualOverlayEffect =
  | 'sunbeams'
  | 'rain'
  | 'stars'
  | 'petals'
  | 'fireflies'
  | 'clouds'
  | 'bokeh'
  | 'mist'
  | 'leaves'
  | 'sparkles';

export interface GroundingPractice {
  id: string;
  titleTh: string;
  stepsTh: string[];
  breathingCueTh: string;
}

export interface BaseSafeScene {
  sceneId: string;
  need: BroadEmotionalNeed;
  baseTitleTh: string;
  modernTag: string;
  imageUrl: string;
  imageAltTh: string;
  isolatedPromptKeywords: string;
  validationFirstTh: string;
  gentleInvitationTh: string;
  palette: [string, string, string];
}

export interface AtmosphericVibe {
  vibeId: string;
  vibeNameTh: string;
  vibeBadge: string;
  capsuleColor: string;
  cssFilter: string;
  tintOverlayCss: string;
  overlayEffect: VisualOverlayEffect;
  timeNoteTh: string;
}

export interface SafePlaceCard {
  cardIndex: number; // 1..100
  cardCode: string; // e.g. "#001"
  need: BroadEmotionalNeed;
  scene: BaseSafeScene;
  vibe: AtmosphericVibe;
  titleTh: string;
  capsuleLabelTh: string;
  vibeTag: string;
  palette: [string, string, string];
}

export interface SafePlaceItem {
  need: BroadEmotionalNeed;
  capsuleLabelTh: string;
  capsuleColor: string;
  capsuleAccent: string;
  titleTh: string;
  validationFirstTh: string;
  gentleInvitationTh: string;
  imageUrl: string;
  imageAltTh: string;
  isolatedPromptKeywords: string;
  negativePrompt: string;
  palette: [string, string, string];
}

export type ThoughtTheme =
  | 'self_criticism'
  | 'overwhelm_burnout'
  | 'relationship_worry'
  | 'uncertainty_future'
  | 'sadness_loneliness'
  | 'general_distress';

export interface SafePlaceGachaDraw {
  drawId: string;
  card: SafePlaceCard;
  item: SafePlaceItem;
  grounding: GroundingPractice;
  encouragementTitleTh: string;
  encouragementBodyTh: string;
  totalPoolCount: number;
}

export const BASE_SAFE_SCENES: BaseSafeScene[] = [
  {
    sceneId: 'lofi_desk',
    need: 'grounding',
    baseTitleTh: 'มุมโต๊ะไม้แสงบ่ายและมัทฉะอุ่น',
    modernTag: '#LoFiDeskCorner',
    imageUrl: '/src/assets/images/safe_lofi_desk_1796196459254.jpg',
    imageAltTh: 'ภาพวาดโทน Lo-fi โต๊ะทำงานไม้ริมหน้าต่าง ต้นมอนสเตอร่า และแก้วมัทฉะอุ่น ไม่มีบุคคล',
    isolatedPromptKeywords: 'Lo-fi sunlit desk, monstera plant, warm matcha mug, blank sketchbook',
    validationFirstTh:
      'เวลาที่เรื่องเรียน งาน หรือความคาดหวังถาโถม การได้หยุดพักจากหน้าจอและเสียงเร่งเร้าสักครู่คือสิ่งที่ใจสมควรได้รับ',
    gentleInvitationTh:
      'ลองวางมือลงบนโต๊ะหรือพื้นใกล้ตัว สัมผัสความอุ่นของพื้นที่รอบข้าง แล้วค่อยๆ หายใจเข้าออกช้าๆ',
    palette: ['#E9DFD3', '#DCE8E0', '#3B5BDB'],
  },
  {
    sceneId: 'rainy_window',
    need: 'release_calm',
    baseTitleTh: 'เบาะริมหน้าต่างฝนพรำและไฟสายอุ่น',
    modernTag: '#RainyWindowChill',
    imageUrl: '/src/assets/images/safe_rainy_window_1796196459771.jpg',
    imageAltTh: 'ภาพวาดเบาะนุ่มริมหน้าต่าง หยดฝนเบาๆ ไฟประดับสีอุ่น และชาสมุนไพร ไม่มีบุคคล',
    isolatedPromptKeywords: 'Cozy rainy window seat, warm fairy lights, chamomile tea, knitted blanket',
    validationFirstTh:
      'วันที่ใจเหนื่อยล้าหรือคิดวนไม่หยุด ไม่จำเป็นต้องฝืนทำตัวให้สดใส อนุญาตให้ตัวเองได้นิ่งเงียบเหมือนวันที่ฝนตกเบาๆ ได้เลย',
    gentleInvitationTh:
      'จินตนาการถึงเสียงฝนพรำนอกกระจกและผ้าห่มนุ่มๆ รอบตัว ปล่อยให้ความตึงเครียดค่อยๆ คลายออกพร้อมลมหายใจ',
    palette: ['#DCE6F2', '#F3E5D8', '#4F46E5'],
  },
  {
    sceneId: 'greenhouse_cafe',
    need: 'grounding',
    baseTitleTh: 'เรือนกระจกพฤกษศาสตร์และแสงแดดรำไร',
    modernTag: '#BotanicalSanctuary',
    imageUrl: '/src/assets/images/safe_greenhouse_cafe_1796196460418.jpg',
    imageAltTh: 'ภาพวาดเรือนกระจกสีเขียวโปร่ง เฟิร์นแขวน ดอกลาเวนเดอร์ และโต๊ะไม้ธรรมชาติ ไม่มีบุคคล',
    isolatedPromptKeywords: 'Airy glasshouse cafe, hanging ferns, pastel lavender blooms, morning sunbeams',
    validationFirstTh:
      'เมื่อรู้สึกอึดอัดหรือกดดัน การขยับสายตาไปหาความโปร่งโล่งและสีเขียวของต้นไม้ช่วยให้ระบบประสาทค่อยๆ ผ่อนลงได้',
    gentleInvitationTh:
      'ลองมองหาเฉดสีเขียวหรือดอกไม้เล็กๆ ในภาพ สูดอากาศเข้าปอดช้าๆ ราวกับได้นั่งพักอยู่ในเรือนกระจกเงียบๆ',
    palette: ['#DCEEE4', '#F4F6EF', '#0F766E'],
  },
  {
    sceneId: 'sunset_clouds',
    need: 'hope_space',
    baseTitleTh: 'ระเบียงสวนชมเมฆพาสเทลยามเย็น',
    modernTag: '#CottonCandyTwilight',
    imageUrl: '/src/assets/images/safe_sunset_clouds_1796196460883.jpg',
    imageAltTh: 'ภาพวาดระเบียงไม้ต่ำพร้อมเบาะพิงนุ่มๆ ไฟสายอุ่น และท้องฟ้าเมฆสีพีชพาสเทล ไม่มีบุคคล',
    isolatedPromptKeywords: 'Low garden terrace deck, floor cushions, cotton-candy twilight clouds',
    validationFirstTh:
      'ต่อให้วันนี้จะรู้สึกตันหรือสับสนแค่ไหน ท้องฟ้ายามเย็นยังค่อยๆ เปลี่ยนสีและเปิดพื้นที่กว้างให้เราได้เสมอ',
    gentleInvitationTh:
      'ลองทอดสายตามองก้อนเมฆนุ่มๆ ในภาพโดยไม่ต้องคิดแก้ปัญหาใดๆ แค่เฝ้าดูลมหายใจที่เข้าออกอย่างสม่ำเสมอ',
    palette: ['#F9E2D8', '#E4DCF6', '#D97706'],
  },
  {
    sceneId: 'vinyl_nook',
    need: 'warmth_rest',
    baseTitleTh: 'มุมบีนแบ็กฟังแผ่นเสียงและโคมไฟอุ่น',
    modernTag: '#VinylSlowPause',
    imageUrl: '/src/assets/images/safe_vinyl_nook_1796196462003.jpg',
    imageAltTh: 'ภาพวาดมุมพักผ่อนสมัยใหม่ เบาะบีนแบ็กนุ่ม โคมไฟกลมสีอุ่น เครื่องเล่นแผ่นเสียง และไม้อวบน้ำ ไม่มีบุคคล',
    isolatedPromptKeywords: 'Plush beanbag nook, warm globe lamp, pastel vinyl turntable, succulents',
    validationFirstTh:
      'คุณไม่จำเป็นต้องทำตัวให้มีประโยชน์ทุกนาที การนั่งเอนหลังอยู่เฉยๆ ในมุมส่วนตัวก็เป็นช่วงเวลาที่มีความหมาย',
    gentleInvitationTh:
      'ปล่อยไหล่ทั้งสองข้างให้ตกลงตามแรงโน้มถ่วงเหมือนได้เอนตัวลงบนเบาะนุ่มๆ และพักสายตาจากทุกการแจ้งเตือน',
    palette: ['#F7ECE1', '#E3ECE6', '#B45309'],
  },
  {
    sceneId: 'starry_garden',
    need: 'hope_space',
    baseTitleTh: 'สวนโคมไฟกระดาษใต้ฟ้าดาวพาสเทล',
    modernTag: '#StarlightCourtyard',
    imageUrl: '/src/assets/images/safe_starry_garden_1796196462285.jpg',
    imageAltTh: 'ภาพวาดสวนเงียบสงบยามค่ำคืนสีลาเวนเดอร์อ่อน โคมไฟกระดาษเรืองแสงนุ่มๆ และดวงดาว ไม่มีบุคคล',
    isolatedPromptKeywords: 'Lavender twilight sky, paper lanterns, stepping stone garden, twinkling stars',
    validationFirstTh:
      'ในคืนที่ความคิดดังกว่าปกติ ความมืดไม่ได้น่ากลัวเสมอไป เมื่อเรามีแสงอุ่นๆ เล็กๆ คอยอยู่เป็นเพื่อน',
    gentleInvitationTh:
      'ค่อยๆ นับจุดแสงโคมไฟหรือดวงดาวในภาพช้าๆ เพื่อพาใจกลับมาอยู่กับจังหวะที่นิ่งและปลอดภัย',
    palette: ['#DCE3F8', '#F6E8D8', '#4338CA'],
  },
  {
    sceneId: 'meadow',
    need: 'grounding',
    baseTitleTh: 'ทุ่งหญ้าดอกไม้แสงเช้าโปร่งสบาย',
    modernTag: '#MorningMeadowReset',
    imageUrl: '/src/assets/images/safe_place_meadow_1796193053752.jpg',
    imageAltTh: 'ภาพสีน้ำทุ่งหญ้าสีเขียวอ่อนและดอกไม้เล็กๆ ยามเช้า ไม่มีบุคคลหรือสิ่งกระตุ้น',
    isolatedPromptKeywords: 'Soft watercolor sunlit sage meadow, morning mist, quiet grounding',
    validationFirstTh:
      'ความกังวลที่เกิดขึ้นตอนนี้เป็นเรื่องจริงและหนักพอสมควร ไม่จำเป็นต้องรีบผลักไสให้หายไปทันที',
    gentleInvitationTh:
      'ลองพักสายตากับทุ่งหญ้าสีเขียวอ่อน สัมผัสฝ่าเท้าที่วางบนพื้น และหายใจเข้าออกช้าๆ สักสองสามรอบ',
    palette: ['#DCE8E0', '#F2EDE2', '#0F766E'],
  },
  {
    sceneId: 'pavilion',
    need: 'warmth_rest',
    baseTitleTh: 'ม้านั่งไม้ใต้ร่มดอกไม้รำไร',
    modernTag: '#BlossomShadeRest',
    imageUrl: '/src/assets/images/safe_place_pavilion_1796193053661.jpg',
    imageAltTh: 'ภาพสีน้ำม้านั่งไม้ใต้ร่มไม้ดอกอ่อนๆ แสงแดดรำไร ไม่มีบุคคล',
    isolatedPromptKeywords: 'Wooden garden bench, dappled afternoon light, soft blossom shade',
    validationFirstTh:
      'ความเหนื่อยล้าที่สะสมมาบอกให้รู้ว่าคุณใช้พลังไปมากแล้ว การอนุญาตให้ตัวเองได้พักไม่ใช่ความอ่อนแอ',
    gentleInvitationTh:
      'ลองจินตนาการว่ามีมุมสงบที่ไม่ต้องแบกรับคำคาดหวังจากใคร อยู่ตรงนี้ได้โดยไม่ต้องพิสูจน์อะไร',
    palette: ['#F2E6DF', '#E5ECE7', '#B45309'],
  },
  {
    sceneId: 'stream',
    need: 'release_calm',
    baseTitleTh: 'ลำธารตื้นใสและก้อนกรวดเนียน',
    modernTag: '#ShallowStreamFlow',
    imageUrl: '/src/assets/images/safe_place_stream_1796193054393.jpg',
    imageAltTh: 'ภาพสีน้ำลำธารตื้นใสเห็นก้อนกรวดและเฟิร์นสีเขียวอ่อน แสงนุ่มนวล',
    isolatedPromptKeywords: 'Shallow clear pebble brook, gentle ferns, morning light',
    validationFirstTh:
      'เมื่อความคิดวนซ้ำและร่างกายตึงเครียด เป็นเรื่องปกติที่ใจอยากหาทางวางความอึดอัดลงชั่วคราว',
    gentleInvitationTh:
      'สังเกตจังหวะลมหายใจที่ค่อยๆ ไหลผ่านเหมือนสายน้ำตื้นๆ โดยไม่ต้องบังคับให้ความคิดหยุดทันที',
    palette: ['#E2ECEB', '#E9EFE5', '#0F766E'],
  },
  {
    sceneId: 'horizon',
    need: 'hope_space',
    baseTitleTh: 'เนินเขากว้างและขอบฟ้ารุ่งอรุณ',
    modernTag: '#OpenHorizonVibe',
    imageUrl: '/src/assets/images/safe_place_horizon_1796193054899.jpg',
    imageAltTh: 'ภาพสีน้ำเนินเขากว้างและท้องฟ้ายามเช้าสีพาสเทลอ่อน ไม่มีหน้าผาหรือบุคคล',
    isolatedPromptKeywords: 'Gentle rolling sage hills, soft dawn pastel sky, open calm horizon',
    validationFirstTh:
      'วันที่มองไม่เห็นทางออกชัดเจนอาจทำให้รู้สึกอึดอัดใจ เราสามารถอยู่กับความไม่แน่นอนนี้ทีละก้าวเล็กๆ ได้',
    gentleInvitationTh:
      'ค่อยๆ เปิดพื้นที่ว่างเล็กๆ ให้ใจได้หายใจ โดยยังไม่ต้องรีบหาคำตอบทั้งหมดในวันนี้',
    palette: ['#F3E9E2', '#E2E9EE', '#3B5BDB'],
  },
];

export const ATMOSPHERIC_VIBES: AtmosphericVibe[] = [
  {
    vibeId: 'morning_dew',
    vibeNameTh: 'แสงเช้าใสสดชื่น',
    vibeBadge: 'Morning Dew',
    capsuleColor: '#0F766E',
    cssFilter: 'brightness(1.03) saturate(1.04)',
    tintOverlayCss: 'linear-gradient(135deg, rgba(236,253,245,0.22), rgba(255,255,255,0.05))',
    overlayEffect: 'mist',
    timeNoteTh: 'บรรยากาศยามเช้าที่ค่อยๆ เริ่มต้นใหม่แบบไม่เร่งรีบ',
  },
  {
    vibeId: 'golden_hour',
    vibeNameTh: 'แสงบ่ายโกลเด้นอาวร์',
    vibeBadge: 'Golden Hour',
    capsuleColor: '#D97706',
    cssFilter: 'sepia(0.14) saturate(1.12) brightness(1.02)',
    tintOverlayCss: 'linear-gradient(135deg, rgba(254,243,199,0.28), rgba(251,191,36,0.08))',
    overlayEffect: 'sunbeams',
    timeNoteTh: 'แสงอุ่นช่วงสี่โมงเย็นที่ชวนวางความเหนื่อยล้าลง',
  },
  {
    vibeId: 'lavender_dusk',
    vibeNameTh: 'ฟ้าพาสเทลลาเวนเดอร์',
    vibeBadge: 'Lavender Dusk',
    capsuleColor: '#6D28D9',
    cssFilter: 'hue-rotate(-8deg) saturate(1.06) brightness(0.99)',
    tintOverlayCss: 'linear-gradient(135deg, rgba(237,233,254,0.26), rgba(196,181,253,0.1))',
    overlayEffect: 'sparkles',
    timeNoteTh: 'โทนม่วงพาสเทลอ่อนโยนที่ช่วยลดความตึงเครียดทางสายตา',
  },
  {
    vibeId: 'matcha_breeze',
    vibeNameTh: 'ลมอ่อนกลิ่นมัทฉะ',
    vibeBadge: 'Matcha Breeze',
    capsuleColor: '#15803D',
    cssFilter: 'hue-rotate(6deg) saturate(1.05) contrast(0.98)',
    tintOverlayCss: 'linear-gradient(135deg, rgba(220,252,231,0.22), rgba(167,243,208,0.08))',
    overlayEffect: 'leaves',
    timeNoteTh: 'ความเขียวสบายตาเหมือนได้พักเบรกจิบชาอุ่นๆ',
  },
  {
    vibeId: 'peach_sunset',
    vibeNameTh: 'ตะวันลับฟ้าสีพีช',
    vibeBadge: 'Peach Sunset',
    capsuleColor: '#EA580C',
    cssFilter: 'sepia(0.12) hue-rotate(-10deg) saturate(1.15)',
    tintOverlayCss: 'linear-gradient(135deg, rgba(255,237,213,0.28), rgba(253,186,116,0.12))',
    overlayEffect: 'clouds',
    timeNoteTh: 'แสงสีพีชอ่อนๆ ที่บอกว่าไม่เป็นไรถ้าวันนี้จะพอแค่นี้ก่อน',
  },
  {
    vibeId: 'soft_rain',
    vibeNameTh: 'ละอองฝนเย็นสบาย',
    vibeBadge: 'Soft Rain',
    capsuleColor: '#2563EB',
    cssFilter: 'saturate(0.92) contrast(0.98) brightness(0.98)',
    tintOverlayCss: 'linear-gradient(180deg, rgba(219,234,254,0.25), rgba(191,219,254,0.1))',
    overlayEffect: 'rain',
    timeNoteTh: 'จังหวะละอองฝนเบาๆ ที่ช่วยล้างเสียงรบกวนในหัว',
  },
  {
    vibeId: 'starlight_glow',
    vibeNameTh: 'แสงดาวและหิ่งห้อยนุ่ม',
    vibeBadge: 'Starlight Glow',
    capsuleColor: '#4338CA',
    cssFilter: 'contrast(1.02) saturate(1.05) brightness(0.96)',
    tintOverlayCss: 'linear-gradient(180deg, rgba(224,231,255,0.22), rgba(165,180,252,0.12))',
    overlayEffect: 'stars',
    timeNoteTh: 'แสงดาวเล็กๆ ที่คอยอยู่เป็นเพื่อนในชั่วโมงที่เงียบสงบ',
  },
  {
    vibeId: 'sakura_drift',
    vibeNameTh: 'กลีบดอกไม้ปลิวช้าๆ',
    vibeBadge: 'Petal Drift',
    capsuleColor: '#DB2777',
    cssFilter: 'hue-rotate(-12deg) brightness(1.02) saturate(1.04)',
    tintOverlayCss: 'linear-gradient(135deg, rgba(252,231,243,0.24), rgba(249,168,212,0.08))',
    overlayEffect: 'petals',
    timeNoteTh: 'ความเคลื่อนไหวช้าๆ ของกลีบดอกไม้ที่ชวนให้ใจช้าลงตาม',
  },
  {
    vibeId: 'warm_bokeh',
    vibeNameTh: 'แสงไฟโบเก้อุ่นใจ',
    vibeBadge: 'Cozy Bokeh',
    capsuleColor: '#B45309',
    cssFilter: 'sepia(0.1) brightness(1.02) saturate(1.08)',
    tintOverlayCss: 'linear-gradient(135deg, rgba(254,249,195,0.22), rgba(253,230,138,0.1))',
    overlayEffect: 'bokeh',
    timeNoteTh: 'ประกายไฟนุ่มนวลที่ชวนนึกถึงมุมโปรดที่ปลอดภัยที่สุด',
  },
  {
    vibeId: 'firefly_calm',
    vibeNameTh: 'แสงเรืองรองยามค่ำ',
    vibeBadge: 'Firefly Calm',
    capsuleColor: '#0D9488',
    cssFilter: 'saturate(1.06) brightness(0.98)',
    tintOverlayCss: 'linear-gradient(135deg, rgba(204,251,241,0.22), rgba(153,246,228,0.08))',
    overlayEffect: 'fireflies',
    timeNoteTh: 'แสงอุ่นเล็กๆ ที่ลอยนิ่งเพื่อบอกให้รู้ว่าคุณปลอดภัยตรงนี้',
  },
];

// 10 Base Scenes x 10 Atmospheric Vibes = 100 Unique Visual Cards (exceeding 96+)
export const SAFE_PLACE_CARDS: SafePlaceCard[] = (() => {
  const cards: SafePlaceCard[] = [];
  let idx = 1;
  for (const scene of BASE_SAFE_SCENES) {
    for (const vibe of ATMOSPHERIC_VIBES) {
      cards.push({
        cardIndex: idx,
        cardCode: `#${String(idx).padStart(3, '0')}`,
        need: scene.need,
        scene,
        vibe,
        titleTh: `${scene.baseTitleTh} · ${vibe.vibeNameTh}`,
        capsuleLabelTh: `ลูกบอล ${vibe.vibeBadge} · ${scene.modernTag}`,
        vibeTag: `${scene.modernTag} · ${vibe.vibeBadge}`,
        palette: scene.palette,
      });
      idx += 1;
    }
  }
  return cards;
})();

export const GROUNDING_PRACTICES_POOL: GroundingPractice[] = [
  {
    id: 'grounding-54321',
    titleTh: 'หลัก Grounding 5-4-3-2-1 ดึงใจกลับสู่ห้องนี้',
    stepsTh: [
      'มองหาสิ่งของรอบตัวที่เห็นชัด 3–5 อย่าง (สังเกตสีและรูปทรงโดยไม่ต้องตัดสิน)',
      'สัมผัสผิวสัมผัสจริง 2 อย่าง เช่น ผิวโต๊ะ เสื้อผ้า หรือฝ่าเท้าที่แตะพื้น',
      'ฟังเสียงที่อยู่ไกลและใกล้ตัวที่สุดอย่างละ 1 เสียง แล้วหายใจออกยาวๆ',
    ],
    breathingCueTh: 'หายใจเข้าทางจมูกช้าๆ 4 วิ · พักเบาๆ 2 วิ · ผ่อนลมหายใจออกยาวๆ 6 วิ',
  },
  {
    id: 'grounding-color-hunt',
    titleTh: 'สแกนสีรอบห้อง (Color Anchor)',
    stepsTh: [
      'กวาดสายตามองหาสิ่งของที่มี "สีเขียว" หรือ "สีฟ้า" ใกล้ตัว 3 ชิ้น',
      'เพ่งมองรายละเอียดของ 1 ชิ้นที่ชอบที่สุดสัก 5 วินาทีเพื่อให้สมองออกจากความคิดวน',
      'วางไหล่ลงและขยับปลายนิ้วมือเบาๆ เพื่อรับรู้ว่าตัวเรายังอยู่ตรงนี้',
    ],
    breathingCueTh: 'สูดลมหายใจเข้าช้าๆ เหมือนรับอากาศบริสุทธิ์ แล้วผ่อนออกยาวทางปาก',
  },
  {
    id: 'grounding-temperature',
    titleTh: 'รับรู้ความอุ่น-เย็นของร่างกาย (Sensory Reset)',
    stepsTh: [
      'นำฝ่ามือทั้งสองข้างถูกันเบาๆ จนรู้สึกอุ่น แล้ววางประคบที่แก้มหรือหลังคอ',
      'สังเกตอุณหภูมิของอากาศที่กระทบปลายจมูกตอนหายใจเข้าเทียบกับตอนหายใจออก',
      'จิบน้ำอุณหภูมิห้องหรือน้ำอุ่นช้าๆ สัก 1 อึกโดยสังเกตความรู้สึกที่ลำคอ',
    ],
    breathingCueTh: 'หายใจเข้า 4 วินาทีอย่างนุ่มนวล และผ่อนลมหายใจออก 6 วินาทีเหมือนเป่าชาอุ่นๆ',
  },
  {
    id: 'grounding-lofi-sound',
    titleTh: 'ฟังเสียงรอบตัวอย่างเป็นกลาง (Sound Anchor)',
    stepsTh: [
      'หลับตาหรือลดสายตาลง แล้วตั้งใจฟังเสียงที่เบาที่สุดรอบตัวในตอนนี้ (เช่น เสียงพัดลม เสียงลม)',
      'แยกแยะว่าเสียงนั้นอยู่ทางซ้าย ขวา หรือไกลออกไป โดยไม่ต้องตีความว่าน่ารำคาญ',
      'ปล่อยให้เสียงเหล่านั้นเป็นฉากหลังขณะที่ใจกลับมาเฝ้าดูลมหายใจ',
    ],
    breathingCueTh: 'หายใจเข้า-ออกเป็นจังหวะสม่ำเสมอ 3 รอบโดยไม่เร่งจังหวะหัวใจ',
  },
  {
    id: 'grounding-butterfly-hug',
    titleTh: 'กอดผีเสื้อปลอบระบบประสาท (Butterfly Tap)',
    stepsTh: [
      'ไขว้มือทั้งสองข้างวางแตะที่หัวไหล่หรือไหปลาร้าฝั่งตรงข้ามเบาๆ',
      'เคาะสลับซ้าย-ขวาช้าๆ อย่างอ่อนโยนราวกับปีกผีเสื้อขยับ (ซ้าย 1.. ขวา 1..)',
      'บอกตัวเองในใจว่า "ตอนนี้ฉันกำลังดูแลตัวเองอยู่ และทุกอย่างช้าลงได้"',
    ],
    breathingCueTh: 'หายใจเข้าช้าๆ ระหว่างเคาะซ้าย-ขวา 4 จังหวะ และผ่อนลมออกยาวๆ',
  },
  {
    id: 'grounding-peripheral-horizon',
    titleTh: 'คลายสายตาจากหน้าจอสู่มุมกว้าง (Wide-Angle Rest)',
    stepsTh: [
      'ละสายตาจากตัวหนังสือบนหน้าจอ มองไปยังมุมห้องหรือนอกหน้าต่างที่ไกลที่สุด',
      'โดยไม่ต้องกลอกตา ลองรับรู้พื้นที่ด้านซ้ายและด้านขวาของสายตาพร้อมกัน',
      'กระพริบตาช้าๆ 2 ครั้ง แล้วปล่อยกล้ามเนื้อรอบดวงตาและหน้าผากให้ผ่อนคลาย',
    ],
    breathingCueTh: 'หายใจเข้า 4 วิ ให้หน้าอกขยายเบาๆ แล้วถอนหายใจออกยาวๆ 6 วิ',
  },
  {
    id: 'grounding-feet-earth',
    titleTh: 'ปักหลักอยู่กับพื้น (Anchor to the Floor)',
    stepsTh: [
      'วางเท้าทั้งสองข้างให้เต็มพื้น หรือรับรู้แรงกดของแผ่นหลังกับพนักพิง',
      'ขยับนิ้วเท้าในรองเท้าหรือบนพื้นเบาๆ เพื่อให้รับรู้สัมผัสจริงใต้ฝ่าเท้า',
      'เตือนตัวเองว่า "ตอนนี้ฉันอยู่ในสถานที่จริง เวลานี้ และปลอดภัยพอที่จะพัก"',
    ],
    breathingCueTh: 'หายใจเข้าช้าๆ ให้ท้องพองเบาๆ แล้วปล่อยน้ำหนักตัวลงบนเก้าอี้พร้อมลมหายใจออก',
  },
  {
    id: 'grounding-hand-heart',
    titleTh: 'วางมือรับความอุ่น (Soothing Touch)',
    stepsTh: [
      'วางฝ่ามือข้างหนึ่งบนกลางหน้าอกและอีกข้างบนหน้าท้องเบาๆ',
      'สังเกตจังหวะอกที่ขยับขึ้นลงช้าๆ โดยไม่ต้องเร่งให้หัวใจเต้นช้าลงทันที',
      'ส่งคำพูดที่ใจดีให้ตัวเอง 1 ประโยค เหมือนกำลังปลอบเพื่อนสนิทที่เหนื่อยมาทั้งวัน',
    ],
    breathingCueTh: 'หายใจเข้า 4 วิ กลั้นเบาๆ 2 วิ ผ่อนลมออกยาวๆ 6 วิ',
  },
  {
    id: 'grounding-thought-defusion',
    titleTh: 'วางความคิดลงบนก้อนเมฆ (Thought Defusion)',
    stepsTh: [
      'เติมคำข้างหน้าความคิดที่กำลังกวนใจว่า "ตอนนี้สมองของฉันกำลังส่งความคิดว่า..."',
      'จินตนาการว่าวางประโยคนั้นไว้บนก้อนเมฆหรือสายน้ำตื้นๆ ให้ลอยผ่านสายตาไปช้าๆ',
      'ดึงความสนใจกลับมาที่ปลายนิ้วมือหรือลมหายใจเข้าออกในวินาทีนี้',
    ],
    breathingCueTh: 'หายใจเข้าช้าๆ เพื่อเปิดพื้นที่ว่างในใจ และผ่อนลมออกเพื่อคลายแรงกด',
  },
  {
    id: 'grounding-jaw-shoulder',
    titleTh: 'คลายจุดตึงเครียด 3 จุด (Body Unclench)',
    stepsTh: [
      'ลดลิ้นลงจากเพดานปาก ปล่อยฟันบนและล่างให้ห่างกันเล็กน้อย คลายคิ้วที่ขมวด',
      'ยกหัวไหล่ขึ้นใกล้หูค้างไว้ 2 วินาที แล้วปล่อยตกลงสุดแรงตามธรรมชาติ',
      'กางนิ้วมือทั้ง 10 นิ้วออกให้สุด 3 วินาที แล้วค่อยๆ วางมือหงายบนตักอย่างสบาย',
    ],
    breathingCueTh: 'สูดลมหายใจเข้าลึก 1 ครั้ง ตามด้วยเข้าซ้ำสั้นๆ อีกนิด แล้วเป่าออกยาวจนสุด',
  },
  {
    id: 'grounding-texture-scan',
    titleTh: 'สำรวจผิวสัมผัสใกล้ตัว (Micro-Texture)',
    stepsTh: [
      'หยิบวัตถุใกล้ตัว 1 ชิ้น เช่น หมอน เสื้อฮู้ด ปากกา หรือแก้วน้ำ',
      'หลับตาลงแล้วสังเกตว่าผิวมันเรียบ ขรุขระ นุ่ม แข็ง เย็น หรืออุ่น',
      'บอกรายละเอียดนั้นในใจ 3 คำ เพื่อดึงสมาธิกลับมาที่ประสาทสัมผัส',
    ],
    breathingCueTh: 'หายใจเข้า 4 วินาที · พัก 2 วินาที · ผ่อนลมออก 6 วินาทีอย่างนุ่มนวล',
  },
  {
    id: 'grounding-10min-bubble',
    titleTh: 'อยู่กับปัจจุบันทีละ 10 นาที (Safe Pause)',
    stepsTh: [
      'เตือนตัวเองอย่างอ่อนโยนว่า "ฉันไม่ต้องแก้ปัญหาทั้งชีวิตให้เสร็จภายในคืนนี้"',
      'เลือก 1 การดูแลตัวเองเล็กที่สุดสำหรับ 10 นาทีนี้ เช่น ดื่มน้ำ ยืดเส้น หรือเปิดเพลงคลอเบาๆ',
      'รับรู้ว่าตอนนี้มีพื้นที่ปลอดภัยเล็กๆ ที่คุณเป็นคนอนุญาตให้ตัวเองได้พัก',
    ],
    breathingCueTh: 'นับจังหวะหายใจเข้า 4 วิ — ออก 6 วิ วนครบ 3 รอบอย่างไม่ต้องเร่งรีบ',
  },
];

// Keep backward-compatible lookup keyed by BroadEmotionalNeed
export const SAFE_PLACE_CATALOG: Record<BroadEmotionalNeed, SafePlaceItem> = {
  grounding: buildSafePlaceItemFromCard(SAFE_PLACE_CARDS[0]),
  warmth_rest: buildSafePlaceItemFromCard(SAFE_PLACE_CARDS[40]),
  release_calm: buildSafePlaceItemFromCard(SAFE_PLACE_CARDS[10]),
  hope_space: buildSafePlaceItemFromCard(SAFE_PLACE_CARDS[30]),
};

function buildSafePlaceItemFromCard(card: SafePlaceCard): SafePlaceItem {
  return {
    need: card.need,
    capsuleLabelTh: card.capsuleLabelTh,
    capsuleColor: card.vibe.capsuleColor,
    capsuleAccent: card.palette[0],
    titleTh: card.titleTh,
    validationFirstTh: card.scene.validationFirstTh,
    gentleInvitationTh: `${card.scene.gentleInvitationTh} (${card.vibe.timeNoteTh})`,
    imageUrl: card.scene.imageUrl,
    imageAltTh: card.scene.imageAltTh,
    isolatedPromptKeywords: `${card.scene.isolatedPromptKeywords}, ${card.vibe.vibeBadge}`,
    negativePrompt:
      'humans, faces, sharp objects, cliffs, heights, deep water, dark shadows, depressing atmosphere',
    palette: card.palette,
  };
}

function detectThoughtTheme(reflection?: CbtReflectionResult | null): ThoughtTheme {
  if (!reflection) return 'general_distress';
  const combined = `${reflection.situation} ${reflection.automatic_thoughts} ${reflection.emotions
    .map((e) => e.label)
    .join(' ')}`.toLowerCase();

  if (/(ไม่เก่ง|ล้มเหลว|ผิดพลาด|ไร้ค่า|ไม่ดีพอ|โง่|ภาระ|โทษตัวเอง|เสียหน้า|สู้คนอื่นไม่ได้)/.test(combined)) {
    return 'self_criticism';
  }
  if (/(เหนื่อย|ท้อ|หมดแรง|งานเยอะ|รับไม่ไหว|กดดัน|ล้น|หนักมาก|นอนไม่หลับ|เครียด|สอบ|เรียน)/.test(combined)) {
    return 'overwhelm_burnout';
  }
  if (/(ทะเลาะ|น้อยใจ|ความสัมพันธ์|เพื่อน|ครอบครัว|แฟน|หัวหน้า|คนอื่นคิด|ปฏิเสธ|ถูกเมิน|ไม่เข้าใจ)/.test(combined)) {
    return 'relationship_worry';
  }
  if (/(อนาคต|กลัวจะ|ไม่รู้จะทำยังไง|ไม่แน่ใจ|มืดแปดด้าน|กังวลว่าจะ|กลัวพลาด|ตัน)/.test(combined)) {
    return 'uncertainty_future';
  }
  if (/(เหงา|โดดเดี่ยว|เศร้า|เสียใจ|ว่างเปล่า|ไม่มีใครเข้าใจ|ร้องไห้)/.test(combined)) {
    return 'sadness_loneliness';
  }
  return 'general_distress';
}

function buildThoughtSnippet(reflection?: CbtReflectionResult | null): string {
  const raw =
    reflection?.automatic_thoughts?.trim() ||
    reflection?.situation?.trim() ||
    '';
  if (!raw || raw.includes('ยังไม่ได้ระบุชัดเจน')) return '';
  const cleaned = raw.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ');
  return cleaned.length > 74 ? `${cleaned.slice(0, 71)}...` : cleaned;
}

const ENCOURAGEMENT_BY_THEME: Record<
  ThoughtTheme,
  Array<{ title: string; body: (snippet: string, emotion: string) => string }>
> = {
  self_criticism: [
    {
      title: 'เสียงตำหนิตัวเองเป็นแค่ "โหมดป้องกันตัวที่เข้มงวดเกินไป" ไม่ใช่ความจริงทั้งหมด',
      body: (snippet, emotion) =>
        `${snippet ? `เมื่อความคิดอย่าง "${snippet}" ผุดขึ้นมา ` : ''}ความรู้สึก${emotion}ย่อมตามมาเป็นเรื่องปกติ ความผิดพลาดหรือวันที่ทำได้ไม่เต็มร้อยไม่ได้ลบความพยายามที่ผ่านมาของคุณเลย ลองหายใจช้าๆ และพูดกับตัวเองให้เบาลงสักครึ่งหนึ่งนะ`,
    },
    {
      title: 'คุณค่าของคุณไม่ได้วัดจากคะแนนหรือความสมบูรณ์แบบในวันนี้วันเดียว',
      body: (snippet, emotion) =>
        `${snippet ? `เสียงในใจที่บอกว่า "${snippet}" ฟังดูหนักมากสำหรับคนที่กำลังแบกความรู้สึก${emotion}อยู่ ` : ''}ตอนนี้ไม่จำเป็นต้องพิสูจน์อะไรกับใคร แค่อนุญาตให้ตัวเองเป็นคนธรรมดาที่กำลังเรียนรู้และได้พักก็พอแล้ว`,
    },
    {
      title: 'ใจดีกับตัวเองในวันที่ล้า เท่ากับตอนที่ปลอบเพื่อนสนิท',
      body: (snippet) =>
        `${snippet ? `เวลาที่คิดถึง "${snippet}" ` : ''}ลองถามตัวเองเบาๆ ว่าถ้าเพื่อนที่เรารักมาเจอเรื่องเดียวกันนี้ เราจะพูดปลอบเขาว่าอย่างไร แล้วลองมอบคำพูดนั้นให้ตัวเองในนาทีนี้ดูนะ`,
    },
  ],
  overwhelm_burnout: [
    {
      title: 'การรู้สึกว่า "ล้นและไม่ไหวแล้ว" คือปุ่มพักฉุกเฉินของร่างกาย ไม่ใช่ความอ่อนแอ',
      body: (snippet, emotion) =>
        `${snippet ? `ท่ามกลางเรื่อง "${snippet}" ที่พาให้ความรู้สึก${emotion}พุ่งขึ้น ` : ''}สมองกำลังขอเวลาหยุดรับข้อมูลใหม่ชั่วคราว คุณไม่จำเป็นต้องเคลียร์ทุกอย่างให้เสร็จในคืนนี้ แค่หายใจช้าๆ และดูแลใจในชั่วโมงนี้ให้ปลอดภัยก่อน`,
    },
    {
      title: 'โลกยังหมุนต่อได้ แม้คุณจะวางภาระลงพักสัก 5 นาที',
      body: (snippet) =>
        `${snippet ? `สิ่งที่เจออย่าง "${snippet}" ใช้พลังชีวิตไปไม่น้อยเลย ` : ''}ลองอนุญาตให้ตัวเองออฟไลน์จากความกังวลชั่วคราว วางบ่าลง ดื่มน้ำสักนิด แล้วค่อยกลับมาเดินต่อตอนที่แรงใจฟื้นขึ้น`,
    },
    {
      title: 'ทำได้แค่ไหนในวันนี้ ก็ถือว่ามากพอสำหรับพลังที่มีแล้ว',
      body: (snippet, emotion) =>
        `${snippet ? `แม้เรื่อง "${snippet}" ยังทำให้รู้สึก${emotion}อยู่ ` : ''}การที่คุณกล้าหยุดพักและรับฟังตัวเองตอนนี้คือการดูแลสุขภาพใจที่ฉลาดและอ่อนโยนที่สุดแล้ว`,
    },
  ],
  relationship_worry: [
    {
      title: 'ความสัมพันธ์สำคัญกับใจเรา แต่ขอบเขตความสงบของเราก็สำคัญไม่แพ้กัน',
      body: (snippet, emotion) =>
        `${snippet ? `ความกังวลจากเรื่อง "${snippet}" ที่ทำให้รู้สึก${emotion} ` : ''}สะท้อนว่าคุณเป็นคนที่แคร์ความรู้สึกคนรอบข้างมาก แต่ตอนนี้ลองดึงสายตากลับมาโอบกอดใจตัวเองก่อน ไม่ต้องรีบเดาใจใครหรือรีบแก้ทั้งหมดในขณะที่ใจยังสั่น`,
    },
    {
      title: 'คุณไม่จำเป็นต้องแบกความคาดหวังของทุกคนไว้คนเดียว',
      body: (snippet) =>
        `${snippet ? `เมื่อใจยังวนอยู่กับ "${snippet}" ` : ''}ขอให้กลับมาอยู่กับพื้นที่ส่วนตัวตรงนี้ ลมหายใจนี้เป็นของคุณคนเดียว ที่ที่คุณไม่ต้องเอาใจใครและเป็นตัวเองได้อย่างปลอดภัย`,
    },
  ],
  uncertainty_future: [
    {
      title: 'การยังไม่เห็นคำตอบทั้งหมดวันนี้ ไม่ได้แปลว่าอนาคตจะไม่มีทางออก',
      body: (snippet, emotion) =>
        `${snippet ? `ความคิดกังวลเรื่อง "${snippet}" ทำให้ใจรู้สึก${emotion}และอยากเร่งหาคำตอบทันที ` : ''}สมองมักฉายภาพแย่ที่สุดเพื่อเตรียมรับมือ แต่ในวินาทีปัจจุบันตรงนี้ เรายังปลอดภัยและค่อยๆ เลือกก้าวเล็กที่สุดเพียงก้าวเดียวได้เสมอ`,
    },
    {
      title: 'ดึงความสนใจจากพรุ่งนี้ กลับมาตั้งหลักที่ลมหายใจวินาทีนี้',
      body: (snippet) =>
        `${snippet ? `ต่อให้เรื่อง "${snippet}" ยังคลุมเครืออยู่ในตอนนี้ ` : ''}แค่เท้ายังแตะพื้นและยังมีลมหายใจเข้าออกตรงหน้า ก็แปลว่าคุณยังมีความมั่นคงให้ยึดจับอยู่เสมอ`,
    },
  ],
  sadness_loneliness: [
    {
      title: 'วันที่ใจเหงาหรือโหวง ไม่จำเป็นต้องฝืนยิ้มเพื่อใครเลย',
      body: (snippet, emotion) =>
        `${snippet ? `ในวันที่เผชิญกับ "${snippet}" จนรู้สึก${emotion} ` : ''}ความรู้สึกนี้มีสิทธิ์ที่จะถูกวางไว้ตรงนี้อย่างซื่อสัตย์ การได้อยู่เงียบๆ กับตัวเองอย่างอ่อนโยน หรือส่งข้อความหาคนที่ไว้ใจ/สายด่วน 1323 เมื่ออยากมีคนรับฟัง เป็นสิ่งที่ทำได้เสมอ`,
    },
    {
      title: 'ในความเงียบตรงนี้ คุณกำลังอยู่เป็นเพื่อนกับตัวเองอย่างไม่ทอดทิ้ง',
      body: (snippet) =>
        `${snippet ? `แม้เรื่อง "${snippet}" จะทำให้ใจหนักอึ้ง ` : ''}ลองวางมือเบาๆ บนหน้าอกเพื่อรับรู้ว่าคุณยังมีตัวตน มีความหมาย และไม่จำเป็นต้องผ่านความหนักนี้เพียงลำพังตลอดไป`,
    },
  ],
  general_distress: [
    {
      title: 'ความคิดลบเป็นเหมือนเมฆที่ลอยผ่าน ไม่ใช่ตัวตนทั้งหมดของคุณ',
      body: (snippet, emotion) =>
        `${snippet ? `เสียงในหัวอย่าง "${snippet}" อาจทำให้ความรู้สึก${emotion}ดูใหญ่และแน่นขึ้น ` : ''}การที่คุณหยุดรับฟังตัวเองโดยไม่ตัดสินคือจุดเริ่มต้นที่ดีมากแล้ว ค่อยๆ หายใจช้าๆ แล้วพักสายตาในมุมสงบนี้สักครู่นะ`,
    },
    {
      title: 'ช้าลงอีกนิดได้นะ ไม่ต้องรีบโอเคในทันที',
      body: (snippet, emotion) =>
        `${snippet ? `จากสถานการณ์ที่คิดถึงเรื่อง "${snippet}" จนใจรู้สึก${emotion} ` : ''}แค่สังเกตร่างกายที่นั่งอยู่ตรงนี้ สัมผัสลมหายใจที่ค่อยๆ เบาลง ก็เพียงพอสำหรับช่วงเวลาพักใจนี้แล้ว`,
    },
  ],
};

const SEEN_SAFE_CARDS_STORAGE_KEY = 'kitarrai_seen_safe_cards_v1';

export interface SeenSafeCardState {
  seenCardIndexes: number[];
  lastCardIndex: number | null;
  lastSceneId: string | null;
}

export function cryptoRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  try {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
      const buf = new Uint32Array(1);
      let rand = 0;
      do {
        window.crypto.getRandomValues(buf);
        rand = buf[0];
      } while (rand >= limit);
      return rand % maxExclusive;
    }
  } catch {
    // Fallback to Math.random below
  }
  return Math.floor(Math.random() * maxExclusive);
}

export function loadSeenSafeCardState(): SeenSafeCardState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { seenCardIndexes: [], lastCardIndex: null, lastSceneId: null };
    }
    const raw = window.localStorage.getItem(SEEN_SAFE_CARDS_STORAGE_KEY);
    if (!raw) {
      return { seenCardIndexes: [], lastCardIndex: null, lastSceneId: null };
    }
    const parsed = JSON.parse(raw) as Partial<SeenSafeCardState>;
    return {
      seenCardIndexes: Array.isArray(parsed.seenCardIndexes)
        ? parsed.seenCardIndexes.filter((n): n is number => typeof n === 'number')
        : [],
      lastCardIndex: typeof parsed.lastCardIndex === 'number' ? parsed.lastCardIndex : null,
      lastSceneId: typeof parsed.lastSceneId === 'string' ? parsed.lastSceneId : null,
    };
  } catch {
    return { seenCardIndexes: [], lastCardIndex: null, lastSceneId: null };
  }
}

export function saveSeenSafeCardState(state: SeenSafeCardState): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SEEN_SAFE_CARDS_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSeenSafeCardState(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(SEEN_SAFE_CARDS_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
}

export function createSafePlaceGachaDraw(
  _preferredNeed: BroadEmotionalNeed,
  reflection?: CbtReflectionResult | null,
  previousDraw?: SafePlaceGachaDraw | null,
  forceNeed?: BroadEmotionalNeed,
  seenCardIndexes?: number[]
): SafePlaceGachaDraw {
  const persisted = loadSeenSafeCardState();
  const effectiveSeen =
    seenCardIndexes && seenCardIndexes.length > 0
      ? seenCardIndexes
      : persisted.seenCardIndexes;
  const lastCardIdx = previousDraw?.card.cardIndex ?? persisted.lastCardIndex;
  const lastSceneId = previousDraw?.card.scene.sceneId ?? persisted.lastSceneId;

  const seenSet = new Set(effectiveSeen);
  let availableCards = SAFE_PLACE_CARDS.filter(
    (c) =>
      !seenSet.has(c.cardIndex) &&
      c.cardIndex !== lastCardIdx &&
      c.scene.sceneId !== lastSceneId
  );

  if (forceNeed) {
    const needFresh = availableCards.filter((c) => c.need === forceNeed);
    if (needFresh.length > 0) {
      availableCards = needFresh;
    } else {
      const needNonLast = SAFE_PLACE_CARDS.filter(
        (c) =>
          c.need === forceNeed &&
          c.cardIndex !== lastCardIdx &&
          c.scene.sceneId !== lastSceneId
      );
      availableCards =
        needNonLast.length > 0
          ? needNonLast
          : SAFE_PLACE_CARDS.filter(
              (c) => c.need === forceNeed && c.cardIndex !== lastCardIdx
            );
    }
  } else {
    // If all scenes were seen in remaining unseen cards, allow same scene with unseen cardIndex (still excluding lastCardIdx)
    if (availableCards.length === 0) {
      availableCards = SAFE_PLACE_CARDS.filter(
        (c) => !seenSet.has(c.cardIndex) && c.cardIndex !== lastCardIdx
      );
    }
    // Full 100-card cycle exhausted -> reset cycle while still avoiding the previous scene & card
    if (availableCards.length === 0) {
      availableCards = SAFE_PLACE_CARDS.filter(
        (c) => c.cardIndex !== lastCardIdx && c.scene.sceneId !== lastSceneId
      );
    }
  }

  // Uniform random selection via cryptoRandomInt across distinct scenes first so visuals always vary
  const distinctSceneIds = Array.from(new Set(availableCards.map((c) => c.scene.sceneId)));
  const chosenSceneId = distinctSceneIds[cryptoRandomInt(distinctSceneIds.length)];
  const sceneCards = availableCards.filter((c) => c.scene.sceneId === chosenSceneId);
  const poolToPick = sceneCards.length > 0 ? sceneCards : availableCards;
  const chosenCard =
    poolToPick[cryptoRandomInt(poolToPick.length)] ??
    SAFE_PLACE_CARDS[cryptoRandomInt(SAFE_PLACE_CARDS.length)];

  // Persist non-PII card history immediately so refreshes or returning sessions never repeat the same start image
  const nextSeen =
    effectiveSeen.length >= SAFE_PLACE_CARDS.length - 1
      ? [chosenCard.cardIndex]
      : effectiveSeen.includes(chosenCard.cardIndex)
        ? effectiveSeen
        : [...effectiveSeen, chosenCard.cardIndex];

  saveSeenSafeCardState({
    seenCardIndexes: nextSeen,
    lastCardIndex: chosenCard.cardIndex,
    lastSceneId: chosenCard.scene.sceneId,
  });

  const practiceCandidates = GROUNDING_PRACTICES_POOL.filter(
    (g) => g.id !== previousDraw?.grounding.id
  );
  const grounding =
    practiceCandidates[cryptoRandomInt(practiceCandidates.length)] ??
    GROUNDING_PRACTICES_POOL[0];

  const theme = detectThoughtTheme(reflection);
  const snippet = buildThoughtSnippet(reflection);
  const mainEmotion = reflection?.emotions?.[0]?.label?.trim() || 'หนักใจ';
  const templates = ENCOURAGEMENT_BY_THEME[theme];
  const templateCandidates = templates.filter(
    (t) => t.title !== previousDraw?.encouragementTitleTh
  );
  const chosenTemplate =
    templateCandidates[cryptoRandomInt(templateCandidates.length)] ?? templates[0];

  return {
    drawId: `${Date.now()}-${cryptoRandomInt(100000)}`,
    card: chosenCard,
    item: buildSafePlaceItemFromCard(chosenCard),
    grounding,
    encouragementTitleTh: chosenTemplate.title,
    encouragementBodyTh: chosenTemplate.body(snippet, mainEmotion),
    totalPoolCount: SAFE_PLACE_CARDS.length,
  };
}

const BODY_AWARENESS_PRIORITY_IDS = [
  'grounding-feet-earth',
  'grounding-jaw-shoulder',
  'grounding-hand-heart',
  'grounding-butterfly-hug',
  'grounding-temperature',
  'grounding-peripheral-horizon',
  'grounding-texture-scan',
  'grounding-lofi-sound',
  'grounding-color-hunt',
  'grounding-54321',
  'grounding-thought-defusion',
  'grounding-10min-bubble',
];

export function buildProgressiveBodyAwarenessPrompts(
  firstPractice?: GroundingPractice | null
): string[] {
  const orderedPractices: GroundingPractice[] = [];
  const usedIds = new Set<string>();

  if (firstPractice) {
    orderedPractices.push(firstPractice);
    usedIds.add(firstPractice.id);
  }

  for (const id of BODY_AWARENESS_PRIORITY_IDS) {
    if (usedIds.has(id)) continue;
    const found = GROUNDING_PRACTICES_POOL.find((p) => p.id === id);
    if (found) {
      orderedPractices.push(found);
      usedIds.add(found.id);
    }
  }

  for (const practice of GROUNDING_PRACTICES_POOL) {
    if (!usedIds.has(practice.id)) {
      orderedPractices.push(practice);
      usedIds.add(practice.id);
    }
  }

  return orderedPractices.flatMap((p) => p.stepsTh);
}
