import { getItemAabb, getItemCenter, getItemCorners, rotatePointAround } from './bounds';
import { polygonsIntersect } from './collision';
import { isPolygonInsideBoundary } from './polygon';
import {
  BASE_GRID_CM,
  cleanZero,
  findNearestValidTilePlacement,
  getDoorBlockedTiles,
  getFootprintAtTile,
  getItemEffectiveTileSize,
  isTileInsideRoom,
  normalizeQuarterRotation,
  tileKey,
  tileTopLeftToItemXY,
  type EvaluatedTile,
  type TileBlockedReason,
  type TileCellStatus,
  type TilePlacementEvaluation,
} from './tileGrid';
import type {
  BoundaryShape,
  ItemPlacementZone,
  PlacedItem,
  PointCm,
  WallOpening,
} from './types';

export const MIN_TABLETOP_DIM_CM = 10;

const VOLUMETRIC_OVERLAP_EPS_CM = 0.5;
const SURFACE_CONTAINMENT_EPS_CM = 0.5;
const VERTICAL_CLEARANCE_EPS_CM = 0.5;
const CHAIR_MAX_OVERLAP_RATIO = 0.55;
const CHAIR_MIN_CENTER_OUTSIDE_CM = 15;
const TILE_EPS = 1e-6;

export interface SurfaceProfile {
  topSurfaceCm?: number;
  underClearanceCm?: number;
  allowChairTuck?: boolean;
}

export interface SupportingSurfaceMatch {
  supportItem: PlacedItem;
  elevationCm: number;
}

export interface FindSupportingSurfaceAtArgs {
  item: Pick<
    PlacedItem,
    | 'id'
    | 'width'
    | 'depth'
    | 'rotation'
    | 'height'
    | 'presetId'
    | 'category'
    | 'placementZone'
    | 'nonBlocking'
  >;
  minXCm: number;
  minYCm: number;
  otherItems: PlacedItem[];
  excludeIds?: Set<string>;
}

export interface VolumetricPlacementEvaluation extends TilePlacementEvaluation {
  elevationCm: number;
  supportItemId: string | undefined;
  onSurface: boolean;
  underItemIds: string[];
}

export interface EvaluateVolumetricPlacementArgs {
  item: Pick<
    PlacedItem,
    | 'id'
    | 'width'
    | 'depth'
    | 'rotation'
    | 'height'
    | 'presetId'
    | 'category'
    | 'placementZone'
    | 'nonBlocking'
    | 'elevationCm'
    | 'supportItemId'
  >;
  minXCm: number;
  minYCm: number;
  boundary: BoundaryShape;
  otherItems: PlacedItem[];
  openings: WallOpening[];
  placementMode?: 'auto' | 'surface' | 'floor';
  excludeIds?: Set<string>;
  cellCm?: number;
}

export interface FindBestPlacementForNewItemArgs {
  item: Pick<
    PlacedItem,
    | 'id'
    | 'width'
    | 'depth'
    | 'rotation'
    | 'height'
    | 'presetId'
    | 'category'
    | 'placementZone'
    | 'nonBlocking'
  >;
  boundary: BoundaryShape;
  otherItems: PlacedItem[];
  openings: WallOpening[];
  preferredCenterCm?: { x: number; y: number };
}

export interface BestNewItemPlacement {
  x: number;
  y: number;
  elevationCm: number;
  supportItemId?: string;
}

