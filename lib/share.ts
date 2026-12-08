import {
  compressToEncodedURIComponent,
  decompressFromEncodedURIComponent,
} from 'lz-string';
import type {
  BoundaryShape,
  CornerId,
  Currency,
  DisplayUnit,
  DoorSwing,
  FloorFinishId,
  ItemClearance,
  ItemPlacementZone,
  LayoutProject,
  LayoutVariant,
  LightingMood,
  OpeningKind,
  PlacedItem,
  RoomStyle,
  WallFinishId,
  WallOpening,
  WallSide,
  WorkspaceMode,
} from './geometry/types';

export const MAX_HASH_LENGTH = 50_000;
const MAX_DECOMPRESSED_LENGTH = 500_000;
const MAX_VARIANTS_ALLOWED = 20;
const MAX_ITEMS_PER_VARIANT = 500;
const MAX_OPENINGS_PER_VARIANT = 100;
export const MAX_BOUNDARY_CM = 2000;
export const MAX_ITEM_DIM_CM = 2000;
export const MIN_ITEM_HEIGHT_CM = 2;
export const MAX_ITEM_HEIGHT_CM = 320;
export const MAX_ITEM_ELEVATION_CM = 250;
const MAX_STYLE_VARIANT_LENGTH = 64;
const MAX_CUSTOM_MODEL_ID_LENGTH = 80;
const MAX_CUSTOM_MODEL_NAME_LENGTH = 120;
const MAX_SUPPORT_ITEM_ID_LENGTH = 80;
const MAX_COORD_CM = 10_000;
const MAX_CLEARANCE_CM = 500;
const MAX_PRICE = 1_000_000_000_000;

