'use client';

export interface PresetIllustrationProps {
  svgKind: string;
  color: string;
  className?: string;
}

const INK = 'var(--text-primary)';
const CREAM = '#FCFBF8';
const WOOD_LIGHT = '#E6C39A';
const WOOD_WARM = '#C99663';
const LEAF_LIGHT = '#8FB989';
const LEAF_DEEP = '#5C875C';
const GLASS_SKY = '#D9ECF7';
const GLOW_WARM = '#FFF1C7';

function GroundShadow({
  cx = 32,
  cy = 46,
  rx = 20,
  ry = 3.2,
}: {
  cx?: number;
  cy?: number;
  rx?: number;
  ry?: number;
}) {
  return (
    <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={INK} fillOpacity="0.11" />
  );
}

export function PresetIllustration({
  svgKind,
  color,
  className = 'h-12 w-14',
}: PresetIllustrationProps) {
  const fill = color || '#D9A875';

  return (
    <svg
      viewBox="0 0 64 52"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <g
        stroke={INK}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {renderPresetArtwork(svgKind, fill)}
      </g>
    </svg>
  );
}

function renderPresetArtwork(svgKind: string, fill: string) {
  switch (svgKind) {
    case 'bed':
      return (
        <>
          <GroundShadow cx={32} cy={45} rx={24} ry={3.2} />
          {/* Headboard */}
          <rect x="10" y="13" width="44" height="14" rx="4" fill={WOOD_WARM} />
          {/* Legs */}
          <path d="M12 40v5M52 40v5" />
          {/* Bed base */}
          <rect x="8" y="34" width="48" height="7" rx="2" fill={WOOD_LIGHT} />
          {/* Mattress & pillows */}
          <rect x="11" y="21" width="42" height="14" rx="3" fill={CREAM} />
          <rect x="14" y="19" width="16" height="7" rx="3" fill={CREAM} />
          <rect x="34" y="19" width="16" height="7" rx="3" fill={CREAM} />
          {/* Cozy blanket & folded cuff */}
          <path
            d="M10 27h44v8a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2v-8z"
            fill={fill}
          />
          <path d="M10 27h44v3.5H10z" fill={CREAM} />
        </>
      );

    case 'nightstand':
      return (
        <>
          <GroundShadow cx={32} cy={45.5} rx={15} ry={2.8} />
          {/* Mini bedside lamp */}
          <path d="M26 11h12l2.5 8h-17z" fill={GLOW_WARM} />
          <path d="M32 19v4M28.5 23h7" />
          {/* Cabinet body */}
          <rect x="18" y="23" width="28" height="18" rx="2.5" fill={fill} />
          <path d="M21 41v4M43 41v4" />
          {/* Drawer */}
          <rect x="21.5" y="26.5" width="21" height="6.5" rx="1.2" fill={CREAM} fillOpacity="0.4" />
          <circle cx="32" cy="29.8" r="1.2" fill={INK} stroke="none" />
          <path d="M21.5 36.5h21" strokeOpacity="0.5" />
        </>
      );

    case 'vanity':
      return (
        <>
          <GroundShadow cx={32} cy={46} rx={20} ry={2.8} />
          {/* Oval mirror with shine */}
          <ellipse cx="32" cy="15" rx="9" ry="10.5" fill={GLASS_SKY} />
          <path d="M27.5 11.5l3-3M27.5 16l5-5" stroke={CREAM} strokeWidth="1.5" />
          <path d="M26 25h12" />
          {/* Desk top & drawers */}
          <rect x="13" y="26" width="38" height="7" rx="2" fill={fill} />
          <path d="M16 33v12M48 33v12" />
          <circle cx="24" cy="29.5" r="1" fill={INK} stroke="none" />
          <circle cx="40" cy="29.5" r="1" fill={INK} stroke="none" />
          {/* Small vanity stool */}
          <rect x="25" y="36.5" width="14" height="4" rx="2" fill={CREAM} />
          <path d="M27 40.5v4.5M37 40.5v4.5" />
        </>
      );

    case 'wardrobe-hinged':
      return (
        <>
          <GroundShadow cx={32} cy={46.5} rx={18} ry={2.8} />
          <rect x="15" y="7" width="34" height="36" rx="2.5" fill={fill} />
          <path d="M18 43v3M46 43v3" />
          {/* Center door seam & cornice */}
          <path d="M15 11h34M32 11v32" />
          {/* Door knobs */}
          <circle cx="28.5" cy="27" r="1.3" fill={CREAM} />
          <circle cx="35.5" cy="27" r="1.3" fill={CREAM} />
        </>
      );

    case 'wardrobe-sliding':
      return (
        <>
          <GroundShadow cx={32} cy={46.5} rx={21} ry={2.8} />
          <rect x="11" y="8" width="42" height="35" rx="2.5" fill={fill} />
          {/* Right sliding panel slightly inset */}
          <rect x="32" y="10.5" width="18.5" height="30" rx="1.5" fill={CREAM} fillOpacity="0.32" />
          {/* Vertical slat accents on left panel */}
          <path d="M16 12v27M21 12v27M26 12v27" strokeOpacity="0.4" />
          {/* Recessed vertical pulls */}
          <path d="M29.5 23v6M35 23v6" strokeWidth="2" />
          <path d="M14 43v3M50 43v3" />
        </>
      );

    case 'bookshelf':
      return (
        <>
          <GroundShadow cx={32} cy={46.5} rx={17} ry={2.6} />
          <rect x="15" y="8" width="34" height="36" rx="2.5" fill={fill} />
          <rect x="18" y="11" width="28" height="30" rx="1" fill={CREAM} />
          {/* Shelves */}
          <path d="M18 21h28M18 31h28" />
          {/* Top shelf books */}
          <rect x="20" y="13.5" width="4" height="7.5" fill="#D2856D" />
          <rect x="24" y="14.5" width="4" height="6.5" fill="#6D82A8" />
          <path d="M30 21l2.5-7 3.2 1-2.5 6" fill={LEAF_LIGHT} />
          {/* Middle shelf books */}
          <rect x="28" y="23.5" width="4.5" height="7.5" fill={WOOD_WARM} />
          <rect x="32.5" y="24.5" width="4" height="6.5" fill="#E6B8B8" />
          <rect x="36.5" y="23" width="4.5" height="8" fill="#6D82A8" />
          {/* Bottom shelf boxes */}
          <rect x="20" y="34" width="11" height="7" rx="1" fill={WOOD_LIGHT} />
          <rect x="34" y="35" width="9" height="6" rx="1" fill={LEAF_LIGHT} />
          <path d="M18 44v2M46 44v2" />
        </>
      );

    case 'shoe-cabinet':
      return (
        <>
          <GroundShadow cx={32} cy={45.5} rx={21} ry={2.8} />
          {/* Top plant / key bowl */}
          <path d="M16 17h9a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2z" fill={CREAM} />
          {/* Low cabinet */}
          <rect x="11" y="19" width="42" height="21" rx="2.5" fill={fill} />
          <path d="M32 19v21" />
          {/* Slatted vents */}
          <path d="M15 24h13M15 28h13M15 32h13" strokeOpacity="0.5" />
          <path d="M36 24h13M36 28h13M36 32h13" strokeOpacity="0.5" />
          {/* Tapered legs & little tucked shoes */}
          <path d="M14 40v5M50 40v5" />
          <path d="M22 44.5h7a2 2 0 0 0-2-2h-5v2z" fill={CREAM} />
          <path d="M34 44.5h7a2 2 0 0 0-2-2h-5v2z" fill="#D2856D" />
        </>
      );

    case 'desk':
      return (
        <>
          <GroundShadow cx={32} cy={46} rx={23} ry={3} />
          {/* Monitor */}
          <rect x="20" y="10" width="22" height="14" rx="2" fill={GLASS_SKY} />
          <path d="M24 14l4-2M31 24v4M26 28h10" />
          {/* Cute mug */}
          <rect x="45.5" y="23.5" width="4.5" height="4.5" rx="1" fill="#D2856D" />
          {/* Tabletop */}
          <rect x="9" y="28" width="46" height="4.5" rx="1.5" fill={fill} />
          {/* Legs & side drawer */}
          <path d="M12 32.5V45M52 32.5V45" />
          <rect x="39" y="32.5" width="11" height="9" rx="1.2" fill={CREAM} fillOpacity="0.7" />
          <path d="M43 37h3" />
        </>
      );

    case 'desk-side-drawer':
      return (
        <>
          <GroundShadow cx={32} cy={46.5} rx={17} ry={2.6} />
          {/* Tiny potted sprout resting on the flush desk-height top */}
          <path d="M41 9.5c-2.2-1.5-2.5-3.6-1-4.2 1.2-.5 2 1.4 1 4.2z" fill={LEAF_LIGHT} />
          <path d="M41 9.5c2.2-1.5 2.5-3.6 1-4.2-1.2-.5-2 1.4-1 4.2z" fill={LEAF_DEEP} />
          <path d="M38 9.5h6l-.8 3.5h-4.4z" fill={WOOD_WARM} />
          {/* Flush top work surface */}
          <rect x="15.5" y="13" width="33" height="3.2" rx="1.2" fill={CREAM} />
          {/* Tall 5-drawer ALEX-style cabinet body */}
          <rect x="16.5" y="16.2" width="31" height="27.8" rx="1.8" fill={fill} />
          {/* 2 slim top drawers + 3 deeper lower drawers */}
          <path d="M16.5 21h31M16.5 25.8h31M16.5 31.8h31M16.5 37.8h31" />
          {/* Iconic centered curved scoop finger cutouts */}
          <path
            d="M28.5 18.2h7M28.5 23h7M28.5 28.2h7M28.5 34.2h7M28.5 40.2h7"
            strokeWidth="1.9"
          />
          {/* Subtle recessed plinth */}
          <path d="M19 44v2M45 44v2" />
        </>
      );

    case 'chair':
      return (
        <>
          <GroundShadow cx={32} cy={46.5} rx={15} ry={2.6} />
          {/* Adjustable curved headrest */}
          <rect x="25" y="6.5" width="14" height="5" rx="2.5" fill={fill} />
          <path d="M32 11.5v2.5" />
          {/* Contoured high-back mesh backrest + lumbar curve */}
          <rect x="20.5" y="14" width="23" height="15" rx="5.5" fill={fill} />
          <path d="M24 19h16M23.5 23.5c5.5 1.8 11.5 1.8 17 0" stroke={CREAM} strokeOpacity="0.65" />
          {/* Sculpted 3D armrests */}
          <path d="M16 25.5h5M43 25.5h5M18.5 25.5v6.5M45.5 25.5v6.5" />
          {/* Waterfall ergonomic seat cushion */}
          <rect x="19" y="30" width="26" height="5.5" rx="2.6" fill={fill} />
          {/* Pneumatic gas lift & 5-star caster wheelbase */}
          <path d="M32 35.5v6M21.5 44l10.5-3 10.5 3M32 41.5v3" />
          <circle cx="21.5" cy="44.8" r="1.3" fill={INK} stroke="none" />
          <circle cx="32" cy="45" r="1.3" fill={INK} stroke="none" />
          <circle cx="42.5" cy="44.8" r="1.3" fill={INK} stroke="none" />
        </>
      );

    case 'sofa':
      return (
        <>
          <GroundShadow cx={32} cy={45.5} rx={24} ry={3} />
          {/* Backrest */}
          <rect x="11" y="14" width="42" height="17" rx="5" fill={fill} />
          {/* Throw pillow */}
          <rect x="16" y="18" width="9" height="8" rx="2.5" fill={CREAM} />
          {/* Seat cushions */}
          <rect x="12" y="27" width="20" height="11" rx="3" fill={fill} />
          <rect x="32" y="27" width="20" height="11" rx="3" fill={fill} />
          {/* Armrests */}
          <rect x="7.5" y="22" width="7" height="17" rx="3" fill={fill} />
          <rect x="49.5" y="22" width="7" height="17" rx="3" fill={fill} />
          {/* Short wooden legs */}
          <path d="M13 39v5M51 39v5" />
        </>
      );

    case 'armchair':
      return (
        <>
          <GroundShadow cx={32} cy={45.5} rx={16} ry={2.8} />
          {/* Curved back */}
          <rect x="17" y="12" width="30" height="19" rx="7" fill={fill} />
          {/* Cushion */}
          <rect x="19" y="27" width="26" height="11" rx="3" fill={fill} />
          {/* Pillow */}
          <rect x="25" y="18" width="14" height="8" rx="3" fill={CREAM} />
          {/* Armrests */}
          <rect x="13" y="22" width="7" height="16" rx="3" fill={fill} />
          <rect x="44" y="22" width="7" height="16" rx="3" fill={fill} />
          {/* Angled legs */}
          <path d="M18 38l-2 6.5M46 38l2 6.5" />
        </>
      );

    case 'coffee-table':
      return (
        <>
          <GroundShadow cx={32} cy={45} rx={22} ry={3} />
          {/* Book & teacup on top */}
          <rect x="17" y="21.5" width="11" height="3.5" rx="1" fill="#6D82A8" />
          <path d="M38 20h6v3.5a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2V20z" fill={CREAM} />
          {/* Rounded table top */}
          <rect x="10" y="25" width="44" height="5.5" rx="2.5" fill={fill} />
          {/* Lower shelf & splayed legs */}
          <path d="M18 37h28" strokeOpacity="0.6" />
          <path d="M15 30.5l-2 13.5M49 30.5l2 13.5" />
        </>
      );

    case 'tv-stand':
      return (
        <>
          <GroundShadow cx={32} cy={45.5} rx={24} ry={3} />
          {/* Flat TV */}
          <rect x="15" y="7.5" width="34" height="19" rx="2" fill="#2A314A" />
          <path d="M20 12.5l5-2.5M20 16.5l8-4" stroke={GLASS_SKY} strokeWidth="1.4" strokeOpacity="0.7" />
          <path d="M27 26.5l-1.5 3.5M37 26.5l1.5 3.5" />
          {/* Media console */}
          <rect x="9" y="30" width="46" height="11" rx="2" fill={fill} />
          <path d="M23 30v11M41 30v11" />
          <rect x="26" y="33" width="12" height="5" rx="1" fill={CREAM} fillOpacity="0.5" />
          <path d="M13 41v4M51 41v4" />
        </>
      );

    case 'dining-table':
      return (
        <>
          <GroundShadow cx={32} cy={45.5} rx={24} ry={3} />
          {/* Left & right tucked chair backs */}
          <rect x="8" y="18" width="5" height="24" rx="2" fill={WOOD_LIGHT} />
          <rect x="51" y="18" width="5" height="24" rx="2" fill={WOOD_LIGHT} />
          {/* Table top */}
          <rect x="12" y="23" width="40" height="5.5" rx="2" fill={fill} />
          {/* Center vase */}
          <path d="M29.5 16h5l1 7h-7z" fill={CREAM} />
          <circle cx="32" cy="13.5" r="2.2" fill={LEAF_LIGHT} />
          {/* Table legs */}
          <path d="M16 28.5V44M48 28.5V44" />
        </>
      );

    case 'fridge':
      return (
        <>
          <GroundShadow cx={32} cy={46.5} rx={15} ry={2.6} />
          <rect x="19" y="7" width="26" height="37" rx="4" fill={fill} />
          {/* Freezer split */}
          <path d="M19 20.5h26" />
          {/* Retro vertical handles */}
          <path d="M23 12v5M23 24v7" strokeWidth="2" />
          {/* Tiny anime sticky note magnet */}
          <rect x="35" y="24" width="6" height="6" rx="0.8" fill={GLOW_WARM} />
          <path d="M22 44v2M42 44v2" />
        </>
      );

    case 'washer':
      return (
        <>
          <GroundShadow cx={32} cy={46} rx={16} ry={2.6} />
          <rect x="16" y="10" width="32" height="34" rx="3" fill={fill} />
          {/* Top control strip */}
          <path d="M16 17.5h32" />
          <rect x="19.5" y="12.5" width="8" height="2.8" rx="0.8" fill={CREAM} />
          <circle cx="37" cy="13.9" r="1.4" fill={CREAM} />
          <circle cx="42.5" cy="13.9" r="1.4" fill={CREAM} />
          {/* Porthole drum */}
          <circle cx="32" cy="30.5" r="9" fill={CREAM} />
          <circle cx="32" cy="30.5" r="6" fill={GLASS_SKY} />
          <path d="M28.5 31.5c1.5-1.5 5.5-1.5 7 0" stroke={INK} strokeOpacity="0.55" />
        </>
      );

    case 'plant':
      return (
        <>
          <GroundShadow cx={32} cy={46} rx={13} ry={2.6} />
          {/* Leaves */}
          <path
            d="M32 29c-9-3-13-11-9-16 4-4 10 3 9 16z"
            fill={LEAF_LIGHT}
          />
          <path
            d="M32 29c9-3 13-11 9-16-4-4-10 3-9 16z"
            fill={LEAF_DEEP}
          />
          <path
            d="M32 27c-4-9-2-18 0-19 2 1 4 10 0 19z"
            fill={LEAF_LIGHT}
          />
          {/* Ceramic pot */}
          <path d="M22 29h20l-2.5 15h-15z" fill={fill} />
          <rect x="20.5" y="27" width="23" height="3.5" rx="1.5" fill={CREAM} />
        </>
      );

    case 'rug':
      return (
        <>
          <GroundShadow cx={32} cy={43} rx={24} ry={3.2} />
          {/* Perspective rug trapezoid */}
          <path d="M13 18h38l5 22H8z" fill={fill} />
          {/* Inner woven border & diamond motif */}
          <path d="M17 22h30l3.2 14H13.8z" fill={CREAM} fillOpacity="0.45" />
          <path d="M32 24.5l7 4.5-7 4.5-7-4.5z" fill={fill} />
          {/* Fringe tassels */}
          <path d="M8 22h3M7 27h3M6 32h3M5 37h3M53 22h3M54 27h3M55 32h3M56 37h3" />
        </>
      );

    case 'floor-lamp':
      return (
        <>
          <GroundShadow cx={32} cy={46} rx={12} ry={2.5} />
          {/* Warm ambient halo behind Akari paper lantern */}
          <circle cx="32" cy="18" r="12.5" fill={GLOW_WARM} fillOpacity="0.55" stroke="none" />
          {/* Akari paper lantern oval */}
          <ellipse cx="32" cy="18" rx="9" ry="11" fill={fill} />
          {/* Delicate horizontal bamboo ribs */}
          <path d="M24 14.5c5 1.4 11 1.4 16 0M23.5 19c5.5 1.4 11.5 1.4 17 0M25 23.5c4.5 1.2 9.5 1.2 14 0" strokeOpacity="0.45" />
          {/* Slim pole & tripod legs */}
          <path d="M32 29v14M32 39l-8 6M32 39l8 6" />
        </>
      );

    case 'standing-mirror':
      return (
        <>
          <GroundShadow cx={32} cy={46.5} rx={14} ry={2.6} />
          {/* Rear wooden kickstand leg */}
          <path d="M40 20l6 24" stroke={WOOD_WARM} />
          {/* Arched mirror frame */}
          <path
            d="M21 44V18a11 11 0 0 1 22 0v26H21z"
            fill={fill}
          />
          {/* Inner glass */}
          <path
            d="M24 41V18a8 8 0 0 1 16 0v23H24z"
            fill={GLASS_SKY}
          />
          {/* Crisp anime shine lines */}
          <path d="M27.5 17l5-5M27.5 23.5l8.5-8.5M32.5 34l4.5-4.5" stroke={CREAM} strokeWidth="1.6" />
        </>
      );

    case 'beanbag':
      return (
        <>
          <GroundShadow cx={32} cy={45} rx={21} ry={3.2} />
          {/* Plush pear beanbag silhouette */}
          <path
            d="M28 11c5 0 9 5 12 11 4 7 9 10 8 17-.8 5-7 6-17 6s-17-1.5-17-7.5c0-6.5 5-9.5 8-16.5 2-5 3.5-10 6-10z"
            fill={fill}
          />
          {/* Soft tufted seam & crease lines */}
          <path d="M26 13c2 6 1 13-1 19M35 28c3 2.5 5 6 4.5 11" strokeOpacity="0.45" />
          <path d="M22 36c5 2 13 2 19 0" strokeOpacity="0.45" />
        </>
      );

    case 'plant-stand':
      return (
        <>
          <GroundShadow cx={32} cy={46.5} rx={20} ry={2.6} />
          {/* Wooden 2-tier A-frame stand */}
          <path d="M16 45l5-30M48 45l-5-30M18 22h28M14 36h36" />
          {/* Top left leafy pot */}
          <path d="M22 16c-3-4-2-8 1-8s3 4 1 8M25 16c2-4 5-6 6-4s-2 5-5 4" fill={LEAF_LIGHT} />
          <path d="M20 16h9l-1 6h-7z" fill={fill} />
          {/* Top right round cactus */}
          <circle cx="38" cy="14" r="3.5" fill={LEAF_DEEP} />
          <path d="M34 16.5h8l-1 5.5h-6z" fill="#D2856D" />
          {/* Lower shelf trailing vine pot */}
          <path d="M27 30h10l-1.2 6h-7.6z" fill={CREAM} />
          <path d="M32 30c-4-3-7-2-8 1M32 30c4-3 8-2 9 2M26 35c-2 2-1 5 1 6" stroke={LEAF_DEEP} />
        </>
      );

    case 'vinyl-console':
      return (
        <>
          <GroundShadow cx={32} cy={46} rx={22} ry={2.8} />
          {/* Turntable deck & spinning vinyl record */}
          <rect x="18" y="17" width="28" height="6" rx="1.5" fill={CREAM} />
          <ellipse cx="29" cy="17" rx="7.5" ry="2.2" fill="#2B2E42" />
          <circle cx="29" cy="17" r="1.4" fill="#D2856D" stroke="none" />
          <path d="M41 14l-5 3" />
          {/* Mid-century walnut console */}
          <rect x="11" y="23" width="42" height="17" rx="2.2" fill={fill} />
          <path d="M34 23v17" />
          {/* Vinyl record spines in left cubby */}
          <rect x="14" y="26" width="17" height="11" rx="1" fill={CREAM} fillOpacity="0.85" />
          <path d="M17.5 26v11M21 26v11M24.5 26v11M28 26v11" strokeOpacity="0.55" />
          {/* Speaker grille on right */}
          <circle cx="43.5" cy="31.5" r="4.5" fill={WOOD_LIGHT} />
          <circle cx="43.5" cy="31.5" r="1.6" fill={INK} stroke="none" />
          {/* Angled legs */}
          <path d="M15 40l-1.5 5M49 40l1.5 5" />
        </>
      );

    case 'guitar-stand':
      return (
        <>
          <GroundShadow cx={32} cy={46.5} rx={14} ry={2.6} />
          {/* A-frame stand legs */}
          <path d="M23 45l5-12M41 45l-5-12" />
          {/* Headstock & fretboard neck */}
          <rect x="29.5" y="6.5" width="5" height="5" rx="1" fill={WOOD_WARM} />
          <path d="M30.5 11.5h3v12h-3z" fill={WOOD_WARM} />
          {/* Acoustic guitar figure-8 body */}
          <path
            d="M25 24.5c0-3 3.5-4.5 7-4.5s7 1.5 7 4.5c0 2-1.5 3.2-1.5 4.5s3 2.5 3 6.5c0 4.8-3.8 7.5-8.5 7.5s-8.5-2.7-8.5-7.5c0-4 3-5.2 3-6.5S25 26.5 25 24.5z"
            fill={fill}
          />
          {/* Soundhole & bridge */}
          <circle cx="32" cy="29.5" r="2.7" fill="#3B2B23" />
          <path d="M29 36.5h6" strokeWidth="2" />
        </>
      );

    case 'cat-tree':
      return (
        <>
          <GroundShadow cx={32} cy={46.5} rx={19} ry={2.6} />
          {/* Base platform */}
          <rect x="14" y="40.5" width="36" height="4" rx="1.8" fill={fill} />
          {/* Sisal scratching post */}
          <rect x="19" y="18" width="5.5" height="22.5" rx="1" fill={WOOD_LIGHT} />
          <path d="M19.5 22h4.5M19.5 26h4.5M19.5 30h4.5M19.5 34h4.5" strokeOpacity="0.45" />
          {/* Cozy condo cube with round entrance */}
          <rect x="29" y="26.5" width="18" height="14" rx="2.5" fill={fill} />
          <circle cx="38" cy="34" r="4" fill="#3A3548" />
          {/* Top perch with cute cat ears */}
          <rect x="13.5" y="14" width="17" height="4.2" rx="2" fill={fill} />
          <path d="M16 14l2.5-4 2.5 4M23 14l2.5-4 2.5 4" fill={fill} />
          {/* Dangling pom-pom toy */}
          <path d="M28 18.2v5" />
          <circle cx="28" cy="24.5" r="2" fill="#D2856D" />
        </>
      );

    case 'art-easel':
      return (
        <>
          <GroundShadow cx={32} cy={46.5} rx={16} ry={2.6} />
          {/* Tripod wooden legs */}
          <path d="M32 7v37M32 10L18 45M32 10l14 35" stroke={WOOD_WARM} />
          {/* Framed sunset canvas */}
          <rect x="19" y="13" width="26" height="20" rx="1.8" fill={CREAM} />
          {/* Sunset sky, glowing sun, rolling hills */}
          <path d="M20.5 14.5h23v11h-23z" fill={GLOW_WARM} stroke="none" />
          <circle cx="35.5" cy="19.5" r="3" fill="#E27B58" stroke="none" />
          <path d="M20 31.5l7-6 5.5 4 4.5-3 7 5z" fill={LEAF_LIGHT} stroke="none" />
          <rect x="19" y="13" width="26" height="20" rx="1.8" fill="none" />
          {/* Paint ledge */}
          <path d="M16 33h32" strokeWidth="2.2" />
        </>
      );

    case 'woven-basket':
      return (
        <>
          <GroundShadow cx={32} cy={45.5} rx={16} ry={2.8} />
          {/* Rolled cozy blanket & pillow peeking out */}
          <ellipse cx="26" cy="20" rx="6.5" ry="5.5" fill={CREAM} />
          <ellipse cx="37" cy="21" rx="6" ry="5" fill="#D2856D" />
          {/* Woven rattan basket body */}
          <path d="M17 22h30l-3.5 21h-23z" fill={fill} />
          {/* Braided rim & side handles */}
          <rect x="15.5" y="20" width="33" height="4" rx="2" fill={WOOD_LIGHT} />
          {/* Basket crosshatch weave */}
          <path d="M19 29h26M20 35h24M25 24l1.5 19M32 24v19M39 24l-1.5 19" strokeOpacity="0.4" />
        </>
      );

    case 'rolling-cart':
      return (
        <>
          <GroundShadow cx={32} cy={46.5} rx={16} ry={2.5} />
          {/* Curved steel handles & frame */}
          <path d="M19 42V13a3 3 0 0 1 3-3h2M45 42V13a3 3 0 0 0-3-3h-2" />
          {/* Little props on top tray */}
          <rect x="24" y="11" width="5" height="5" rx="1" fill={CREAM} />
          <circle cx="37" cy="13.5" r="2.5" fill={LEAF_LIGHT} />
          {/* 3 Utility Trays */}
          <rect x="19" y="16" width="26" height="5.5" rx="1.5" fill={fill} />
          <rect x="19" y="25.5" width="26" height="5.5" rx="1.5" fill={fill} />
          <rect x="19" y="35" width="26" height="5.5" rx="1.5" fill={fill} />
          {/* Caster wheels */}
          <circle cx="22.5" cy="44" r="2" fill={INK} />
          <circle cx="41.5" cy="44" r="2" fill={INK} />
        </>
      );

    case 'room-divider':
      return (
        <>
          <GroundShadow cx={32} cy={46} rx={23} ry={2.8} />
          {/* 3-panel Shoji folding screen in zig-zag perspective */}
          <path d="M11 11l14-2.5v34L11 45z" fill={fill} />
          <path d="M25 8.5l14 2.5v34l-14-2.5z" fill={CREAM} />
          <path d="M39 11l14-2.5v34L39 45z" fill={fill} />
          {/* Delicate Shoji wood lattice grid */}
          <path
            d="M11 20l14-2M11 30l14-2M18 9.8v34M25 18l14 2M25 28l14 2M32 9.8v34M39 20l14-2M39 30l14-2M46 9.8v34"
            strokeOpacity="0.42"
          />
        </>
      );

    case 'air-comfort':
      return (
        <>
          <GroundShadow cx={32} cy={46} rx={13} ry={2.5} />
          {/* Retro round fan cage */}
          <circle cx="32" cy="18.5" r="11" fill={CREAM} />
          {/* 3 curved retro blades */}
          <path
            d="M32 18.5c-2-5.5 2-8.5 4.5-6.5s.5 5-4.5 6.5z"
            fill={fill}
          />
          <path
            d="M32 18.5c5.5 0 7.5 4 5 6s-5-.5-5-6z"
            fill={fill}
          />
          <path
            d="M32 18.5c-4 4-8 2-7.5-1s3.5-2.5 7.5 1z"
            fill={fill}
          />
          <circle cx="32" cy="18.5" r="2.2" fill={WOOD_WARM} />
          {/* Slender pole & weighted base */}
          <path d="M32 29.5V42" />
          <path d="M22 44.5c0-2.2 4.5-3.5 10-3.5s10 1.3 10 3.5H22z" fill={fill} />
        </>
      );

    case 'monitor':
      return (
        <>
          <GroundShadow cx={32} cy={45.5} rx={16} ry={2.6} />
          {/* Monitor bezel */}
          <rect x="11" y="9" width="42" height="25" rx="2.5" fill={fill} />
          {/* Sunset horizon anime screen */}
          <rect x="13.5" y="11.5" width="37" height="20" rx="1.2" fill="#4B5B82" stroke="none" />
          <path d="M13.5 22.5h37v9h-37z" fill="#F5B47C" stroke="none" />
          <circle cx="38" cy="20.5" r="3.4" fill={GLOW_WARM} stroke="none" />
          <path d="M13.5 31.5l11-6 8.5 3.5 7.5-4.5 10 7z" fill="#2A314A" stroke="none" />
          <rect x="13.5" y="11.5" width="37" height="20" rx="1.2" fill="none" />
          {/* Warm power dot */}
          <circle cx="48.5" cy="32.4" r="0.8" fill={GLOW_WARM} stroke="none" />
          {/* Neck and weighted pedestal stand */}
          <path d="M32 34v7" />
          <path d="M22 43.5c0-1.8 4-2.5 10-2.5s10 .7 10 2.5H22z" fill={fill} />
        </>
      );

    case 'keyboard-set':
      return (
        <>
          <GroundShadow cx={32} cy={44.5} rx={24} ry={2.8} />
          {/* Soft felt deskmat */}
          <rect x="7" y="15" width="50" height="25" rx="4" fill={WOOD_LIGHT} />
          {/* Compact mechanical keyboard */}
          <rect x="11" y="20.5" width="30" height="14.5" rx="2.2" fill={fill} />
          {/* Accent Esc keycap & rows */}
          <rect x="13.2" y="22.5" width="3.2" height="2.4" rx="0.5" fill="#D2856D" stroke="none" />
          <path d="M18 23.8h20.5M13.5 27.5h25M15.5 31.2h21" strokeOpacity="0.65" />
          {/* Rounded ergonomic mouse */}
          <rect x="44.5" y="21.5" width="9" height="13" rx="4.5" fill={CREAM} />
          <path d="M44.8 27h8.4" strokeOpacity="0.4" />
          <path d="M49 23.8v2.6" />
        </>
      );

    case 'laptop':
      return (
        <>
          <GroundShadow cx={32} cy={45} rx={21} ry={2.6} />
          {/* Open laptop screen lid */}
          <rect x="15" y="10.5" width="34" height="21.5" rx="2.2" fill={fill} />
          {/* Bright sky display with anime shine */}
          <rect x="17.5" y="13" width="29" height="16.5" rx="1" fill={GLASS_SKY} />
          <path d="M21 17.5l4.5-3.2M21 22l8.5-6" stroke={CREAM} strokeWidth="1.5" />
          {/* Angled keyboard deck */}
          <path
            d="M15 32h34l5 9.2a1.5 1.5 0 0 1-1.3 2.3H11.3a1.5 1.5 0 0 1-1.3-2.3L15 32z"
            fill={fill}
          />
          <path d="M17 35.5h30M15.5 38.5h33" strokeOpacity="0.45" />
          <rect x="27" y="40.3" width="10" height="2" rx="0.6" fill={CREAM} fillOpacity="0.7" />
        </>
      );

    case 'desk-lamp':
      return (
        <>
          <GroundShadow cx={32} cy={46} rx={16} ry={2.5} />
          {/* Soft warm light cone */}
          <path
            d="M35.5 22l14 22.5H27.5l6-22.5z"
            fill={GLOW_WARM}
            fillOpacity="0.62"
            stroke="none"
          />
          {/* Articulated architect arm */}
          <path d="M24 41L18.5 27.5L32 13.5" />
          {/* Weighted round base */}
          <path d="M15 44.5c0-2.4 3.8-3.8 9-3.8s9 1.4 9 3.8H15z" fill={fill} />
          {/* Pivot joints */}
          <circle cx="18.5" cy="27.5" r="2.1" fill={CREAM} />
          <circle cx="32" cy="13.5" r="2" fill={CREAM} />
          {/* Tilted lamp shade & glowing bulb rim */}
          <path d="M31.5 13l5-2.5 8 8.5-10.5 5.2-2.5-11.2z" fill={fill} />
          <path d="M35 23.2l8.2-4" stroke={GLOW_WARM} strokeWidth="2.2" />
        </>
      );

    case 'desk-speakers':
      return (
        <>
          <GroundShadow cx={20} cy={45.5} rx={10} ry={2.4} />
          <GroundShadow cx={44} cy={45.5} rx={10} ry={2.4} />
          {/* Left studio speaker */}
          <rect x="11.5" y="13" width="17" height="30" rx="3" fill={fill} />
          <circle cx="20" cy="20.5" r="2.6" fill={CREAM} />
          <circle cx="20" cy="33" r="5.2" fill={WOOD_LIGHT} />
          <circle cx="20" cy="33" r="1.9" fill={INK} stroke="none" />
          {/* Right studio speaker */}
          <rect x="35.5" y="13" width="17" height="30" rx="3" fill={fill} />
          <circle cx="44" cy="20.5" r="2.6" fill={CREAM} />
          <circle cx="44" cy="33" r="5.2" fill={WOOD_LIGHT} />
          <circle cx="44" cy="33" r="1.9" fill={INK} stroke="none" />
        </>
      );

    case 'book-stack':
      return (
        <>
          <GroundShadow cx={32} cy={45.5} rx={21} ry={2.8} />
          {/* Bottom denim hardcover */}
          <rect x="12" y="34" width="40" height="9" rx="1.8" fill="#6D82A8" />
          <rect x="44" y="35.6" width="6.5" height="5.8" rx="0.8" fill={CREAM} />
          {/* Middle main tinted book */}
          <rect x="15" y="25" width="36" height="9" rx="1.8" fill={fill} />
          <path d="M20 25v9M23 25v9" strokeOpacity="0.4" />
          {/* Top sage journal */}
          <rect x="18" y="16.5" width="30" height="8.5" rx="1.8" fill={LEAF_LIGHT} />
          <rect x="19.5" y="18" width="5" height="5.5" rx="0.6" fill={CREAM} />
          {/* Bookmark ribbon */}
          <path d="M38 16.5v13l-2.3-2-2.3 2v-13" fill="#E27B58" />
        </>
      );

    case 'mug-tray':
      return (
        <>
          <GroundShadow cx={32} cy={45} rx={17} ry={2.8} />
          {/* Warm rising steam curls */}
          <path
            d="M25.5 16c-1.4-1.8 1.4-3.4 0-5.2M31 15c-1.4-1.8 1.4-3.4 0-5.2M36.5 16.2c-1.4-1.6 1.4-3 0-4.8"
            strokeOpacity="0.62"
          />
          {/* Wooden coaster */}
          <rect x="15" y="38.5" width="34" height="5" rx="2.5" fill={WOOD_WARM} />
          {/* Mug handle */}
          <path d="M40.5 23.5h3.5a3.7 3.7 0 0 1 0 7.4h-3.5" />
          {/* Ceramic mug body */}
          <path
            d="M20.5 20.5h20v13.5a4.5 4.5 0 0 1-4.5 4.5H25a4.5 4.5 0 0 1-4.5-4.5V20.5z"
            fill={fill}
          />
          {/* Warm coffee rim & glazed stripe */}
          <ellipse cx="30.5" cy="20.5" rx="10" ry="2.6" fill={WOOD_LIGHT} />
          <path d="M21 29.5h19" stroke="#D2856D" strokeOpacity="0.65" />
        </>
      );

    case 'mini-plant':
      return (
        <>
          <GroundShadow cx={32} cy={45.5} rx={13} ry={2.4} />
          {/* Succulent rosette petals */}
          <path
            d="M32 28c-8-1-13-6.5-10.5-10.5 2.5-3.5 8 1.5 10.5 10.5z"
            fill={LEAF_DEEP}
          />
          <path
            d="M32 28c8-1 13-6.5 10.5-10.5-2.5-3.5-8 1.5-10.5 10.5z"
            fill={LEAF_DEEP}
          />
          <path
            d="M32 27c-5-4.8-6.5-11.5-3-13.5 3-1.5 5 5.2 3 13.5z"
            fill={fill}
          />
          <path
            d="M32 27c5-4.8 6.5-11.5 3-13.5-3-1.5-5 5.2-3 13.5z"
            fill={fill}
          />
          <path
            d="M32 26c-2.6-5.2-1.8-11.5 0-13 1.8 1.5 2.6 7.8 0 13z"
            fill={LEAF_LIGHT}
          />
          {/* Tiny glazed ceramic pot */}
          <path d="M22 28h20l-2 14a2.5 2.5 0 0 1-2.5 2.2h-11A2.5 2.5 0 0 1 24 42l-2-14z" fill={CREAM} />
          <path d="M23.2 35h17.6" stroke={WOOD_WARM} strokeWidth="2.2" />
          <rect x="20.5" y="26.5" width="23" height="3.2" rx="1.5" fill={WOOD_LIGHT} />
        </>
      );

    case 'desk-clock':
      return (
        <>
          <GroundShadow cx={32} cy={45.5} rx={18} ry={2.6} />
          {/* Top snooze button */}
          <rect x="27" y="12" width="10" height="3" rx="1.2" fill={CREAM} />
          {/* Angled wooden feet */}
          <path d="M19 40l-1.5 4M45 40l1.5 4" />
          {/* Retro flip clock housing */}
          <rect x="13" y="15" width="38" height="25" rx="4.5" fill={fill} />
          {/* Left & right dark flip cards */}
          <rect x="17" y="19.5" width="13.5" height="16" rx="2" fill="#2A314A" />
          <rect x="33.5" y="19.5" width="13.5" height="16" rx="2" fill="#2A314A" />
          {/* Glowing retro flip digits */}
          <path
            d="M21.2 23.2h5v8.6h-5zM37.5 23.2h5.2v4.3h-4.2m4.2 0v4.3h-5.2"
            stroke={GLOW_WARM}
            strokeWidth="1.5"
          />
          {/* Flip hinge crease */}
          <path
            d="M17 27.5h13.5M33.5 27.5h13.5"
            stroke={CREAM}
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
        </>
      );

    case 'pc-tower':
      return (
        <>
          <GroundShadow cx={32} cy={46.5} rx={15} ry={2.6} />
          {/* Tower chassis */}
          <rect x="18" y="8" width="28" height="36" rx="2.5" fill={fill} />
          {/* Tempered glass window */}
          <rect x="21.5" y="12" width="17.5" height="25" rx="1.5" fill="#252A3D" />
          {/* Warm amber interior accent bar */}
          <rect x="23.5" y="14.5" width="2.4" height="20" rx="1.2" fill="#FFB463" stroke="none" />
          {/* Glowing internal cooling fan rings */}
          <circle cx="32.5" cy="19.5" r="3.4" stroke={GLOW_WARM} strokeWidth="1.3" fill="none" />
          <circle cx="32.5" cy="29.5" r="3.4" stroke={GLOW_WARM} strokeWidth="1.3" fill="none" />
          {/* Front intake vent line & power LED */}
          <path d="M42.5 14.5v21" strokeOpacity="0.45" />
          <circle cx="42.5" cy="11.2" r="1" fill={GLOW_WARM} stroke="none" />
          {/* Feet */}
          <path d="M21 44v2M43 44v2" />
        </>
      );

    case 'under-desk-drawer':
      return (
        <>
          <GroundShadow cx={32} cy={46.5} rx={16} ry={2.5} />
          {/* Pedestal cabinet body */}
          <rect x="17" y="11" width="30" height="31" rx="2.5" fill={fill} />
          {/* 3 Drawer fronts */}
          <rect x="20" y="14.5" width="24" height="7" rx="1.2" fill={CREAM} fillOpacity="0.45" />
          <rect x="20" y="23.2" width="24" height="7" rx="1.2" fill={CREAM} fillOpacity="0.45" />
          <rect x="20" y="31.8" width="24" height="7.2" rx="1.2" fill={CREAM} fillOpacity="0.45" />
          {/* Centered drawer handles */}
          <path d="M29.5 18h5M29.5 26.7h5M29.5 35.4h5" />
          {/* Caster wheels */}
          <circle cx="22" cy="44" r="2" fill={INK} />
          <circle cx="42" cy="44" r="2" fill={INK} />
        </>
      );

    case 'trash-bin':
      return (
        <>
          <GroundShadow cx={32} cy={45.5} rx={13} ry={2.6} />
          {/* Tapered round slatted bin */}
          <path
            d="M19 15h26l-3.5 28.5a2 2 0 0 1-2 1.8h-15a2 2 0 0 1-2-1.8L19 15z"
            fill={fill}
          />
          {/* Top rim & inner shadow */}
          <ellipse cx="32" cy="15" rx="13" ry="3.2" fill={WOOD_WARM} />
          <ellipse cx="32" cy="15" rx="10" ry="1.9" fill="#3B2B23" fillOpacity="0.42" stroke="none" />
          {/* Vertical warm wood slats */}
          <path
            d="M24.5 18.5l1.5 26M29.5 18.8l.5 26M34.5 18.8l-.5 26M39.5 18.5l-1.5 26"
            strokeOpacity="0.45"
          />
        </>
      );

    case 'wall-art':
      return (
        <>
          {/* Soft wall drop shadow */}
          <rect x="13" y="13.5" width="40" height="30" rx="2.5" fill={INK} fillOpacity="0.1" stroke="none" />
          {/* Hanging cord & nail */}
          <path d="M24 11.5L32 7l8 4.5" strokeOpacity="0.65" />
          <circle cx="32" cy="7" r="1.2" fill={INK} stroke="none" />
          {/* Outer wooden frame */}
          <rect x="11" y="11" width="42" height="30" rx="2.5" fill={fill} />
          {/* Cream mat */}
          <rect x="14.5" y="14.5" width="35" height="23" rx="1.2" fill={CREAM} />
          {/* Pastel sunset landscape art */}
          <rect x="17" y="17" width="30" height="10" fill={GLASS_SKY} stroke="none" />
          <rect x="17" y="24" width="30" height="6" fill="#F5B47C" stroke="none" />
          <circle cx="38" cy="22.5" r="3" fill={GLOW_WARM} stroke="none" />
          <path d="M17 35l9-7.5 6.5 4.5 5.5-3.5 9 6.5z" fill={LEAF_LIGHT} stroke="none" />
          <rect x="17" y="17" width="30" height="18" rx="0.8" fill="none" />
        </>
      );

    case 'wall-shelf':
      return (
        <>
          {/* Soft wall drop shadow */}
          <rect x="10" y="34.5" width="46" height="5.5" rx="2" fill={INK} fillOpacity="0.1" stroke="none" />
          {/* Miniature colorful books on left */}
          <rect x="13" y="18" width="5" height="14" rx="1" fill="#D2856D" />
          <rect x="18" y="20" width="4.5" height="12" rx="1" fill="#6D82A8" />
          <rect x="22.5" y="16.5" width="5" height="15.5" rx="1" fill={GLOW_WARM} />
          <path d="M28.5 32l3-12 4 1-3 11z" fill={LEAF_LIGHT} />
          {/* Tiny potted plant on right */}
          <path d="M46 23c-3.5-2.5-4.5-6-2-7.5 2-1 3.5 2.5 2 7.5z" fill={LEAF_LIGHT} />
          <path d="M46 23c3.5-2.5 4.5-6 2-7.5-2-1-3.5 2.5-2 7.5z" fill={LEAF_DEEP} />
          <path d="M41.5 23h9l-1.2 9h-6.6z" fill="#D2856D" />
          {/* Floating oak shelf ledge */}
          <rect x="8" y="32" width="48" height="5.5" rx="1.8" fill={fill} />
          {/* Subtle under-brackets */}
          <path d="M15 37.5v4.5M49 37.5v4.5" strokeOpacity="0.55" />
        </>
      );

    case 'wall-tv':
      return (
        <>
          {/* Warm ambient wall glow */}
          <rect x="8.5" y="10.5" width="47" height="31" rx="4.5" fill={GLOW_WARM} fillOpacity="0.45" stroke="none" />
          {/* Ultra-slim dark TV bezel */}
          <rect x="10" y="12" width="44" height="28" rx="2.5" fill={fill} />
          {/* Anime sunset screen */}
          <rect x="12.5" y="14.5" width="39" height="23" rx="1.2" fill="#4B5B82" stroke="none" />
          <rect x="12.5" y="26.5" width="39" height="11" fill="#F5B47C" stroke="none" />
          <circle cx="40" cy="24" r="3.6" fill={GLOW_WARM} stroke="none" />
          <path d="M12.5 37.5l12-6.5 9 4 8-5 10 7.5z" fill="#2A314A" stroke="none" />
          <rect x="12.5" y="14.5" width="39" height="23" rx="1.2" fill="none" />
          {/* Tiny power LED dot */}
          <circle cx="49.5" cy="38.6" r="0.9" fill={GLOW_WARM} stroke="none" />
        </>
      );

    case 'wall-ac':
      return (
        <>
          {/* Soft wall drop shadow */}
          <rect x="10" y="14.5" width="46" height="20" rx="4" fill={INK} fillOpacity="0.1" stroke="none" />
          {/* Split AC body */}
          <rect x="8" y="12" width="48" height="20" rx="4" fill={fill} />
          {/* Front fascia seam */}
          <path d="M9.5 20.5h45" strokeOpacity="0.4" />
          {/* Tiny power LED & display indicator */}
          <circle cx="49.5" cy="16.5" r="1.2" fill="#4FE3A4" stroke="none" />
          <path d="M41.5 16.5h4.5" stroke="#6D82A8" strokeWidth="1.5" />
          {/* Dark lower air-vent louver slot */}
          <rect x="12" y="25.5" width="40" height="4.2" rx="1.2" fill="#2A314A" />
          <path d="M14 27.6h36" stroke={CREAM} strokeWidth="1.2" />
          {/* Subtle cool airflow waves */}
          <path d="M18 36c2 2.5 1 4.5-1 6M32 36c2 2.5 1 4.5-1 6M46 36c2 2.5 1 4.5-1 6" stroke={GLASS_SKY} strokeWidth="1.8" />
        </>
      );

    case 'wall-clock':
      return (
        <>
          {/* Soft wall drop shadow */}
          <circle cx="33.5" cy="27.5" r="17" fill={INK} fillOpacity="0.1" stroke="none" />
          {/* Round wooden clock rim */}
          <circle cx="32" cy="26" r="17" fill={fill} />
          {/* Cream clock face */}
          <circle cx="32" cy="26" r="13.2" fill={CREAM} />
          {/* 12 / 3 / 6 / 9 tick marks */}
          <path d="M32 15.2v2.4M32 34.4v2.4M21.2 26h2.4M40.4 26h2.4" />
          {/* Clock hands & center hub */}
          <path d="M32 26l-5-4.5M32 26l6-6.5" />
          <circle cx="32" cy="26" r="1.8" fill={WOOD_WARM} />
        </>
      );

    case 'wall-pegboard':
      return (
        <>
          {/* Soft wall drop shadow */}
          <rect x="12" y="11.5" width="42" height="32" rx="3" fill={INK} fillOpacity="0.1" stroke="none" />
          {/* Perforated pegboard panel */}
          <rect x="10" y="9" width="44" height="32" rx="3" fill={fill} />
          {/* Subtle peg holes */}
          <g fill={INK} fillOpacity="0.35" stroke="none">
            <circle cx="16" cy="15" r="1" />
            <circle cx="24" cy="15" r="1" />
            <circle cx="32" cy="15" r="1" />
            <circle cx="40" cy="15" r="1" />
            <circle cx="48" cy="15" r="1" />
            <circle cx="16" cy="23" r="1" />
            <circle cx="32" cy="23" r="1" />
            <circle cx="48" cy="23" r="1" />
            <circle cx="32" cy="31" r="1" />
          </g>
          {/* Pinned pastel sticky note */}
          <rect x="14.5" y="13.5" width="11" height="10" rx="1" fill={GLOW_WARM} />
          <path d="M18.5 13.5h3" stroke={WOOD_WARM} strokeWidth="2.2" />
          {/* Hanging headphones on right */}
          <path d="M38 25v-2a5 5 0 0 1 10 0v2" />
          <rect x="36.2" y="24" width="3.2" height="5.5" rx="1.4" fill="#D2856D" />
          <rect x="46.6" y="24" width="3.2" height="5.5" rx="1.4" fill="#D2856D" />
          {/* Mini organizer cup on lower left */}
          <rect x="15" y="29" width="10" height="8" rx="1.5" fill={WOOD_LIGHT} />
          <path d="M18 29l-1-3.5M22 29l1-4" stroke="#6D82A8" />
          {/* Mini shelf on lower right */}
          <path d="M35 35.5h14" strokeWidth="2.2" />
        </>
      );

    case 'custom':
    default:
      return (
        <>
          <GroundShadow cx={32} cy={45.5} rx={17} ry={2.8} />
          {/* Isometric 3D custom block */}
          <path d="M32 10l17 8.5-17 8.5-17-8.5z" fill={CREAM} />
          <path d="M15 18.5l17 8.5v16l-17-8.5z" fill={fill} />
          <path d="M49 18.5l-17 8.5v16l17-8.5z" fill={fill} fillOpacity="0.72" />
          <path d="M32 27v16" />
        </>
      );
  }
}