const DEFAULT_HEIGHT_BY_PRESET_ID: Record<string, number> = {
  'desk-120': 75,
  'desk-140': 75,
  'desk-150': 75,
  'desk-175': 75,
  'desk-side-drawer': 75,
  'dining-table-4': 75,
  'coffee-table': 42,
  nightstand: 52,
  'tv-stand': 52,
  vanity: 135,
  'shoe-cabinet': 95,
  'vinyl-console': 80,
  'ergo-chair': 112,
  'pc-tower': 45,
  'under-desk-drawer': 60,
  'trash-bin': 32,
  'woven-basket': 45,
  monitor: 42,
  'keyboard-set': 5,
  laptop: 22,
  'desk-lamp': 42,
  'desk-speakers': 22,
  'book-stack': 18,
  'mug-tray': 12,
  'mini-plant': 22,
  'desk-clock': 18,
  'bed-120': 82,
  'bed-160': 85,
  'bed-180': 88,
  'wardrobe-2door': 200,
  'wardrobe-3door': 205,
  'wardrobe-sliding': 205,
  bookshelf: 165,
  'sofa-3seat': 82,
  armchair: 80,
  fridge: 172,
  washer: 85,
  'air-comfort': 105,
  plant: 115,
  'plant-stand': 95,
  'floor-lamp': 160,
  'standing-mirror': 165,
  beanbag: 60,
  'guitar-stand': 105,
  'cat-tree': 130,
  'art-easel': 155,
  'rolling-cart': 80,
  'room-divider': 170,
  'wall-art': 50,
  'wall-shelf': 25,
  'wall-tv': 65,
  'wall-ac': 30,
  'wall-clock': 40,
  'wall-pegboard': 55,
};

export const WALL_ONLY_PRESET_IDS = new Set<string>([
  'wall-art',
  'wall-shelf',
  'wall-tv',
  'wall-ac',
  'wall-clock',
  'wall-pegboard',
]);

const SURFACE_ONLY_PRESET_IDS = new Set<string>([
  'monitor',
  'keyboard-set',
  'laptop',
  'desk-lamp',
  'desk-speakers',
  'book-stack',
  'mug-tray',
  'mini-plant',
  'desk-clock',
]);

const FLOOR_OR_SURFACE_PRESET_IDS = new Set<string>([
  'pc-tower',
  'woven-basket',
  'plant',
]);

const DESK_PRESET_IDS = new Set<string>(['desk-120', 'desk-140', 'desk-150', 'desk-175', 'desk']);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isDeskPresetId(presetId: string): boolean {
  return DESK_PRESET_IDS.has(presetId);
}

function isDiningTablePresetId(presetId: string): boolean {
  return presetId === 'dining-table-4' || presetId.startsWith('dining-table-');
}

/**
 * Returns the vertical height (cm) of an item using its explicit `height` when
 * finite and positive, or a sensible preset fallback otherwise.
 */
export function getItemHeightCm(
  item: Pick<PlacedItem, 'height' | 'presetId' | 'nonBlocking'>,
): number {
  if (item.height !== undefined && Number.isFinite(item.height) && item.height > 0) {
    return item.height;
  }

  const presetId = item.presetId;
  if (presetId.startsWith('rug-') || presetId === 'rug' || item.nonBlocking) {
    return 2;
  }

  const exact = DEFAULT_HEIGHT_BY_PRESET_ID[presetId];
  if (exact !== undefined) {
    return exact;
  }

  if (presetId.startsWith('wardrobe')) return 200;
  if (presetId.startsWith('bed-')) return 85;
  if (isDiningTablePresetId(presetId)) return 75;
  if (presetId.startsWith('sofa-')) return 82;

  return 75;
}

/**
 * Returns the tabletop surface height and under-table clearance cavity profile
 * for furniture items that support tabletop placement or under-table tucking.
 */
export function getItemSurfaceProfile(
  item: Pick<PlacedItem, 'presetId' | 'category' | 'height' | 'nonBlocking'>,
): SurfaceProfile {
  if (item.nonBlocking) {
    return {};
  }

  const presetId = item.presetId;

  if (isDeskPresetId(presetId)) {
    const h = getItemHeightCm({
      height: item.height,
      presetId: item.presetId,
      nonBlocking: item.nonBlocking,
    });
    const top = clamp(h, 65, 82);
    return {
      topSurfaceCm: top,
      underClearanceCm: Math.max(0, top - 5),
      allowChairTuck: true,
    };
  }

  if (isDiningTablePresetId(presetId)) {
    const top = getItemHeightCm({
      height: item.height,
      presetId: item.presetId,
      nonBlocking: item.nonBlocking,
    });
    return {
      topSurfaceCm: top,
      underClearanceCm: Math.max(0, top - 5),
      allowChairTuck: true,
    };
  }

  if (presetId === 'vanity') {
    return {
      topSurfaceCm: 75,
      underClearanceCm: 68,
      allowChairTuck: true,
    };
  }

  if (
    presetId === 'coffee-table' ||
    presetId === 'nightstand' ||
    presetId === 'tv-stand' ||
    presetId === 'shoe-cabinet' ||
    presetId === 'vinyl-console' ||
    presetId === 'desk-side-drawer'
  ) {
    const top = getItemHeightCm({
      height: item.height,
      presetId: item.presetId,
      nonBlocking: item.nonBlocking,
    });
    return {
      topSurfaceCm: top,
    };
  }

  return {};
}

