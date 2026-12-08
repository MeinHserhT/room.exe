import { getItemAabb, getItemCorners } from './bounds';
import {
  clampOpeningOffset,
  getWallSegments,
  isPolygonInsideBoundary,
  type WallSegment,
} from './polygon';
import {
  doItemsVolumetricallyCollide,
  getItemHeightCm,
  getItemPlacementZone,
} from './surfaces';
import { BASE_GRID_CM, cleanZero, type QuarterRotation } from './tileGrid';
import type {
  BoundaryShape,
  PlacedItem,
  PointCm,
  WallOpening,
  WallSide,
} from './types';

export const WALL_HEIGHT_CM = 255;
export const WALL_MOUNT_MIN_ELEVATION_CM = 25;
export const WALL_MOUNT_TOP_MARGIN_CM = 5;
export const DOOR_OPENING_HEIGHT_CM = 210;
export const WINDOW_SILL_CM = 85;
export const WINDOW_TOP_CM = 210;

export const WALL_DEFAULT_ELEVATION_BY_PRESET_ID: Record<string, number> = {
  'wall-art': 135,
  'wall-shelf': 145,
  'wall-tv': 105,
  'wall-ac': 205,
  'wall-clock': 160,
  'wall-pegboard': 115,
};

const DEFAULT_WALL_SCAN_ORDER: WallSide[] = [
  'top',
  'left',
  'right',
  'bottom',
  'inner-h',
  'inner-v',
];

const WALL_OVERLAP_EPS_CM = 0.5;
const WALL_BOUNDS_EPS_CM = 1e-6;

export type WallBlockedReason = 'out-of-bounds' | 'opening-blocked' | 'occupied';

export interface WallPlacementEvaluation {
  valid: boolean;
  wallSide: WallSide;
  offsetCm: number;
  elevationCm: number;
  itemX: number;
  itemY: number;
  rotation: QuarterRotation;
  blockedReasons: WallBlockedReason[];
}

export interface EvaluateWallPlacementArgs {
  item: Pick<
    PlacedItem,
    | 'id'
    | 'width'
    | 'depth'
    | 'height'
    | 'presetId'
    | 'category'
    | 'placementZone'
    | 'nonBlocking'
  >;
  wallSide: WallSide;
  offsetCm: number;
  elevationCm: number;
  boundary: BoundaryShape;
  otherItems: PlacedItem[];
  openings: WallOpening[];
}

