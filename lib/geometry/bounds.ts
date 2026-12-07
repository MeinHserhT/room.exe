import { clampOpeningOffset, getWallSegments, type WallSegment } from './polygon';
import type { BoundaryShape, DoorSwing, PlacedItem, PointCm, WallOpening } from './types';

export interface ItemAabb {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export type ClearanceSide = 'front' | 'back' | 'left' | 'right';

export interface ClearancePolygon {
  side: ClearanceSide;
  depth: number;
  polygon: PointCm[];
}

export interface DoorArcGeometry {
  swing: DoorSwing;
  hinge: PointCm;
  latchClosed: PointCm;
  latchOpen: PointCm;
  radius: number;
  sweepFlag: 0 | 1;
  arcPath: string;
  sectorPath: string;
  swingPolygon: PointCm[];
}

export interface OpeningGeometry {
  opening: WallOpening;
  wallSegment: WallSegment;
  start: PointCm;
  end: PointCm;
  offset: number;
  width: number;
  inwardNormal: PointCm;
  doorArc?: DoorArcGeometry;
}

const DOOR_ARC_SEGMENTS = 16;

function getCosSinDeg(angleDeg: number): { cos: number; sin: number } {
  const normalized = ((angleDeg % 360) + 360) % 360;
  if (normalized === 0) return { cos: 1, sin: 0 };
  if (normalized === 90) return { cos: 0, sin: 1 };
  if (normalized === 180) return { cos: -1, sin: 0 };
  if (normalized === 270) return { cos: 0, sin: -1 };
  const rad = (normalized * Math.PI) / 180;
  return { cos: Math.cos(rad), sin: Math.sin(rad) };
}

export function rotatePointAround(pt: PointCm, center: PointCm, angleDeg: number): PointCm {
  const { cos, sin } = getCosSinDeg(angleDeg);
  const dx = pt.x - center.x;
  const dy = pt.y - center.y;
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

export function getItemCenter(item: Pick<PlacedItem, 'x' | 'y' | 'width' | 'depth'>): PointCm {
  return {
    x: item.x + item.width / 2,
    y: item.y + item.depth / 2,
  };
}

/**
 * Returns the 4 clockwise OBB corners of an item rotated around its center by
 * `item.rotation` degrees (clockwise in SVG +y-down coordinates).
 */
export function getItemCorners(
  item: Pick<PlacedItem, 'x' | 'y' | 'width' | 'depth' | 'rotation'>,
): PointCm[] {
  const center = getItemCenter(item);
  const raw: PointCm[] = [
    { x: item.x, y: item.y },
    { x: item.x + item.width, y: item.y },
    { x: item.x + item.width, y: item.y + item.depth },
    { x: item.x, y: item.y + item.depth },
  ];

  if (item.rotation === 0) {
    return raw;
  }

  return raw.map((pt) => rotatePointAround(pt, center, item.rotation));
}

export function getItemAabb(
  item: Pick<PlacedItem, 'x' | 'y' | 'width' | 'depth' | 'rotation'>,
): ItemAabb {
  const corners = getItemCorners(item);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const pt of corners) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/**
 * Computes rotated clearance zone polygons for any positive clearance sides.
 * Local conventions before rotation:
 * - `front`: +y (bottom edge)
 * - `back`:  -y (top edge)
 * - `left`:  -x (left edge)
 * - `right`: +x (right edge)
 */
export function getItemClearancePolygons(
  item: Pick<PlacedItem, 'x' | 'y' | 'width' | 'depth' | 'rotation' | 'clearance'>,
): ClearancePolygon[] {
  const clearance = item.clearance;
  if (!clearance) {
    return [];
  }

  const center = getItemCenter(item);
  const { x, y, width: w, depth: d, rotation } = item;
  const results: ClearancePolygon[] = [];

  const pushSide = (side: ClearanceSide, depthVal: number | undefined, rawCorners: PointCm[]) => {
    if (typeof depthVal !== 'number' || !Number.isFinite(depthVal) || depthVal <= 0) {
      return;
    }
    const polygon =
      rotation === 0 ? rawCorners : rawCorners.map((pt) => rotatePointAround(pt, center, rotation));
    results.push({ side, depth: depthVal, polygon });
  };

  if (clearance.front && clearance.front > 0) {
    const c = clearance.front;
    pushSide('front', c, [
      { x, y: y + d },
      { x: x + w, y: y + d },
      { x: x + w, y: y + d + c },
      { x, y: y + d + c },
    ]);
  }

  if (clearance.back && clearance.back > 0) {
    const c = clearance.back;
    pushSide('back', c, [
      { x, y: y - c },
      { x: x + w, y: y - c },
      { x: x + w, y },
      { x, y },
    ]);
  }

  if (clearance.left && clearance.left > 0) {
    const c = clearance.left;
    pushSide('left', c, [
      { x: x - c, y },
      { x, y },
      { x, y: y + d },
      { x: x - c, y: y + d },
    ]);
  }

  if (clearance.right && clearance.right > 0) {
    const c = clearance.right;
    pushSide('right', c, [
      { x: x + w, y },
      { x: x + w + c, y },
      { x: x + w + c, y: y + d },
      { x: x + w, y: y + d },
    ]);
  }

  return results;
}

function fmtCoord(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

/**
 * Computes world-space geometry for a wall opening (door, window, or outlet),
 * including the exact quarter-circle door swing polygon and SVG arc paths for
 * all 4 `DoorSwing` directions.
 */
export function getOpeningGeometry(
  opening: WallOpening,
  boundary: BoundaryShape,
): OpeningGeometry | null {
  const wallSegment = getWallSegments(boundary).find((seg) => seg.side === opening.wall);
  if (!wallSegment || wallSegment.length <= 0) {
    return null;
  }

  const width = Math.max(0, Math.min(opening.width, wallSegment.length));
  const offset = clampOpeningOffset({ wall: opening.wall, offset: opening.offset, width }, boundary);

  const tx = (wallSegment.end.x - wallSegment.start.x) / wallSegment.length;
  const ty = (wallSegment.end.y - wallSegment.start.y) / wallSegment.length;

  const start: PointCm = {
    x: wallSegment.start.x + tx * offset,
    y: wallSegment.start.y + ty * offset,
  };
  const end: PointCm = {
    x: wallSegment.start.x + tx * (offset + width),
    y: wallSegment.start.y + ty * (offset + width),
  };

  const base: OpeningGeometry = {
    opening,
    wallSegment,
    start,
    end,
    offset,
    width,
    inwardNormal: wallSegment.inwardNormal,
  };

  if (opening.kind !== 'door' || width <= 0) {
    return base;
  }

  const swing: DoorSwing = opening.swing ?? 'in-left';
  const isInward = swing.startsWith('in-');
  const isLeft = swing.endsWith('-left');

  const hinge = isLeft ? start : end;
  const latchClosed = isLeft ? end : start;
  const radius = width;

  // Unit vector from hinge to latchClosed along the wall.
  const ux = isLeft ? tx : -tx;
  const uy = isLeft ? ty : -ty;

  // Unit vector from hinge to latchOpen perpendicular to the wall.
  const vx = isInward ? wallSegment.inwardNormal.x : -wallSegment.inwardNormal.x;
  const vy = isInward ? wallSegment.inwardNormal.y : -wallSegment.inwardNormal.y;

  const latchOpen: PointCm = {
    x: hinge.x + vx * radius,
    y: hinge.y + vy * radius,
  };

  // In SVG (+y-down), cross(U, V) > 0 corresponds to clockwise rotation (sweepFlag = 1).
  const cross = ux * vy - uy * vx;
  const sweepFlag: 0 | 1 = cross >= 0 ? 1 : 0;

  const arcPoints: PointCm[] = [];
  for (let i = 0; i <= DOOR_ARC_SEGMENTS; i++) {
    const theta = (i / DOOR_ARC_SEGMENTS) * (Math.PI / 2);
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    arcPoints.push({
      x: hinge.x + radius * (c * ux + s * vx),
      y: hinge.y + radius * (c * uy + s * vy),
    });
  }

  // Keep swingPolygon consistently clockwise in SVG +y-down coordinates.
  const orderedArcPoints = cross >= 0 ? arcPoints : [...arcPoints].reverse();
  const swingPolygon: PointCm[] = [hinge, ...orderedArcPoints];

  const rStr = fmtCoord(radius);
  const arcPath = `M ${fmtCoord(latchClosed.x)} ${fmtCoord(latchClosed.y)} A ${rStr} ${rStr} 0 0 ${sweepFlag} ${fmtCoord(latchOpen.x)} ${fmtCoord(latchOpen.y)}`;
  const sectorPath = `M ${fmtCoord(hinge.x)} ${fmtCoord(hinge.y)} L ${fmtCoord(latchClosed.x)} ${fmtCoord(latchClosed.y)} A ${rStr} ${rStr} 0 0 ${sweepFlag} ${fmtCoord(latchOpen.x)} ${fmtCoord(latchOpen.y)} Z`;

  return {
    ...base,
    doorArc: {
      swing,
      hinge,
      latchClosed,
      latchOpen,
      radius,
      sweepFlag,
      arcPath,
      sectorPath,
      swingPolygon,
    },
  };
}