/**
 * Resolves an item's placement zone (`'floor'`, `'surface'`, `'floor-or-surface'`, or `'wall'`).
 */
export function getItemPlacementZone(
  item: Pick<PlacedItem, 'placementZone' | 'presetId' | 'category'>,
): ItemPlacementZone {
  if (
    item.placementZone === 'floor' ||
    item.placementZone === 'surface' ||
    item.placementZone === 'floor-or-surface' ||
    item.placementZone === 'wall'
  ) {
    return item.placementZone;
  }

  if (WALL_ONLY_PRESET_IDS.has(item.presetId)) {
    return 'wall';
  }

  if (SURFACE_ONLY_PRESET_IDS.has(item.presetId)) {
    return 'surface';
  }

  if (FLOOR_OR_SURFACE_PRESET_IDS.has(item.presetId)) {
    return 'floor-or-surface';
  }

  return 'floor';
}

/**
 * Returns true when an item is a tuckable desk/dining chair.
 */
export function isChairItem(item: Pick<PlacedItem, 'presetId' | 'category'>): boolean {
  return item.presetId === 'ergo-chair';
}

/**
 * Returns true when `item` can legally fit inside `table`'s hollow under-table
 * cavity (either completely beneath `underClearanceCm` or as a partially tucked
 * chair overlapping at most 55% of the chair footprint).
 */
export function canItemFitUnderTable(
  item: Pick<
    PlacedItem,
    | 'x'
    | 'y'
    | 'width'
    | 'depth'
    | 'height'
    | 'rotation'
    | 'presetId'
    | 'category'
    | 'elevationCm'
    | 'nonBlocking'
  >,
  table: PlacedItem,
): boolean {
  if (
    item.nonBlocking ||
    table.nonBlocking ||
    (item.elevationCm ?? 0) >= 1 ||
    (table.elevationCm ?? 0) >= 1
  ) {
    return false;
  }

  if ('id' in item && typeof item.id === 'string' && item.id === table.id) {
    return false;
  }

  const profile = getItemSurfaceProfile(table);

  if (
    profile.underClearanceCm !== undefined &&
    getItemHeightCm(item) <= profile.underClearanceCm
  ) {
    return true;
  }

  if (profile.allowChairTuck && isChairItem(item)) {
    const chairAabb = getItemAabb(item);
    const tableAabb = getItemAabb(table);
    const chairArea = chairAabb.width * chairAabb.height;
    if (chairArea <= 0) {
      return false;
    }

    const interW = Math.max(
      0,
      Math.min(chairAabb.maxX, tableAabb.maxX) - Math.max(chairAabb.minX, tableAabb.minX),
    );
    const interH = Math.max(
      0,
      Math.min(chairAabb.maxY, tableAabb.maxY) - Math.max(chairAabb.minY, tableAabb.minY),
    );
    const overlapRatio = (interW * interH) / chairArea;
    if (overlapRatio <= CHAIR_MAX_OVERLAP_RATIO + TILE_EPS) {
      return true;
    }

    const center = getItemCenter(item);
    const outsideX = Math.max(tableAabb.minX - center.x, center.x - tableAabb.maxX, 0);
    const outsideY = Math.max(tableAabb.minY - center.y, center.y - tableAabb.maxY, 0);
    if (Math.hypot(outsideX, outsideY) >= CHAIR_MIN_CENTER_OUTSIDE_CM - TILE_EPS) {
      return true;
    }
  }

  return false;
}

/**
 * Full 3D volumetric collision test between two placed items accounting for
 * 2D polygon intersection, vertical elevation intervals, and under-table cavities.
 */
