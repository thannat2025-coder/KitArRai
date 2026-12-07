import React, { useId, useRef, useState } from 'react';
import {
  Download,
  Image as ImageIcon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  CbtReflectionResult,
  SafetyGateResult,
  StorySceneKey,
  StoryThemeVisual as StoryThemeVisualType,
  StoryVisualBlueprint,
  VisualSettingElement,
} from '../types/cbt';
import { evaluateVisualSafety } from '../lib/safetyGate';

interface SceneConfig {
  imageUrl: string;
  imageAltTh: string;
  backdropGradient: string;
  tintOverlay: string;
  badgeTh: string;
  defaultBlueprint: StoryVisualBlueprint;
}

const SCENE_CONFIGS: Record<StorySceneKey, SceneConfig> = {
  work_desk: {
    imageUrl: '/src/assets/images/safe_lofi_desk_1796196459254.jpg',
    imageAltTh: 'ภาพบรรยากาศโต๊ะทำงานไม้และแสงธรรมชาติอันสงบ ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #E8EEF9, #F5EFE6)',
    tintOverlay: 'linear-gradient(180deg, rgba(59,91,219,0.08), rgba(15,23,42,0.42))',
    badgeTh: 'ธีมเรื่องงานและความรับผิดชอบ',
    defaultBlueprint: {
      time_of_day: 'twilight',
      sky_top_hex: '#28385E',
      sky_bottom_hex: '#D7B99D',
      glow_hex: '#FDBA74',
      horizon_hex: '#312E3B',
      atmosphere_effect: 'sunbeams',
      setting_elements: ['window_frame', 'desk_lamp', 'warm_mug', 'notebook', 'potted_plant'],
      focal_summary_th: 'มุมโต๊ะไม้ยามเย็นใต้แสงโคมไฟอุ่น พร้อมสมุดจดและแก้วเครื่องดื่มอุ่นๆ',
    },
  },
  study_books: {
    imageUrl: '/src/assets/images/safe_greenhouse_cafe_1796196460418.jpg',
    imageAltTh: 'ภาพบรรยากาศมุมอ่านหนังสือโปร่งสบายและต้นไม้สีเขียว ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #E6F4EE, #F2EFE9)',
    tintOverlay: 'linear-gradient(180deg, rgba(15,118,110,0.08), rgba(15,23,42,0.40))',
    badgeTh: 'ธีมการเรียน การสอบ และความคาดหวัง',
    defaultBlueprint: {
      time_of_day: 'morning',
      sky_top_hex: '#648F84',
      sky_bottom_hex: '#E4EFE7',
      glow_hex: '#FDE68A',
      horizon_hex: '#2F4640',
      atmosphere_effect: 'sunbeams',
      setting_elements: ['window_frame', 'books_stack', 'potted_plant', 'warm_mug', 'tea_steam'],
      focal_summary_th: 'มุมอ่านหนังสือโปร่งสบาย แสงแดดยามเช้าส่องผ่านใบไม้สีเขียวอย่างอ่อนโยน',
    },
  },
  rainy_window: {
    imageUrl: '/src/assets/images/safe_rainy_window_1796196459771.jpg',
    imageAltTh: 'ภาพบรรยากาศริมหน้าต่างในวันฝนตกพรำและไฟสีอุ่น ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #E0E8F5, #EDE4DA)',
    tintOverlay: 'linear-gradient(180deg, rgba(30,58,138,0.12), rgba(15,23,42,0.45))',
    badgeTh: 'ธีมวันฝนตกและความรู้สึกหนักใจ',
    defaultBlueprint: {
      time_of_day: 'overcast',
      sky_top_hex: '#334E68',
      sky_bottom_hex: '#9FB3C8',
      glow_hex: '#FCD34D',
      horizon_hex: '#243B53',
      atmosphere_effect: 'rain',
      setting_elements: ['window_frame', 'rain_clouds', 'curtains', 'warm_mug', 'tea_steam'],
      focal_summary_th: 'ริมหน้าต่างในวันฝนพรำ ภายในห้องมีชาร้อนและผ้าม่านบางที่โอบกอดความสงบ',
    },
  },
  social_cafe: {
    imageUrl: '/src/assets/images/safe_vinyl_nook_1796196462003.jpg',
    imageAltTh: 'ภาพบรรยากาศมุมพักผ่อนเงียบๆ และแสงไฟอบอุ่น ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #F6ECE3, #E6ECE8)',
    tintOverlay: 'linear-gradient(180deg, rgba(180,83,9,0.10), rgba(15,23,42,0.42))',
    badgeTh: 'ธีมความสัมพันธ์และบทสนทนา',
    defaultBlueprint: {
      time_of_day: 'afternoon',
      sky_top_hex: '#7C4D3A',
      sky_bottom_hex: '#F3DEC9',
      glow_hex: '#FDBA74',
      horizon_hex: '#4A3127',
      atmosphere_effect: 'bokeh',
      setting_elements: ['window_frame', 'vinyl_player', 'warm_mug', 'potted_plant', 'lanterns'],
      focal_summary_th: 'มุมคาเฟ่เงียบสงบ แสงโคมอุ่นและเสียงเพลงเบาๆ ที่ให้พื้นที่หัวใจได้พัก',
    },
  },
  night_overthink: {
    imageUrl: '/src/assets/images/safe_starry_garden_1796196462285.jpg',
    imageAltTh: 'ภาพบรรยากาศค่ำคืนใต้ฟ้าดาวและแสงโคมไฟนุ่มนวล ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #DDE3F6, #F2E7DB)',
    tintOverlay: 'linear-gradient(180deg, rgba(67,56,202,0.14), rgba(15,23,42,0.48))',
    badgeTh: 'ธีมความคิดวนยามค่ำคืน',
    defaultBlueprint: {
      time_of_day: 'night',
      sky_top_hex: '#172042',
      sky_bottom_hex: '#3F4B7A',
      glow_hex: '#FEF08A',
      horizon_hex: '#1E2745',
      atmosphere_effect: 'stars',
      setting_elements: ['crescent_moon', 'distant_hills', 'lanterns', 'calm_water'],
      focal_summary_th: 'ค่ำคืนใต้ฟ้าดาวและเสี้ยวจันทร์อ่อนโยน เหนือเนินเขาสงบเงียบ',
    },
  },
  home_quiet: {
    imageUrl: '/src/assets/images/safe_place_pavilion_1796193053661.jpg',
    imageAltTh: 'ภาพบรรยากาศมุมสงบใต้ร่มไม้และแสงรำไร ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #F2E7DF, #E5ECE7)',
    tintOverlay: 'linear-gradient(180deg, rgba(180,83,9,0.08), rgba(15,23,42,0.40))',
    badgeTh: 'ธีมพื้นที่บ้านและความเหนื่อยล้า',
    defaultBlueprint: {
      time_of_day: 'twilight',
      sky_top_hex: '#5C5470',
      sky_bottom_hex: '#EAD7C7',
      glow_hex: '#FDBA74',
      horizon_hex: '#352F44',
      atmosphere_effect: 'fireflies',
      setting_elements: ['curtains', 'window_frame', 'desk_lamp', 'warm_mug', 'potted_plant'],
      focal_summary_th: 'ห้องพักเงียบสงบยามพลบค่ำ แสงไฟนวลตาชวนให้วางความเหนื่อยล้าลง',
    },
  },
  city_commute: {
    imageUrl: '/src/assets/images/safe_sunset_clouds_1796196460883.jpg',
    imageAltTh: 'ภาพบรรยากาศท้องฟ้ายามเย็นและก้อนเมฆสีพาสเทล ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #F8E2D8, #E6DFF5)',
    tintOverlay: 'linear-gradient(180deg, rgba(217,119,6,0.10), rgba(15,23,42,0.42))',
    badgeTh: 'ธีมช่วงเปลี่ยนผ่านและความไม่แน่นอน',
    defaultBlueprint: {
      time_of_day: 'twilight',
      sky_top_hex: '#6B4C7B',
      sky_bottom_hex: '#F6C6A5',
      glow_hex: '#FDBA74',
      horizon_hex: '#3C314E',
      atmosphere_effect: 'leaves',
      setting_elements: ['distant_hills', 'calm_water', 'lanterns', 'potted_plant'],
      focal_summary_th: 'ขอบฟ้ายามเย็นสีพาสเทลสะท้อนผืนน้ำนิ่งในช่วงเปลี่ยนผ่านของวัน',
    },
  },
  dawn_horizon: {
    imageUrl: '/src/assets/images/safe_place_horizon_1796193054899.jpg',
    imageAltTh: 'ภาพบรรยากาศเนินเขากว้างและขอบฟ้ายามเช้า ไม่มีบุคคล',
    backdropGradient: 'linear-gradient(135deg, #F1EAE3, #E3EAF1)',
    tintOverlay: 'linear-gradient(180deg, rgba(59,91,219,0.08), rgba(15,23,42,0.38))',
    badgeTh: 'ธีมการตั้งหลักและพื้นที่โปร่งโล่ง',
    defaultBlueprint: {
      time_of_day: 'morning',
      sky_top_hex: '#5B7DB1',
      sky_bottom_hex: '#FBE8D3',
      glow_hex: '#FEF08A',
      horizon_hex: '#2F4858',
      atmosphere_effect: 'mist',
      setting_elements: ['distant_hills', 'calm_water', 'potted_plant'],
      focal_summary_th: 'ทิวเขากว้างไกลและแสงอุ่นแรกของวันที่เปิดพื้นที่โล่งสบายให้ใจได้หายใจ',
    },
  },
};