const VALID_MODES = new Set<WorkspaceMode>(['room', 'desk']);
const VALID_UNITS = new Set<DisplayUnit>(['metric', 'imperial']);
const VALID_CURRENCIES = new Set<Currency>(['VND', 'USD']);
const VALID_CORNERS = new Set<CornerId>(['tl', 'tr', 'bl', 'br']);
const VALID_WALLS = new Set<WallSide>([
  'top',
  'right',
  'bottom',
  'left',
  'inner-h',
  'inner-v',
]);
const VALID_OPENING_KINDS = new Set<OpeningKind>(['door', 'window', 'outlet']);
const VALID_DOOR_SWINGS = new Set<DoorSwing>([
  'in-left',
  'in-right',
  'out-left',
  'out-right',
]);
const VALID_FLOOR_FINISHES = new Set<FloorFinishId>([
  'warm-oak',
  'herringbone-birch',
  'tatami-mat',
  'cream-tile',
  'walnut-plank',
]);
const VALID_WALL_FINISHES = new Set<WallFinishId>([
  'washi-cream',
  'sunlit-peach',
  'sage-mist',
  'sky-plaster',
  'soft-slate',
]);
const VALID_LIGHTING_MOODS = new Set<LightingMood>([
  'morning',
  'afternoon',
  'night',
]);
const VALID_PLACEMENT_ZONES = new Set<ItemPlacementZone>([
  'floor',
  'surface',
  'floor-or-surface',
  'wall',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isFinitePositive(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0;
}

function isFiniteNonNegative(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function normalizeDegrees(value: number): number {
  const normalized = ((value % 360) + 360) % 360;
  return normalized === 360 || Object.is(normalized, -0) ? 0 : normalized;
}

/**
 * Validates and normalizes an external product URL.
 * Accepts ONLY valid http:// or https:// URLs; rejects javascript:, data:, file:, relative paths, etc.
 */
export function sanitizeProductUrl(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return undefined;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return undefined;
    }
    if (!parsed.hostname) {
      return undefined;
    }
    return parsed.href;
  } catch {
    return undefined;
  }
}

function validateBoundary(input: unknown): BoundaryShape | null {
  if (!isRecord(input)) return null;

  if (input.type === 'rect') {
    if (
      !isFinitePositive(input.width) ||
      !isFinitePositive(input.height) ||
      input.width > MAX_BOUNDARY_CM ||
      input.height > MAX_BOUNDARY_CM
    ) {
      return null;
    }
    return {
      type: 'rect',
      width: input.width,
      height: input.height,
    };
  }

  if (input.type === 'l-shape') {
    if (
      !isFinitePositive(input.width) ||
      !isFinitePositive(input.height) ||
      !isFinitePositive(input.cutWidth) ||
      !isFinitePositive(input.cutHeight) ||
      input.width > MAX_BOUNDARY_CM ||
      input.height > MAX_BOUNDARY_CM
    ) {
      return null;
    }
    if (input.cutWidth >= input.width || input.cutHeight >= input.height) {
      return null;
    }
    if (
      typeof input.cutCorner !== 'string' ||
      !VALID_CORNERS.has(input.cutCorner as CornerId)
    ) {
      return null;
    }
    return {
      type: 'l-shape',
      width: input.width,
      height: input.height,
      cutWidth: input.cutWidth,
      cutHeight: input.cutHeight,
      cutCorner: input.cutCorner as CornerId,
    };
  }

  return null;
}

function validateOpening(input: unknown): WallOpening | null {
  if (!isRecord(input)) return null;
  if (!isNonEmptyString(input.id)) return null;
  if (
    typeof input.kind !== 'string' ||
    !VALID_OPENING_KINDS.has(input.kind as OpeningKind)
  ) {
    return null;
  }
  if (
    typeof input.wall !== 'string' ||
    !VALID_WALLS.has(input.wall as WallSide)
  ) {
    return null;
  }
  if (
    !isFiniteNonNegative(input.offset) ||
    !isFinitePositive(input.width) ||
    input.offset > MAX_BOUNDARY_CM ||
    input.width > MAX_BOUNDARY_CM
  ) {
    return null;
  }

  const opening: WallOpening = {
    id: input.id,
    kind: input.kind as OpeningKind,
    wall: input.wall as WallSide,
    offset: input.offset,
    width: input.width,
  };

  if (input.swing !== undefined) {
    if (
      typeof input.swing !== 'string' ||
      !VALID_DOOR_SWINGS.has(input.swing as DoorSwing)
    ) {
      return null;
    }
    opening.swing = input.swing as DoorSwing;
  }

  return opening;
}

function validateClearance(input: unknown): ItemClearance | null {
  if (!isRecord(input)) return null;
  const clearance: ItemClearance = {};
  const keys = ['front', 'back', 'left', 'right'] as const;

  for (const key of keys) {
    const val = input[key];
    if (val !== undefined) {
      if (!isFiniteNonNegative(val) || val > MAX_CLEARANCE_CM) return null;
      clearance[key] = val;
    }
  }

  return clearance;
}

function validateRoomStyle(input: unknown): RoomStyle | null {
  if (!isRecord(input)) return null;

  let floorFinish: FloorFinishId = 'warm-oak';
  if (input.floorFinish !== undefined) {
    if (
      typeof input.floorFinish !== 'string' ||
      !VALID_FLOOR_FINISHES.has(input.floorFinish as FloorFinishId)
    ) {
      return null;
    }
    floorFinish = input.floorFinish as FloorFinishId;
  }

  let wallFinish: WallFinishId = 'washi-cream';
  if (input.wallFinish !== undefined) {
    if (
      typeof input.wallFinish !== 'string' ||
      !VALID_WALL_FINISHES.has(input.wallFinish as WallFinishId)
    ) {
      return null;
    }
    wallFinish = input.wallFinish as WallFinishId;
  }

  let lightingMood: LightingMood = 'afternoon';
  if (input.lightingMood !== undefined) {
    if (
      typeof input.lightingMood !== 'string' ||
      !VALID_LIGHTING_MOODS.has(input.lightingMood as LightingMood)
    ) {
      return null;
    }
    lightingMood = input.lightingMood as LightingMood;
  }

  return {
    floorFinish,
    wallFinish,
    lightingMood,
  };
}

function validatePlacedItem(input: unknown): PlacedItem | null {
  if (!isRecord(input)) return null;
  if (
    !isNonEmptyString(input.id) ||
    !isNonEmptyString(input.presetId) ||
    typeof input.category !== 'string' ||
    typeof input.label !== 'string' ||
    !isNonEmptyString(input.color)
  ) {
    return null;
  }

  if (
    !isFiniteNumber(input.x) ||
    !isFiniteNumber(input.y) ||
    Math.abs(input.x) > MAX_COORD_CM ||
    Math.abs(input.y) > MAX_COORD_CM ||
    !isFinitePositive(input.width) ||
    !isFinitePositive(input.depth) ||
    input.width > MAX_ITEM_DIM_CM ||
    input.depth > MAX_ITEM_DIM_CM ||
    !isFiniteNumber(input.rotation)
  ) {
    return null;
  }

  const item: PlacedItem = {
    id: input.id,
    presetId: input.presetId,
    category: input.category,
    label: input.label,
    x: input.x,
    y: input.y,
    width: input.width,
    depth: input.depth,
    rotation: normalizeDegrees(input.rotation),
    color: input.color,
  };

  if (input.height !== undefined) {
    if (
      !isFiniteNumber(input.height) ||
      input.height < MIN_ITEM_HEIGHT_CM ||
      input.height > MAX_ITEM_HEIGHT_CM
    ) {
      return null;
    }
    item.height = input.height;
  }

  if (input.styleVariant !== undefined) {
    if (typeof input.styleVariant !== 'string') return null;
    const trimmed = input.styleVariant.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_STYLE_VARIANT_LENGTH) {
      return null;
    }
    item.styleVariant = trimmed;
  }

  if (input.customModelId !== undefined) {
    if (typeof input.customModelId !== 'string') return null;
    const trimmed = input.customModelId.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_CUSTOM_MODEL_ID_LENGTH) {
      return null;
    }
    item.customModelId = trimmed;
  }

  if (input.customModelName !== undefined) {
    if (typeof input.customModelName !== 'string') return null;
    const trimmed = input.customModelName.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_CUSTOM_MODEL_NAME_LENGTH) {
      return null;
    }
    item.customModelName = trimmed;
  }

  if (input.clearance !== undefined) {
    const clearance = validateClearance(input.clearance);
    if (!clearance) return null;
    item.clearance = clearance;
  }

  if (input.price !== undefined) {
    if (!isFiniteNonNegative(input.price) || input.price > MAX_PRICE) return null;
    item.price = input.price;
  }

  if (input.link !== undefined) {
    if (typeof input.link === 'string') {
      const sanitized = sanitizeProductUrl(input.link);
      if (sanitized !== undefined) {
        item.link = sanitized;
      }
    }
    // Non-string or unsafe links are stripped rather than crashing/allowing XSS
  }

  if (input.note !== undefined) {
    if (typeof input.note !== 'string') return null;
    item.note = input.note;
  }

  if (input.locked !== undefined) {
    if (typeof input.locked !== 'boolean') return null;
    item.locked = input.locked;
  }

  if (input.nonBlocking !== undefined) {
    if (typeof input.nonBlocking !== 'boolean') return null;
    item.nonBlocking = input.nonBlocking;
  }

  if (input.elevationCm !== undefined) {
    if (
      !isFiniteNumber(input.elevationCm) ||
      input.elevationCm < 0 ||
      input.elevationCm > MAX_ITEM_ELEVATION_CM
    ) {
      return null;
    }
    item.elevationCm = input.elevationCm;
  }

  if (input.supportItemId !== undefined) {
    if (typeof input.supportItemId !== 'string') return null;
    const trimmed = input.supportItemId.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_SUPPORT_ITEM_ID_LENGTH) {
      return null;
    }
    item.supportItemId = trimmed;
  }

  if (input.placementZone !== undefined) {
    if (
      typeof input.placementZone !== 'string' ||
      !VALID_PLACEMENT_ZONES.has(input.placementZone as ItemPlacementZone)
    ) {
      return null;
    }
    item.placementZone = input.placementZone as ItemPlacementZone;
  }

  if (input.wallSide !== undefined) {
    if (
      typeof input.wallSide !== 'string' ||
      !VALID_WALLS.has(input.wallSide as WallSide)
    ) {
      return null;
    }
    item.wallSide = input.wallSide as WallSide;
  }

  return item;
}