export function doItemsVolumetricallyCollide(a: PlacedItem, b: PlacedItem): boolean {
  if (a.nonBlocking || b.nonBlocking || a.id === b.id) {
    return false;
  }

  if (!polygonsIntersect(getItemCorners(a), getItemCorners(b), VOLUMETRIC_OVERLAP_EPS_CM)) {
    return false;
  }

  const aMin = a.elevationCm ?? 0;
  const aMax = aMin + getItemHeightCm(a);
  const bMin = b.elevationCm ?? 0;
  const bMax = bMin + getItemHeightCm(b);

  if (
    aMax <= bMin + VERTICAL_CLEARANCE_EPS_CM ||
    bMax <= aMin + VERTICAL_CLEARANCE_EPS_CM
  ) {
    return false;
  }

  // A floor chair's tucked seat (~48 cm) sits below tabletop height (>= 60 cm)
  // while its backrest stays outside the table (enforced by chair-vs-table collision).
  if (
    (isChairItem(a) && aMin < 1 && b.supportItemId !== undefined && bMin >= 60) ||
    (isChairItem(b) && bMin < 1 && a.supportItemId !== undefined && aMin >= 60)
  ) {
    return false;
  }

  if (canItemFitUnderTable(a, b) || canItemFitUnderTable(b, a)) {
    return false;
  }

  return true;
}

function wouldCreateSupportCycle(
  itemId: string,
  candidateSupport: PlacedItem,
  otherItems: PlacedItem[],
): boolean {
  const byId = new Map<string, PlacedItem>();
  for (const item of otherItems) {
    byId.set(item.id, item);
  }

  let currentId: string | undefined = candidateSupport.supportItemId;
  const visited = new Set<string>([candidateSupport.id]);

  while (currentId !== undefined) {
    if (currentId === itemId) {
      return true;
    }
    if (visited.has(currentId)) {
      break;
    }
    visited.add(currentId);
    currentId = byId.get(currentId)?.supportItemId;
  }

  return false;
}

/**
 * Finds the highest supporting tabletop surface in `otherItems` whose 2D AABB
 * fully contains the candidate item's 2D footprint at `(minXCm, minYCm)`.
 */
export function findSupportingSurfaceAt(
  args: FindSupportingSurfaceAtArgs,
): SupportingSurfaceMatch | null {
  const { item, minXCm, minYCm, otherItems, excludeIds } = args;
  if (item.nonBlocking) {
    return null;
  }

  const rot = normalizeQuarterRotation(item.rotation);
  const isQuarterTurn = rot === 90 || rot === 270;
  const effW = isQuarterTurn ? item.depth : item.width;
  const effD = isQuarterTurn ? item.width : item.depth;

  const candMinX = minXCm;
  const candMinY = minYCm;
  const candMaxX = minXCm + effW;
  const candMaxY = minYCm + effD;

  let best: SupportingSurfaceMatch | null = null;

  for (const other of otherItems) {
    if (other.id === item.id) continue;
    if (excludeIds?.has(other.id)) continue;
    if (other.nonBlocking) continue;
    if (other.supportItemId === item.id) continue;
    if (wouldCreateSupportCycle(item.id, other, otherItems)) continue;

    const profile = getItemSurfaceProfile(other);
    if (profile.topSurfaceCm === undefined) continue;

    const otherAabb = getItemAabb(other);
    const contained =
      candMinX >= otherAabb.minX - SURFACE_CONTAINMENT_EPS_CM &&
      candMaxX <= otherAabb.maxX + SURFACE_CONTAINMENT_EPS_CM &&
      candMinY >= otherAabb.minY - SURFACE_CONTAINMENT_EPS_CM &&
      candMaxY <= otherAabb.maxY + SURFACE_CONTAINMENT_EPS_CM;

    if (!contained) continue;

    const elevationCm = (other.elevationCm ?? 0) + profile.topSurfaceCm;
    if (best === null || elevationCm > best.elevationCm) {
      best = { supportItem: other, elevationCm };
    }
  }

  return best;
}

