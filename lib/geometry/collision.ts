import { roundHalf } from '../units';
import {
  getItemClearancePolygons,
  getItemCorners,
  getOpeningGeometry,
} from './bounds';
import { getWallSegments, isPolygonInsideBoundary, type WallSegment } from './polygon';
import {
  canItemFitUnderTable,
  doItemsVolumetricallyCollide,
  getItemHeightCm,
  getItemPlacementZone,
  getItemSurfaceProfile,
  isChairItem,
} from './surfaces';
import type {
  LayoutVariant,
  PlacedItem,
  PointCm,
  SpatialIssue,
  WorkspaceMode,
} from './types';
import { DOOR_OPENING_HEIGHT_CM, isWallMountedItem } from './wallItems';

const OUT_OF_BOUNDS_TOLERANCE_CM = 0.5;
const ITEM_OVERLAP_TOLERANCE_CM = 0.5;
const DOOR_SWING_TOLERANCE_CM = 0.5;
const CLEARANCE_TOLERANCE_CM = 1.0;
const WALKWAY_MIN_GAP_CM = 5.0;
const WALKWAY_MAX_GAP_CM = 60.0;

function projectPolygon(poly: PointCm[], axisX: number, axisY: number): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const pt of poly) {
    const p = pt.x * axisX + pt.y * axisY;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return { min, max };
}

/**
 * Computes the SAT minimum penetration depth between two convex polygons.
 * Returns `0` if separated or merely touching along an edge/vertex, and a
 * positive number (in cm) equal to the minimum translation distance when
 * overlapping.
 */
export function getPolygonOverlap(a: PointCm[], b: PointCm[]): number {
  if (a.length < 3 || b.length < 3) {
    return 0;
  }

  let minOverlap = Infinity;
  const polys: [PointCm[], PointCm[]] = [a, b];

  for (const poly of polys) {
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % n];
      if (!p1 || !p2) continue;

      const ex = p2.x - p1.x;
      const ey = p2.y - p1.y;
      const len = Math.hypot(ex, ey);
      if (len < 1e-9) continue;

      const nx = -ey / len;
      const ny = ex / len;

      const projA = projectPolygon(a, nx, ny);
      const projB = projectPolygon(b, nx, ny);
      const overlap = Math.min(projA.max, projB.max) - Math.max(projA.min, projB.min);

      if (overlap <= 0) {
        return 0;
      }
      if (overlap < minOverlap) {
        minOverlap = overlap;
      }
    }
  }

  return Number.isFinite(minOverlap) ? minOverlap : 0;
}

/**
 * Robust SAT intersection check for two convex polygons.
 * Returns `true` iff the minimum penetration depth strictly exceeds `eps`
 * (defaults to `1e-6` so flush touching edges do not register as intersecting).
 */
export function polygonsIntersect(a: PointCm[], b: PointCm[], eps = 1e-6): boolean {
  if (a.length < 3 || b.length < 3) {
    return false;
  }

  const polys: [PointCm[], PointCm[]] = [a, b];

  for (const poly of polys) {
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % n];
      if (!p1 || !p2) continue;

      const ex = p2.x - p1.x;
      const ey = p2.y - p1.y;
      const len = Math.hypot(ex, ey);
      if (len < 1e-9) continue;

      const nx = -ey / len;
      const ny = ex / len;

      const projA = projectPolygon(a, nx, ny);
      const projB = projectPolygon(b, nx, ny);
      const overlap = Math.min(projA.max, projB.max) - Math.max(projA.min, projB.min);

      if (overlap <= eps) {
        return false;
      }
    }
  }

  return true;
}

export function pointToSegmentDistance(pt: PointCm, a: PointCm, b: PointCm): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) {
    return Math.hypot(pt.x - a.x, pt.y - a.y);
  }
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  const closestX = a.x + t * dx;
  const closestY = a.y + t * dy;
  return Math.hypot(pt.x - closestX, pt.y - closestY);
}

/**
 * Exact shortest Euclidean distance (in cm) between two convex polygons.
 * Returns `0` if they intersect or touch.
 */
export function polygonDistance(a: PointCm[], b: PointCm[]): number {
  if (a.length < 3 || b.length < 3) {
    return Infinity;
  }
  if (getPolygonOverlap(a, b) > 0) {
    return 0;
  }

  let minDist = Infinity;

  const checkVerticesAgainstEdges = (verts: PointCm[], edgePoly: PointCm[]) => {
    const m = edgePoly.length;
    for (const v of verts) {
      for (let i = 0; i < m; i++) {
        const e1 = edgePoly[i];
        const e2 = edgePoly[(i + 1) % m];
        if (!e1 || !e2) continue;
        const d = pointToSegmentDistance(v, e1, e2);
        if (d < minDist) {
          minDist = d;
        }
      }
    }
  };

  checkVerticesAgainstEdges(a, b);
  checkVerticesAgainstEdges(b, a);

  return minDist;
}

