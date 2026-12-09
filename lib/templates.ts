import {
  DEFAULT_ROOM_STYLE,
  createPlacedItemFromPreset,
  getPresetById,
} from './catalog';
import type {
  BoundaryShape,
  CatalogPreset,
  Currency,
  ItemClearance,
  LayoutProject,
  LayoutVariant,
  Locale,
  PlacedItem,
  WallOpening,
  WorkspaceMode,
} from './geometry/types';

export interface RoomTemplate {
  id: string;
  mode: WorkspaceMode;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  boundary: BoundaryShape;
  currency: Currency;
  variantCount: number;
  itemCount: number;
  createProject: (locale: Locale) => LayoutProject;
}

export const DEFAULT_TEMPLATE_ID = 'rental-room-15m2';

function requirePreset(id: string): CatalogPreset {
  const preset = getPresetById(id);
  if (!preset) {
    throw new Error(`Missing catalog preset "${id}" for room template.`);
  }
  return preset;
}

/**
 * Helper to place a preset using its visual post-rotation top-left corner `(vx, vy)`
 * for 0/90/180/270 degree rotations so coordinates are unambiguous and flush alignments
 * remain exact in cm.
 */
function placeAlignedItem(args: {
  id: string;
  presetId: string;
  locale: Locale;
  vx: number;
  vy: number;
  rotation?: 0 | 90 | 180 | 270;
  width?: number;
  depth?: number;
  height?: number;
  elevationCm?: number;
  supportItemId?: string;
  color?: string;
  styleVariant?: string;
  price?: number;
  clearance?: ItemClearance | null;
}): PlacedItem {
  const preset = requirePreset(args.presetId);
  const width = args.width ?? preset.defaultWidth;
  const depth = args.depth ?? preset.defaultDepth;
  const rotation = args.rotation ?? 0;

  let x = args.vx;
  let y = args.vy;

  if (rotation === 90 || rotation === 270) {
    const cx = args.vx + depth / 2;
    const cy = args.vy + width / 2;
    x = cx - width / 2;
    y = cy - depth / 2;
  }

  return createPlacedItemFromPreset(preset, {
    id: args.id,
    x,
    y,
    width,
    depth,
    rotation,
    locale: args.locale,
    ...(args.height !== undefined ? { height: args.height } : {}),
    ...(args.elevationCm !== undefined ? { elevationCm: args.elevationCm } : {}),
    ...(args.supportItemId !== undefined ? { supportItemId: args.supportItemId } : {}),
    ...(args.color !== undefined ? { color: args.color } : {}),
    ...(args.styleVariant !== undefined ? { styleVariant: args.styleVariant } : {}),
    ...(args.price !== undefined ? { price: args.price } : {}),
    ...(args.clearance !== undefined ? { clearance: args.clearance } : {}),
  });
}

