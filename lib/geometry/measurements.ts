import { getItemAabb } from './bounds';
import { getWallSegments } from './polygon';
import type { LayoutVariant, PlacedItem, PointCm } from './types';

export type RayDirection = 'top' | 'bottom' | 'left' | 'right';
export type RayTargetKind = 'wall' | 'item';

export interface MeasurementRay {
  direction: RayDirection;
  from: PointCm;
  to: PointCm;
  distanceCm: number;
  targetKind: RayTargetKind;
  targetId?: string;
}

const EPS = 1e-6;

function roundToHalfCm(value: number): number {
  const rounded = Math.round(value * 2) / 2;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function chooseRayCoord(preferred: number, overlapMin: number, overlapMax: number): number {
  if (preferred >= overlapMin && preferred <= overlapMax) {
    return preferred;
  }
  return (overlapMin + overlapMax) / 2;
}

/**
 * Casts up to 4 axis-aligned measurement rays (`top`, `bottom`, `left`, `right`)
 * from the item's AABB edges to the closest boundary wall segment or other
 * blocking item, returning shortest distances in `cm` rounded to `0.5 cm`.
 */
export function computeMeasurementRays(
  item: PlacedItem,
  variant: LayoutVariant,
): MeasurementRay[] {
  const aabb = getItemAabb(item);
  const midX = (aabb.minX + aabb.maxX) / 2;
  const midY = (aabb.minY + aabb.maxY) / 2;

  const walls = getWallSegments(variant.boundary);
  const blockingOthers = variant.items.filter(
    (other) => other.id !== item.id && !other.nonBlocking,
  );
  const otherAabbs = blockingOthers.map((other) => ({
    id: other.id,
    aabb: getItemAabb(other),
  }));

  interface BestHit {
    rawDistance: number;
    from: PointCm;
    to: PointCm;
    targetKind: RayTargetKind;
    targetId: string;
  }

  const best: Record<RayDirection, BestHit | null> = {
    top: null,
    bottom: null,
    left: null,
    right: null,
  };

  const consider = (dir: RayDirection, hit: BestHit) => {
    const current = best[dir];
    if (!current || hit.rawDistance < current.rawDistance - EPS) {
      best[dir] = hit;
    }
  };

  // Wall segment hits
  for (const wall of walls) {
    if (wall.orientation === 'horizontal') {
      const wx1 = Math.min(wall.start.x, wall.end.x);
      const wx2 = Math.max(wall.start.x, wall.end.x);
      const overlapMin = Math.max(aabb.minX, wx1);
      const overlapMax = Math.min(aabb.maxX, wx2);
      if (overlapMax <= overlapMin + EPS) continue;

      const wy = wall.start.y;
      const rx = chooseRayCoord(midX, overlapMin, overlapMax);

      if (wy <= aabb.minY + EPS) {
        const dist = Math.max(0, aabb.minY - wy);
        consider('top', {
          rawDistance: dist,
          from: { x: rx, y: aabb.minY },
          to: { x: rx, y: wy },
          targetKind: 'wall',
          targetId: wall.side,
        });
      }

      if (wy >= aabb.maxY - EPS) {
        const dist = Math.max(0, wy - aabb.maxY);
        consider('bottom', {
          rawDistance: dist,
          from: { x: rx, y: aabb.maxY },
          to: { x: rx, y: wy },
          targetKind: 'wall',
          targetId: wall.side,
        });
      }
    } else {
      const wy1 = Math.min(wall.start.y, wall.end.y);
      const wy2 = Math.max(wall.start.y, wall.end.y);
      const overlapMin = Math.max(aabb.minY, wy1);
      const overlapMax = Math.min(aabb.maxY, wy2);
      if (overlapMax <= overlapMin + EPS) continue;

      const wx = wall.start.x;
      const ry = chooseRayCoord(midY, overlapMin, overlapMax);

      if (wx <= aabb.minX + EPS) {
        const dist = Math.max(0, aabb.minX - wx);
        consider('left', {
          rawDistance: dist,
          from: { x: aabb.minX, y: ry },
          to: { x: wx, y: ry },
          targetKind: 'wall',
          targetId: wall.side,
        });
      }

      if (wx >= aabb.maxX - EPS) {
        const dist = Math.max(0, wx - aabb.maxX);
        consider('right', {
          rawDistance: dist,
          from: { x: aabb.maxX, y: ry },
          to: { x: wx, y: ry },
          targetKind: 'wall',
          targetId: wall.side,
        });
      }
    }
  }

  // Other blocking item hits
  for (const other of otherAabbs) {
    const o = other.aabb;

    // Horizontal overlap -> top / bottom rays
    const overlapXMin = Math.max(aabb.minX, o.minX);
    const overlapXMax = Math.min(aabb.maxX, o.maxX);
    if (overlapXMax > overlapXMin + EPS) {
      const rx = chooseRayCoord(midX, overlapXMin, overlapXMax);

      if (o.maxY <= aabb.minY + EPS) {
        const dist = Math.max(0, aabb.minY - o.maxY);
        consider('top', {
          rawDistance: dist,
          from: { x: rx, y: aabb.minY },
          to: { x: rx, y: o.maxY },
          targetKind: 'item',
          targetId: other.id,
        });
      }

      if (o.minY >= aabb.maxY - EPS) {
        const dist = Math.max(0, o.minY - aabb.maxY);
        consider('bottom', {
          rawDistance: dist,
          from: { x: rx, y: aabb.maxY },
          to: { x: rx, y: o.minY },
          targetKind: 'item',
          targetId: other.id,
        });
      }
    }

    // Vertical overlap -> left / right rays
    const overlapYMin = Math.max(aabb.minY, o.minY);
    const overlapYMax = Math.min(aabb.maxY, o.maxY);
    if (overlapYMax > overlapYMin + EPS) {
      const ry = chooseRayCoord(midY, overlapYMin, overlapYMax);

      if (o.maxX <= aabb.minX + EPS) {
        const dist = Math.max(0, aabb.minX - o.maxX);
        consider('left', {
          rawDistance: dist,
          from: { x: aabb.minX, y: ry },
          to: { x: o.maxX, y: ry },
          targetKind: 'item',
          targetId: other.id,
        });
      }

      if (o.minX >= aabb.maxX - EPS) {
        const dist = Math.max(0, o.minX - aabb.maxX);
        consider('right', {
          rawDistance: dist,
          from: { x: aabb.maxX, y: ry },
          to: { x: o.minX, y: ry },
          targetKind: 'item',
          targetId: other.id,
        });
      }
    }
  }

  const directions: RayDirection[] = ['top', 'bottom', 'left', 'right'];
  const rays: MeasurementRay[] = [];
  for (const dir of directions) {
    const hit = best[dir];
    if (!hit) continue;
    rays.push({
      direction: dir,
      from: hit.from,
      to: hit.to,
      distanceCm: roundToHalfCm(hit.rawDistance),
      targetKind: hit.targetKind,
      targetId: hit.targetId,
    });
  }

  return rays;
}