function markIntersectingFootprintCells(
  footprintCells: Array<{ col: number; row: number }>,
  safeCell: number,
  targetAabb: { minX: number; minY: number; maxX: number; maxY: number },
  targetCorners: PointCm[],
  isTargetAxisAligned: boolean,
  occupiedKeys: Set<string>,
): void {
  for (const cell of footprintCells) {
    const x0 = cell.col * safeCell;
    const x1 = x0 + safeCell;
    const y0 = cell.row * safeCell;
    const y1 = y0 + safeCell;

    if (
      x1 <= targetAabb.minX + TILE_EPS ||
      x0 >= targetAabb.maxX - TILE_EPS ||
      y1 <= targetAabb.minY + TILE_EPS ||
      y0 >= targetAabb.maxY - TILE_EPS
    ) {
      continue;
    }

    if (isTargetAxisAligned) {
      occupiedKeys.add(tileKey(cell.col, cell.row));
      continue;
    }

    const cellPoly: PointCm[] = [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
    ];
    if (polygonsIntersect(cellPoly, targetCorners, TILE_EPS)) {
      occupiedKeys.add(tileKey(cell.col, cell.row));
    }
  }
}

/**
 * Evaluates placing `item` at centimeter AABB top-left `(minXCm, minYCm)` using
 * full 3D volumetric rules (top placement surfaces, under-table cavities, chair
 * tuck-in, inward door swings, room bounds, and supported-child safety).
 */
