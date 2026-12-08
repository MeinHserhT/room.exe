import { create } from 'zustand';
import type {
  BoundaryShape,
  CatalogPreset,
  Currency,
  DisplayUnit,
  FloorFinishId,
  ItemClearance,
  LayoutProject,
  LayoutVariant,
  LightingMood,
  Locale,
  PlacedItem,
  RoomStyle,
  WallFinishId,
  WallOpening,
  WorkspaceMode,
} from '../lib/geometry/types';
import { getItemCenter } from '../lib/geometry/bounds';
import { clampOpeningOffset, getWallSegments } from '../lib/geometry/polygon';
import {
  BASE_GRID_CM,
  GRID_CELL_CM,
  evaluateTilePlacement,
  findNearestValidTilePlacement,
  getItemEffectiveTileSize,
  itemToTileTopLeft,
  normalizeQuarterRotation,
  quantizeBoundaryToGrid,
  quantizeCmToStep,
} from '../lib/geometry/tileGrid';
import {
  MAX_BOUNDARY_CM,
  MAX_ITEM_DIM_CM,
  MAX_ITEM_HEIGHT_CM,
  MIN_ITEM_HEIGHT_CM,
  sanitizeProductUrl,
  validateLayoutProject,
} from '../lib/share';

export const STORAGE_KEY = 'room-exe-project-v1';
export const MAX_HISTORY = 50;
export const MAX_VARIANTS = 5;
export const DEFAULT_ROOM_STYLE: RoomStyle = {
  floorFinish: 'warm-oak',
  wallFinish: 'washi-cream',
  lightingMood: 'afternoon',
};

