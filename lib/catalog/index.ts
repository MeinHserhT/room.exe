import type {
  CatalogPreset,
  FloorFinishId,
  ItemClearance,
  ItemPlacementZone,
  Locale,
  PlacedItem,
  RoomStyle,
  WallFinishId,
  WallSide,
  WorkspaceMode,
} from '../geometry/types';
import {
  ROOM_PRESETS,
  getDefaultHeightForSvgKind,
  getStyleVariantsForSvgKind,
} from './room-presets';

export {
  DEFAULT_HEIGHT_BY_SVG_KIND,
  ROOM_PRESETS,
  STYLE_VARIANTS_BY_SVG_KIND,
  getDefaultHeightForSvgKind,
  getStyleVariantsForSvgKind,
} from './room-presets';

export const ALL_PRESETS: CatalogPreset[] = ROOM_PRESETS;

export interface CatalogCategory {
  id: string;
  label: Record<Locale, string>;
}

export const ROOM_CATEGORIES: CatalogCategory[] = [
  { id: 'decor', label: { vi: 'Trang trí', en: 'Decor' } },
  { id: 'tabletop', label: { vi: 'Đồ để bàn', en: 'Tabletop' } },
  { id: 'wall', label: { vi: 'Treo tường', en: 'Wall' } },
  { id: 'sleep', label: { vi: 'Giường ngủ', en: 'Sleep' } },
  { id: 'storage', label: { vi: 'Lưu trữ', en: 'Storage' } },
  { id: 'living', label: { vi: 'Làm việc & tiếp khách', en: 'Work & living' } },
  { id: 'appliance', label: { vi: 'Gia dụng', en: 'Appliances' } },
];

export interface ColorSwatch {
  hex: string;
  label: Record<Locale, string>;
}

/**
 * Eight Cozy Slice-of-Life Anime studio furniture swatches.
 * Warm, balanced tones designed for cel-shading legibility without clashing with
 * crimson spatial error or ochre amber clearance warning indicators.
 */
export const FURNITURE_COLOR_SWATCHES: ColorSwatch[] = [
  { hex: '#D9A875', label: { vi: 'Gỗ sồi mật ong', en: 'Warm honey oak' } },
  { hex: '#F2E9DC', label: { vi: 'Kem sữa', en: 'Milk cream' } },
  { hex: '#D2856D', label: { vi: 'Đất nung dịu', en: 'Dusty terracotta' } },
  { hex: '#8EA88E', label: { vi: 'Xanh lá xô thơm', en: 'Sage leaf' } },
  { hex: '#6D82A8', label: { vi: 'Xanh chàm denim', en: 'Denim indigo' } },
  { hex: '#7C5C48', label: { vi: 'Gỗ óc chó ca cao', en: 'Walnut cocoa' } },
  { hex: '#E6B8B8', label: { vi: 'Hồng hoa anh đào', en: 'Sakura blush' } },
  { hex: '#4A4E61', label: { vi: 'Mực than chì', en: 'Charcoal ink' } },
];

export const DEFAULT_CUSTOM_COLOR = '#D9A875';

export interface FloorFinishOption {
  id: FloorFinishId;
  name: Record<Locale, string>;
  previewHex: string;
  accentHex: string;
}

export const FLOOR_FINISHES: FloorFinishOption[] = [
  {
    id: 'warm-oak',
    name: { vi: 'Gỗ sồi ấm', en: 'Warm oak' },
    previewHex: '#D8B384',
    accentHex: '#B68A57',
  },
  {
    id: 'herringbone-birch',
    name: { vi: 'Gỗ bạch dương xương cá', en: 'Herringbone birch' },
    previewHex: '#E5CFAF',
    accentHex: '#C9AE87',
  },
  {
    id: 'tatami-mat',
    name: { vi: 'Chiếu Tatami Nhật', en: 'Tatami mat' },
    previewHex: '#C7CE9E',
    accentHex: '#6F7B58',
  },
  {
    id: 'cream-tile',
    name: { vi: 'Gạch men kem', en: 'Cream tile' },
    previewHex: '#EFE8DC',
    accentHex: '#D2C8B8',
  },
  {
    id: 'walnut-plank',
    name: { vi: 'Gỗ óc chó trầm', en: 'Walnut plank' },
    previewHex: '#8E674D',
    accentHex: '#6A4935',
  },
];

export interface WallFinishOption {
  id: WallFinishId;
  name: Record<Locale, string>;
  previewHex: string;
}