export function evaluateVolumetricPlacement(
  args: EvaluateVolumetricPlacementArgs,
): VolumetricPlacementEvaluation {
  const {
    item,
    minXCm,
    minYCm,
    boundary,
    otherItems,
    openings,
    placementMode = 'auto',
    excludeIds,
  } = args;
  const safeCell =
    args.cellCm !== undefined && Number.isFinite(args.cellCm) && args.cellCm > 0
      ? args.cellCm
      : BASE_GRID_CM;

  const col = cleanZero(Math.round(minXCm / safeCell));
  const row = cleanZero(Math.round(minYCm / safeCell));
  const snappedMinX = col * safeCell;
  const snappedMinY = row * safeCell;

  const rotation = normalizeQuarterRotation(item.rotation);
  const { cols, rows } = getItemEffectiveTileSize(
    { width: item.width, depth: item.depth, rotation },
    safeCell,
  );
  const footprint = getFootprintAtTile(col, row, cols, rows, safeCell);
  const { x: itemX, y: itemY } = tileTopLeftToItemXY(
    col,
    row,
    item.width,
    item.depth,
    rotation,
    safeCell,
  );

  const isNonBlocking = item.nonBlocking === true;
  const zone = getItemPlacementZone(item);
  const trySurface =
    !isNonBlocking &&
    (placementMode === 'surface'
      ? true
      : placementMode === 'floor'
        ? false
        : zone === 'surface');

  let elevationCm = 0;
  let supportItemId: string | undefined;
  let onSurface = false;

  if (trySurface) {
    const match = findSupportingSurfaceAt({
      item: { ...item, rotation },
      minXCm: snappedMinX,
      minYCm: snappedMinY,
      otherItems,
      excludeIds,
    });
    if (match) {
      elevationCm = match.elevationCm;
      supportItemId = match.supportItem.id;
      onSurface = true;
    }
  }

  const candidate: PlacedItem = {
    id: item.id,
    presetId: item.presetId,
    category: item.category,
    label: '',
    x: itemX,
    y: itemY,
    width: item.width,
    depth: item.depth,
    rotation,
    color: '#000000',
    ...(item.height !== undefined ? { height: item.height } : {}),
    ...(item.placementZone !== undefined ? { placementZone: item.placementZone } : {}),
    ...(item.nonBlocking !== undefined ? { nonBlocking: item.nonBlocking } : {}),
    ...(elevationCm > 0 ? { elevationCm } : {}),
    ...(supportItemId !== undefined ? { supportItemId } : {}),
  };

  const doorBlocked = isNonBlocking ? null : getDoorBlockedTiles(openings, boundary, safeCell);
  const occupiedKeys = new Set<string>();
  const underItemIds: string[] = [];
  const reasonSet = new Set<TileBlockedReason>();

  if (!isNonBlocking) {
    const candAabb = getItemAabb(candidate);
    const candCorners = getItemCorners(candidate);

    for (const other of otherItems) {
      if (other.id === item.id) continue;
      if (excludeIds?.has(other.id)) continue;
      if (other.nonBlocking) continue;
      if (supportItemId !== undefined && other.id === supportItemId) continue;

      const otherAabb = getItemAabb(other);
      const otherCorners = getItemCorners(other);
      const aabbsIntersect =
        candAabb.minX < otherAabb.maxX - VOLUMETRIC_OVERLAP_EPS_CM &&
        candAabb.maxX > otherAabb.minX + VOLUMETRIC_OVERLAP_EPS_CM &&
        candAabb.minY < otherAabb.maxY - VOLUMETRIC_OVERLAP_EPS_CM &&
        candAabb.maxY > otherAabb.minY + VOLUMETRIC_OVERLAP_EPS_CM;

      // In surface placement mode, overhanging a table edge should show occupied
      // rather than silently teleporting the tabletop item beneath the table.
      const overhangsSurfaceInSurfaceMode =
        trySurface &&
        !onSurface &&
        getItemSurfaceProfile(other).topSurfaceCm !== undefined &&
        polygonsIntersect(candCorners, otherCorners, VOLUMETRIC_OVERLAP_EPS_CM);

      if (overhangsSurfaceInSurfaceMode || doItemsVolumetricallyCollide(candidate, other)) {
        reasonSet.add('occupied');
        const isAxisAligned = normalizeQuarterRotation(other.rotation) === ((other.rotation % 360) + 360) % 360;
        markIntersectingFootprintCells(
          footprint.cells,
          safeCell,
          otherAabb,
          otherCorners,
          isAxisAligned,
          occupiedKeys,
        );
      } else if (aabbsIntersect && canItemFitUnderTable(candidate, other)) {
        underItemIds.push(other.id);
      }
    }

    // When moving or rotating a parent table with excluded supported children,
    // verify that every supported child stays inside room bounds and clear of
    // other items at its transformed position.
    if (excludeIds && excludeIds.size > 0) {
      const originalParent = otherItems.find((o) => o.id === item.id);
      if (originalParent) {
        const supportedChildren = otherItems.filter(
          (o) => o.supportItemId === item.id && excludeIds.has(o.id),
        );
        if (supportedChildren.length > 0) {
          const prevRot = normalizeQuarterRotation(originalParent.rotation);
          const deltaRot = normalizeQuarterRotation(rotation - prevRot);
          const prevCenter = getItemCenter(originalParent);
          const nextCenter = getItemCenter(candidate);
          const dx = itemX - originalParent.x;
          const dy = itemY - originalParent.y;

          for (const child of supportedChildren) {
            let movedChild: PlacedItem;
            if (deltaRot === 0) {
              movedChild = {
                ...child,
                x: child.x + dx,
                y: child.y + dy,
              };
            } else {
              const childPrevCenter = getItemCenter(child);
              const rotatedCenter = rotatePointAround(childPrevCenter, prevCenter, deltaRot);
              const childNextCenterX = rotatedCenter.x + (nextCenter.x - prevCenter.x);
              const childNextCenterY = rotatedCenter.y + (nextCenter.y - prevCenter.y);
              const childNextRot = normalizeQuarterRotation(child.rotation + deltaRot);
              const childEff = getItemEffectiveTileSize(
                { width: child.width, depth: child.depth, rotation: childNextRot },
                safeCell,
              );
              const childCol = Math.round((childNextCenterX - childEff.effWidthCm / 2) / safeCell);
              const childRow = Math.round((childNextCenterY - childEff.effDepthCm / 2) / safeCell);
              const pos = tileTopLeftToItemXY(
                childCol,
                childRow,
                child.width,
                child.depth,
                childNextRot,
                safeCell,
              );
              movedChild = {
                ...child,
                x: pos.x,
                y: pos.y,
                rotation: childNextRot,
              };
            }

            const childCorners = getItemCorners(movedChild);
            if (!isPolygonInsideBoundary(childCorners, boundary, VOLUMETRIC_OVERLAP_EPS_CM)) {
              reasonSet.add('out-of-bounds');
            }

            for (const other of otherItems) {
              if (other.id === item.id) continue;
              if (excludeIds.has(other.id)) continue;
              if (other.nonBlocking) continue;

              if (doItemsVolumetricallyCollide(movedChild, other)) {
                reasonSet.add('occupied');
                const otherAabb = getItemAabb(other);
                const otherCorners = getItemCorners(other);
                const isAxisAligned =
                  normalizeQuarterRotation(other.rotation) === ((other.rotation % 360) + 360) % 360;
                markIntersectingFootprintCells(
                  footprint.cells,
                  safeCell,
                  otherAabb,
                  otherCorners,
                  isAxisAligned,
                  occupiedKeys,
                );
              }
            }
          }
        }
      }
    }
  }

  const tiles: EvaluatedTile[] = [];
  for (const cell of footprint.cells) {
    if (!isTileInsideRoom(cell.col, cell.row, boundary, safeCell)) {
      tiles.push({ col: cell.col, row: cell.row, status: 'out-of-bounds' });
      reasonSet.add('out-of-bounds');
      continue;
    }

    if (isNonBlocking) {
      tiles.push({ col: cell.col, row: cell.row, status: 'valid' });
      continue;
    }

    const key = tileKey(cell.col, cell.row);
    const isOccupied = occupiedKeys.has(key);
    const isDoor = doorBlocked !== null && doorBlocked.has(key);

    if (isOccupied) {
      reasonSet.add('occupied');
    }
    if (isDoor) {
      reasonSet.add('door-blocked');
    }

    const status: TileCellStatus = isOccupied
      ? 'occupied'
      : isDoor
        ? 'door-blocked'
        : 'valid';
    tiles.push({ col: cell.col, row: cell.row, status });
  }

  const orderedReasons: TileBlockedReason[] = ['out-of-bounds', 'occupied', 'door-blocked'];
  const blockedReasons = orderedReasons.filter((reason) => reasonSet.has(reason));

  return {
    valid: blockedReasons.length === 0,
    footprint,
    tiles,
    blockedReasons,
    itemX,
    itemY,
    elevationCm,
    supportItemId,
    onSurface,
    underItemIds,
  };
}

