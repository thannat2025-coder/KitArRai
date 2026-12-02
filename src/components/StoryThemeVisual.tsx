import React, { useState } from 'react';
import { Image as ImageIcon, ShieldCheck, Sparkles } from 'lucide-react';
import type { CbtReflectionResult, SafetyGateResult, StorySceneKey, StoryThemeVisual as StoryThemeVisualType } from '../types/cbt';
import { evaluateVisualSafety } from '../lib/safetyGate';

interface SceneConfig {
  imageUrl: string;
  imageAltTh: string;
  backdropGradient: string;
  tintOverlay: string;
  badgeTh: string;
}

const SCENE_CONFIGS: Record<StorySceneKey, SceneConfig> = {
  work_desk: {
    imageUrl: '/src/assets/images/safe_lofi_desk_1796196459254.jpg',
    imageAltTh: 'ภาพบรรยากาศโต๊ะทำงานไม้และแสงธรรมชาติอันสงบ ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #E8EEF9, #F5EFE6)',
    tintOverlay: 'linear-gradient(180deg, rgba(59,91,219,0.08), rgba(15,23,42,0.34))',
    badgeTh: 'ธีมเรื่องงานและความรับผิดชอบ',
  },
  study_books: {
    imageUrl: '/src/assets/images/safe_greenhouse_cafe_1796196460418.jpg',
    imageAltTh: 'ภาพบรรยากาศมุมอ่านหนังสือโปร่งสบายและต้นไม้สีเขียว ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #E6F4EE, #F2EFE9)',
    tintOverlay: 'linear-gradient(180deg, rgba(15,118,110,0.08), rgba(15,23,42,0.32))',
    badgeTh: 'ธีมการเรียน การสอบ และความคาดหวัง',
  },
  rainy_window: {
    imageUrl: '/src/assets/images/safe_rainy_window_1796196459771.jpg',
    imageAltTh: 'ภาพบรรยากาศริมหน้าต่างในวันฝนตกพรำและไฟสีอุ่น ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #E0E8F5, #EDE4DA)',
    tintOverlay: 'linear-gradient(180deg, rgba(30,58,138,0.12), rgba(15,23,42,0.38))',
    badgeTh: 'ธีมวันฝนตกและความรู้สึกหนักใจ',
  },
  social_cafe: {
    imageUrl: '/src/assets/images/safe_vinyl_nook_1796196462003.jpg',
    imageAltTh: 'ภาพบรรยากาศมุมพักผ่อนเงียบๆ และแสงไฟอบอุ่น ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #F6ECE3, #E6ECE8)',
    tintOverlay: 'linear-gradient(180deg, rgba(180,83,9,0.10), rgba(15,23,42,0.34))',
    badgeTh: 'ธีมความสัมพันธ์และบทสนทนา',
  },
  night_overthink: {
    imageUrl: '/src/assets/images/safe_starry_garden_1796196462285.jpg',
    imageAltTh: 'ภาพบรรยากาศค่ำคืนใต้ฟ้าดาวและแสงโคมไฟนุ่มนวล ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #DDE3F6, #F2E7DB)',
    tintOverlay: 'linear-gradient(180deg, rgba(67,56,202,0.14), rgba(15,23,42,0.42))',
    badgeTh: 'ธีมความคิดวนยามค่ำคืน',
  },
  home_quiet: {
    imageUrl: '/src/assets/images/safe_place_pavilion_1796193053661.jpg',
    imageAltTh: 'ภาพบรรยากาศมุมสงบใต้ร่มไม้และแสงรำไร ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #F2E7DF, #E5ECE7)',
    tintOverlay: 'linear-gradient(180deg, rgba(180,83,9,0.08), rgba(15,23,42,0.32))',
    badgeTh: 'ธีมพื้นที่บ้านและความเหนื่อยล้า',
  },
  city_commute: {
    imageUrl: '/src/assets/images/safe_sunset_clouds_1796196460883.jpg',
    imageAltTh: 'ภาพบรรยากาศท้องฟ้ายามเย็นและก้อนเมฆสีพาสเทล ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #F8E2D8, #E6DFF5)',
    tintOverlay: 'linear-gradient(180deg, rgba(217,119,6,0.10), rgba(15,23,42,0.34))',
    badgeTh: 'ธีมช่วงเปลี่ยนผ่านและความไม่แน่นอน',
  },
  dawn_horizon: {
    imageUrl: '/src/assets/images/safe_place_horizon_1796193054899.jpg',
    imageAltTh: 'ภาพบรรยากาศเนินเขากว้างและขอบฟ้ายามเช้า ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #F1EAE3, #E3EAF1)',
    tintOverlay: 'linear-gradient(180deg, rgba(59,91,219,0.08), rgba(15,23,42,0.30))',
    badgeTh: 'ธีมการตั้งหลักและพื้นที่โปร่งโล่ง',
  },
};

