import { getItemAabb } from './bounds';
import { getWallSegments } from './polygon';
import type { BoundaryShape, PlacedItem, WorkspaceMode } from './types';

export type SnapGuideOrientation = 'vertical' | 'horizontal';
export type SnapGuideKind = 'wall' | 'item-edge' | 'item-center';

export interface SnapGuideLine {
  orientation: SnapGuideOrientation;
  pos: number;
  from: number;
  to: number;
  kind: SnapGuideKind;
}

export interface SnapArgs {
  item: PlacedItem;
  rawX: number;
  rawY: number;
  boundary: BoundaryShape;
  otherItems: PlacedItem[];
  mode: WorkspaceMode;
  disableSnap?: boolean;
}

export interface SnapResult {
  x: number;
  y: number;
  guides: SnapGuideLine[];
}

const WALL_SNAP_RADIUS_CM = 8;
const ITEM_SNAP_RADIUS_CM = 6;

const KIND_PRIORITY: Record<SnapGuideKind, number> = {
  wall: 0,
  'item-edge': 1,
  'item-center': 2,
};

interface AxisSnapCandidate {
  value: number;
  dist: number;
  kind: SnapGuideKind;
  guidePos: number;
  targetMin: number;
  targetMax: number;
}

function roundToHalfCm(value: number): number {
  const rounded = Math.round(value * 2) / 2;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function cleanFloat(value: number): number {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function pickBestCandidate(candidates: AxisSnapCandidate[]): AxisSnapCandidate | null {
  let best: AxisSnapCandidate | null = null;
  for (const c of candidates) {
    if (!best) {
      best = c;
      continue;
    }
    const distDiff = c.dist - best.dist;
    if (distDiff < -1e-6) {
      best = c;
    } else if (Math.abs(distDiff) <= 1e-6 && KIND_PRIORITY[c.kind] < KIND_PRIORITY[best.kind]) {
      best = c;
    }
  }
  return best;
}

/**
 * Computes smart-snapped `(x, y)` coordinates and alignment guide lines for an
 * item being dragged:
 * - When `disableSnap` is true: rounds to `0.5 cm` with no guides.
 * - Wall snap within `8 cm` of any overlapping wall segment.
 * - Other-item edge & center alignment snap within `6 cm`.
 * - Grid snap fallback (`5 cm` in `room` mode, `1 cm` in `desk` mode).
 */
export function computeSnappedPosition(args: SnapArgs): SnapResult {
  const { item, rawX, rawY, boundary, otherItems, mode, disableSnap } = args;

  if (disableSnap) {
    return {
      x: roundToHalfCm(rawX),
      y: roundToHalfCm(rawY),
      guides: [],
    };
  }

  const draftAabb = getItemAabb({
    x: rawX,
    y: rawY,
    width: item.width,
    depth: item.depth,
    rotation: item.rotation,
  });

  // Offsets from item top-left (x, y) to its rotated AABB edges and center.
  const offsetMinX = draftAabb.minX - rawX;
  const offsetMaxX = draftAabb.maxX - rawX;
  const offsetCenterX = (draftAabb.minX + draftAabb.maxX) / 2 - rawX;

  const offsetMinY = draftAabb.minY - rawY;
  const offsetMaxY = draftAabb.maxY - rawY;
  const offsetCenterY = (draftAabb.minY + draftAabb.maxY) / 2 - rawY;

  const xCandidates: AxisSnapCandidate[] = [];
  const yCandidates: AxisSnapCandidate[] = [];

  // 1. Wall snap candidates (radius 8 cm).
  const wallSegments = getWallSegments(boundary);
  for (const seg of wallSegments) {
    if (seg.orientation === 'vertical') {
      const wy1 = Math.min(seg.start.y, seg.end.y);
      const wy2 = Math.max(seg.start.y, seg.end.y);
      if (draftAabb.maxY < wy1 || draftAabb.minY > wy2) continue;

      const wx = seg.start.x;
      const distMin = Math.abs(draftAabb.minX - wx);
      if (distMin <= WALL_SNAP_RADIUS_CM) {
        xCandidates.push({
          value: wx - offsetMinX,
          dist: distMin,
          kind: 'wall',
          guidePos: wx,
          targetMin: wy1,
          targetMax: wy2,
        });
      }

      const distMax = Math.abs(draftAabb.maxX - wx);
      if (distMax <= WALL_SNAP_RADIUS_CM) {
        xCandidates.push({
          value: wx - offsetMaxX,
          dist: distMax,
          kind: 'wall',
          guidePos: wx,
          targetMin: wy1,
          targetMax: wy2,
        });
      }
    } else {
      const wx1 = Math.min(seg.start.x, seg.end.x);
      const wx2 = Math.max(seg.start.x, seg.end.x);
      if (draftAabb.maxX < wx1 || draftAabb.minX > wx2) continue;

      const wy = seg.start.y;
      const distMin = Math.abs(draftAabb.minY - wy);
      if (distMin <= WALL_SNAP_RADIUS_CM) {
        yCandidates.push({
          value: wy - offsetMinY,
          dist: distMin,
          kind: 'wall',
          guidePos: wy,
          targetMin: wx1,
          targetMax: wx2,
        });
      }

      const distMax = Math.abs(draftAabb.maxY - wy);
      if (distMax <= WALL_SNAP_RADIUS_CM) {
        yCandidates.push({
          value: wy - offsetMaxY,
          dist: distMax,
          kind: 'wall',
          guidePos: wy,
          targetMin: wx1,
          targetMax: wx2,
        });
      }
    }
  }

  // 2. Other-item edge & center alignment candidates (radius 6 cm).
  const draftCenterX = (draftAabb.minX + draftAabb.maxX) / 2;
  const draftCenterY = (draftAabb.minY + draftAabb.maxY) / 2;

  for (const other of otherItems) {
    if (other.id === item.id) continue;
    const oAabb = getItemAabb(other);
    const oCenterX = (oAabb.minX + oAabb.maxX) / 2;
    const oCenterY = (oAabb.minY + oAabb.maxY) / 2;

    const tryX = (currentCoord: number, targetCoord: number, offset: number, kind: SnapGuideKind) => {
      const dist = Math.abs(currentCoord - targetCoord);
      if (dist <= ITEM_SNAP_RADIUS_CM) {
        xCandidates.push({
          value: targetCoord - offset,
          dist,
          kind,
          guidePos: targetCoord,
          targetMin: oAabb.minY,
          targetMax: oAabb.maxY,
        });
      }
    };

    tryX(draftAabb.minX, oAabb.minX, offsetMinX, 'item-edge');
    tryX(draftAabb.minX, oAabb.maxX, offsetMinX, 'item-edge');
    tryX(draftAabb.maxX, oAabb.minX, offsetMaxX, 'item-edge');
    tryX(draftAabb.maxX, oAabb.maxX, offsetMaxX, 'item-edge');
    tryX(draftCenterX, oCenterX, offsetCenterX, 'item-center');

    const tryY = (currentCoord: number, targetCoord: number, offset: number, kind: SnapGuideKind) => {
      const dist = Math.abs(currentCoord - targetCoord);
      if (dist <= ITEM_SNAP_RADIUS_CM) {
        yCandidates.push({
          value: targetCoord - offset,
          dist,
          kind,
          guidePos: targetCoord,
          targetMin: oAabb.minX,
          targetMax: oAabb.maxX,
        });
      }
    };

    tryY(draftAabb.minY, oAabb.minY, offsetMinY, 'item-edge');
    tryY(draftAabb.minY, oAabb.maxY, offsetMinY, 'item-edge');
    tryY(draftAabb.maxY, oAabb.minY, offsetMaxY, 'item-edge');
    tryY(draftAabb.maxY, oAabb.maxY, offsetMaxY, 'item-edge');
    tryY(draftCenterY, oCenterY, offsetCenterY, 'item-center');
  }

  const gridStep = mode === 'room' ? 5 : 1;
  const bestX = pickBestCandidate(xCandidates);
  const bestY = pickBestCandidate(yCandidates);

  const finalX = cleanFloat(
    bestX ? bestX.value : Math.round(draftAabb.minX / gridStep) * gridStep - offsetMinX,
  );
  const finalY = cleanFloat(
    bestY ? bestY.value : Math.round(draftAabb.minY / gridStep) * gridStep - offsetMinY,
  );

  const finalAabb = getItemAabb({
    x: finalX,
    y: finalY,
    width: item.width,
    depth: item.depth,
    rotation: item.rotation,
  });

  const guides: SnapGuideLine[] = [];

  if (bestX) {
    guides.push({
      orientation: 'vertical',
      pos: cleanFloat(bestX.guidePos),
      from: cleanFloat(Math.min(finalAabb.minY, bestX.targetMin)),
      to: cleanFloat(Math.max(finalAabb.maxY, bestX.targetMax)),
      kind: bestX.kind,
    });
  }

  if (bestY) {
    guides.push({
      orientation: 'horizontal',
      pos: cleanFloat(bestY.guidePos),
      from: cleanFloat(Math.min(finalAabb.minX, bestY.targetMin)),
      to: cleanFloat(Math.max(finalAabb.maxX, bestY.targetMax)),
      kind: bestY.kind,
    });
  }

  return { x: finalX, y: finalY, guides };
}