function getSurfacePriority(presetId: string): number {
  if (isDeskPresetId(presetId)) return 0;
  if (presetId === 'desk-side-drawer') return 1;
  if (presetId === 'nightstand') return 2;
  if (presetId === 'coffee-table') return 3;
  if (presetId === 'tv-stand') return 4;
  if (isDiningTablePresetId(presetId)) return 5;
  if (presetId === 'vanity') return 6;
  if (presetId === 'vinyl-console') return 7;
  if (presetId === 'shoe-cabinet') return 8;
  return 9;
}

/**
 * Finds the best initial volumetric placement for a newly added catalog item.
 * Surface-zone items automatically land on the highest-priority open tabletop
 * surface with room; floor and fallback placements search open floor and valid
 * under-table cavities cleanly.
 */
export function findBestPlacementForNewItem(
  args: FindBestPlacementForNewItemArgs,
): BestNewItemPlacement | null {
  const { item, boundary, otherItems, openings, preferredCenterCm } = args;
  const rotation = normalizeQuarterRotation(item.rotation);
  const { effWidthCm, effDepthCm } = getItemEffectiveTileSize(
    { width: item.width, depth: item.depth, rotation },
    BASE_GRID_CM,
  );
  const zone = getItemPlacementZone(item);

  // 1. Surface-first search for tabletop items.
  if (zone === 'surface' && !item.nonBlocking) {
    const surfaceTables = otherItems
      .filter((other) => {
        if (other.id === item.id || other.nonBlocking) return false;
        return getItemSurfaceProfile(other).topSurfaceCm !== undefined;
      })
      .sort((a, b) => {
        const prioDiff = getSurfacePriority(a.presetId) - getSurfacePriority(b.presetId);
        if (prioDiff !== 0) return prioDiff;
        if (preferredCenterCm) {
          const ca = getItemCenter(a);
          const cb = getItemCenter(b);
          const da = Math.hypot(ca.x - preferredCenterCm.x, ca.y - preferredCenterCm.y);
          const db = Math.hypot(cb.x - preferredCenterCm.x, cb.y - preferredCenterCm.y);
          return da - db;
        }
        return 0;
      });

    for (const table of surfaceTables) {
      const tableAabb = getItemAabb(table);
      const minCol = Math.ceil((tableAabb.minX - SURFACE_CONTAINMENT_EPS_CM) / BASE_GRID_CM);
      const maxCol = Math.floor(
        (tableAabb.maxX + SURFACE_CONTAINMENT_EPS_CM - effWidthCm) / BASE_GRID_CM,
      );
      const minRow = Math.ceil((tableAabb.minY - SURFACE_CONTAINMENT_EPS_CM) / BASE_GRID_CM);
      const maxRow = Math.floor(
        (tableAabb.maxY + SURFACE_CONTAINMENT_EPS_CM - effDepthCm) / BASE_GRID_CM,
      );

      if (minCol > maxCol || minRow > maxRow) {
        continue;
      }

      const centerCol = (minCol + maxCol) / 2;
      const centerRow = (minRow + maxRow) / 2;
      const candidates: Array<{ col: number; row: number; distSq: number }> = [];

      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          const dc = c - centerCol;
          const dr = r - centerRow;
          candidates.push({ col: c, row: r, distSq: dc * dc + dr * dr });
        }
      }

      candidates.sort((a, b) => a.distSq - b.distSq || a.row - b.row || a.col - b.col);

      for (const cand of candidates) {
        const evaluation = evaluateVolumetricPlacement({
          item: { ...item, rotation },
          minXCm: cand.col * BASE_GRID_CM,
          minYCm: cand.row * BASE_GRID_CM,
          boundary,
          otherItems,
          openings,
          placementMode: 'surface',
          cellCm: BASE_GRID_CM,
        });

        if (
          evaluation.valid &&
          evaluation.onSurface &&
          evaluation.supportItemId === table.id
        ) {
          return {
            x: evaluation.itemX,
            y: evaluation.itemY,
            elevationCm: evaluation.elevationCm,
            supportItemId: evaluation.supportItemId,
          };
        }
      }
    }
  }

  // 2. Floor / under-table volumetric placement search.
  const targetCenter = preferredCenterCm ?? {
    x: boundary.width / 2,
    y: boundary.height / 2,
  };
  const preferredCol = Math.round((targetCenter.x - effWidthCm / 2) / BASE_GRID_CM);
  const preferredRow = Math.round((targetCenter.y - effDepthCm / 2) / BASE_GRID_CM);
  const itemHeight = getItemHeightCm(item);

  // First try open floor avoiding tables (elevated items above itemHeight do not block floor).
  const openFloorBlockers = otherItems.filter((other) => {
    if (other.id === item.id || other.nonBlocking) return false;
    const otherElev = other.elevationCm ?? 0;
    if (itemHeight <= otherElev + VERTICAL_CLEARANCE_EPS_CM) return false;
    return true;
  });

  // For floor/floor-or-surface items that can tuck under tables, also prepare
  // a blocker list that allows under-table cavities.
  const cavityFloorBlockers = otherItems.filter((other) => {
    if (other.id === item.id || other.nonBlocking) return false;
    const otherElev = other.elevationCm ?? 0;
    if (itemHeight <= otherElev + VERTICAL_CLEARANCE_EPS_CM) return false;
    if (otherElev < 1 && !item.nonBlocking) {
      const profile = getItemSurfaceProfile(other);
      if (profile.underClearanceCm !== undefined && itemHeight <= profile.underClearanceCm) {
        return false;
      }
    }
    return true;
  });

  const searchOrder =
    zone === 'surface'
      ? [openFloorBlockers, cavityFloorBlockers]
      : [cavityFloorBlockers, openFloorBlockers];

  for (const blockers of searchOrder) {
    const found = findNearestValidTilePlacement({
      item: {
        id: item.id,
        width: item.width,
        depth: item.depth,
        rotation,
        nonBlocking: item.nonBlocking,
      },
      preferredCol,
      preferredRow,
      boundary,
      otherItems: blockers,
      openings,
      cellCm: BASE_GRID_CM,
    });

    if (!found) continue;

    const evaluation = evaluateVolumetricPlacement({
      item: { ...item, rotation },
      minXCm: found.col * BASE_GRID_CM,
      minYCm: found.row * BASE_GRID_CM,
      boundary,
      otherItems,
      openings,
      placementMode: 'floor',
      cellCm: BASE_GRID_CM,
    });

    if (evaluation.valid) {
      return {
        x: evaluation.itemX,
        y: evaluation.itemY,
        elevationCm: evaluation.elevationCm,
        ...(evaluation.supportItemId !== undefined
          ? { supportItemId: evaluation.supportItemId }
          : {}),
      };
    }
  }

  return null;
}