function buildRentalRoom15m2(locale: Locale): LayoutProject {
  const boundary: BoundaryShape = {
    type: 'rect',
    width: 350,
    height: 450,
  };

  const makeSharedOpenings = (prefix: string): WallOpening[] => [
    {
      id: `${prefix}-door-main`,
      kind: 'door',
      wall: 'bottom',
      offset: 250,
      width: 75,
      swing: 'in-right',
    },
    {
      id: `${prefix}-window-top`,
      kind: 'window',
      wall: 'top',
      offset: 175,
      width: 150,
    },
    {
      id: `${prefix}-outlet-left`,
      kind: 'outlet',
      wall: 'left',
      offset: 225,
      width: 25,
    },
    {
      id: `${prefix}-outlet-right`,
      kind: 'outlet',
      wall: 'right',
      offset: 75,
      width: 25,
    },
  ];

  // Option A: Golden-hour anime studio with low Japanese bed, lofi desk, cozy cushion chair, and warm oak finishes.
  const variantA: LayoutVariant = {
    id: 'var-a',
    label: locale === 'vi' ? 'Phương án A' : 'Option A',
    boundary: { ...boundary },
    openings: makeSharedOpenings('a'),
    roomStyle: {
      floorFinish: 'warm-oak',
      wallFinish: 'washi-cream',
      lightingMood: 'afternoon',
    },
    items: [
      placeAlignedItem({
        id: 'a-rug',
        presetId: 'rug-160x230',
        locale,
        vx: 100,
        vy: 200,
        width: 150,
        depth: 200,
        height: 2,
        color: '#E6B8B8',
        styleVariant: 'woven-border',
        price: 750_000,
      }),
      placeAlignedItem({
        id: 'a-bed',
        presetId: 'bed-160',
        locale,
        vx: 0,
        vy: 0,
        rotation: 0,
        height: 82,
        color: '#6D82A8',
        styleVariant: 'japanese-low',
        price: 3_200_000,
      }),
      placeAlignedItem({
        id: 'a-nightstand',
        presetId: 'nightstand',
        locale,
        vx: 150,
        vy: 0,
        rotation: 0,
        height: 52,
        color: '#D9A875',
        styleVariant: 'wooden-lamp',
        price: 650_000,
      }),
      placeAlignedItem({
        id: 'a-desk',
        presetId: 'desk-120',
        locale,
        vx: 275,
        vy: 225,
        rotation: 90,
        height: 75,
        color: '#D9A875',
        styleVariant: 'lofi-gaming',
        price: 1_450_000,
        clearance: null, // Physical chair occupies the sitting area in front of desk
      }),
      placeAlignedItem({
        id: 'a-monitor',
        presetId: 'monitor',
        locale,
        vx: 325,
        vy: 255,
        rotation: 90,
        elevationCm: 75,
        supportItemId: 'a-desk',
        color: '#3B3A49',
        styleVariant: 'single-lofi',
        price: 4_200_000,
      }),
      placeAlignedItem({
        id: 'a-keyboard',
        presetId: 'keyboard-set',
        locale,
        vx: 285,
        vy: 260,
        rotation: 90,
        elevationCm: 75,
        supportItemId: 'a-desk',
        color: '#F2E9DC',
        styleVariant: 'mech-deskmat',
        price: 1_350_000,
      }),
      placeAlignedItem({
        id: 'a-mug',
        presetId: 'mug-tray',
        locale,
        vx: 290,
        vy: 230,
        rotation: 90,
        elevationCm: 75,
        supportItemId: 'a-desk',
        color: '#F2E9DC',
        styleVariant: 'latte-coaster',
        price: 180_000,
      }),
      placeAlignedItem({
        id: 'a-pc-tower',
        presetId: 'pc-tower',
        locale,
        vx: 295,
        vy: 320,
        rotation: 90,
        elevationCm: 0,
        color: '#4A4E61',
        styleVariant: 'glass-amber',
        price: 14_500_000,
      }),
      placeAlignedItem({
        id: 'a-chair',
        presetId: 'ergo-chair',
        locale,
        vx: 200,
        vy: 250,
        rotation: 270,
        height: 88,
        color: '#D2856D',
        styleVariant: 'cozy-cushion',
        price: 1_600_000,
      }),
      placeAlignedItem({
        id: 'a-fridge',
        presetId: 'fridge',
        locale,
        vx: 0,
        vy: 200,
        rotation: 270,
        height: 172,
        color: '#F2E9DC',
        styleVariant: 'retro-round',
        price: 3_900_000,
      }),
      placeAlignedItem({
        id: 'a-wardrobe',
        presetId: 'wardrobe-2door',
        locale,
        vx: 0,
        vy: 400,
        rotation: 180,
        height: 200,
        color: '#D9A875',
        styleVariant: 'oak-slatted',
        price: 2_800_000,
      }),
    ],
  };

  // Option B: Bright morning studio with herringbone birch, sage walls, floating-shelf desk, and Nordic oak bed.
  const variantB: LayoutVariant = {
    id: 'var-b',
    label: locale === 'vi' ? 'Phương án B' : 'Option B',
    boundary: { ...boundary },
    openings: makeSharedOpenings('b'),
    roomStyle: {
      floorFinish: 'herringbone-birch',
      wallFinish: 'sage-mist',
      lightingMood: 'morning',
    },
    items: [
      placeAlignedItem({
        id: 'b-rug',
        presetId: 'rug-160x230',
        locale,
        vx: 75,
        vy: 125,
        width: 150,
        depth: 175,
        height: 2,
        color: '#F2E9DC',
        styleVariant: 'checkered-retro',
        price: 750_000,
      }),
      placeAlignedItem({
        id: 'b-wardrobe',
        presetId: 'wardrobe-2door',
        locale,
        vx: 0,
        vy: 0,
        rotation: 270,
        height: 200,
        color: '#F2E9DC',
        styleVariant: 'pastel-panel',
        price: 2_800_000,
      }),
      placeAlignedItem({
        id: 'b-desk',
        presetId: 'desk-140',
        locale,
        vx: 200,
        vy: 0,
        rotation: 0,
        height: 75,
        color: '#D9A875',
        styleVariant: 'floating-shelf',
        price: 1_650_000,
        clearance: null, // Physical chair occupies the sitting area in front of desk
      }),
      placeAlignedItem({
        id: 'b-chair',
        presetId: 'ergo-chair',
        locale,
        vx: 200,
        vy: 75,
        rotation: 180,
        height: 112,
        color: '#4A4E61',
        styleVariant: 'ergo-mesh',
        price: 1_600_000,
      }),
      placeAlignedItem({
        id: 'b-fridge',
        presetId: 'fridge',
        locale,
        vx: 275,
        vy: 225,
        rotation: 90,
        height: 175,
        color: '#8EA88E',
        styleVariant: 'modern-tall',
        price: 3_900_000,
      }),
      placeAlignedItem({
        id: 'b-nightstand',
        presetId: 'nightstand',
        locale,
        vx: 0,
        vy: 250,
        rotation: 270,
        height: 50,
        color: '#D9A875',
        styleVariant: 'rattan-round',
        price: 650_000,
      }),
      placeAlignedItem({
        id: 'b-bed',
        presetId: 'bed-160',
        locale,
        vx: 0,
        vy: 300,
        rotation: 270,
        height: 88,
        color: '#8EA88E',
        styleVariant: 'nordic-oak',
        price: 3_200_000,
      }),
    ],
  };

  return {
    version: 1,
    id: 'proj-rental-room-15m2',
    name: locale === 'vi' ? 'Phòng trọ 15.75 m²' : 'Studio rental 15.75 m²',
    mode: 'room',
    unit: 'metric',
    currency: 'VND',
    activeVariantId: variantA.id,
    variants: [variantA, variantB],
    updatedAt: Date.now(),
  };
}