/**
 * Computes the perpendicular narrow-walkway gap between an in-bounds blocking
 * item and a wall segment when the item genuinely faces the wall (avoiding
 * L-shape inner-corner artifacts). Returns `null` if not a narrow walkway.
 */
function measureWallWalkwayGap(corners: PointCm[], seg: WallSegment): number | null {
  if (seg.length <= 0 || corners.length === 0) {
    return null;
  }

  const tx = (seg.end.x - seg.start.x) / seg.length;
  const ty = (seg.end.y - seg.start.y) / seg.length;
  const nx = seg.inwardNormal.x;
  const ny = seg.inwardNormal.y;

  let nMin = Infinity;
  let tMin = Infinity;
  let tMax = -Infinity;

  const projections: Array<{ t: number; n: number }> = [];
  for (const pt of corners) {
    const rx = pt.x - seg.start.x;
    const ry = pt.y - seg.start.y;
    const t = rx * tx + ry * ty;
    const n = rx * nx + ry * ny;
    projections.push({ t, n });
    if (n < nMin) nMin = n;
    if (t < tMin) tMin = t;
    if (t > tMax) tMax = t;
  }

  if (nMin < WALKWAY_MIN_GAP_CM || nMin >= WALKWAY_MAX_GAP_CM) {
    return null;
  }

  const itemSpan = tMax - tMin;
  const spanOverlap = Math.min(tMax, seg.length) - Math.max(tMin, 0);
  const minRequiredOverlap = Math.min(10, Math.max(1, itemSpan * 0.25));
  if (spanOverlap < minRequiredOverlap) {
    return null;
  }

  // Verify the item's nearest face/corner to the wall projects onto this wall
  // segment rather than hanging past an L-shape inner corner.
  let faceTMin = Infinity;
  let faceTMax = -Infinity;
  for (const proj of projections) {
    if (proj.n <= nMin + 1.0) {
      if (proj.t < faceTMin) faceTMin = proj.t;
      if (proj.t > faceTMax) faceTMax = proj.t;
    }
  }

  if (faceTMax < 0 || faceTMin > seg.length) {
    return null;
  }

  return nMin;
}

/**
 * Runs the complete non-blocking soft-warning spatial analysis on a layout
 * variant in real `cm`.
 *
 * Rules:
 * - `nonBlocking` items (e.g. floor rugs) ARE checked for `OUT_OF_BOUNDS`,
 *   but ignored for `ITEM_OVERLAP`, `DOOR_SWING_BLOCKED`, `CLEARANCE_BLOCKED`,
 *   and `NARROW_WALKWAY`.
 * - `NARROW_WALKWAY` runs in `'room'` mode only.
 */