export interface FindBestWallPlacementArgs {
  item: Pick<
    PlacedItem,
    | 'id'
    | 'width'
    | 'depth'
    | 'height'
    | 'presetId'
    | 'category'
    | 'placementZone'
    | 'nonBlocking'
    | 'elevationCm'
  >;
  boundary: BoundaryShape;
  otherItems: PlacedItem[];
  openings: WallOpening[];
  preferredWall?: WallSide;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function rectsOverlap2D(
  aMinX: number,
  aMaxX: number,
  aMinY: number,
  aMaxY: number,
  bMinX: number,
  bMaxX: number,
  bMinY: number,
  bMaxY: number,
  eps = WALL_OVERLAP_EPS_CM,
): boolean {
  return (
    aMinX < bMaxX - eps &&
    aMaxX > bMinX + eps &&
    aMinY < bMaxY - eps &&
    aMaxY > bMinY + eps
  );
}

/**
 * Returns true when an item is wall-mounted (either explicitly via
 * `placementZone === 'wall'` or `wallSide`, or via its wall-only preset).
 */
export function isWallMountedItem(
  item: Pick<PlacedItem, 'placementZone' | 'wallSide' | 'presetId' | 'category'>,
): boolean {
  if (item.placementZone === 'wall' || item.wallSide !== undefined) {
    return true;
  }
  return getItemPlacementZone(item) === 'wall';
}

/**
 * Maps a wall segment's inward normal to the quarter rotation that faces the
 * item's local front (+y in 2D / +Z in 3D) strictly into the room.
 * - inward `(0, 1)`  -> `0`
 * - inward `(-1, 0)` -> `90`
 * - inward `(0, -1)` -> `180`
 * - inward `(1, 0)`  -> `270`
 */
export function getWallFacingRotation(inwardNormal: PointCm): QuarterRotation {
  if (Math.abs(inwardNormal.x) >= Math.abs(inwardNormal.y)) {
    return inwardNormal.x < 0 ? 90 : 270;
  }
  return inwardNormal.y >= 0 ? 0 : 180;
}

/**
 * Converts a wall-plane horizontal offset (cm from `segment.start`) into world
 * item `(x, y, rotation)` so the item's back face sits flush against `segment`
 * inside the room and its horizontal span along `segment` starts at `offsetCm`.
 */
export function wallOffsetToItemXY(
  segment: WallSegment,
  offsetCm: number,
  widthCm: number,
  depthCm: number,
): { x: number; y: number; rotation: QuarterRotation } {
  const rotation = getWallFacingRotation(segment.inwardNormal);

  let aabbMinX: number;
  let aabbMinY: number;

  if (segment.orientation === 'horizontal') {
    aabbMinX = segment.start.x + offsetCm;
    aabbMinY =
      segment.inwardNormal.y >= 0 ? segment.start.y : segment.start.y - depthCm;
  } else {
    aabbMinX =
      segment.inwardNormal.x >= 0 ? segment.start.x : segment.start.x - depthCm;
    aabbMinY = segment.start.y + offsetCm;
  }

  const isQuarterTurn = rotation === 90 || rotation === 270;
  const x = isQuarterTurn ? aabbMinX - (widthCm - depthCm) / 2 : aabbMinX;
  const y = isQuarterTurn ? aabbMinY - (depthCm - widthCm) / 2 : aabbMinY;

  return {
    x: cleanZero(x),
    y: cleanZero(y),
    rotation,
  };
}

/**
 * Inverse of `wallOffsetToItemXY`: projects a placed item's 2D AABB onto
 * `segment` and returns its starting offset (cm) from `segment.start`.
 */
export function itemXYToWallOffset(
  item: Pick<PlacedItem, 'x' | 'y' | 'width' | 'depth' | 'rotation'>,
  segment: WallSegment,
): number {
  const aabb = getItemAabb(item);
  if (segment.orientation === 'horizontal') {
    return cleanZero(aabb.minX - segment.start.x);
  }
  return cleanZero(aabb.minY - segment.start.y);
}

/**
 * Evaluates placing a wall-mounted item on `wallSide` at `(offsetCm, elevationCm)`.
 * Snaps both coordinates to `BASE_GRID_CM` (5 cm), clamps to valid wall bounds,
 * checks door/window cutouts, same-wall 2D overlaps, and 3D volumetric collisions
 * against floor/surface/other-wall items.
 */
export function evaluateWallPlacement(
  args: EvaluateWallPlacementArgs,
): WallPlacementEvaluation {
  const { item, wallSide, offsetCm, elevationCm, boundary, otherItems, openings } =
    args;

  const segment = getWallSegments(boundary).find((seg) => seg.side === wallSide);
  const itemHeightCm = getItemHeightCm(item);
  const maxCeilingElevation = WALL_HEIGHT_CM - WALL_MOUNT_TOP_MARGIN_CM;
  const maxElevation = Math.max(
    WALL_MOUNT_MIN_ELEVATION_CM,
    maxCeilingElevation - itemHeightCm,
  );

  const rawElevation = Number.isFinite(elevationCm)
    ? Math.round(elevationCm / BASE_GRID_CM) * BASE_GRID_CM
    : WALL_MOUNT_MIN_ELEVATION_CM;
  const snappedElevation = cleanZero(
    clamp(rawElevation, WALL_MOUNT_MIN_ELEVATION_CM, maxElevation),
  );

  if (!segment || segment.length <= 0) {
    return {
      valid: false,
      wallSide,
      offsetCm: 0,
      elevationCm: snappedElevation,
      itemX: 0,
      itemY: 0,
      rotation: 0,
      blockedReasons: ['out-of-bounds'],
    };
  }

  const maxOffset = Math.max(0, segment.length - item.width);
  const rawOffset = Number.isFinite(offsetCm)
    ? Math.round(offsetCm / BASE_GRID_CM) * BASE_GRID_CM
    : 0;
  const snappedOffset = cleanZero(clamp(rawOffset, 0, maxOffset));

  const { x: itemX, y: itemY, rotation } = wallOffsetToItemXY(
    segment,
    snappedOffset,
    item.width,
    item.depth,
  );

  const candidate: PlacedItem = {
    id: item.id,
    presetId: item.presetId,
    category: item.category,
    label: '',
    x: itemX,
    y: itemY,
    width: item.width,
    depth: item.depth,
    height: itemHeightCm,
    rotation,
    color: '#000000',
    elevationCm: snappedElevation,
    placementZone: 'wall',
    wallSide,
    ...(item.nonBlocking !== undefined ? { nonBlocking: item.nonBlocking } : {}),
  };

  const reasonSet = new Set<WallBlockedReason>();

  const itemStart = snappedOffset;
  const itemEnd = snappedOffset + item.width;
  const itemBottom = snappedElevation;
  const itemTop = snappedElevation + itemHeightCm;

  // 1. Wall-plane and room-boundary bounds check.
  if (
    item.width > segment.length + WALL_BOUNDS_EPS_CM ||
    itemTop > maxCeilingElevation + WALL_BOUNDS_EPS_CM ||
    !isPolygonInsideBoundary(getItemCorners(candidate), boundary, WALL_OVERLAP_EPS_CM)
  ) {
    reasonSet.add('out-of-bounds');
  }

  // 2. Door & window cutout checks on the same wallSide.
  for (const opening of openings) {
    if (opening.wall !== wallSide) continue;
    if (opening.kind !== 'door' && opening.kind !== 'window') continue;

    const effWidth = Math.max(0, Math.min(opening.width, segment.length));
    if (effWidth <= 0) continue;
    const opStart = clampOpeningOffset(
      { wall: opening.wall, offset: opening.offset, width: effWidth },
      boundary,
    );
    const opEnd = opStart + effWidth;
    const opBottom = opening.kind === 'door' ? 0 : WINDOW_SILL_CM;
    const opTop =
      opening.kind === 'door' ? DOOR_OPENING_HEIGHT_CM : WINDOW_TOP_CM;

    if (
      rectsOverlap2D(
        itemStart,
        itemEnd,
        itemBottom,
        itemTop,
        opStart,
        opEnd,
        opBottom,
        opTop,
      )
    ) {
      reasonSet.add('opening-blocked');
      break;
    }
  }

  // 3. Same-wall 2D overlap against other wall items & 3D volumetric collision against all items.
  if (!item.nonBlocking) {
    for (const other of otherItems) {
      if (other.id === item.id) continue;
      if (other.nonBlocking) continue;

      if (isWallMountedItem(other) && other.wallSide === wallSide) {
        const otherStart = itemXYToWallOffset(other, segment);
        const otherEnd = otherStart + other.width;
        const otherBottom =
          other.elevationCm ??
          (WALL_DEFAULT_ELEVATION_BY_PRESET_ID[other.presetId] ?? 0);
        const otherTop = otherBottom + getItemHeightCm(other);

        if (
          rectsOverlap2D(
            itemStart,
            itemEnd,
            itemBottom,
            itemTop,
            otherStart,
            otherEnd,
            otherBottom,
            otherTop,
          )
        ) {
          reasonSet.add('occupied');
          break;
        }
      } else if (doItemsVolumetricallyCollide(candidate, other)) {
        reasonSet.add('occupied');
        break;
      }
    }
  }

  const blockedReasons = Array.from(reasonSet);

  return {
    valid: blockedReasons.length === 0,
    wallSide,
    offsetCm: snappedOffset,
    elevationCm: snappedElevation,
    itemX,
    itemY,
    rotation,
    blockedReasons,
  };
}

/**
 * Scans walls (preferring `preferredWall`, then `'top'`, `'left'`, `'right'`,
 * `'bottom'`, `'inner-h'`, `'inner-v'`) at the item's default elevation,
 * trying center first then 5 cm offsets, returning the first valid placement
 * or `null` if no valid spot exists.
 */
export function findBestWallPlacement(
  args: FindBestWallPlacementArgs,
): WallPlacementEvaluation | null {
  const { item, boundary, otherItems, openings, preferredWall } = args;

  const segments = getWallSegments(boundary);
  const segBySide = new Map<WallSide, WallSegment>();
  for (const seg of segments) {
    segBySide.set(seg.side, seg);
  }

  const wallOrder: WallSide[] = preferredWall
    ? [preferredWall, ...DEFAULT_WALL_SCAN_ORDER.filter((w) => w !== preferredWall)]
    : DEFAULT_WALL_SCAN_ORDER;

  const defaultElevation =
    item.elevationCm !== undefined &&
    Number.isFinite(item.elevationCm) &&
    item.elevationCm > 0
      ? item.elevationCm
      : (WALL_DEFAULT_ELEVATION_BY_PRESET_ID[item.presetId] ?? 135);

  for (const wallSide of wallOrder) {
    const segment = segBySide.get(wallSide);
    if (!segment || segment.length < item.width - WALL_BOUNDS_EPS_CM) {
      continue;
    }

    const maxOffset = Math.max(0, segment.length - item.width);
    const centerOffset = cleanZero(
      clamp(
        Math.round(maxOffset / 2 / BASE_GRID_CM) * BASE_GRID_CM,
        0,
        maxOffset,
      ),
    );

    const candidateOffsets: number[] = [];
    const seen = new Set<number>();
    const pushOffset = (offset: number) => {
      const clamped = cleanZero(clamp(offset, 0, maxOffset));
      if (!seen.has(clamped)) {
        seen.add(clamped);
        candidateOffsets.push(clamped);
      }
    };

    pushOffset(centerOffset);
    for (let delta = BASE_GRID_CM; delta <= maxOffset + BASE_GRID_CM; delta += BASE_GRID_CM) {
      if (centerOffset + delta <= maxOffset) {
        pushOffset(centerOffset + delta);
      }
      if (centerOffset - delta >= 0) {
        pushOffset(centerOffset - delta);
      }
    }
    pushOffset(0);
    pushOffset(maxOffset);

    for (const offset of candidateOffsets) {
      const evaluation = evaluateWallPlacement({
        item,
        wallSide,
        offsetCm: offset,
        elevationCm: defaultElevation,
        boundary,
        otherItems,
        openings,
      });
      if (evaluation.valid) {
        return evaluation;
      }
    }
  }

  return null;
}