function buildLShapeBedroom(locale: Locale): LayoutProject {
  const boundary: BoundaryShape = {
    type: 'l-shape',
    width: 350,
    height: 425,
    cutWidth: 125,
    cutHeight: 150,
    cutCorner: 'tr',
  };

  const variantA: LayoutVariant = {
    id: 'var-a',
    label: locale === 'vi' ? 'Phương án A' : 'Option A',
    boundary: { ...boundary },
    openings: [
      {
        id: 'l-door-main',
        kind: 'door',
        wall: 'bottom',
        offset: 250,
        width: 75,
        swing: 'in-right',
      },
      {
        id: 'l-window-top',
        kind: 'window',
        wall: 'top',
        offset: 50,
        width: 125,
      },
      {
        id: 'l-outlet-left',
        kind: 'outlet',
        wall: 'left',
        offset: 250,
        width: 25,
      },
      {
        id: 'l-outlet-inner',
        kind: 'outlet',
        wall: 'inner-v',
        offset: 50,
        width: 25,
      },
    ],
    roomStyle: {
      floorFinish: 'walnut-plank',
      wallFinish: 'sunlit-peach',
      lightingMood: 'afternoon',
    },
    items: [
      placeAlignedItem({
        id: 'l-rug',
        presetId: 'rug-160x230',
        locale,
        vx: 75,
        vy: 200,
        width: 150,
        depth: 200,
        height: 2,
        color: '#F2E9DC',
        styleVariant: 'round-fluffy',
        price: 750_000,
      }),
      placeAlignedItem({
        id: 'l-desk',
        presetId: 'desk-140',
        locale,
        vx: 0,
        vy: 0,
        rotation: 0,
        height: 75,
        color: '#7C5C48',
        styleVariant: 'wood-study',
        price: 1_650_000,
        clearance: null, // Physical chair occupies the sitting area in front of desk
      }),
      placeAlignedItem({
        id: 'l-chair',
        presetId: 'ergo-chair',
        locale,
        vx: 75,
        vy: 75,
        rotation: 180,
        height: 86,
        color: '#D2856D',
        styleVariant: 'wood-cafe',
        price: 1_600_000,
      }),
      placeAlignedItem({
        id: 'l-wardrobe',
        presetId: 'wardrobe-2door',
        locale,
        vx: 225,
        vy: 150,
        rotation: 0,
        height: 200,
        color: '#7C5C48',
        styleVariant: 'glass-frame',
        price: 2_800_000,
      }),
      placeAlignedItem({
        id: 'l-nightstand',
        presetId: 'nightstand',
        locale,
        vx: 0,
        vy: 225,
        rotation: 270,
        height: 52,
        color: '#7C5C48',
        styleVariant: 'wooden-lamp',
        price: 650_000,
      }),
      placeAlignedItem({
        id: 'l-bed',
        presetId: 'bed-160',
        locale,
        vx: 0,
        vy: 275,
        rotation: 270,
        height: 195,
        color: '#D2856D',
        styleVariant: 'cozy-canopy',
        price: 3_200_000,
      }),
    ],
  };

  return {
    version: 1,
    id: 'proj-l-shape-bedroom',
    name: locale === 'vi' ? 'Phòng ngủ chữ L' : 'L-shaped bedroom',
    mode: 'room',
    unit: 'metric',
    currency: 'VND',
    activeVariantId: variantA.id,
    variants: [variantA],
    updatedAt: Date.now(),
  };
}

