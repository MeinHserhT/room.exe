import type {
  CatalogPreset,
  ItemClearance,
  Locale,
  PlacedItem,
  WorkspaceMode,
} from '../geometry/types';
import { DESK_PRESETS } from './desk-presets';
import { ROOM_PRESETS } from './room-presets';

export { DESK_PRESETS } from './desk-presets';
export { ROOM_PRESETS } from './room-presets';

export const ALL_PRESETS: CatalogPreset[] = [...ROOM_PRESETS, ...DESK_PRESETS];

export interface CatalogCategory {
  id: string;
  label: Record<Locale, string>;
}

export const ROOM_CATEGORIES: CatalogCategory[] = [
  { id: 'sleep', label: { vi: 'Giường ngủ', en: 'Sleep' } },
  { id: 'storage', label: { vi: 'Lưu trữ', en: 'Storage' } },
  { id: 'living', label: { vi: 'Làm việc & tiếp khách', en: 'Work & living' } },
  { id: 'appliance', label: { vi: 'Gia dụng & trang trí', en: 'Appliances & decor' } },
];

export const DESK_CATEGORIES: CatalogCategory[] = [];

export interface ColorSwatch {
  hex: string;
  label: Record<Locale, string>;
}

/**
 * Calm architectural drafting swatches for furniture items.
 * Deliberately excludes crimson and amber so spatial error/warning outlines remain unmistakable.
 */
export const FURNITURE_COLOR_SWATCHES: ColorSwatch[] = [
  { hex: '#D8E3F0', label: { vi: 'Xanh bản vẽ', en: 'Blueprint mist' } },
  { hex: '#DDD6CC', label: { vi: 'Gỗ sồi nhạt', en: 'Pale oak' } },
  { hex: '#E2DDD4', label: { vi: 'Đá vôi sáng', en: 'Limestone' } },
  { hex: '#CBD5E1', label: { vi: 'Xám thép', en: 'Steel slate' } },
  { hex: '#D2DFDB', label: { vi: 'Xanh xô thơm', en: 'Muted sage' } },
  { hex: '#C9DFCF', label: { vi: 'Xanh lá nhạt', en: 'Botanical tint' } },
  { hex: '#DCE3EC', label: { vi: 'Nhôm sáng', en: 'Brushed aluminum' } },
  { hex: '#E6EBF1', label: { vi: 'Băng đá', en: 'Drafting paper' } },
];

export const DEFAULT_CUSTOM_COLOR = '#D8E3F0';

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

export function getPresetsByMode(mode: WorkspaceMode): CatalogPreset[] {
  return mode === 'room' ? ROOM_PRESETS : DESK_PRESETS;
}

export function getCategoriesByMode(mode: WorkspaceMode): CatalogCategory[] {
  return mode === 'room' ? ROOM_CATEGORIES : DESK_CATEGORIES;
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
  label?: string;
  color?: string;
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

  return {
    id: options.id,
    presetId: preset.id,
    category: preset.category,
    label: options.label ?? preset.name[options.locale],
    x: options.x,
    y: options.y,
    width: options.width ?? preset.defaultWidth,
    depth: options.depth ?? preset.defaultDepth,
    rotation: options.rotation ?? 0,
    ...(clearance ? { clearance } : {}),
    color: options.color ?? preset.defaultColor,
    ...(options.price !== undefined ? { price: options.price } : {}),
    ...(options.link !== undefined ? { link: options.link } : {}),
    ...(options.note !== undefined ? { note: options.note } : {}),
    ...(options.locked ? { locked: true } : {}),
    ...(preset.nonBlocking ? { nonBlocking: true } : {}),
  };
}