export function inferStoryThemeFromText(text: string): StoryThemeVisualType {
  const lower = text.toLowerCase();
  if (/(งาน|หัวหน้า|ออฟฟิศ|ประชุม|โปรเจกต์|เงินเดือน|ลูกค้า|deadline|เอกสาร|บริษัท)/.test(lower)) {
    return {
      scene_key: 'work_desk',
      title_th: 'มุมโต๊ะทำงานและภาระหน้าที่ในวันนี้',
      mood_caption_th: 'ภาพสะท้อนช่วงเวลาที่เรื่องงานและความรับผิดชอบถาโถมเข้ามาพร้อมกัน',
      accent_color: '#3B5BDB',
    };
  }
  if (/(เรียน|สอบ|อาจารย์|เกรด|การบ้าน|วิทยานิพนธ์|มหาลัย|โรงเรียน|คะแนน)/.test(lower)) {
    return {
      scene_key: 'study_books',
      title_th: 'มุมหนังสือและความตั้งใจที่แบกไว้',
      mood_caption_th: 'บรรยากาศของความพยายามและความกดดันเรื่องการเรียนที่อยากพักหายใจ',
      accent_color: '#0F766E',
    };
  }
  if (/(แฟน|เพื่อน|ทะเลาะ|คุยกับ|ครอบครัว|แม่|พ่อ|พี่|น้อง|คนอื่น|ถูกเมิน|น้อยใจ)/.test(lower)) {
    return {
      scene_key: 'social_cafe',
      title_th: 'พื้นที่เงียบหลังบทสนทนาและความสัมพันธ์',
      mood_caption_th: 'ช่วงเวลาที่ใจกำลังประมวลผลความรู้สึกจากผู้คนรอบตัว',
      accent_color: '#B45309',
    };
  }
  if (/(นอนไม่หลับ|กลางคืน|ดึก|คิดวน|ฟุ้งซ่าน|ตีหนึ่ง|ตีสอง|ตีสาม)/.test(lower)) {
    return {
      scene_key: 'night_overthink',
      title_th: 'คืนที่ความคิดยังสว่างกว่าท้องฟ้า',
      mood_caption_th: 'แสงดาวและโคมไฟอ่อนๆ ที่อยู่เป็นเพื่อนในชั่วโมงที่ความคิดยังไม่หลับ',
      accent_color: '#4338CA',
    };
  }
  if (/(บ้าน|ห้อง|เหนื่อย|หมดแรง|พัก|ง่วง)/.test(lower)) {
    return {
      scene_key: 'home_quiet',
      title_th: 'มุมพักเงียบๆ ในวันที่ใช้พลังไปมากแล้ว',
      mood_caption_th: 'บรรยากาศที่ชวนวางภาระหนักลงชั่วคราวโดยไม่ต้องรีบอธิบายอะไร',
      accent_color: '#B45309',
    };
  }
  if (/(อนาคต|ทางออก|ไม่รู้จะ|เดินทาง|รถติด|เปลี่ยนงาน|กังวลว่าจะ)/.test(lower)) {
    return {
      scene_key: 'city_commute',
      title_th: 'ทิวทัศน์ยามเย็นกับคำถามที่ยังรอคำตอบ',
      mood_caption_th: 'แสงเย็นอ่อนๆ ที่เตือนให้รู้ว่าทุกช่วงเปลี่ยนผ่านยังค่อยๆ เดินต่อได้',
      accent_color: '#D97706',
    };
  }
  if (/(เศร้า|ร้องไห้|เหงา|ฝน|อึดอัด|ท้อ)/.test(lower)) {
    return {
      scene_key: 'rainy_window',
      title_th: 'หน้าต่างในวันที่ใจมีเมฆครึ้มและฝนพรำ',
      mood_caption_th: 'ความรู้สึกหนักใจกำลังถูกโอบรับไว้อย่างอ่อนโยนหลังบานหน้าต่าง',
      accent_color: '#3B5BDB',
    };
  }
  return {
    scene_key: 'dawn_horizon',
    title_th: 'ภาพบรรยากาศเรื่องราวที่คุณเพิ่งเล่าออกมา',
    mood_caption_th: 'พื้นที่กลางสำหรับมองเห็นเรื่องราวและความรู้สึกของคุณอย่างชัดเจนขึ้น',
    accent_color: '#3B5BDB',
  };
}