function buildEmptyRoom(locale: Locale): LayoutProject {
  const boundary: BoundaryShape = {
    type: 'rect',
    width: 350,
    height: 400,
  };

  const variantA: LayoutVariant = {
    id: 'var-a',
    label: locale === 'vi' ? 'Phương án A' : 'Option A',
    boundary: { ...boundary },
    openings: [
      {
        id: 'empty-door',
        kind: 'door',
        wall: 'bottom',
        offset: 250,
        width: 75,
        swing: 'in-right',
      },
      {
        id: 'empty-window',
        kind: 'window',
        wall: 'top',
        offset: 100,
        width: 150,
      },
      {
        id: 'empty-outlet',
        kind: 'outlet',
        wall: 'left',
        offset: 175,
        width: 25,
      },
    ],
    roomStyle: { ...DEFAULT_ROOM_STYLE },
    items: [],
  };

  return {
    version: 1,
    id: 'proj-empty-room',
    name: locale === 'vi' ? 'Phòng trống 14 m²' : 'Empty room 14 m²',
    mode: 'room',
    unit: 'metric',
    currency: 'VND',
    activeVariantId: variantA.id,
    variants: [variantA],
    updatedAt: Date.now(),
  };
}

export const ROOM_TEMPLATES: RoomTemplate[] = [
  {
    id: 'rental-room-15m2',
    mode: 'room',
    name: {
      vi: 'Phòng trọ 15.75 m²',
      en: 'Studio rental 15.75 m²',
    },
    description: {
      vi: 'Mặt bằng 3.5 × 4.5 m kèm sẵn 2 phương án kê giường, bàn làm việc, tủ và tủ lạnh để so sánh.',
      en: '3.5 × 4.5 m studio with two ready-to-compare layouts for bed, work desk, wardrobe, and fridge.',
    },
    boundary: { type: 'rect', width: 350, height: 450 },
    currency: 'VND',
    variantCount: 2,
    itemCount: 11,
    createProject: buildRentalRoom15m2,
  },
  {
    id: 'l-shape-bedroom',
    mode: 'room',
    name: {
      vi: 'Phòng ngủ chữ L',
      en: 'L-shaped bedroom',
    },
    description: {
      vi: 'Phòng 3.5 × 4.25 m có góc khuyết WC/cột. Tận dụng hốc tường cho bàn làm việc và tủ quần áo.',
      en: '3.5 × 4.25 m bedroom with a corner cutout, using the alcove for a desk and wardrobe.',
    },
    boundary: {
      type: 'l-shape',
      width: 350,
      height: 425,
      cutWidth: 125,
      cutHeight: 150,
      cutCorner: 'tr',
    },
    currency: 'VND',
    variantCount: 1,
    itemCount: 6,
    createProject: buildLShapeBedroom,
  },
  {
    id: 'empty-room',
    mode: 'room',
    name: {
      vi: 'Phòng trống',
      en: 'Empty room',
    },
    description: {
      vi: 'Mặt bằng 3.5 × 4 m có sẵn cửa ra vào, cửa sổ và ổ cắm để tự kê đồ từ đầu.',
      en: 'Blank 3.5 × 4 m room with a door, window, and outlet so you can arrange from scratch.',
    },
    boundary: { type: 'rect', width: 350, height: 400 },
    currency: 'VND',
    variantCount: 1,
    itemCount: 0,
    createProject: buildEmptyRoom,
  },
];

export function getTemplateById(templateId: string): RoomTemplate | undefined {
  return ROOM_TEMPLATES.find((template) => template.id === templateId);
}

export function createProjectFromTemplate(
  templateId: string,
  locale: Locale,
): LayoutProject {
  const template =
    getTemplateById(templateId) ??
    getTemplateById(DEFAULT_TEMPLATE_ID) ??
    ROOM_TEMPLATES[0];

  if (!template) {
    throw new Error('No room templates are registered.');
  }

  return template.createProject(locale);
}
