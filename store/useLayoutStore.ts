import { create } from 'zustand';
import type {
  BoundaryShape,
  CatalogPreset,
  Currency,
  DisplayUnit,
  FloorFinishId,
  ItemClearance,
  ItemPlacementZone,
  LayoutProject,
  LayoutVariant,
  LightingMood,
  Locale,
  PlacedItem,
  RoomStyle,
  WallFinishId,
  WallOpening,
  WallSide,
} from '../lib/geometry/types';
import {
  getItemAabb,
  getItemCenter,
  getItemCorners,
  rotatePointAround,
} from '../lib/geometry/bounds';
import {
  clampOpeningOffset,
  getWallSegments,
  isPolygonInsideBoundary,
} from '../lib/geometry/polygon';
import {
  BASE_GRID_CM,
  GRID_CELL_CM,
  findNearestValidTilePlacement,
  getItemEffectiveTileSize,
  itemToTileTopLeft,
  normalizeQuarterRotation,
  quantizeBoundaryToGrid,
  quantizeCmToStep,
  tileTopLeftToItemXY,
} from '../lib/geometry/tileGrid';
import {
  MIN_TABLETOP_DIM_CM,
  doItemsVolumetricallyCollide,
  evaluateVolumetricPlacement,
  findBestPlacementForNewItem,
  getItemPlacementZone,
  getItemSurfaceProfile,
  type VolumetricPlacementEvaluation,
} from '../lib/geometry/surfaces';
import {
  WALL_DEFAULT_ELEVATION_BY_PRESET_ID,
  evaluateWallPlacement,
  findBestWallPlacement,
  isWallMountedItem,
  itemXYToWallOffset,
  type WallPlacementEvaluation,
} from '../lib/geometry/wallItems';
import { DEFAULT_ROOM_STYLE } from '../lib/catalog';
import {
  MAX_BOUNDARY_CM,
  MAX_ITEM_DIM_CM,
  MAX_ITEM_ELEVATION_CM,
  MAX_ITEM_HEIGHT_CM,
  MIN_ITEM_HEIGHT_CM,
  sanitizeProductUrl,
  validateLayoutProject,
} from '../lib/share';

export { DEFAULT_ROOM_STYLE };
export const STORAGE_KEY = 'room-exe-project-v1';
export const MAX_HISTORY = 50;
export const MAX_VARIANTS = 5;

const SAVE_DEBOUNCE_MS = 300;
const MIN_ITEM_DIM_CM = 20;
const MIN_WALL_DIM_CM = 4;
const ROTATE_SLIDE_MAX_RADIUS = Math.round(100 / BASE_GRID_CM);
const RESIZE_SLIDE_MAX_RADIUS = Math.round(100 / BASE_GRID_CM);
const DUPLICATE_OFFSET_CELLS = Math.round(GRID_CELL_CM / BASE_GRID_CM);
const MAX_COORD_CM = 10_000;
const MAX_CLEARANCE_CM = 500;
const MAX_PRICE = 1_000_000_000_000;
const MAX_STYLE_VARIANT_LENGTH = 64;
const MAX_CUSTOM_MODEL_ID_LENGTH = 80;
const MAX_CUSTOM_MODEL_NAME_LENGTH = 120;
const MAX_SUPPORT_ITEM_ID_LENGTH = 80;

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
const VALID_WALLS = new Set<WallSide>([
  'top',
  'right',
  'bottom',
  'left',
  'inner-h',
  'inner-v',
]);

export interface LoadProjectOptions {
  resetHistory?: boolean;
  markHydrated?: boolean;
}

export type NewOpeningInput = Omit<WallOpening, 'id'> & { id?: string };
export type OpeningPatch = Partial<Omit<WallOpening, 'id'>>;
export type NewItemInput = Omit<PlacedItem, 'id'> & { id?: string };
export type ItemPatch = Partial<Omit<PlacedItem, 'id'>>;

export interface LayoutStoreState {
  project: LayoutProject;
  past: LayoutProject[];
  future: LayoutProject[];
  pendingSnapshot: LayoutProject | null;
  hydrated: boolean;
}

export interface LayoutStoreActions {
  loadProject: (project: LayoutProject, options?: LoadProjectOptions) => void;
  setProjectName: (name: string) => void;
  setUnit: (unit: DisplayUnit) => void;
  setCurrency: (currency: Currency) => void;
  updateBoundary: (boundary: BoundaryShape) => void;
  updateRoomStyle: (patch: Partial<RoomStyle>) => void;
  addOpening: (opening: NewOpeningInput) => string;
  updateOpening: (id: string, patch: OpeningPatch) => void;
  removeOpening: (id: string) => void;
  addItem: (item: NewItemInput) => string;
  updateItem: (id: string, patch: ItemPatch) => boolean;
  swapItemStyle: (id: string, styleVariant: string) => void;
  swapItemPreset: (id: string, nextPreset: CatalogPreset, locale: Locale) => boolean;
  removeItem: (id: string) => void;
  duplicateItem: (id: string) => string | null;
  rotateItem: (id: string, deltaDeg: number) => boolean;
  nudgeItem: (id: string, dx: number, dy: number) => boolean;
  setItemSurfaceMode: (id: string, mode: 'surface' | 'floor') => boolean;
  toggleLockItem: (id: string) => void;
  beginInteraction: () => void;
  previewUpdateItem: (id: string, patch: ItemPatch) => void;
  previewUpdateOpening: (id: string, patch: OpeningPatch) => void;
  commitInteraction: () => void;
  cancelInteraction: () => void;
  addVariant: (label?: string) => string | null;
  duplicateActiveVariant: (label?: string) => string | null;
  renameVariant: (id: string, label: string) => void;
  switchVariant: (id: string) => void;
  deleteVariant: (id: string) => void;
  undo: () => void;
  redo: () => void;
}

export type LayoutStore = LayoutStoreState & LayoutStoreActions;

let idSequence = 0;

function createId(prefix: string): string {
  idSequence += 1;
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return `${prefix}-${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${idSequence.toString(36)}`;
}

export function normalizeRotation(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const normalized = ((deg % 360) + 360) % 360;
  return normalized === 360 || Object.is(normalized, -0) ? 0 : normalized;
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function cloneClearance(clearance?: ItemClearance): ItemClearance | undefined {
  if (!clearance) return undefined;
  const copy: ItemClearance = {};
  if (clearance.front !== undefined && Number.isFinite(clearance.front) && clearance.front >= 0) {
    copy.front = Math.min(MAX_CLEARANCE_CM, clearance.front);
  }
  if (clearance.back !== undefined && Number.isFinite(clearance.back) && clearance.back >= 0) {
    copy.back = Math.min(MAX_CLEARANCE_CM, clearance.back);
  }
  if (clearance.left !== undefined && Number.isFinite(clearance.left) && clearance.left >= 0) {
    copy.left = Math.min(MAX_CLEARANCE_CM, clearance.left);
  }
  if (clearance.right !== undefined && Number.isFinite(clearance.right) && clearance.right >= 0) {
    copy.right = Math.min(MAX_CLEARANCE_CM, clearance.right);
  }
  return copy;
}

function cloneBoundary(boundary: BoundaryShape): BoundaryShape {
  if (boundary.type === 'rect') {
    return {
      type: 'rect',
      width: boundary.width,
      height: boundary.height,
    };
  }
  return {
    type: 'l-shape',
    width: boundary.width,
    height: boundary.height,
    cutWidth: boundary.cutWidth,
    cutHeight: boundary.cutHeight,
    cutCorner: boundary.cutCorner,
  };
}

function cloneOpening(opening: WallOpening): WallOpening {
  const copy: WallOpening = {
    id: opening.id,
    kind: opening.kind,
    wall: opening.wall,
    offset: clampFinite(opening.offset, 0, MAX_BOUNDARY_CM, 0),
    width: clampFinite(opening.width, 1, MAX_BOUNDARY_CM, 85),
  };
  if (opening.swing !== undefined) {
    copy.swing = opening.swing;
  }
  return copy;
}

function sanitizeShortString(value: string | undefined, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) return undefined;
  return trimmed.slice(0, maxLen);
}

function cloneRoomStyle(style: RoomStyle): RoomStyle {
  return {
    floorFinish: VALID_FLOOR_FINISHES.has(style.floorFinish)
      ? style.floorFinish
      : DEFAULT_ROOM_STYLE.floorFinish,
    wallFinish: VALID_WALL_FINISHES.has(style.wallFinish)
      ? style.wallFinish
      : DEFAULT_ROOM_STYLE.wallFinish,
    lightingMood: VALID_LIGHTING_MOODS.has(style.lightingMood)
      ? style.lightingMood
      : DEFAULT_ROOM_STYLE.lightingMood,
  };
}