const SAVE_DEBOUNCE_MS = 300;
const MIN_ITEM_DIM_CM = 20;
const ROTATE_SLIDE_MAX_RADIUS = Math.round(100 / BASE_GRID_CM);
const RESIZE_SLIDE_MAX_RADIUS = Math.round(100 / BASE_GRID_CM);
const DUPLICATE_OFFSET_CELLS = Math.round(GRID_CELL_CM / BASE_GRID_CM);
const MAX_COORD_CM = 10_000;
const MAX_CLEARANCE_CM = 500;
const MAX_PRICE = 1_000_000_000_000;
const MAX_STYLE_VARIANT_LENGTH = 64;
const MAX_CUSTOM_MODEL_ID_LENGTH = 80;
const MAX_CUSTOM_MODEL_NAME_LENGTH = 120;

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
  setMode: (mode: WorkspaceMode) => void;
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

  return next;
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

  setMode: (mode) => {
    set((state) => {
      if (state.project.mode === mode) return state;
      return {
        project: {
          ...state.project,
          mode,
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
        (variant) => ({
          ...variant,
          boundary: nextBoundary,
          openings: reconcileOpeningsForBoundary(variant.openings, nextBoundary),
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
              MIN_ITEM_DIM_CM,
              MAX_ITEM_DIM_CM,
            );
          }
          if (hasValidDepth) {
            next.depth = quantizeCmToStep(
              patch.depth!,
              BASE_GRID_CM,
              MIN_ITEM_DIM_CM,
              MAX_ITEM_DIM_CM,
            );
          }
          if (hasValidRotation) {
            next.rotation = normalizeQuarterRotation(patch.rotation!);
          }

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

            const evaluation = evaluateTilePlacement({
              item: next,
              col: preferredCol,
              row: preferredRow,
              boundary: variant.boundary,
              otherItems: variant.items,
              openings: variant.openings,
            });

            if (evaluation.valid) {
              next.x = evaluation.itemX;
              next.y = evaluation.itemY;
            } else {
              const nearest = findNearestValidTilePlacement({
                item: next,
                preferredCol,
                preferredRow,
                boundary: variant.boundary,
                otherItems: variant.items,
                openings: variant.openings,
                maxRadius: RESIZE_SLIDE_MAX_RADIUS,
              });
              if (!nearest) return null;
              next.x = nearest.x;
              next.y = nearest.y;
            }
          }

          applied = true;
          return {
            ...variant,
            items: variant.items.map((item) => (item.id === id ? next : item)),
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
          const nextRotation = normalizeQuarterRotation(target.rotation);
          const nextWidth = quantizeCmToStep(
            Number.isFinite(nextPreset.defaultWidth)
              ? nextPreset.defaultWidth
              : target.width,
            BASE_GRID_CM,
            MIN_ITEM_DIM_CM,
            MAX_ITEM_DIM_CM,
          );
          const nextDepth = quantizeCmToStep(
            Number.isFinite(nextPreset.defaultDepth)
              ? nextPreset.defaultDepth
              : target.depth,
            BASE_GRID_CM,
            MIN_ITEM_DIM_CM,
            MAX_ITEM_DIM_CM,
          );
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
            otherItems: variant.items,
            openings: variant.openings,
          });
          if (!placement) return null;

          const swapped: PlacedItem = {
            ...cloneItem(target),
            presetId: nextPreset.id,
            category: nextPreset.category,
            label:
              nextPreset.name[locale] ||
              nextPreset.name.vi ||
              nextPreset.name.en ||
              target.label,
            x: placement.x,
            y: placement.y,
            width: nextWidth,
            depth: nextDepth,
            rotation: nextRotation,
          };

          if (
            nextPreset.defaultHeight !== undefined &&
            Number.isFinite(nextPreset.defaultHeight)
          ) {
            swapped.height = clampFinite(
              nextPreset.defaultHeight,
              MIN_ITEM_HEIGHT_CM,
              MAX_ITEM_HEIGHT_CM,
              75,
            );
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

          swappedOk = true;
          return {
            ...variant,
            items: variant.items.map((item) => (item.id === id ? swapped : item)),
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
          const nextItems = variant.items.filter((item) => item.id !== id);
          if (nextItems.length === variant.items.length) return null;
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
    const nextRotation = normalizeQuarterRotation(source.rotation);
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

    const duplicated: PlacedItem = cloneItem({
      ...source,
      id: newId,
      x: placement.x,
      y: placement.y,
      rotation: nextRotation,
      locked: false,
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
    if (!target || target.locked) return false;

    const nextRotation = normalizeQuarterRotation(target.rotation + deltaDeg);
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

    const evaluation = evaluateTilePlacement({
      item: { ...target, rotation: nextRotation },
      col: preferredCol,
      row: preferredRow,
      boundary: active.boundary,
      otherItems: active.items,
      openings: active.openings,
    });

    let nextX: number;
    let nextY: number;

    if (evaluation.valid) {
      nextX = evaluation.itemX;
      nextY = evaluation.itemY;
    } else {
      const nearest = findNearestValidTilePlacement({
        item: { ...target, rotation: nextRotation },
        preferredCol,
        preferredRow,
        boundary: active.boundary,
        otherItems: active.items,
        openings: active.openings,
        maxRadius: ROTATE_SLIDE_MAX_RADIUS,
      });
      if (!nearest) return false;
      nextX = nearest.x;
      nextY = nearest.y;
    }

    if (
      nextRotation === target.rotation &&
      nextX === target.x &&
      nextY === target.y
    ) {
      return true;
    }

    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const current = variant.items.find((item) => item.id === id);
          if (!current || current.locked) return null;
          return {
            ...variant,
            items: variant.items.map((item) =>
              item.id === id
                ? { ...item, rotation: nextRotation, x: nextX, y: nextY }
                : item,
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

    const evaluation = evaluateTilePlacement({
      item: { ...target, rotation: nextRotation },
      col: nextCol,
      row: nextRow,
      boundary: active.boundary,
      otherItems: active.items,
      openings: active.openings,
    });
    if (!evaluation.valid) return false;

    set((state) => {
      const nextProject = updateActiveVariantInProject(
        state.project,
        (variant) => {
          const current = variant.items.find((item) => item.id === id);
          if (!current || current.locked) return null;
          return {
            ...variant,
            items: variant.items.map((item) =>
              item.id === id
                ? {
                    ...item,
                    x: evaluation.itemX,
                    y: evaluation.itemY,
                    rotation: nextRotation,
                  }
                : item,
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
          const exists = variant.items.some((item) => item.id === id);
          if (!exists) return null;
          return {
            ...variant,
            items: variant.items.map((item) =>
              item.id === id ? applyItemPatch(item, patch) : item,
            ),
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
  if (state.project !== prevState.project) {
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