function validateVariant(input: unknown): LayoutVariant | null {
  if (!isRecord(input)) return null;
  if (!isNonEmptyString(input.id) || typeof input.label !== 'string') {
    return null;
  }

  const boundary = validateBoundary(input.boundary);
  if (!boundary) return null;

  if (
    !Array.isArray(input.openings) ||
    input.openings.length > MAX_OPENINGS_PER_VARIANT
  ) {
    return null;
  }
  const openings: WallOpening[] = [];
  for (const rawOpening of input.openings) {
    const opening = validateOpening(rawOpening);
    if (!opening) return null;
    openings.push(opening);
  }

  if (
    !Array.isArray(input.items) ||
    input.items.length > MAX_ITEMS_PER_VARIANT
  ) {
    return null;
  }
  const items: PlacedItem[] = [];
  for (const rawItem of input.items) {
    const item = validatePlacedItem(rawItem);
    if (!item) return null;
    items.push(item);
  }

  const variant: LayoutVariant = {
    id: input.id,
    label: input.label,
    boundary,
    openings,
    items,
  };

  if (input.roomStyle !== undefined) {
    const roomStyle = validateRoomStyle(input.roomStyle);
    if (!roomStyle) return null;
    variant.roomStyle = roomStyle;
  }

  return variant;
}