function cloneItem(item: PlacedItem): PlacedItem {
  const copy: PlacedItem = {
    id: item.id,
    presetId: item.presetId,
    category: item.category,
    label: item.label,
    x: clampFinite(item.x, -MAX_COORD_CM, MAX_COORD_CM, 0),
    y: clampFinite(item.y, -MAX_COORD_CM, MAX_COORD_CM, 0),
    width: clampFinite(item.width, 1, MAX_ITEM_DIM_CM, 60),
    depth: clampFinite(item.depth, 1, MAX_ITEM_DIM_CM, 60),
    rotation: normalizeRotation(item.rotation),
    color: item.color,
  };
  if (item.height !== undefined && Number.isFinite(item.height)) {
    copy.height = clampFinite(item.height, MIN_ITEM_HEIGHT_CM, MAX_ITEM_HEIGHT_CM, 75);
  }
  const styleVariant = sanitizeShortString(item.styleVariant, MAX_STYLE_VARIANT_LENGTH);
  if (styleVariant !== undefined) {
    copy.styleVariant = styleVariant;
  }
  const customModelId = sanitizeShortString(item.customModelId, MAX_CUSTOM_MODEL_ID_LENGTH);
  if (customModelId !== undefined) {
    copy.customModelId = customModelId;
  }
  const customModelName = sanitizeShortString(
    item.customModelName,
    MAX_CUSTOM_MODEL_NAME_LENGTH,
  );
  if (customModelName !== undefined) {
    copy.customModelName = customModelName;
  }
  if (item.clearance !== undefined) {
    copy.clearance = cloneClearance(item.clearance);
  }
  if (item.price !== undefined && Number.isFinite(item.price) && item.price >= 0) {
    copy.price = Math.min(MAX_PRICE, item.price);
  }
  if (item.link !== undefined) {
    const sanitized = sanitizeProductUrl(item.link);
    if (sanitized !== undefined) {
      copy.link = sanitized;
    }
  }
  if (item.note !== undefined) {
    copy.note = item.note;
  }
  if (item.locked !== undefined) {
    copy.locked = item.locked;
  }
  if (item.nonBlocking !== undefined) {
    copy.nonBlocking = item.nonBlocking;
  }
  if (item.elevationCm !== undefined && Number.isFinite(item.elevationCm) && item.elevationCm > 0) {
    copy.elevationCm = clampFinite(item.elevationCm, 0, MAX_ITEM_ELEVATION_CM, 0);
  }
  const supportItemId = sanitizeShortString(item.supportItemId, MAX_SUPPORT_ITEM_ID_LENGTH);
  if (supportItemId !== undefined) {
    copy.supportItemId = supportItemId;
  }
  if (item.placementZone !== undefined && VALID_PLACEMENT_ZONES.has(item.placementZone)) {
    copy.placementZone = item.placementZone;
  }
  if (item.wallSide !== undefined && VALID_WALLS.has(item.wallSide)) {
    copy.wallSide = item.wallSide;
  }
  return copy;
}

function cloneVariant(variant: LayoutVariant): LayoutVariant {
  const copy: LayoutVariant = {
    id: variant.id,
    label: variant.label,
    boundary: cloneBoundary(variant.boundary),
    openings: variant.openings.map(cloneOpening),
    items: variant.items.map(cloneItem),
  };
  if (variant.roomStyle !== undefined) {
    copy.roomStyle = cloneRoomStyle(variant.roomStyle);
  }
  return copy;
}

function cloneProject(project: LayoutProject): LayoutProject {
  const variants = project.variants.map(cloneVariant);
  const firstVariant = variants[0];
  const hasActive = variants.some((v) => v.id === project.activeVariantId);
  const activeVariantId = hasActive
    ? project.activeVariantId
    : (firstVariant?.id ?? project.activeVariantId);

  const copy: LayoutProject = {
    version: 1,
    id: project.id,
    name: project.name,
    mode: project.mode,
    unit: project.unit,
    activeVariantId,
    variants,
    updatedAt: project.updatedAt,
  };

  if (project.currency !== undefined) {
    copy.currency = project.currency;
  }

  return copy;
}

export function createEmptyRoomProject(): LayoutProject {
  return {
    version: 1,
    id: 'default-room',
    name: 'Phòng mới',
    mode: 'room',
    unit: 'metric',
    currency: 'VND',
    activeVariantId: 'variant-a',
    variants: [
      {
        id: 'variant-a',
        label: 'Phương án A',
        boundary: { type: 'rect', width: 350, height: 425 },
        openings: [],
        items: [],
      },
    ],
    updatedAt: Date.now(),
  };
}

export function getActiveVariant(
  state: Pick<LayoutStoreState, 'project'>,
): LayoutVariant {
  const { variants, activeVariantId } = state.project;
  const active = variants.find((variant) => variant.id === activeVariantId);
  if (active) return active;
  const first = variants[0];
  if (!first) {
    throw new Error('LayoutProject must have at least one variant.');
  }
  return first;
}