export function getDefaultBlueprintForScene(sceneKey: StorySceneKey): StoryVisualBlueprint {
  return SCENE_CONFIGS[sceneKey]?.defaultBlueprint ?? SCENE_CONFIGS.dawn_horizon.defaultBlueprint;
}

export function inferStoryThemeFromText(text: string): StoryThemeVisualType {
  const lower = text.toLowerCase();
  if (/(งาน|หัวหน้า|ออฟฟิศ|ประชุม|โปรเจกต์|เงินเดือน|ลูกค้า|deadline|เอกสาร|บริษัท)/.test(lower)) {
    return {
      scene_key: 'work_desk',
      title_th: 'มุมโต๊ะทำงานและภาระหน้าที่ในวันนี้',
      mood_caption_th: 'ภาพสะท้อนช่วงเวลาที่เรื่องงานและความรับผิดชอบถาโถมเข้ามาพร้อมกัน',
      accent_color: '#4F46E5',
      visual_blueprint: SCENE_CONFIGS.work_desk.defaultBlueprint,
    };
  }
  if (/(เรียน|สอบ|อาจารย์|เกรด|การบ้าน|วิทยานิพนธ์|มหาลัย|โรงเรียน|คะแนน)/.test(lower)) {
    return {
      scene_key: 'study_books',
      title_th: 'มุมหนังสือและความตั้งใจที่แบกไว้',
      mood_caption_th: 'บรรยากาศของความพยายามและความกดดันเรื่องการเรียนที่อยากพักหายใจ',
      accent_color: '#0D9488',
      visual_blueprint: SCENE_CONFIGS.study_books.defaultBlueprint,
    };
  }
  if (/(แฟน|เพื่อน|ทะเลาะ|คุยกับ|ครอบครัว|แม่|พ่อ|พี่|น้อง|คนอื่น|ถูกเมิน|น้อยใจ)/.test(lower)) {
    return {
      scene_key: 'social_cafe',
      title_th: 'พื้นที่เงียบหลังบทสนทนาและความสัมพันธ์',
      mood_caption_th: 'ช่วงเวลาที่ใจกำลังประมวลผลความรู้สึกจากผู้คนรอบตัว',
      accent_color: '#D97706',
      visual_blueprint: SCENE_CONFIGS.social_cafe.defaultBlueprint,
    };
  }
  if (/(นอนไม่หลับ|กลางคืน|ดึก|คิดวน|ฟุ้งซ่าน|ตีหนึ่ง|ตีสอง|ตีสาม)/.test(lower)) {
    return {
      scene_key: 'night_overthink',
      title_th: 'คืนที่ความคิดยังสว่างกว่าท้องฟ้า',
      mood_caption_th: 'แสงดาวและโคมไฟอ่อนๆ ที่อยู่เป็นเพื่อนในชั่วโมงที่ความคิดยังไม่หลับ',
      accent_color: '#6366F1',
      visual_blueprint: SCENE_CONFIGS.night_overthink.defaultBlueprint,
    };
  }
  if (/(บ้าน|ห้อง|เหนื่อย|หมดแรง|พัก|ง่วง)/.test(lower)) {
    return {
      scene_key: 'home_quiet',
      title_th: 'มุมพักเงียบๆ ในวันที่ใช้พลังไปมากแล้ว',
      mood_caption_th: 'บรรยากาศที่ชวนวางภาระหนักลงชั่วคราวโดยไม่ต้องรีบอธิบายอะไร',
      accent_color: '#D97706',
      visual_blueprint: SCENE_CONFIGS.home_quiet.defaultBlueprint,
    };
  }
  if (/(อนาคต|ทางออก|ไม่รู้จะ|เดินทาง|รถติด|เปลี่ยนงาน|กังวลว่าจะ)/.test(lower)) {
    return {
      scene_key: 'city_commute',
      title_th: 'ทิวทัศน์ยามเย็นกับคำถามที่ยังรอคำตอบ',
      mood_caption_th: 'แสงเย็นอ่อนๆ ที่เตือนให้รู้ว่าทุกช่วงเปลี่ยนผ่านยังค่อยๆ เดินต่อได้',
      accent_color: '#F59E0B',
      visual_blueprint: SCENE_CONFIGS.city_commute.defaultBlueprint,
    };
  }
  if (/(เศร้า|ร้องไห้|เหงา|ฝน|อึดอัด|ท้อ)/.test(lower)) {
    return {
      scene_key: 'rainy_window',
      title_th: 'หน้าต่างในวันที่ใจมีเมฆครึ้มและฝนพรำ',
      mood_caption_th: 'ความรู้สึกหนักใจกำลังถูกโอบรับไว้อย่างอ่อนโยนหลังบานหน้าต่าง',
      accent_color: '#4F46E5',
      visual_blueprint: SCENE_CONFIGS.rainy_window.defaultBlueprint,
    };
  }
  return {
    scene_key: 'dawn_horizon',
    title_th: 'ภาพบรรยากาศเรื่องราวที่คุณเพิ่งเล่าออกมา',
    mood_caption_th: 'พื้นที่กลางสำหรับมองเห็นเรื่องราวและความรู้สึกของคุณอย่างชัดเจนขึ้น',
    accent_color: '#4F46E5',
    visual_blueprint: SCENE_CONFIGS.dawn_horizon.defaultBlueprint,
  };
}