export function analyzeSpatialIssues(
  variant: LayoutVariant,
  mode: WorkspaceMode,
): SpatialIssue[] {
  const issues: SpatialIssue[] = [];
  const { boundary, openings, items } = variant;

  const cornersById = new Map<string, PointCm[]>();
  const inBoundsById = new Map<string, boolean>();

  for (const item of items) {
    const corners = getItemCorners(item);
    cornersById.set(item.id, corners);
    const inBounds = isPolygonInsideBoundary(corners, boundary, OUT_OF_BOUNDS_TOLERANCE_CM);
    inBoundsById.set(item.id, inBounds);

    // 1. OUT_OF_BOUNDS (applies to ALL items including nonBlocking rugs).
    if (!inBounds) {
      issues.push({
        id: `oob:${item.id}`,
        code: 'OUT_OF_BOUNDS',
        severity: 'error',
        itemIds: [item.id],
      });
    }
  }

  const blockingItems: PlacedItem[] = items.filter((item) => !item.nonBlocking);
  const isTabletopOrWallItem = (item: PlacedItem): boolean =>
    (item.elevationCm ?? 0) > 0 ||
    getItemPlacementZone(item) === 'surface' ||
    isWallMountedItem(item);

  const tuckedUnderTableIds = new Set<string>();
  for (const item of blockingItems) {
    if (isTabletopOrWallItem(item)) continue;
    const itemCorners = cornersById.get(item.id);
    if (!itemCorners) continue;
    const itemHeight = getItemHeightCm(item);

    for (const table of blockingItems) {
      if (table.id === item.id) continue;
      if ((table.elevationCm ?? 0) >= 1) continue;
      const profile = getItemSurfaceProfile(table);
      if (profile.underClearanceCm === undefined || itemHeight > profile.underClearanceCm) {
        continue;
      }
      const tableCorners = cornersById.get(table.id);
      if (!tableCorners) continue;
      if (polygonsIntersect(itemCorners, tableCorners, ITEM_OVERLAP_TOLERANCE_CM)) {
        tuckedUnderTableIds.add(item.id);
        break;
      }
    }
  }

  // 2. ITEM_OVERLAP (3D volumetric collision between blocking items).
  for (let i = 0; i < blockingItems.length; i++) {
    const a = blockingItems[i];
    if (!a) continue;

    for (let j = i + 1; j < blockingItems.length; j++) {
      const b = blockingItems[j];
      if (!b) continue;

      if (doItemsVolumetricallyCollide(a, b)) {
        issues.push({
          id: `overlap:${a.id}:${b.id}`,
          code: 'ITEM_OVERLAP',
          severity: 'error',
          itemIds: [a.id, b.id],
        });
      }
    }
  }

  // 3. DOOR_SWING_BLOCKED (blocking items intersecting any door swing polygon).
  for (const opening of openings) {
    if (opening.kind !== 'door') continue;
    const geo = getOpeningGeometry(opening, boundary);
    if (!geo?.doorArc) continue;

    const swingPoly = geo.doorArc.swingPolygon;
    for (const item of blockingItems) {
      if (isWallMountedItem(item) && (item.elevationCm ?? 0) >= DOOR_OPENING_HEIGHT_CM) {
        continue;
      }
      const corners = cornersById.get(item.id);
      if (!corners) continue;

      if (polygonsIntersect(corners, swingPoly, DOOR_SWING_TOLERANCE_CM)) {
        issues.push({
          id: `door:${opening.id}:${item.id}`,
          code: 'DOOR_SWING_BLOCKED',
          severity: 'error',
          itemIds: [item.id],
          openingId: opening.id,
        });
      }
    }
  }

  // 4. CLEARANCE_BLOCKED (blocking item clearance obstructed by wall or another blocking item > 1 cm).
  for (const item of blockingItems) {
    if (isTabletopOrWallItem(item)) continue;
    const itemCorners = cornersById.get(item.id);
    if (!itemCorners) continue;
    const clearancePolys = getItemClearancePolygons(item);
    if (clearancePolys.length === 0) continue;

    for (const clearance of clearancePolys) {
      if (!isPolygonInsideBoundary(clearance.polygon, boundary, CLEARANCE_TOLERANCE_CM)) {
        issues.push({
          id: `clearance-wall:${item.id}:${clearance.side}`,
          code: 'CLEARANCE_BLOCKED',
          severity: 'warning',
          itemIds: [item.id],
        });
      }

      for (const other of blockingItems) {
        if (other.id === item.id) continue;
        if (isTabletopOrWallItem(other)) continue;
        const otherCorners = cornersById.get(other.id);
        if (!otherCorners) continue;

        if (
          canItemFitUnderTable(other, item) &&
          (isChairItem(other) ||
            polygonsIntersect(otherCorners, itemCorners, ITEM_OVERLAP_TOLERANCE_CM))
        ) {
          continue;
        }

        if (polygonsIntersect(clearance.polygon, otherCorners, CLEARANCE_TOLERANCE_CM)) {
          const actualGap = polygonDistance(itemCorners, otherCorners);
          issues.push({
            id: `clearance-item:${item.id}:${clearance.side}:${other.id}`,
            code: 'CLEARANCE_BLOCKED',
            severity: 'warning',
            itemIds: [item.id, other.id],
            clearanceCm: roundHalf(actualGap),
          });
        }
      }
    }
  }

  // 5. NARROW_WALKWAY (room mode ONLY, strict gap in [5, 60) cm).
  if (mode === 'room') {
    const walkwayItems = blockingItems.filter(
      (item) => !isTabletopOrWallItem(item) && !tuckedUnderTableIds.has(item.id),
    );

    // 5a. Item-to-item walkway gaps.
    for (let i = 0; i < walkwayItems.length; i++) {
      const a = walkwayItems[i];
      if (!a) continue;
      const cornersA = cornersById.get(a.id);
      if (!cornersA) continue;

      for (let j = i + 1; j < walkwayItems.length; j++) {
        const b = walkwayItems[j];
        if (!b) continue;
        const cornersB = cornersById.get(b.id);
        if (!cornersB) continue;

        const dist = polygonDistance(cornersA, cornersB);
        if (dist >= WALKWAY_MIN_GAP_CM && dist < WALKWAY_MAX_GAP_CM) {
          issues.push({
            id: `walkway-items:${a.id}:${b.id}`,
            code: 'NARROW_WALKWAY',
            severity: 'warning',
            itemIds: [a.id, b.id],
            clearanceCm: roundHalf(dist),
          });
        }
      }
    }

    // 5b. Item-to-wall walkway gaps.
    const wallSegments = getWallSegments(boundary);
    for (const item of walkwayItems) {
      if (!inBoundsById.get(item.id)) continue;
      const corners = cornersById.get(item.id);
      if (!corners) continue;

      for (const seg of wallSegments) {
        const gap = measureWallWalkwayGap(corners, seg);
        if (gap !== null) {
          issues.push({
            id: `walkway-wall:${item.id}:${seg.side}`,
            code: 'NARROW_WALKWAY',
            severity: 'warning',
            itemIds: [item.id],
            clearanceCm: roundHalf(gap),
          });
        }
      }
    }
  }

  return issues;
}