function pushPast(
  past: LayoutProject[],
  snapshot: LayoutProject,
): LayoutProject[] {
  const next = [...past, snapshot];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

function isValidBoundary(boundary: BoundaryShape): boolean {
  if (boundary.type === 'rect') {
    return (
      Number.isFinite(boundary.width) &&
      boundary.width > 0 &&
      boundary.width <= MAX_BOUNDARY_CM &&
      Number.isFinite(boundary.height) &&
      boundary.height > 0 &&
      boundary.height <= MAX_BOUNDARY_CM
    );
  }
  return (
    Number.isFinite(boundary.width) &&
    boundary.width > 0 &&
    boundary.width <= MAX_BOUNDARY_CM &&
    Number.isFinite(boundary.height) &&
    boundary.height > 0 &&
    boundary.height <= MAX_BOUNDARY_CM &&
    Number.isFinite(boundary.cutWidth) &&
    boundary.cutWidth > 0 &&
    Number.isFinite(boundary.cutHeight) &&
    boundary.cutHeight > 0 &&
    boundary.cutWidth < boundary.width &&
    boundary.cutHeight < boundary.height
  );
}

function reconcileOpeningsForBoundary(
  openings: WallOpening[],
  boundary: BoundaryShape,
): WallOpening[] {
  const segments = getWallSegments(boundary);
  const segBySide = new Map(segments.map((seg) => [seg.side, seg]));
  const reconciled: WallOpening[] = [];

  for (const opening of openings) {
    const seg = segBySide.get(opening.wall);
    if (!seg || seg.length < 10) continue;
    const width = Math.min(opening.width, Math.max(10, Math.floor(seg.length)));
    const offset = clampOpeningOffset(
      { wall: opening.wall, offset: opening.offset, width },
      boundary,
    );
    reconciled.push(
      cloneOpening({
        ...opening,
        width,
        offset,
      }),
    );
  }

  return reconciled;
}

function reconcileWallItemsForBoundary(
  items: PlacedItem[],
  openings: WallOpening[],
  prevBoundary: BoundaryShape,
  nextBoundary: BoundaryShape,
): PlacedItem[] {
  if (!items.some(isWallMountedItem)) {
    return items;
  }

  const prevSegBySide = new Map(
    getWallSegments(prevBoundary).map((seg) => [seg.side, seg]),
  );
  const nextSegBySide = new Map(
    getWallSegments(nextBoundary).map((seg) => [seg.side, seg]),
  );
  const nonWallItems = items.filter((item) => !isWallMountedItem(item));
  const placedWallItems: PlacedItem[] = [];

  return items.map((item) => {
    if (!isWallMountedItem(item)) {
      return item;
    }

    const currentWall: WallSide = item.wallSide ?? 'top';
    const elevationCm =
      item.elevationCm ??
      WALL_DEFAULT_ELEVATION_BY_PRESET_ID[item.presetId] ??
      135;
    const contextItems = [...nonWallItems, ...placedWallItems];

    const nextSeg = nextSegBySide.get(currentWall);
    if (nextSeg) {
      const prevSeg = prevSegBySide.get(currentWall);
      const offsetCm = itemXYToWallOffset(item, prevSeg ?? nextSeg);
      const sameWallEval = evaluateWallPlacement({
        item,
        wallSide: currentWall,
        offsetCm,
        elevationCm,
        boundary: nextBoundary,
        otherItems: contextItems,
        openings,
      });
      if (sameWallEval.valid) {
        const updated: PlacedItem = {
          ...cloneItem(item),
          x: sameWallEval.itemX,
          y: sameWallEval.itemY,
          rotation: sameWallEval.rotation,
          elevationCm: sameWallEval.elevationCm,
          wallSide: sameWallEval.wallSide,
        };
        placedWallItems.push(updated);
        return updated;
      }
    }

    const fallback = findBestWallPlacement({
      item: { ...item, elevationCm },
      boundary: nextBoundary,
      otherItems: contextItems,
      openings,
      preferredWall: currentWall,
    });
    if (fallback) {
      const updated: PlacedItem = {
        ...cloneItem(item),
        x: fallback.itemX,
        y: fallback.itemY,
        rotation: fallback.rotation,
        elevationCm: fallback.elevationCm,
        wallSide: fallback.wallSide,
      };
      placedWallItems.push(updated);
      return updated;
    }

    const kept = cloneItem(item);
    placedWallItems.push(kept);
    return kept;
  });
}

function applyItemPatch(item: PlacedItem, patch: ItemPatch): PlacedItem {
  const next: PlacedItem = cloneItem(item);

  if (patch.presetId !== undefined) next.presetId = patch.presetId;
  if (patch.category !== undefined) next.category = patch.category;
  if (patch.label !== undefined) next.label = patch.label;
  if (patch.x !== undefined && Number.isFinite(patch.x)) {
    next.x = clampFinite(patch.x, -MAX_COORD_CM, MAX_COORD_CM, next.x);
  }
  if (patch.y !== undefined && Number.isFinite(patch.y)) {
    next.y = clampFinite(patch.y, -MAX_COORD_CM, MAX_COORD_CM, next.y);
  }
  if (patch.width !== undefined && Number.isFinite(patch.width) && patch.width > 0) {
    next.width = Math.min(MAX_ITEM_DIM_CM, patch.width);
  }
  if (patch.depth !== undefined && Number.isFinite(patch.depth) && patch.depth > 0) {
    next.depth = Math.min(MAX_ITEM_DIM_CM, patch.depth);
  }
  if (patch.rotation !== undefined && Number.isFinite(patch.rotation)) {
    next.rotation = normalizeRotation(patch.rotation);
  }
  if (patch.color !== undefined) next.color = patch.color;

  if ('height' in patch) {
    if (patch.height === undefined) {
      delete next.height;
    } else if (Number.isFinite(patch.height)) {
      next.height = clampFinite(
        patch.height,
        MIN_ITEM_HEIGHT_CM,
        MAX_ITEM_HEIGHT_CM,
        next.height ?? 75,
      );
    }
  }

  if ('styleVariant' in patch) {
    const sanitized = sanitizeShortString(patch.styleVariant, MAX_STYLE_VARIANT_LENGTH);
    if (sanitized === undefined) {
      delete next.styleVariant;
    } else {
      next.styleVariant = sanitized;
    }
  }

  if ('customModelId' in patch) {
    const sanitized = sanitizeShortString(patch.customModelId, MAX_CUSTOM_MODEL_ID_LENGTH);
    if (sanitized === undefined) {
      delete next.customModelId;
    } else {
      next.customModelId = sanitized;
    }
  }

  if ('customModelName' in patch) {
    const sanitized = sanitizeShortString(
      patch.customModelName,
      MAX_CUSTOM_MODEL_NAME_LENGTH,
    );
    if (sanitized === undefined) {
      delete next.customModelName;
    } else {
      next.customModelName = sanitized;
    }
  }

  if ('clearance' in patch) {
    if (patch.clearance === undefined) {
      delete next.clearance;
    } else {
      next.clearance = cloneClearance(patch.clearance);
    }
  }

  if ('price' in patch) {
    if (patch.price === undefined) {
      delete next.price;
    } else if (Number.isFinite(patch.price) && patch.price >= 0) {
      next.price = Math.min(MAX_PRICE, patch.price);
    }
  }

  if ('link' in patch) {
    const sanitized = sanitizeProductUrl(patch.link);
    if (sanitized === undefined) {
      delete next.link;
    } else {
      next.link = sanitized;
    }
  }

  if ('note' in patch) {
    if (patch.note === undefined) {
      delete next.note;
    } else {
      next.note = patch.note;
    }
  }

  if ('locked' in patch) {
    if (patch.locked === undefined) {
      delete next.locked;
    } else {
      next.locked = patch.locked;
    }
  }

  if ('nonBlocking' in patch) {
    if (patch.nonBlocking === undefined) {
      delete next.nonBlocking;
    } else {
      next.nonBlocking = patch.nonBlocking;
    }
  }

  if ('elevationCm' in patch) {
    if (patch.elevationCm === undefined) {
      delete next.elevationCm;
    } else if (Number.isFinite(patch.elevationCm)) {
      if (patch.elevationCm <= 0) {
        delete next.elevationCm;
      } else {
        next.elevationCm = clampFinite(
          patch.elevationCm,
          0,
          MAX_ITEM_ELEVATION_CM,
          next.elevationCm ?? 0,
        );
      }
    }
  }

  if ('supportItemId' in patch) {
    const sanitized = sanitizeShortString(patch.supportItemId, MAX_SUPPORT_ITEM_ID_LENGTH);
    if (sanitized === undefined) {
      delete next.supportItemId;
    } else {
      next.supportItemId = sanitized;
    }
  }

  if ('placementZone' in patch) {
    if (patch.placementZone === undefined) {
      delete next.placementZone;
    } else if (VALID_PLACEMENT_ZONES.has(patch.placementZone)) {
      next.placementZone = patch.placementZone;
    }
  }

  if ('wallSide' in patch) {
    if (patch.wallSide === undefined) {
      delete next.wallSide;
    } else if (VALID_WALLS.has(patch.wallSide)) {
      next.wallSide = patch.wallSide;
    }
  }

  return next;
}

function getMinItemDimCm(
  item: Pick<PlacedItem, 'placementZone' | 'wallSide' | 'presetId' | 'category'>,
): number {
  if (isWallMountedItem(item)) {
    return MIN_WALL_DIM_CM;
  }
  return getItemPlacementZone(item) === 'surface' || item.presetId === 'custom'
    ? MIN_TABLETOP_DIM_CM
    : MIN_ITEM_DIM_CM;
}

function getSupportedDescendantIds(items: PlacedItem[], parentId: string): Set<string> {
  const descendants = new Set<string>();
  const queue: string[] = [parentId];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    for (const item of items) {
      if (item.supportItemId === currentId && !descendants.has(item.id) && item.id !== parentId) {
        descendants.add(item.id);
        queue.push(item.id);
      }
    }
  }

  return descendants;
}

function computeRotatedChildren(args: {
  parentBefore: PlacedItem;
  parentAfter: PlacedItem;
  deltaDeg: number;
  descendantIds: Set<string>;
  allItems: PlacedItem[];
  boundary: BoundaryShape;
}): Map<string, PlacedItem> | null {
  const { parentBefore, parentAfter, deltaDeg, descendantIds, allItems, boundary } = args;
  const result = new Map<string, PlacedItem>();
  if (descendantIds.size === 0) {
    return result;
  }

  const prevCenter = getItemCenter(parentBefore);
  const nextCenter = getItemCenter(parentAfter);
  const parentNextAabb = getItemAabb(parentAfter);
  const shiftX = nextCenter.x - prevCenter.x;
  const shiftY = nextCenter.y - prevCenter.y;

  for (const item of allItems) {
    if (!descendantIds.has(item.id)) continue;

    const childPrevCenter = getItemCenter(item);
    const rotatedCenter = rotatePointAround(childPrevCenter, prevCenter, deltaDeg);
    const childNextCenterX = rotatedCenter.x + shiftX;
    const childNextCenterY = rotatedCenter.y + shiftY;
    const childNextRot = normalizeQuarterRotation(item.rotation + deltaDeg);
    const { effWidthCm, effDepthCm } = getItemEffectiveTileSize(
      { width: item.width, depth: item.depth, rotation: childNextRot },
      BASE_GRID_CM,
    );

    let childCol = Math.round((childNextCenterX - effWidthCm / 2) / BASE_GRID_CM);
    let childRow = Math.round((childNextCenterY - effDepthCm / 2) / BASE_GRID_CM);

    // Keep direct children neatly inside the rotated parent's footprint when
    // odd-5cm dimensions round by half a cell.
    if (item.supportItemId === parentBefore.id) {
      const minCol = Math.ceil((parentNextAabb.minX - 0.5) / BASE_GRID_CM);
      const maxCol = Math.floor((parentNextAabb.maxX + 0.5 - effWidthCm) / BASE_GRID_CM);
      const minRow = Math.ceil((parentNextAabb.minY - 0.5) / BASE_GRID_CM);
      const maxRow = Math.floor((parentNextAabb.maxY + 0.5 - effDepthCm) / BASE_GRID_CM);
      if (minCol <= maxCol) {
        childCol = clampFinite(childCol, minCol, maxCol, childCol);
      }
      if (minRow <= maxRow) {
        childRow = clampFinite(childRow, minRow, maxRow, childRow);
      }
    }

    const pos = tileTopLeftToItemXY(
      childCol,
      childRow,
      item.width,
      item.depth,
      childNextRot,
      BASE_GRID_CM,
    );

    const movedChild: PlacedItem = {
      ...cloneItem(item),
      x: clampFinite(pos.x, -MAX_COORD_CM, MAX_COORD_CM, item.x),
      y: clampFinite(pos.y, -MAX_COORD_CM, MAX_COORD_CM, item.y),
      rotation: childNextRot,
    };

    if (!isPolygonInsideBoundary(getItemCorners(movedChild), boundary, 0.5)) {
      return null;
    }

    for (const other of allItems) {
      if (other.id === parentBefore.id) continue;
      if (descendantIds.has(other.id)) continue;
      if (other.nonBlocking) continue;
      if (doItemsVolumetricallyCollide(movedChild, other)) {
        return null;
      }
    }

    result.set(item.id, movedChild);
  }

  return result;
}