function renderStoryThemeMotif(sceneKey: StorySceneKey): React.ReactNode {
  switch (sceneKey) {
    case 'rainy_window':
      return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 800 360" aria-hidden="true">
          {[90, 170, 260, 340, 440, 530, 620, 710].map((x, idx) => (
            <line
              key={x}
              x1={x}
              y1={24 + (idx % 3) * 28}
              x2={x - 14}
              y2={96 + (idx % 3) * 28}
              stroke="rgba(255,255,255,0.45)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          ))}
        </svg>
      );
    case 'night_overthink':
      return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 800 360" aria-hidden="true">
          {[
            [110, 58, 2.4], [220, 42, 1.8], [370, 70, 2.2], [510, 46, 2.6],
            [640, 64, 2.0], [720, 48, 2.4], [160, 110, 1.6], [590, 115, 1.8],
          ].map(([cx, cy, r], i) => (
            <circle key={i} cx={cx} cy={cy} r={r} fill="rgba(255,255,255,0.78)" />
          ))}
        </svg>
      );
    case 'work_desk':
    case 'study_books':
      return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 800 360" aria-hidden="true">
          <polygon points="560,0 740,0 470,360 280,360" fill="rgba(255,248,220,0.16)" />
          <polygon points="690,0 800,0 620,360 490,360" fill="rgba(255,248,220,0.10)" />
        </svg>
      );
    case 'social_cafe':
    case 'city_commute':
      return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 800 360" aria-hidden="true">
          {[
            [120, 78, 22], [230, 52, 14], [610, 70, 26], [710, 120, 16],
          ].map(([cx, cy, r], i) => (
            <circle key={i} cx={cx} cy={cy} r={r} fill="rgba(255,244,214,0.20)" />
          ))}
        </svg>
      );
    default:
      return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 800 360" aria-hidden="true">
          {[
            [140, 64], [380, 48], [620, 74],
          ].map(([x, y], i) => (
            <path
              key={i}
              d={`M${x} ${y - 6} L${x + 2} ${y - 2} L${x + 6} ${y} L${x + 2} ${y + 2} L${x} ${y + 6} L${x - 2} ${y + 2} L${x - 6} ${y} L${x - 2} ${y - 2} Z`}
              fill="rgba(255,255,255,0.62)"
            />
          ))}
        </svg>
      );
  }
}

export const StoryThemeVisual: React.FC<{
  reflection: CbtReflectionResult;
  safetyLevel: 0 | 1 | 2 | 3;
  lowStimulationMode: boolean;
}> = ({ reflection, safetyLevel, lowStimulationMode }) => {
  const [imgError, setImgError] = useState(false);

  const theme =
    reflection.story_theme ??
    inferStoryThemeFromText(`${reflection.situation} ${reflection.automatic_thoughts}`);
  const scene = SCENE_CONFIGS[theme.scene_key] ?? SCENE_CONFIGS.dawn_horizon;

  const visualGate: SafetyGateResult = evaluateVisualSafety(
    reflection.broad_emotional_need,
    theme.title_th,
    'visual_output',
    safetyLevel,
    lowStimulationMode
  );

  if (visualGate.disableImagery) {
    return (
      <div className="rounded-3xl border border-[#CBE7DF] bg-[#F0FDF9] p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
          <div>
            <p className="text-xs font-semibold text-[#0F766E]">
              ธีมเรื่องราวของคุณ (โหมดสงบ — พักการแสดงภาพ)
            </p>
            <h3 className="font-play mt-1 text-base font-bold text-[#162033]">
              {theme.title_th}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#4A5873]">
              {theme.mood_caption_th}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-3xl border border-[#DCE4F2] bg-white shadow-sm">
      <div className="relative">
        {!imgError ? (
          <img
            src={scene.imageUrl}
            alt={scene.imageAltTh}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-56 w-full object-cover sm:h-64"
          />
        ) : (
          <div
            className="flex h-56 w-full items-center justify-center sm:h-64"
            style={{ background: scene.backdropGradient }}
          >
            <ImageIcon className="h-10 w-10 text-[#3B5BDB]/60" />
          </div>
        )}

        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: scene.tintOverlay }}
          aria-hidden="true"
        />
        {renderStoryThemeMotif(theme.scene_key)}

        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 text-white">
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[#162033] backdrop-blur-xs">
            <Sparkles className="h-3.5 w-3.5 text-[#3B5BDB]" />
            <span>ภาพตามธีมเรื่องที่คุณเล่า · {scene.badgeTh}</span>
          </div>
          <h3 className="font-play mt-2 text-lg sm:text-xl font-bold drop-shadow-xs">
            {theme.title_th}
          </h3>
          <p className="mt-1 max-w-2xl text-xs sm:text-sm text-white/95 drop-shadow-xs">
            {theme.mood_caption_th}
          </p>
        </div>
      </div>
    </div>
  );
};