const ComposedGeminiSceneSvg: React.FC<{
  blueprint: StoryVisualBlueprint;
  svgRef?: React.RefObject<SVGSVGElement | null>;
}> = ({ blueprint, svgRef }) => {
  const uid = useId().replace(/:/g, '');
  const elements = new Set<VisualSettingElement>(blueprint.setting_elements);
  const hasWindow = elements.has('window_frame');
  const hasIndoorTable =
    hasWindow ||
    elements.has('desk_lamp') ||
    elements.has('warm_mug') ||
    elements.has('books_stack') ||
    elements.has('notebook') ||
    elements.has('vinyl_player');

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 800 360"
      className="h-60 w-full sm:h-72 block"
      role="img"
      aria-label={blueprint.focal_summary_th}
    >
      <defs>
        <linearGradient id={`sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={blueprint.sky_top_hex} />
          <stop offset="100%" stopColor={blueprint.sky_bottom_hex} />
        </linearGradient>
        <radialGradient id={`glow-${uid}`} cx="50%" cy="46%" r="48%">
          <stop offset="0%" stopColor={blueprint.glow_hex} stopOpacity="0.68" />
          <stop offset="55%" stopColor={blueprint.glow_hex} stopOpacity="0.22" />
          <stop offset="100%" stopColor={blueprint.glow_hex} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`lampCone-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={blueprint.glow_hex} stopOpacity="0.48" />
          <stop offset="100%" stopColor={blueprint.glow_hex} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`bottomScrim-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0F172A" stopOpacity="0" />
          <stop offset="65%" stopColor="#0F172A" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#0F172A" stopOpacity="0.72" />
        </linearGradient>
      </defs>

      {/* Sky / Base backdrop */}
      <rect x="0" y="0" width="800" height="360" fill={`url(#sky-${uid})`} />

      {/* Subtle horizon ribbon & sun/moon atmospheric glow orb */}
      <ellipse
        cx={blueprint.time_of_day === 'morning' ? 560 : 480}
        cy="252"
        rx="340"
        ry="76"
        fill={blueprint.glow_hex}
        opacity="0.16"
      />
      <circle
        cx={blueprint.time_of_day === 'morning' ? 560 : 500}
        cy={blueprint.time_of_day === 'night' ? 98 : 138}
        r="165"
        fill={`url(#glow-${uid})`}
      />

      {blueprint.time_of_day !== 'night' && blueprint.time_of_day !== 'overcast' && (
        <circle
          cx={blueprint.time_of_day === 'morning' ? 560 : 500}
          cy={blueprint.time_of_day === 'morning' ? 115 : 140}
          r="34"
          fill={blueprint.glow_hex}
          opacity="0.82"
        />
      )}

      {/* Crescent moon */}
      {(elements.has('crescent_moon') || blueprint.time_of_day === 'night') && (
        <g transform="translate(590, 56)">
          <circle cx="24" cy="24" r="22" fill={blueprint.glow_hex} opacity="0.92" />
          <circle cx="33" cy="18" r="19" fill={blueprint.sky_top_hex} />
        </g>
      )}

      {/* Soft clouds */}
      {(elements.has('rain_clouds') || blueprint.atmosphere_effect === 'rain') && (
        <g fill="rgba(255,255,255,0.22)">
          <ellipse cx="220" cy="64" rx="88" ry="24" />
          <ellipse cx="275" cy="56" rx="64" ry="20" />
          <ellipse cx="520" cy="74" rx="96" ry="26" />
          <ellipse cx="585" cy="68" rx="58" ry="18" />
        </g>
      )}

      {/* Distant rolling hills */}
      {(elements.has('distant_hills') || !hasWindow) && (
        <g>
          <path
            d="M0 242 Q 170 185 360 226 T 800 205 L 800 360 L 0 360 Z"
            fill={blueprint.horizon_hex}
            opacity="0.48"
          />
          <path
            d="M0 264 Q 230 220 470 256 T 800 242 L 800 360 L 0 360 Z"
            fill={blueprint.horizon_hex}
            opacity="0.78"
          />
        </g>
      )}

      {/* Calm water reflection */}
      {elements.has('calm_water') && (
        <g>
          <rect x="0" y="254" width="800" height="106" fill={blueprint.sky_top_hex} opacity="0.58" />
          {[268, 282, 298, 316].map((y, idx) => (
            <line
              key={y}
              x1={380 + idx * 14}
              y1={y}
              x2={570 - idx * 20}
              y2={y}
              stroke={blueprint.glow_hex}
              strokeOpacity={0.35 - idx * 0.06}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          ))}
        </g>
      )}

      {/* Atmosphere effects */}
      {blueprint.atmosphere_effect === 'stars' && (
        <g fill="#FFFFFF">
          {[
            [96, 48, 2], [168, 86, 1.5], [248, 40, 2.4], [326, 72, 1.7], [430, 44, 2.1],
            [505, 82, 1.6], [685, 52, 2.3], [735, 96, 1.8], [132, 130, 1.4], [650, 128, 1.6],
          ].map(([cx, cy, r], i) => (
            <circle key={i} cx={cx} cy={cy} r={r} opacity="0.82" />
          ))}
        </g>
      )}

      {blueprint.atmosphere_effect === 'sunbeams' && (
        <g opacity="0.16" fill="#FFFBEB">
          <polygon points="480,0 640,0 410,360 220,360" />
          <polygon points="640,0 770,0 590,360 440,360" />
        </g>
      )}

      {blueprint.atmosphere_effect === 'rain' && (
        <g stroke="rgba(255,255,255,0.42)" strokeWidth="1.6" strokeLinecap="round">
          {[85, 145, 210, 290, 365, 435, 515, 595, 675, 735].map((x, idx) => (
            <React.Fragment key={x}>
              <line x1={x} y1={28 + (idx % 3) * 26} x2={x - 10} y2={78 + (idx % 3) * 26} />
              <line x1={x + 28} y1={115 + (idx % 2) * 30} x2={x + 18} y2={162 + (idx % 2) * 30} />
            </React.Fragment>
          ))}
        </g>
      )}

      {blueprint.atmosphere_effect === 'fireflies' && (
        <g>
          {[
            [140, 175, 4], [240, 130, 3], [360, 195, 4.5], [510, 150, 3.5], [645, 185, 4], [705, 125, 3],
          ].map(([cx, cy, r], i) => (
            <g key={i}>
              <circle cx={cx} cy={cy} r={r * 2.8} fill={blueprint.glow_hex} opacity="0.22" />
              <circle cx={cx} cy={cy} r={r} fill="#FFFBEB" opacity="0.92" />
            </g>
          ))}
        </g>
      )}

      {blueprint.atmosphere_effect === 'bokeh' && (
        <g fill={blueprint.glow_hex}>
          {[
            [125, 92, 22, 0.18], [210, 60, 14, 0.24], [610, 84, 28, 0.16], [705, 128, 18, 0.2],
          ].map(([cx, cy, r, op], i) => (
            <circle key={i} cx={cx} cy={cy} r={r} opacity={op} />
          ))}
        </g>
      )}

      {blueprint.atmosphere_effect === 'mist' && (
        <g fill="rgba(255,255,255,0.22)">
          <ellipse cx="260" cy="235" rx="220" ry="20" />
          <ellipse cx="590" cy="248" rx="240" ry="22" />
        </g>
      )}

      {blueprint.atmosphere_effect === 'leaves' && (
        <g fill="#D97706" opacity="0.45">
          {[
            [180, 90], [310, 125], [560, 85], [690, 135],
          ].map(([x, y], i) => (
            <ellipse
              key={i}
              cx={x}
              cy={y}
              rx="9"
              ry="4.5"
              transform={`rotate(${i * 35 - 20} ${x} ${y})`}
            />
          ))}
        </g>
      )}

      {/* Glowing lanterns */}
      {elements.has('lanterns') && (
        <g>
          {[
            [190, 82],
            [635, 94],
          ].map(([x, y], i) => (
            <g key={i}>
              <line x1={x} y1="0" x2={x} y2={y} stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
              <circle cx={x} cy={y + 14} r="28" fill={blueprint.glow_hex} opacity="0.26" />
              <rect
                x={x - 10}
                y={y}
                width="20"
                height="26"
                rx="8"
                fill={blueprint.glow_hex}
                stroke="rgba(255,255,255,0.65)"
                strokeWidth="1.4"
              />
            </g>
          ))}
        </g>
      )}

      {/* Window frame & Curtains */}
      {hasWindow && (
        <g>
          <rect
            x="38"
            y="16"
            width="724"
            height="252"
            rx="14"
            fill="none"
            stroke="rgba(248,250,252,0.42)"
            strokeWidth="8"
          />
          <line x1="400" y1="16" x2="400" y2="268" stroke="rgba(248,250,252,0.34)" strokeWidth="4" />
          <line x1="38" y1="142" x2="762" y2="142" stroke="rgba(248,250,252,0.28)" strokeWidth="3" />
        </g>
      )}

      {elements.has('curtains') && (
        <g fill="rgba(255,251,245,0.24)">
          <path d="M0 0 L 96 0 Q 74 140 104 272 L 0 272 Z" />
          <path d="M800 0 L 704 0 Q 726 140 696 272 L 800 272 Z" />
        </g>
      )}

      {/* Indoor tabletop surface */}
      {hasIndoorTable && (
        <g>
          <rect x="0" y="258" width="800" height="102" fill={blueprint.horizon_hex} />
          <line
            x1="0"
            y1="258"
            x2="800"
            y2="258"
            stroke="rgba(255,255,255,0.18)"
            strokeWidth="2"
          />
        </g>
      )}

      {/* Desk lamp */}
      {elements.has('desk_lamp') && (
        <g transform="translate(108, 138)">
          <polygon points="34,36 74,36 122,126 -14,126" fill={`url(#lampCone-${uid})`} />
          <rect x="30" y="114" width="38" height="8" rx="4" fill="#334155" />
          <path d="M48 114 L 40 58 L 58 34" fill="none" stroke="#475569" strokeWidth="5" strokeLinecap="round" />
          <path d="M36 38 L 72 38 L 62 18 L 46 18 Z" fill={blueprint.glow_hex} stroke="#334155" strokeWidth="2" />
        </g>
      )}

      {/* Books stack */}
      {elements.has('books_stack') && (
        <g transform="translate(222, 226)">
          <rect x="0" y="20" width="76" height="14" rx="3" fill="#475569" />
          <rect x="6" y="7" width="66" height="13" rx="3" fill="#0F766E" />
          <rect x="12" y="-5" width="56" height="12" rx="3" fill="#B45309" />
        </g>
      )}

      {/* Open notebook */}
      {elements.has('notebook') && (
        <g transform="translate(330, 240)">
          <rect x="0" y="6" width="96" height="18" rx="4" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="48" y1="6" x2="48" y2="24" stroke="#94A3B8" strokeWidth="1.5" />
        </g>
      )}

      {/* Vinyl player */}
      {elements.has('vinyl_player') && (
        <g transform="translate(465, 224)">
          <rect x="0" y="12" width="74" height="24" rx="4" fill="#78350F" />
          <ellipse cx="32" cy="12" rx="22" ry="5" fill="#1E293B" />
          <ellipse cx="32" cy="12" rx="6" ry="2" fill={blueprint.glow_hex} />
        </g>
      )}

      {/* Warm mug + tea steam */}
      {elements.has('warm_mug') && (
        <g transform="translate(565, 224)">
          <rect x="0" y="10" width="32" height="26" rx="6" fill="#FFFBEB" stroke="#CBD5E1" strokeWidth="1.5" />
          <path d="M32 15 C 42 15, 42 29, 32 29" fill="none" stroke="#FFFBEB" strokeWidth="3.5" />
          {(elements.has('tea_steam') || blueprint.time_of_day !== 'afternoon') && (
            <g fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="2" strokeLinecap="round">
              <path d="M10 4 C 6 -4, 15 -10, 11 -18" />
              <path d="M21 5 C 18 -3, 26 -9, 22 -17" />
            </g>
          )}
        </g>
      )}

      {/* Potted plant */}
      {elements.has('potted_plant') && (
        <g transform="translate(652, 198)">
          <path d="M8 38 L 42 38 L 36 62 L 14 62 Z" fill="#C2410C" />
          <path d="M25 38 C 12 24, 6 12, 14 4 C 24 10, 26 26, 25 38 Z" fill="#15803D" />
          <path d="M25 38 C 36 22, 46 14, 42 5 C 32 8, 28 24, 25 38 Z" fill="#16A34A" />
          <path d="M25 38 C 22 20, 24 8, 27 0 C 31 10, 29 22, 25 38 Z" fill="#22C55E" />
        </g>
      )}

      {/* Scrim for crisp white caption contrast */}
      <rect x="0" y="0" width="800" height="360" fill={`url(#bottomScrim-${uid})`} />

      {/* Copyright badge baked into exported SVG */}
      <g transform="translate(652, 326)">
        <rect
          x="0"
          y="0"
          width="132"
          height="22"
          rx="11"
          fill="rgba(15, 23, 42, 0.52)"
          stroke="rgba(255, 255, 255, 0.28)"
          strokeWidth="1"
        />
        <text
          x="66"
          y="15"
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill="rgba(255, 255, 255, 0.94)"
          fontFamily="Bai Jamjuree, sans-serif"
        >
          © KitArRai-You
        </text>
      </g>
    </svg>
  );
};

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

const SCENE_ORDER: StorySceneKey[] = [
  'work_desk',
  'study_books',
  'rainy_window',
  'social_cafe',
  'night_overthink',
  'home_quiet',
  'city_commute',
  'dawn_horizon',
];

export const StoryThemeVisual: React.FC<{
  reflection: CbtReflectionResult;
  safetyLevel: 0 | 1 | 2 | 3;
  lowStimulationMode: boolean;
  isRegenerating?: boolean;
  visualError?: string | null;
  onRegenerateVisual?: () => void;
  aiTrialsRemaining?: number;
}> = ({
  reflection,
  safetyLevel,
  lowStimulationMode,
  isRegenerating = false,
  visualError = null,
  onRegenerateVisual,
  aiTrialsRemaining = 2,
}) => {
  const [imgError, setImgError] = useState(false);
  const [viewMode, setViewMode] = useState<'ai_scene' | 'photo'>('ai_scene');
  const [localSceneOffset, setLocalSceneOffset] = useState(0);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const baseTheme =
    reflection.story_theme ??
    inferStoryThemeFromText(`${reflection.situation} ${reflection.automatic_thoughts}`);
  const effectiveSceneKey =
    localSceneOffset > 0
      ? SCENE_ORDER[
          (SCENE_ORDER.indexOf(baseTheme.scene_key) + localSceneOffset) % SCENE_ORDER.length
        ]
      : baseTheme.scene_key;
  const theme =
    localSceneOffset > 0
      ? {
          ...baseTheme,
          scene_key: effectiveSceneKey,
          visual_blueprint: SCENE_CONFIGS[effectiveSceneKey].defaultBlueprint,
        }
      : baseTheme;
  const scene = SCENE_CONFIGS[theme.scene_key] ?? SCENE_CONFIGS.dawn_horizon;
  const activeBlueprint = theme.visual_blueprint ?? scene.defaultBlueprint;

  const visualGate: SafetyGateResult = evaluateVisualSafety(
    reflection.broad_emotional_need,
    theme.title_th,
    'visual_output',
    safetyLevel,
    lowStimulationMode
  );

  const handleDownloadVisual = async () => {
    if (viewMode === 'ai_scene') {
      const svgEl = svgRef.current;
      if (!svgEl) return;
      const serializer = new XMLSerializer();
      const rawSvg = serializer.serializeToString(svgEl);
      const commentHeader = '<!-- © KitArRai-You | ลิขสิทธิ์จาก KitArRai-You -->\n';
      const blob = new Blob([commentHeader + rawSvg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `kitarrai-story-${theme.scene_key}.svg`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      return;
    }

    // Export photo view as PNG stamped with title + © KitArRai-You
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 960, 540);
    grad.addColorStop(0, '#E0E7FF');
    grad.addColorStop(1, '#F4F7FB');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 960, 540);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = scene.imageUrl;
      });
      const scale = Math.max(960 / img.width, 540 / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (960 - dw) / 2, (540 - dh) / 2, dw, dh);
    } catch {
      // keep gradient fallback
    }

    const scrim = ctx.createLinearGradient(0, 260, 0, 540);
    scrim.addColorStop(0, 'rgba(15,23,42,0)');
    scrim.addColorStop(1, 'rgba(15,23,42,0.78)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 260, 960, 280);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px "Bai Jamjuree", sans-serif';
    ctx.fillText(theme.title_th, 36, 462);
    ctx.font = '18px "Bai Jamjuree", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(theme.mood_caption_th, 36, 496);

    ctx.fillStyle = 'rgba(15,23,42,0.68)';
    ctx.beginPath();
    ctx.roundRect(756, 488, 174, 32, 16);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 15px "Bai Jamjuree", sans-serif';
    ctx.fillText('© KitArRai-You', 782, 509);

    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `kitarrai-story-${theme.scene_key}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  if (visualGate.disableImagery) {
    return (
      <div className="rounded-3xl border border-[#99F6E4] bg-[#F0FDFA] p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0D9488]" />
          <div>
            <p className="text-xs font-semibold text-[#0F766E]">
              ธีมเรื่องราวของคุณ (โหมดสงบ — พักการแสดงภาพ)
            </p>
            <h3 className="font-play mt-1 text-base font-bold text-[#171D2E]">
              {theme.title_th}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#4E5A78]">
              {theme.mood_caption_th}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-3xl border border-[#E4E8F2] bg-white shadow-sm">
      <div className="relative">
        {viewMode === 'ai_scene' ? (
          <ComposedGeminiSceneSvg blueprint={activeBlueprint} svgRef={svgRef} />
        ) : !imgError ? (
          <img
            src={scene.imageUrl}
            alt={scene.imageAltTh}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-60 w-full object-cover sm:h-72"
          />
        ) : (
          <div
            className="flex h-60 w-full items-center justify-center sm:h-72"
            style={{ background: scene.backdropGradient }}
          >
            <ImageIcon className="h-10 w-10 text-[#4F46E5]/60" />
          </div>
        )}

        {viewMode === 'photo' && (
          <>
            <div
              className="pointer-events-none absolute inset-0"
              style={{ background: scene.tintOverlay }}
              aria-hidden="true"
            />
            {renderStoryThemeMotif(theme.scene_key)}
          </>
        )}

        {/* Top-right compact controls */}
        <div className="no-print absolute top-3 right-3 flex flex-wrap items-center justify-end gap-1.5">
          <div className="flex rounded-xl bg-white/92 p-0.5 shadow-xs backdrop-blur-xs">
            <button
              type="button"
              onClick={() => setViewMode('ai_scene')}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                viewMode === 'ai_scene'
                  ? 'bg-[#4F46E5] text-white'
                  : 'text-[#334155] hover:bg-[#EEF2FF]'
              }`}
            >
              ภาพวาด
            </button>
            <button
              type="button"
              onClick={() => setViewMode('photo')}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                viewMode === 'photo'
                  ? 'bg-[#4F46E5] text-white'
                  : 'text-[#334155] hover:bg-[#EEF2FF]'
              }`}
            >
              ภาพถ่าย
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadVisual}
            title={viewMode === 'ai_scene' ? 'บันทึกภาพ (.SVG)' : 'บันทึกภาพ (.PNG)'}
            className="inline-flex h-8 items-center gap-1 rounded-xl bg-white/92 px-2.5 text-[11px] font-semibold text-[#171D2E] shadow-xs backdrop-blur-xs hover:bg-white"
          >
            <Download className="h-3.5 w-3.5 text-[#0D9488]" />
            <span className="hidden sm:inline">บันทึก</span>
          </button>

          <button
            type="button"
            onClick={() => setLocalSceneOffset((n) => n + 1)}
            title="สลับฉากฟรีบนเครื่อง (ไม่ใช้ Token)"
            className="inline-flex h-8 items-center gap-1 rounded-xl bg-white/92 px-2.5 text-[11px] font-semibold text-[#334155] shadow-xs backdrop-blur-xs hover:bg-white"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>เปลี่ยนฉาก</span>
          </button>

          {onRegenerateVisual && aiTrialsRemaining > 0 && (
            <button
              type="button"
              disabled={isRegenerating}
              onClick={() => {
                setLocalSceneOffset(0);
                onRegenerateVisual();
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#4F46E5]/95 px-3 text-[11px] font-semibold text-white shadow-xs backdrop-blur-xs hover:bg-[#4338CA] disabled:opacity-60"
            >
              <Sparkles className={`h-3.5 w-3.5 ${isRegenerating ? 'animate-spin' : ''}`} />
              <span>{isRegenerating ? 'กำลังสร้างภาพ...' : 'สร้างภาพ AI'}</span>
            </button>
          )}
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 sm:p-5 text-white">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/95 drop-shadow-xs">
            <Sparkles className="h-3 w-3 text-[#FDE68A]" />
            <span>
              {viewMode === 'ai_scene' ? 'ภาพจาก AI ฟรี' : 'ภาพบรรยากาศ'} · {scene.badgeTh}
            </span>
          </div>
          <h3 className="font-play mt-1 text-base sm:text-lg font-bold drop-shadow-xs">
            {theme.title_th}
          </h3>
          <p className="mt-0.5 line-clamp-1 max-w-2xl text-xs text-white/90 drop-shadow-xs">
            {theme.mood_caption_th}
          </p>
        </div>
      </div>

      {visualError && (
        <div className="border-t border-[#FECACA] bg-[#FEF2F2] px-5 py-2.5 text-xs text-[#991B1B]">
          {visualError}
        </div>
      )}
    </div>
  );
};