function findNearestVolumetricPlacement(args: {
  parentBefore: PlacedItem;
  candidateItem: PlacedItem;
  preferredCol: number;
  preferredRow: number;
  boundary: BoundaryShape;
  allItems: PlacedItem[];
  openings: WallOpening[];
  placementMode: 'auto' | 'surface' | 'floor';
  requireSurface?: boolean;
  descendantIds: Set<string>;
  deltaDeg: number;
  maxRadius: number;
}): {
  evaluation: VolumetricPlacementEvaluation;
  rotatedChildren: Map<string, PlacedItem>;
} | null {
  const {
    parentBefore,
    candidateItem,
    preferredCol,
    preferredRow,
    boundary,
    allItems,
    openings,
    placementMode,
    requireSurface = false,
    descendantIds,
    deltaDeg,
    maxRadius,
  } = args;

  const { effWidthCm, effDepthCm } = getItemEffectiveTileSize(candidateItem, BASE_GRID_CM);
  const maxStartCol = Math.floor((boundary.width + 1e-6 - effWidthCm) / BASE_GRID_CM);
  const maxStartRow = Math.floor((boundary.height + 1e-6 - effDepthCm) / BASE_GRID_CM);
  if (maxStartCol < 0 || maxStartRow < 0) {
    return null;
  }

  const tryAt = (col: number, row: number) => {
    if (col < 0 || row < 0 || col > maxStartCol || row > maxStartRow) {
      return null;
    }
    const evaluation = evaluateVolumetricPlacement({
      item: candidateItem,
      minXCm: col * BASE_GRID_CM,
      minYCm: row * BASE_GRID_CM,
      boundary,
      otherItems: allItems,
      openings,
      placementMode,
      excludeIds: descendantIds.size > 0 ? descendantIds : undefined,
      cellCm: BASE_GRID_CM,
    });
    if (!evaluation.valid) return null;
    if (requireSurface && !evaluation.onSurface) return null;

    const parentAfter: PlacedItem = {
      ...candidateItem,
      x: evaluation.itemX,
      y: evaluation.itemY,
      ...(evaluation.elevationCm > 0 ? { elevationCm: evaluation.elevationCm } : {}),
      ...(evaluation.supportItemId !== undefined
        ? { supportItemId: evaluation.supportItemId }
        : {}),
    };
    if (evaluation.elevationCm <= 0) {
      delete parentAfter.elevationCm;
    }
    if (evaluation.supportItemId === undefined) {
      delete parentAfter.supportItemId;
    }

    let rotatedChildren = new Map<string, PlacedItem>();
    if (descendantIds.size > 0 && deltaDeg !== 0) {
      const computed = computeRotatedChildren({
        parentBefore,
        parentAfter,
        deltaDeg,
        descendantIds,
        allItems,
        boundary,
      });
      if (!computed) return null;
      rotatedChildren = computed;
    }

    return { evaluation, rotatedChildren };
  };

  const immediate = tryAt(preferredCol, preferredRow);
  if (immediate) return immediate;

  const limit = Math.max(0, Math.floor(maxRadius));
  for (let d = 1; d <= limit; d++) {
    for (let dc = 0; dc < d; dc++) {
      const dr = -(d - dc);
      const hit = tryAt(preferredCol + dc, preferredRow + dr);
      if (hit) return hit;
    }
    for (let dc = d; dc > 0; dc--) {
      const dr = d - dc;
      const hit = tryAt(preferredCol + dc, preferredRow + dr);
      if (hit) return hit;
    }
    for (let dc = 0; dc > -d; dc--) {
      const dr = d + dc;
      const hit = tryAt(preferredCol + dc, preferredRow + dr);
      if (hit) return hit;
    }
    for (let dc = -d; dc < 0; dc++) {
      const dr = -(d + dc);
      const hit = tryAt(preferredCol + dc, preferredRow + dr);
      if (hit) return hit;
    }
  }

  return null;
}

function syncSupportedChildrenOnUpdate(
  items: PlacedItem[],
  parentBefore: PlacedItem,
  parentAfter: PlacedItem,
  rotatedChildren?: Map<string, PlacedItem>,
): PlacedItem[] {
  const descendantIds = getSupportedDescendantIds(items, parentBefore.id);
  const dx = parentAfter.x - parentBefore.x;
  const dy = parentAfter.y - parentBefore.y;

  const prevTop = getItemSurfaceProfile(parentBefore).topSurfaceCm;
  const nextTop = getItemSurfaceProfile(parentAfter).topSurfaceCm;
  const nextDirectElevation =
    nextTop !== undefined ? (parentAfter.elevationCm ?? 0) + nextTop : undefined;
  const prevDirectElevation =
    prevTop !== undefined ? (parentBefore.elevationCm ?? 0) + prevTop : undefined;
  const elevationDelta =
    nextDirectElevation !== undefined && prevDirectElevation !== undefined
      ? nextDirectElevation - prevDirectElevation
      : 0;
  const elevationChanged =
    nextDirectElevation !== undefined &&
    (prevDirectElevation === undefined || Math.abs(elevationDelta) > 1e-6);

  return items.map((item) => {
    if (item.id === parentAfter.id) {
      return parentAfter;
    }
    if (!descendantIds.has(item.id)) {
      return item;
    }

    const rotated = rotatedChildren?.get(item.id);
    if (rotated) {
      if (elevationChanged && item.supportItemId === parentAfter.id && nextDirectElevation !== undefined) {
        const updated = cloneItem(rotated);
        if (nextDirectElevation > 0) {
          updated.elevationCm = clampFinite(nextDirectElevation, 0, MAX_ITEM_ELEVATION_CM, 0);
        } else {
          delete updated.elevationCm;
        }
        return updated;
      }
      return rotated;
    }

    if (dx === 0 && dy === 0 && !elevationChanged) {
      return item;
    }

    const updated = cloneItem(item);
    updated.x = clampFinite(updated.x + dx, -MAX_COORD_CM, MAX_COORD_CM, updated.x);
    updated.y = clampFinite(updated.y + dy, -MAX_COORD_CM, MAX_COORD_CM, updated.y);
    if (elevationChanged) {
      const nextElev =
        item.supportItemId === parentAfter.id && nextDirectElevation !== undefined
          ? nextDirectElevation
          : (updated.elevationCm ?? 0) + elevationDelta;
      if (nextElev > 0) {
        updated.elevationCm = clampFinite(nextElev, 0, MAX_ITEM_ELEVATION_CM, 0);
      } else {
        delete updated.elevationCm;
      }
    }
    return updated;
  });
}

function applyOpeningPatch(
  opening: WallOpening,
  patch: OpeningPatch,
): WallOpening {
  const next: WallOpening = cloneOpening(opening);

  if (patch.kind !== undefined) next.kind = patch.kind;
  if (patch.wall !== undefined) next.wall = patch.wall;
  if (
    patch.offset !== undefined &&
    Number.isFinite(patch.offset) &&
    patch.offset >= 0
  ) {
    next.offset = Math.min(MAX_BOUNDARY_CM, patch.offset);
  }
  if (
    patch.width !== undefined &&
    Number.isFinite(patch.width) &&
    patch.width > 0
  ) {
    next.width = Math.min(MAX_BOUNDARY_CM, patch.width);
  }
  if ('swing' in patch) {
    if (patch.swing === undefined) {
      delete next.swing;
    } else {
      next.swing = patch.swing;
    }
  }

  return next;
}

function updateActiveVariantInProject(
  project: LayoutProject,
  updater: (variant: LayoutVariant) => LayoutVariant | null,
  bumpTimestamp = true,
): LayoutProject | null {
  let changed = false;
  const nextVariants = project.variants.map((variant) => {
    if (variant.id !== project.activeVariantId) {
      return variant;
    }
    const updated = updater(variant);
    if (updated === null) {
      return variant;
    }
    changed = true;
    return updated;
  });

  if (!changed) return null;

  return {
    ...project,
    variants: nextVariants,
    updatedAt: bumpTimestamp ? Date.now() : project.updatedAt,
  };
}

function hasProjectChanged(a: LayoutProject, b: LayoutProject): boolean {
  const normalizedA = { ...a, updatedAt: 0 };
  const normalizedB = { ...b, updatedAt: 0 };
  return JSON.stringify(normalizedA) !== JSON.stringify(normalizedB);
}