/**
 * Strictly validates an unknown parsed JSON payload into a safe `LayoutProject`.
 * Returns `null` on any schema violation; sanitizes every item `link`.
 */
export function validateLayoutProject(input: unknown): LayoutProject | null {
  if (!isRecord(input)) return null;
  if (input.version !== 1) return null;
  if (!isNonEmptyString(input.id) || typeof input.name !== 'string') {
    return null;
  }
  if (
    typeof input.mode !== 'string' ||
    !VALID_MODES.has(input.mode as WorkspaceMode)
  ) {
    return null;
  }
  if (
    typeof input.unit !== 'string' ||
    !VALID_UNITS.has(input.unit as DisplayUnit)
  ) {
    return null;
  }

  let currency: Currency | undefined;
  if (input.currency !== undefined) {
    if (
      typeof input.currency !== 'string' ||
      !VALID_CURRENCIES.has(input.currency as Currency)
    ) {
      return null;
    }
    currency = input.currency as Currency;
  }

  if (!isFiniteNumber(input.updatedAt)) return null;

  if (
    !Array.isArray(input.variants) ||
    input.variants.length === 0 ||
    input.variants.length > MAX_VARIANTS_ALLOWED
  ) {
    return null;
  }

  const variants: LayoutVariant[] = [];
  const variantIds = new Set<string>();
  for (const rawVariant of input.variants) {
    const variant = validateVariant(rawVariant);
    if (!variant) return null;
    if (variantIds.has(variant.id)) return null;
    variantIds.add(variant.id);
    variants.push(variant);
  }

  if (
    !isNonEmptyString(input.activeVariantId) ||
    !variantIds.has(input.activeVariantId)
  ) {
    return null;
  }

  const project: LayoutProject = {
    version: 1,
    id: input.id,
    name: input.name,
    mode: input.mode as WorkspaceMode,
    unit: input.unit as DisplayUnit,
    activeVariantId: input.activeVariantId,
    variants,
    updatedAt: input.updatedAt,
  };

  if (currency !== undefined) {
    project.currency = currency;
  }

  return project;
}

/**
 * Encodes a LayoutProject into a URL hash fragment (`#s=...`).
 */
export function encodeProjectToHash(project: LayoutProject): string {
  const compressed = compressToEncodedURIComponent(JSON.stringify(project));
  return `#s=${compressed}`;
}

/**
 * Decodes and strictly validates a LayoutProject from a URL hash fragment (`#s=...` or `s=...`).
 * Never throws; returns `null` for any malformed, oversized, or invalid input.
 */
export function decodeProjectFromHash(hash: string): LayoutProject | null {
  try {
    if (typeof hash !== 'string') return null;
    const trimmed = hash.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_HASH_LENGTH) {
      return null;
    }

    const withoutPound = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
    if (!withoutPound.startsWith('s=')) {
      return null;
    }

    const encoded = withoutPound.slice(2);
    if (encoded.length === 0) {
      return null;
    }

    const decompressed = decompressFromEncodedURIComponent(encoded);
    if (
      typeof decompressed !== 'string' ||
      decompressed.length === 0 ||
      decompressed.length > MAX_DECOMPRESSED_LENGTH
    ) {
      return null;
    }

    const parsed: unknown = JSON.parse(decompressed);
    return validateLayoutProject(parsed);
  } catch {
    return null;
  }
}