export const WALL_FINISHES: WallFinishOption[] = [
  {
    id: 'washi-cream',
    name: { vi: 'Kem giấy Washi', en: 'Washi cream' },
    previewHex: '#F7F1E5',
  },
  {
    id: 'sunlit-peach',
    name: { vi: 'Đào nắng chiều', en: 'Sunlit peach' },
    previewHex: '#F5DFD0',
  },
  {
    id: 'sage-mist',
    name: { vi: 'Xanh sương xô thơm', en: 'Sage mist' },
    previewHex: '#DFEAE0',
  },
  {
    id: 'sky-plaster',
    name: { vi: 'Xanh trời dịu', en: 'Sky plaster' },
    previewHex: '#DCE8F2',
  },
  {
    id: 'soft-slate',
    name: { vi: 'Xám xanh nhẹ', en: 'Soft slate' },
    previewHex: '#D8DDE6',
  },
];

export const DEFAULT_ROOM_STYLE: RoomStyle = {
  floorFinish: 'warm-oak',
  wallFinish: 'washi-cream',
  lightingMood: 'afternoon',
};

const PRESET_MAP = new Map<string, CatalogPreset>(
  ALL_PRESETS.map((preset) => [preset.id, preset]),
);

function normalizeForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function isDarkHex(hex: string): boolean {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return false;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.52;
}

export function getPresetsByMode(mode: WorkspaceMode): CatalogPreset[] {
  return mode === 'room' ? ROOM_PRESETS : [];
}

export function getPresetsByCategory(
  category: string,
  mode?: WorkspaceMode,
): CatalogPreset[] {
  const presets = mode ? getPresetsByMode(mode) : ALL_PRESETS;
  return presets.filter((preset) => preset.category === category);
}

export function getPresetById(id: string): CatalogPreset | undefined {
  return PRESET_MAP.get(id);
}

export function searchPresets(
  mode: WorkspaceMode,
  query: string,
  locale?: Locale,
): CatalogPreset[] {
  const presets = getPresetsByMode(mode);
  const needle = normalizeForSearch(query);
  if (!needle) return presets;

  return presets.filter((preset) => {
    const primaryName = locale ? normalizeForSearch(preset.name[locale]) : '';
    const viName = normalizeForSearch(preset.name.vi);
    const enName = normalizeForSearch(preset.name.en);
    const category = normalizeForSearch(preset.category);
    const id = normalizeForSearch(preset.id);
    return (
      primaryName.includes(needle) ||
      viName.includes(needle) ||
      enName.includes(needle) ||
      category.includes(needle) ||
      id.includes(needle)
    );
  });
}

export interface CreateItemFromPresetOptions {
  id: string;
  x: number;
  y: number;
  locale: Locale;
  rotation?: number;
  width?: number;
  depth?: number;
  height?: number;
  elevationCm?: number;
  supportItemId?: string;
  wallSide?: WallSide;
  placementZone?: ItemPlacementZone;
  label?: string;
  color?: string;
  styleVariant?: string;
  price?: number;
  link?: string;
  note?: string;
  locked?: boolean;
  clearance?: ItemClearance | null;
}

export function createPlacedItemFromPreset(
  preset: CatalogPreset,
  options: CreateItemFromPresetOptions,
): PlacedItem {
  const clearance =
    options.clearance === null
      ? undefined
      : (options.clearance ?? (preset.clearance ? { ...preset.clearance } : undefined));

  const styleVariant =
    options.styleVariant ??
    preset.styleVariants?.[0]?.id ??
    getStyleVariantsForSvgKind(preset.svgKind)[0]?.id;

  const height =
    options.height ??
    preset.defaultHeight ??
    getDefaultHeightForSvgKind(preset.svgKind);

  const elevationCm = options.elevationCm ?? preset.defaultElevationCm;
  const placementZone = options.placementZone ?? preset.placementZone;

  return {
    id: options.id,
    presetId: preset.id,
    category: preset.category,
    label: options.label ?? preset.name[options.locale],
    x: options.x,
    y: options.y,
    width: options.width ?? preset.defaultWidth,
    depth: options.depth ?? preset.defaultDepth,
    height,
    rotation: options.rotation ?? 0,
    ...(elevationCm !== undefined && elevationCm > 0 ? { elevationCm } : {}),
    ...(options.supportItemId !== undefined ? { supportItemId: options.supportItemId } : {}),
    ...(options.wallSide !== undefined ? { wallSide: options.wallSide } : {}),
    ...(placementZone ? { placementZone } : {}),
    ...(clearance ? { clearance } : {}),
    color: options.color ?? preset.defaultColor,
    ...(styleVariant ? { styleVariant } : {}),
    ...(options.price !== undefined ? { price: options.price } : {}),
    ...(options.link !== undefined ? { link: options.link } : {}),
    ...(options.note !== undefined ? { note: options.note } : {}),
    ...(options.locked ? { locked: true } : {}),
    ...(preset.nonBlocking ? { nonBlocking: true } : {}),
  };
}