function nextVariantLabel(variants: LayoutVariant[]): string {
  const letters = ['A', 'B', 'C', 'D', 'E'] as const;
  const existing = new Set(variants.map((v) => v.label.trim().toLowerCase()));
  for (const letter of letters) {
    const candidate = `Phương án ${letter}`;
    if (!existing.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return `Phương án ${variants.length + 1}`;
}

export const useLayoutStore = create<LayoutStore>((set, get) => ({
  project: createEmptyRoomProject(),
  past: [],
  future: [],
  pendingSnapshot: null,
  hydrated: false,

  loadProject: (project, options) => {
    const cloned = cloneProject(project);
    const resetHistory = options?.resetHistory ?? true;

    set((state) => ({
      project: cloned,
      past: resetHistory ? [] : pushPast(state.past, state.project),
      future: [],
      pendingSnapshot: null,
      hydrated: options?.markHydrated ?? state.hydrated,
    }));
  },

  setProjectName: (name) => {
    set((state) => {
      if (state.project.name === name) return state;
      return {
        project: {
          ...state.project,
          name,
          updatedAt: Date.now(),
        },
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });
  },

  setUnit: (unit) => {
    set((state) => {
      if (state.project.unit === unit) return state;
      return {
        project: {
          ...state.project,
          unit,
          updatedAt: Date.now(),
        },
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });
  },

  setCurrency: (currency) => {
    set((state) => {
      if (state.project.currency === currency) return state;
      return {
        project: {
          ...state.project,
          currency,
          updatedAt: Date.now(),
        },
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });
  },

  updateBoundary: (boundary) => {
    if (!isValidBoundary(boundary)) return;
    const nextBoundary = quantizeBoundaryToGrid(boundary);
    if (!isValidBoundary(nextBoundary)) return;

    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const nextOpenings = reconcileOpeningsForBoundary(
            variant.openings,
            nextBoundary,
          );
          const nextItems = reconcileWallItemsForBoundary(
            variant.items,
            nextOpenings,
            variant.boundary,
            nextBoundary,
          );
          return {
            ...variant,
            boundary: nextBoundary,
            openings: nextOpenings,
            items: nextItems,
          };
        },
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });
  },

  updateRoomStyle: (patch) => {
    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const base = variant.roomStyle
            ? cloneRoomStyle(variant.roomStyle)
            : { ...DEFAULT_ROOM_STYLE };

          const nextStyle: RoomStyle = {
            floorFinish:
              patch.floorFinish !== undefined &&
              VALID_FLOOR_FINISHES.has(patch.floorFinish)
                ? patch.floorFinish
                : base.floorFinish,
            wallFinish:
              patch.wallFinish !== undefined &&
              VALID_WALL_FINISHES.has(patch.wallFinish)
                ? patch.wallFinish
                : base.wallFinish,
            lightingMood:
              patch.lightingMood !== undefined &&
              VALID_LIGHTING_MOODS.has(patch.lightingMood)
                ? patch.lightingMood
                : base.lightingMood,
          };

          if (
            variant.roomStyle !== undefined &&
            variant.roomStyle.floorFinish === nextStyle.floorFinish &&
            variant.roomStyle.wallFinish === nextStyle.wallFinish &&
            variant.roomStyle.lightingMood === nextStyle.lightingMood
          ) {
            return null;
          }

          return {
            ...variant,
            roomStyle: nextStyle,
          };
        },
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });
  },

  addOpening: (openingInput) => {
    const id = openingInput.id ?? createId('op');
    const newOpening: WallOpening = cloneOpening({
      ...openingInput,
      id,
    });

    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => ({
          ...variant,
          openings: [...variant.openings, newOpening],
        }),
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });

    return id;
  },

  updateOpening: (id, patch) => {
    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const exists = variant.openings.some((opening) => opening.id === id);
          if (!exists) return null;
          return {
            ...variant,
            openings: variant.openings.map((opening) =>
              opening.id === id ? applyOpeningPatch(opening, patch) : opening,
            ),
          };
        },
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });
  },

  removeOpening: (id) => {
    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const nextOpenings = variant.openings.filter(
            (opening) => opening.id !== id,
          );
          if (nextOpenings.length === variant.openings.length) return null;
          return {
            ...variant,
            openings: nextOpenings,
          };
        },
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });
  },

  addItem: (itemInput) => {
    const id = itemInput.id ?? createId('item');
    const newItem: PlacedItem = cloneItem({
      ...itemInput,
      id,
    });

    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => ({
          ...variant,
          items: [...variant.items, newItem],
        }),
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });

    return id;
  },

  updateItem: (id, patch) => {
    let applied = false;

    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const target = variant.items.find((item) => item.id === id);
          if (!target) return null;

          const next = applyItemPatch(target, patch);
          const minDimCm = getMinItemDimCm(next);

          const hasValidWidth =
            patch.width !== undefined &&
            Number.isFinite(patch.width) &&
            patch.width > 0;
          const hasValidDepth =
            patch.depth !== undefined &&
            Number.isFinite(patch.depth) &&
            patch.depth > 0;
          const hasValidRotation =
            patch.rotation !== undefined && Number.isFinite(patch.rotation);

          if (hasValidWidth) {
            next.width = quantizeCmToStep(
              patch.width!,
              BASE_GRID_CM,
              minDimCm,
              MAX_ITEM_DIM_CM,
            );
          }
          if (hasValidDepth) {
            next.depth = isWallMountedItem(next)
              ? Math.round(
                  clampFinite(
                    patch.depth!,
                    MIN_WALL_DIM_CM,
                    MAX_ITEM_DIM_CM,
                    next.depth,
                  ),
                )
              : quantizeCmToStep(
                  patch.depth!,
                  BASE_GRID_CM,
                  minDimCm,
                  MAX_ITEM_DIM_CM,
                );
          }
          if (hasValidRotation && !isWallMountedItem(target)) {
            next.rotation = normalizeQuarterRotation(patch.rotation!);
          } else if (isWallMountedItem(target)) {
            next.rotation = target.rotation;
          }

          let rotatedChildren: Map<string, PlacedItem> | undefined;

          if (isWallMountedItem(target)) {
            const wallGeometryChanged =
              next.wallSide !== target.wallSide ||
              next.elevationCm !== target.elevationCm ||
              next.width !== target.width ||
              next.depth !== target.depth ||
              next.height !== target.height ||
              next.x !== target.x ||
              next.y !== target.y;

            if (wallGeometryChanged) {
              const targetWall: WallSide = next.wallSide ?? target.wallSide ?? 'top';
              const targetElevation =
                next.elevationCm ??
                target.elevationCm ??
                WALL_DEFAULT_ELEVATION_BY_PRESET_ID[next.presetId] ??
                135;

              const seg = getWallSegments(variant.boundary).find(
                (s) => s.side === targetWall,
              );
              if (!seg) return null;

              let wallEval: WallPlacementEvaluation | null = null;
              if (targetWall !== target.wallSide) {
                const centerOffset = Math.max(0, (seg.length - next.width) / 2);
                const centeredEval = evaluateWallPlacement({
                  item: next,
                  wallSide: targetWall,
                  offsetCm: centerOffset,
                  elevationCm: targetElevation,
                  boundary: variant.boundary,
                  otherItems: variant.items,
                  openings: variant.openings,
                });
                if (centeredEval.valid) {
                  wallEval = centeredEval;
                } else {
                  const best = findBestWallPlacement({
                    item: { ...next, elevationCm: targetElevation },
                    boundary: variant.boundary,
                    otherItems: variant.items,
                    openings: variant.openings,
                    preferredWall: targetWall,
                  });
                  if (best && best.wallSide === targetWall) {
                    wallEval = best;
                  }
                }
              } else {
                const offsetCm = itemXYToWallOffset(next, seg);
                wallEval = evaluateWallPlacement({
                  item: next,
                  wallSide: targetWall,
                  offsetCm,
                  elevationCm: targetElevation,
                  boundary: variant.boundary,
                  otherItems: variant.items,
                  openings: variant.openings,
                });
              }

              if (!wallEval || !wallEval.valid) return null;

              next.x = wallEval.itemX;
              next.y = wallEval.itemY;
              next.rotation = wallEval.rotation;
              next.elevationCm = wallEval.elevationCm;
              next.wallSide = wallEval.wallSide;
            }
          } else {
            const geometryChanged =
              next.width !== target.width ||
              next.depth !== target.depth ||
              next.rotation !== target.rotation;

            if (geometryChanged) {
              const hasExplicitCoords =
                (patch.x !== undefined && Number.isFinite(patch.x)) ||
                (patch.y !== undefined && Number.isFinite(patch.y));

              let preferredCol: number;
              let preferredRow: number;

              if (hasExplicitCoords) {
                const tile = itemToTileTopLeft(next);
                preferredCol = tile.col;
                preferredRow = tile.row;
              } else if (next.rotation !== target.rotation) {
                const prevCenter = getItemCenter(target);
                const { effWidthCm, effDepthCm } = getItemEffectiveTileSize(next);
                preferredCol = Math.round(
                  (prevCenter.x - effWidthCm / 2) / BASE_GRID_CM,
                );
                preferredRow = Math.round(
                  (prevCenter.y - effDepthCm / 2) / BASE_GRID_CM,
                );
              } else {
                const currentTile = itemToTileTopLeft(target);
                preferredCol = currentTile.col;
                preferredRow = currentTile.row;
              }

              const descendantIds = getSupportedDescendantIds(variant.items, id);
              const wasOnSurface =
                next.supportItemId !== undefined || (next.elevationCm ?? 0) > 0;
              const deltaDeg = normalizeQuarterRotation(
                next.rotation - normalizeQuarterRotation(target.rotation),
              );

              const placed = findNearestVolumetricPlacement({
                parentBefore: target,
                candidateItem: next,
                preferredCol,
                preferredRow,
                boundary: variant.boundary,
                allItems: variant.items,
                openings: variant.openings,
                placementMode: wasOnSurface ? 'surface' : 'floor',
                descendantIds,
                deltaDeg,
                maxRadius: RESIZE_SLIDE_MAX_RADIUS,
              });
              if (!placed) return null;

              next.x = placed.evaluation.itemX;
              next.y = placed.evaluation.itemY;
              if (wasOnSurface) {
                if (placed.evaluation.elevationCm > 0) {
                  next.elevationCm = placed.evaluation.elevationCm;
                } else {
                  delete next.elevationCm;
                }
                if (placed.evaluation.supportItemId !== undefined) {
                  next.supportItemId = placed.evaluation.supportItemId;
                } else {
                  delete next.supportItemId;
                }
              }
              if (placed.rotatedChildren.size > 0) {
                rotatedChildren = placed.rotatedChildren;
              }
            }
          }

          applied = true;
          return {
            ...variant,
            items: syncSupportedChildrenOnUpdate(
              variant.items,
              target,
              next,
              rotatedChildren,
            ),
          };
        },
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });

    return applied;
  },

  swapItemStyle: (id, styleVariant) => {
    const sanitized = sanitizeShortString(styleVariant, MAX_STYLE_VARIANT_LENGTH);
    if (sanitized === undefined) return;

    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const target = variant.items.find((item) => item.id === id);
          if (!target || target.styleVariant === sanitized) return null;
          return {
            ...variant,
            items: variant.items.map((item) =>
              item.id === id ? { ...cloneItem(item), styleVariant: sanitized } : item,
            ),
          };
        },
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });
  },

  swapItemPreset: (id, nextPreset, locale) => {
    let swappedOk = false;

    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const target = variant.items.find((item) => item.id === id);
          if (!target) return null;

          const prevCenter = getItemCenter(target);
          const isNextWall =
            nextPreset.placementZone === 'wall' ||
            isWallMountedItem({
              presetId: nextPreset.id,
              category: nextPreset.category,
              placementZone: nextPreset.placementZone,
            });
          const minDimCm = getMinItemDimCm({
            presetId: nextPreset.id,
            category: nextPreset.category,
            placementZone: nextPreset.placementZone,
          });
          const nextWidth = quantizeCmToStep(
            Number.isFinite(nextPreset.defaultWidth)
              ? nextPreset.defaultWidth
              : target.width,
            BASE_GRID_CM,
            minDimCm,
            MAX_ITEM_DIM_CM,
          );
          const rawNextDepth = Number.isFinite(nextPreset.defaultDepth)
            ? nextPreset.defaultDepth
            : target.depth;
          const nextDepth = isNextWall
            ? Math.round(
                clampFinite(
                  rawNextDepth,
                  MIN_WALL_DIM_CM,
                  MAX_ITEM_DIM_CM,
                  target.depth,
                ),
              )
            : quantizeCmToStep(
                rawNextDepth,
                BASE_GRID_CM,
                minDimCm,
                MAX_ITEM_DIM_CM,
              );
          const nextHeight =
            nextPreset.defaultHeight !== undefined &&
            Number.isFinite(nextPreset.defaultHeight)
              ? clampFinite(
                  nextPreset.defaultHeight,
                  MIN_ITEM_HEIGHT_CM,
                  MAX_ITEM_HEIGHT_CM,
                  75,
                )
              : undefined;

          const descendantIds = getSupportedDescendantIds(variant.items, id);
          const filteredOthers =
            descendantIds.size > 0
              ? variant.items.filter((i) => !descendantIds.has(i.id))
              : variant.items;

          let nextX: number;
          let nextY: number;
          let nextRotation = normalizeQuarterRotation(target.rotation);
          let nextWallSide: WallSide | undefined;
          let nextElevationCm: number | undefined;

          if (isNextWall) {
            const preferredWall: WallSide = target.wallSide ?? 'top';
            const desiredElevation =
              target.elevationCm ??
              nextPreset.defaultElevationCm ??
              WALL_DEFAULT_ELEVATION_BY_PRESET_ID[nextPreset.id] ??
              135;

            const wallCandidate = {
              id: target.id,
              width: nextWidth,
              depth: nextDepth,
              height: nextHeight,
              presetId: nextPreset.id,
              category: nextPreset.category,
              placementZone: nextPreset.placementZone ?? ('wall' as const),
              nonBlocking: nextPreset.nonBlocking,
            };

            let wallPlacement: WallPlacementEvaluation | null = null;
            const seg = getWallSegments(variant.boundary).find(
              (s) => s.side === preferredWall,
            );
            if (seg && isWallMountedItem(target)) {
              const prevOffset = itemXYToWallOffset(target, seg);
              const centeredOffset = prevOffset + (target.width - nextWidth) / 2;
              const sameWallEval = evaluateWallPlacement({
                item: wallCandidate,
                wallSide: preferredWall,
                offsetCm: centeredOffset,
                elevationCm: desiredElevation,
                boundary: variant.boundary,
                otherItems: filteredOthers,
                openings: variant.openings,
              });
              if (sameWallEval.valid) {
                wallPlacement = sameWallEval;
              }
            }

            if (!wallPlacement) {
              wallPlacement = findBestWallPlacement({
                item: { ...wallCandidate, elevationCm: desiredElevation },
                boundary: variant.boundary,
                otherItems: filteredOthers,
                openings: variant.openings,
                preferredWall,
              });
            }

            if (
              !wallPlacement &&
              nextPreset.defaultElevationCm !== undefined &&
              nextPreset.defaultElevationCm !== desiredElevation
            ) {
              wallPlacement = findBestWallPlacement({
                item: {
                  ...wallCandidate,
                  elevationCm: nextPreset.defaultElevationCm,
                },
                boundary: variant.boundary,
                otherItems: filteredOthers,
                openings: variant.openings,
                preferredWall,
              });
            }

            if (!wallPlacement) return null;

            nextX = wallPlacement.itemX;
            nextY = wallPlacement.itemY;
            nextRotation = wallPlacement.rotation;
            nextWallSide = wallPlacement.wallSide;
            nextElevationCm = wallPlacement.elevationCm;
          } else {
            const { effWidthCm, effDepthCm } = getItemEffectiveTileSize({
              width: nextWidth,
              depth: nextDepth,
              rotation: nextRotation,
            });
            const preferredCol = Math.round(
              (prevCenter.x - effWidthCm / 2) / BASE_GRID_CM,
            );
            const preferredRow = Math.round(
              (prevCenter.y - effDepthCm / 2) / BASE_GRID_CM,
            );

            const placement = findNearestValidTilePlacement({
              item: {
                id: target.id,
                width: nextWidth,
                depth: nextDepth,
                rotation: nextRotation,
                nonBlocking: nextPreset.nonBlocking,
              },
              preferredCol,
              preferredRow,
              boundary: variant.boundary,
              otherItems: filteredOthers,
              openings: variant.openings,
            });
            if (!placement) return null;

            nextX = placement.x;
            nextY = placement.y;
          }

          const swapped: PlacedItem = {
            ...cloneItem(target),
            presetId: nextPreset.id,
            category: nextPreset.category,
            label:
              nextPreset.name[locale] ||
              nextPreset.name.vi ||
              nextPreset.name.en ||
              target.label,
            x: nextX,
            y: nextY,
            width: nextWidth,
            depth: nextDepth,
            rotation: nextRotation,
          };

          if (isNextWall) {
            swapped.wallSide = nextWallSide;
            swapped.elevationCm = nextElevationCm;
            delete swapped.supportItemId;
          } else if (isWallMountedItem(target)) {
            delete swapped.wallSide;
            delete swapped.elevationCm;
          }

          if (nextHeight !== undefined) {
            swapped.height = nextHeight;
          } else {
            delete swapped.height;
          }

          if (nextPreset.clearance !== undefined) {
            swapped.clearance = cloneClearance(nextPreset.clearance);
          } else {
            delete swapped.clearance;
          }

          if (nextPreset.nonBlocking !== undefined) {
            swapped.nonBlocking = nextPreset.nonBlocking;
          } else {
            delete swapped.nonBlocking;
          }

          if (nextPreset.placementZone !== undefined) {
            swapped.placementZone = nextPreset.placementZone;
          } else {
            delete swapped.placementZone;
          }

          const firstStyle = sanitizeShortString(
            nextPreset.styleVariants?.[0]?.id,
            MAX_STYLE_VARIANT_LENGTH,
          );
          if (firstStyle !== undefined) {
            swapped.styleVariant = firstStyle;
          } else {
            delete swapped.styleVariant;
          }

          // Swapping to a catalog preset detaches any previous custom .glb/.gltf asset
          delete swapped.customModelId;
          delete swapped.customModelName;

          const hasSurfaceAfterSwap =
            getItemSurfaceProfile(swapped).topSurfaceCm !== undefined;
          let nextItems: PlacedItem[];
          if (hasSurfaceAfterSwap) {
            nextItems = syncSupportedChildrenOnUpdate(variant.items, target, swapped);
          } else {
            nextItems = variant.items.map((item) => {
              if (item.id === id) return swapped;
              if (item.supportItemId === id) {
                const lowered = cloneItem(item);
                delete lowered.supportItemId;
                delete lowered.elevationCm;
                return lowered;
              }
              return item;
            });
          }

          swappedOk = true;
          return {
            ...variant,
            items: nextItems,
          };
        },
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });

    return swappedOk;
  },

  removeItem: (id) => {
    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          let removed = false;
          const nextItems: PlacedItem[] = [];
          for (const item of variant.items) {
            if (item.id === id) {
              removed = true;
              continue;
            }
            if (item.supportItemId === id) {
              const lowered = cloneItem(item);
              delete lowered.supportItemId;
              delete lowered.elevationCm;
              nextItems.push(lowered);
            } else {
              nextItems.push(item);
            }
          }
          if (!removed) return null;
          return {
            ...variant,
            items: nextItems,
          };
        },
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });
  },

  duplicateItem: (id) => {
    const active = getActiveVariant(get());
    const source = active.items.find((item) => item.id === id);
    if (!source) return null;

    const newId = createId('item');
    let nextRotation = normalizeQuarterRotation(source.rotation);
    const preferSurfaceDup =
      source.supportItemId !== undefined || getItemPlacementZone(source) === 'surface';

    let dupX: number;
    let dupY: number;
    let dupElevationCm: number | undefined;
    let dupSupportItemId: string | undefined;
    let dupWallSide: WallSide | undefined;

    if (isWallMountedItem(source)) {
      const sourceElevation =
        source.elevationCm ??
        WALL_DEFAULT_ELEVATION_BY_PRESET_ID[source.presetId] ??
        135;
      const best = findBestWallPlacement({
        item: {
          id: newId,
          width: source.width,
          depth: source.depth,
          height: source.height,
          presetId: source.presetId,
          category: source.category,
          placementZone: source.placementZone ?? 'wall',
          nonBlocking: source.nonBlocking,
          elevationCm: sourceElevation,
        },
        boundary: active.boundary,
        otherItems: active.items,
        openings: active.openings,
        preferredWall: source.wallSide,
      });
      if (!best) return null;
      dupX = best.itemX;
      dupY = best.itemY;
      nextRotation = best.rotation;
      dupElevationCm = best.elevationCm;
      dupWallSide = best.wallSide;
    } else if (preferSurfaceDup) {
      const best = findBestPlacementForNewItem({
        item: {
          id: newId,
          width: source.width,
          depth: source.depth,
          rotation: nextRotation,
          height: source.height,
          presetId: source.presetId,
          category: source.category,
          placementZone: source.placementZone,
          nonBlocking: source.nonBlocking,
        },
        boundary: active.boundary,
        otherItems: active.items,
        openings: active.openings,
        preferredCenterCm: getItemCenter(source),
      });
      if (!best) return null;
      dupX = best.x;
      dupY = best.y;
      dupElevationCm = best.elevationCm > 0 ? best.elevationCm : undefined;
      dupSupportItemId = best.supportItemId;
    } else {
      const sourceTile = itemToTileTopLeft(source);
      const placement = findNearestValidTilePlacement({
        item: {
          id: newId,
          width: source.width,
          depth: source.depth,
          rotation: nextRotation,
          nonBlocking: source.nonBlocking,
        },
        preferredCol: sourceTile.col + DUPLICATE_OFFSET_CELLS,
        preferredRow: sourceTile.row + DUPLICATE_OFFSET_CELLS,
        boundary: active.boundary,
        otherItems: active.items,
        openings: active.openings,
      });
      if (!placement) return null;
      dupX = placement.x;
      dupY = placement.y;
    }

    const duplicated: PlacedItem = cloneItem({
      ...source,
      id: newId,
      x: dupX,
      y: dupY,
      rotation: nextRotation,
      locked: false,
      elevationCm: dupElevationCm,
      supportItemId: dupSupportItemId,
      wallSide: dupWallSide,
    });

    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => ({
          ...variant,
          items: [...variant.items, duplicated],
        }),
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });

    return newId;
  },

  rotateItem: (id, deltaDeg) => {
    if (!Number.isFinite(deltaDeg) || deltaDeg === 0) return false;

    const active = getActiveVariant(get());
    const target = active.items.find((item) => item.id === id);
    if (!target || target.locked || isWallMountedItem(target)) return false;

    const prevRotation = normalizeQuarterRotation(target.rotation);
    const nextRotation = normalizeQuarterRotation(target.rotation + deltaDeg);
    const effectiveDelta = normalizeQuarterRotation(nextRotation - prevRotation);
    const prevCenter = getItemCenter(target);
    const { effWidthCm, effDepthCm } = getItemEffectiveTileSize({
      width: target.width,
      depth: target.depth,
      rotation: nextRotation,
    });
    const preferredCol = Math.round(
      (prevCenter.x - effWidthCm / 2) / BASE_GRID_CM,
    );
    const preferredRow = Math.round(
      (prevCenter.y - effDepthCm / 2) / BASE_GRID_CM,
    );

    const descendantIds = getSupportedDescendantIds(active.items, id);
    const isOnSurface =
      target.supportItemId !== undefined || (target.elevationCm ?? 0) > 0;

    const placed = findNearestVolumetricPlacement({
      parentBefore: target,
      candidateItem: { ...target, rotation: nextRotation },
      preferredCol,
      preferredRow,
      boundary: active.boundary,
      allItems: active.items,
      openings: active.openings,
      placementMode: isOnSurface ? 'surface' : 'floor',
      requireSurface: isOnSurface,
      descendantIds,
      deltaDeg: effectiveDelta,
      maxRadius: ROTATE_SLIDE_MAX_RADIUS,
    });
    if (!placed) return false;

    const nextX = placed.evaluation.itemX;
    const nextY = placed.evaluation.itemY;
    const rotatedChildren = placed.rotatedChildren;

    if (
      nextRotation === target.rotation &&
      nextX === target.x &&
      nextY === target.y &&
      rotatedChildren.size === 0
    ) {
      return true;
    }

    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const current = variant.items.find((item) => item.id === id);
          if (!current || current.locked) return null;

          const parentAfter: PlacedItem = {
            ...cloneItem(current),
            rotation: nextRotation,
            x: nextX,
            y: nextY,
          };
          if (isOnSurface) {
            if (placed.evaluation.elevationCm > 0) {
              parentAfter.elevationCm = placed.evaluation.elevationCm;
            } else {
              delete parentAfter.elevationCm;
            }
            if (placed.evaluation.supportItemId !== undefined) {
              parentAfter.supportItemId = placed.evaluation.supportItemId;
            } else {
              delete parentAfter.supportItemId;
            }
          }

          return {
            ...variant,
            items: syncSupportedChildrenOnUpdate(
              variant.items,
              current,
              parentAfter,
              rotatedChildren,
            ),
          };
        },
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });

    return true;
  },

  nudgeItem: (id, dx, dy) => {
    if (
      !Number.isFinite(dx) ||
      !Number.isFinite(dy) ||
      (dx === 0 && dy === 0)
    ) {
      return false;
    }

    const active = getActiveVariant(get());
    const target = active.items.find((item) => item.id === id);
    if (!target || target.locked) return false;

    if (isWallMountedItem(target)) {
      const wallSide: WallSide = target.wallSide ?? 'top';
      const seg = getWallSegments(active.boundary).find((s) => s.side === wallSide);
      if (!seg) return false;

      const currentOffset = itemXYToWallOffset(target, seg);
      const currentElevation =
        target.elevationCm ??
        WALL_DEFAULT_ELEVATION_BY_PRESET_ID[target.presetId] ??
        135;

      const stepOffset =
        dx === 0
          ? 0
          : Math.sign(dx) *
            Math.max(1, Math.round(Math.abs(dx) / BASE_GRID_CM)) *
            BASE_GRID_CM;
      const stepElevation =
        dy === 0
          ? 0
          : -Math.sign(dy) *
            Math.max(1, Math.round(Math.abs(dy) / BASE_GRID_CM)) *
            BASE_GRID_CM;

      const nextOffset =
        Math.round((currentOffset + stepOffset) / BASE_GRID_CM) * BASE_GRID_CM;
      const nextElevation =
        Math.round((currentElevation + stepElevation) / BASE_GRID_CM) * BASE_GRID_CM;

      const evaluation = evaluateWallPlacement({
        item: target,
        wallSide,
        offsetCm: nextOffset,
        elevationCm: nextElevation,
        boundary: active.boundary,
        otherItems: active.items,
        openings: active.openings,
      });
      if (!evaluation.valid) return false;

      if (
        evaluation.itemX === target.x &&
        evaluation.itemY === target.y &&
        evaluation.elevationCm === target.elevationCm &&
        evaluation.wallSide === target.wallSide &&
        evaluation.rotation === target.rotation
      ) {
        return false;
      }

      set((state) => {
        const nextProject = updateActiveVariantInProject(
          state.project,
          (variant) => {
            const current = variant.items.find((item) => item.id === id);
            if (!current || current.locked) return null;

            const moved: PlacedItem = {
              ...cloneItem(current),
              x: evaluation.itemX,
              y: evaluation.itemY,
              rotation: evaluation.rotation,
              elevationCm: evaluation.elevationCm,
              wallSide: evaluation.wallSide,
            };

            return {
              ...variant,
              items: variant.items.map((item) => (item.id === id ? moved : item)),
            };
          },
        );
        if (!nextProject) return state;
        return {
          project: nextProject,
          past: pushPast(state.past, state.project),
          future: [],
          pendingSnapshot: null,
        };
      });

      return true;
    }

    const dCol =
      dx === 0
        ? 0
        : Math.sign(dx) * Math.max(1, Math.round(Math.abs(dx) / BASE_GRID_CM));
    const dRow =
      dy === 0
        ? 0
        : Math.sign(dy) * Math.max(1, Math.round(Math.abs(dy) / BASE_GRID_CM));

    const currentTile = itemToTileTopLeft(target);
    const nextCol = currentTile.col + dCol;
    const nextRow = currentTile.row + dRow;
    const nextRotation = normalizeQuarterRotation(target.rotation);

    const descendantIds = getSupportedDescendantIds(active.items, id);
    const isOnSurface =
      target.supportItemId !== undefined || (target.elevationCm ?? 0) > 0;

    const evaluation = evaluateVolumetricPlacement({
      item: { ...target, rotation: nextRotation },
      minXCm: nextCol * BASE_GRID_CM,
      minYCm: nextRow * BASE_GRID_CM,
      boundary: active.boundary,
      otherItems: active.items,
      openings: active.openings,
      placementMode: isOnSurface ? 'surface' : 'floor',
      excludeIds: descendantIds.size > 0 ? descendantIds : undefined,
      cellCm: BASE_GRID_CM,
    });
    if (!evaluation.valid) return false;

    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const current = variant.items.find((item) => item.id === id);
          if (!current || current.locked) return null;

          const moved: PlacedItem = {
            ...cloneItem(current),
            x: evaluation.itemX,
            y: evaluation.itemY,
            rotation: nextRotation,
          };
          if (evaluation.elevationCm > 0) {
            moved.elevationCm = evaluation.elevationCm;
          } else {
            delete moved.elevationCm;
          }
          if (evaluation.supportItemId !== undefined) {
            moved.supportItemId = evaluation.supportItemId;
          } else {
            delete moved.supportItemId;
          }

          return {
            ...variant,
            items: syncSupportedChildrenOnUpdate(variant.items, current, moved),
          };
        },
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });

    return true;
  },

  setItemSurfaceMode: (id, mode) => {
    const active = getActiveVariant(get());
    const target = active.items.find((item) => item.id === id);
    if (!target || target.locked || isWallMountedItem(target)) return false;

    const currentTile = itemToTileTopLeft(target);
    const descendantIds = getSupportedDescendantIds(active.items, id);

    const evaluation = evaluateVolumetricPlacement({
      item: target,
      minXCm: currentTile.col * BASE_GRID_CM,
      minYCm: currentTile.row * BASE_GRID_CM,
      boundary: active.boundary,
      otherItems: active.items,
      openings: active.openings,
      placementMode: mode,
      excludeIds: descendantIds.size > 0 ? descendantIds : undefined,
      cellCm: BASE_GRID_CM,
    });

    if (!evaluation.valid) return false;
    if (mode === 'surface' && !evaluation.onSurface) return false;

    const prevElevation = target.elevationCm ?? 0;
    const nextElevation = evaluation.elevationCm;
    const nextSupportId = evaluation.supportItemId;

    if (
      prevElevation === nextElevation &&
      target.supportItemId === nextSupportId &&
      target.x === evaluation.itemX &&
      target.y === evaluation.itemY
    ) {
      return true;
    }

    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const current = variant.items.find((item) => item.id === id);
          if (!current || current.locked) return null;

          const updated: PlacedItem = {
            ...cloneItem(current),
            x: evaluation.itemX,
            y: evaluation.itemY,
          };
          if (nextElevation > 0) {
            updated.elevationCm = nextElevation;
          } else {
            delete updated.elevationCm;
          }
          if (nextSupportId !== undefined) {
            updated.supportItemId = nextSupportId;
          } else {
            delete updated.supportItemId;
          }

          return {
            ...variant,
            items: syncSupportedChildrenOnUpdate(variant.items, current, updated),
          };
        },
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });

    return true;
  },

  toggleLockItem: (id) => {
    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const target = variant.items.find((item) => item.id === id);
          if (!target) return null;
          return {
            ...variant,
            items: variant.items.map((item) =>
              item.id === id ? { ...item, locked: !item.locked } : item,
            ),
          };
        },
      );
      if (!nextProject) return state;
      return {
        project: nextProject,
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });
  },

  beginInteraction: () => {
    set((state) => ({
      pendingSnapshot: cloneProject(state.project),
    }));
  },

  previewUpdateItem: (id, patch) => {
    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const target = variant.items.find((item) => item.id === id);
          if (!target) return null;
          const next = applyItemPatch(target, patch);
          return {
            ...variant,
            items: syncSupportedChildrenOnUpdate(variant.items, target, next),
          };
        },
        false,
      );
      if (!nextProject) return state;
      return { project: nextProject };
    });
  },

  previewUpdateOpening: (id, patch) => {
    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const exists = variant.openings.some((opening) => opening.id === id);
          if (!exists) return null;
          return {
            ...variant,
            openings: variant.openings.map((opening) =>
              opening.id === id ? applyOpeningPatch(opening, patch) : opening,
            ),
          };
        },
        false,
      );
      if (!nextProject) return state;
      return { project: nextProject };
    });
  },

  commitInteraction: () => {
    set((state) => {
      if (!state.pendingSnapshot) return state;
      if (!hasProjectChanged(state.pendingSnapshot, state.project)) {
        return { pendingSnapshot: null };
      }
      return {
        project: {
          ...state.project,
          updatedAt: Date.now(),
        },
        past: pushPast(state.past, state.pendingSnapshot),
        future: [],
        pendingSnapshot: null,
      };
    });
  },

  cancelInteraction: () => {
    set((state) => {
      if (!state.pendingSnapshot) return state;
      return {
        project: state.pendingSnapshot,
        pendingSnapshot: null,
      };
    });
  },

  addVariant: (label) => {
    const current = get().project;
    if (current.variants.length >= MAX_VARIANTS) return null;

    const active = getActiveVariant({ project: current });
    const newId = createId('var');
    const resolvedLabel = label?.trim() || nextVariantLabel(current.variants);
    const newVariant: LayoutVariant = {
      id: newId,
      label: resolvedLabel,
      boundary: cloneBoundary(active.boundary),
      openings: active.openings.map(cloneOpening),
      items: [],
      ...(active.roomStyle ? { roomStyle: cloneRoomStyle(active.roomStyle) } : {}),
    };

    set((state) => {
      if (state.project.variants.length >= MAX_VARIANTS) return state;
      return {
        project: {
          ...state.project,
          activeVariantId: newId,
          variants: [...state.project.variants, newVariant],
          updatedAt: Date.now(),
        },
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });

    return newId;
  },

  duplicateActiveVariant: (label) => {
    const current = get().project;
    if (current.variants.length >= MAX_VARIANTS) return null;

    const active = getActiveVariant({ project: current });
    const newId = createId('var');
    const resolvedLabel = label?.trim() || nextVariantLabel(current.variants);
    const cloned = cloneVariant(active);
    const duplicatedVariant: LayoutVariant = {
      ...cloned,
      id: newId,
      label: resolvedLabel,
    };

    set((state) => {
      if (state.project.variants.length >= MAX_VARIANTS) return state;
      return {
        project: {
          ...state.project,
          activeVariantId: newId,
          variants: [...state.project.variants, duplicatedVariant],
          updatedAt: Date.now(),
        },
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });

    return newId;
  },

  renameVariant: (id, label) => {
    const trimmed = label.trim();
    if (trimmed.length === 0) return;

    set((state) => {
      const target = state.project.variants.find((v) => v.id === id);
      if (!target || target.label === trimmed) return state;
      return {
        project: {
          ...state.project,
          variants: state.project.variants.map((v) =>
            v.id === id ? { ...v, label: trimmed } : v,
          ),
          updatedAt: Date.now(),
        },
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });
  },

  switchVariant: (id) => {
    set((state) => {
      if (state.project.activeVariantId === id) return state;
      const exists = state.project.variants.some((v) => v.id === id);
      if (!exists) return state;
      return {
        project: {
          ...state.project,
          activeVariantId: id,
        },
        pendingSnapshot: null,
      };
    });
  },

  deleteVariant: (id) => {
    set((state) => {
      if (state.project.variants.length <= 1) return state;
      const idx = state.project.variants.findIndex((v) => v.id === id);
      if (idx === -1) return state;

      const remaining = state.project.variants.filter((v) => v.id !== id);
      const fallback =
        remaining[Math.min(idx, remaining.length - 1)] ?? remaining[0];
      if (!fallback) return state;

      const nextActiveId =
        state.project.activeVariantId === id
          ? fallback.id
          : state.project.activeVariantId;

      return {
        project: {
          ...state.project,
          activeVariantId: nextActiveId,
          variants: remaining,
          updatedAt: Date.now(),
        },
        past: pushPast(state.past, state.project),
        future: [],
        pendingSnapshot: null,
      };
    });
  },

  undo: () => {
    set((state) => {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      const nextPast = state.past.slice(0, -1);
      const nextFuture = [state.project, ...state.future].slice(0, MAX_HISTORY);
      return {
        project: previous,
        past: nextPast,
        future: nextFuture,
        pendingSnapshot: null,
      };
    });
  },

  redo: () => {
    set((state) => {
      const next = state.future[0];
      if (!next) return state;
      const nextFuture = state.future.slice(1);
      const nextPast = pushPast(state.past, state.project);
      return {
        project: next,
        past: nextPast,
        future: nextFuture,
        pendingSnapshot: null,
      };
    });
  },
}));

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersist(project: LayoutProject): void {
  if (typeof window === 'undefined') return;
  if (saveTimer !== null) {
    clearTimeout(saveTimer);
  }
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Safely ignore QuotaExceededError or restricted storage environments
    }
  }, SAVE_DEBOUNCE_MS);
}

useLayoutStore.subscribe((state, prevState) => {
  if (state.project !== prevState.project && state.pendingSnapshot === null) {
    schedulePersist(state.project);
  }
});

/**
 * Loads and strictly validates a persisted LayoutProject from localStorage.
 * Returns `null` if unavailable, empty, or corrupted.
 */
export function loadPersistedProject(): LayoutProject | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return validateLayoutProject(parsed);
  } catch {
    return null;
  }
}

/**
 * Clears persisted project data from localStorage and cancels any queued auto-save.
 */
export function clearPersistedProject(): void {
  if (saveTimer !== null) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Safely ignore restricted storage environments
  }
}
