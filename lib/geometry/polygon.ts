import type { BoundaryShape, CornerId, PointCm, WallOpening, WallSide } from './types';

export interface BoundaryRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WallSegment {
  side: WallSide;
  start: PointCm;
  end: PointCm;
  length: number;
  inwardNormal: PointCm;
  orientation: 'horizontal' | 'vertical';
}

interface NormalizedLShape {
  width: number;
  height: number;
  cutWidth: number;
  cutHeight: number;
  cutCorner: CornerId;
  hasCutout: boolean;
}

function normalizeLShape(boundary: Extract<BoundaryShape, { type: 'l-shape' }>): NormalizedLShape {
  const width = Math.max(0, boundary.width);
  const height = Math.max(0, boundary.height);
  const cutWidth = Math.max(0, Math.min(boundary.cutWidth, width));
  const cutHeight = Math.max(0, Math.min(boundary.cutHeight, height));
  const hasCutout = cutWidth > 0 && cutHeight > 0 && cutWidth < width && cutHeight < height;
  return {
    width,
    height,
    cutWidth: hasCutout ? cutWidth : 0,
    cutHeight: hasCutout ? cutHeight : 0,
    cutCorner: boundary.cutCorner,
    hasCutout,
  };
}

/**
 * Returns clockwise-ordered polygon vertices (in SVG +y-down coordinates) for
 * both `rect` and `l-shape` boundaries across all 4 `cutCorner` values.
 */
export function getBoundaryPolygon(boundary: BoundaryShape): PointCm[] {
  const w = Math.max(0, boundary.width);
  const h = Math.max(0, boundary.height);

  if (boundary.type === 'rect') {
    return [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ];
  }

  const norm = normalizeLShape(boundary);
  if (!norm.hasCutout) {
    return [
      { x: 0, y: 0 },
      { x: norm.width, y: 0 },
      { x: norm.width, y: norm.height },
      { x: 0, y: norm.height },
    ];
  }

  const { width: W, height: H, cutWidth: cw, cutHeight: ch, cutCorner } = norm;

  switch (cutCorner) {
    case 'tr':
      return [
        { x: 0, y: 0 },
        { x: W - cw, y: 0 },
        { x: W - cw, y: ch },
        { x: W, y: ch },
        { x: W, y: H },
        { x: 0, y: H },
      ];
    case 'tl':
      return [
        { x: cw, y: 0 },
        { x: W, y: 0 },
        { x: W, y: H },
        { x: 0, y: H },
        { x: 0, y: ch },
        { x: cw, y: ch },
      ];
    case 'br':
      return [
        { x: 0, y: 0 },
        { x: W, y: 0 },
        { x: W, y: H - ch },
        { x: W - cw, y: H - ch },
        { x: W - cw, y: H },
        { x: 0, y: H },
      ];
    case 'bl':
      return [
        { x: 0, y: 0 },
        { x: W, y: 0 },
        { x: W, y: H },
        { x: cw, y: H },
        { x: cw, y: H - ch },
        { x: 0, y: H - ch },
      ];
  }
}

/**
 * Decomposes a boundary into exact non-overlapping axis-aligned rectangles:
 * 1 rect for `rect`, 2 rects for `l-shape`.
 */
export function getBoundaryRects(boundary: BoundaryShape): BoundaryRect[] {
  const w = Math.max(0, boundary.width);
  const h = Math.max(0, boundary.height);

  if (boundary.type === 'rect') {
    return [{ x: 0, y: 0, width: w, height: h }];
  }

  const norm = normalizeLShape(boundary);
  if (!norm.hasCutout) {
    return [{ x: 0, y: 0, width: norm.width, height: norm.height }];
  }

  const { width: W, height: H, cutWidth: cw, cutHeight: ch, cutCorner } = norm;

  switch (cutCorner) {
    case 'tr':
      return [
        { x: 0, y: 0, width: W - cw, height: ch },
        { x: 0, y: ch, width: W, height: H - ch },
      ];
    case 'tl':
      return [
        { x: cw, y: 0, width: W - cw, height: ch },
        { x: 0, y: ch, width: W, height: H - ch },
      ];
    case 'br':
      return [
        { x: 0, y: 0, width: W, height: H - ch },
        { x: 0, y: H - ch, width: W - cw, height: ch },
      ];
    case 'bl':
      return [
        { x: 0, y: 0, width: W, height: H - ch },
        { x: cw, y: H - ch, width: W - cw, height: ch },
      ];
  }
}

/**
 * Returns the cutout rectangle for an `l-shape` boundary, or `null` for `rect`.
 */
export function getCutoutRect(boundary: BoundaryShape): BoundaryRect | null {
  if (boundary.type === 'rect') {
    return null;
  }

  const norm = normalizeLShape(boundary);
  if (!norm.hasCutout) {
    return null;
  }

  const { width: W, height: H, cutWidth: cw, cutHeight: ch, cutCorner } = norm;

  switch (cutCorner) {
    case 'tr':
      return { x: W - cw, y: 0, width: cw, height: ch };
    case 'tl':
      return { x: 0, y: 0, width: cw, height: ch };
    case 'br':
      return { x: W - cw, y: H - ch, width: cw, height: ch };
    case 'bl':
      return { x: 0, y: H - ch, width: cw, height: ch };
  }
}

function makeSegment(
  side: WallSide,
  start: PointCm,
  end: PointCm,
  inwardNormal: PointCm,
  orientation: 'horizontal' | 'vertical',
): WallSegment {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  return {
    side,
    start,
    end,
    length: Math.hypot(dx, dy),
    inwardNormal,
    orientation,
  };
}

/**
 * Returns all wall segments for the boundary.
 * Horizontal walls run left-to-right (ascending x) and vertical walls run
 * top-to-bottom (ascending y), while `inwardNormal` always points strictly into
 * the interior of the boundary.
 */
export function getWallSegments(boundary: BoundaryShape): WallSegment[] {
  const w = Math.max(0, boundary.width);
  const h = Math.max(0, boundary.height);

  if (boundary.type === 'rect') {
    return [
      makeSegment('top', { x: 0, y: 0 }, { x: w, y: 0 }, { x: 0, y: 1 }, 'horizontal'),
      makeSegment('right', { x: w, y: 0 }, { x: w, y: h }, { x: -1, y: 0 }, 'vertical'),
      makeSegment('bottom', { x: 0, y: h }, { x: w, y: h }, { x: 0, y: -1 }, 'horizontal'),
      makeSegment('left', { x: 0, y: 0 }, { x: 0, y: h }, { x: 1, y: 0 }, 'vertical'),
    ];
  }

  const norm = normalizeLShape(boundary);
  if (!norm.hasCutout) {
    return getWallSegments({ type: 'rect', width: norm.width, height: norm.height });
  }

  const { width: W, height: H, cutWidth: cw, cutHeight: ch, cutCorner } = norm;

  switch (cutCorner) {
    case 'tr':
      return [
        makeSegment('top', { x: 0, y: 0 }, { x: W - cw, y: 0 }, { x: 0, y: 1 }, 'horizontal'),
        makeSegment('inner-v', { x: W - cw, y: 0 }, { x: W - cw, y: ch }, { x: -1, y: 0 }, 'vertical'),
        makeSegment('inner-h', { x: W - cw, y: ch }, { x: W, y: ch }, { x: 0, y: 1 }, 'horizontal'),
        makeSegment('right', { x: W, y: ch }, { x: W, y: H }, { x: -1, y: 0 }, 'vertical'),
        makeSegment('bottom', { x: 0, y: H }, { x: W, y: H }, { x: 0, y: -1 }, 'horizontal'),
        makeSegment('left', { x: 0, y: 0 }, { x: 0, y: H }, { x: 1, y: 0 }, 'vertical'),
      ];
    case 'tl':
      return [
        makeSegment('top', { x: cw, y: 0 }, { x: W, y: 0 }, { x: 0, y: 1 }, 'horizontal'),
        makeSegment('right', { x: W, y: 0 }, { x: W, y: H }, { x: -1, y: 0 }, 'vertical'),
        makeSegment('bottom', { x: 0, y: H }, { x: W, y: H }, { x: 0, y: -1 }, 'horizontal'),
        makeSegment('left', { x: 0, y: ch }, { x: 0, y: H }, { x: 1, y: 0 }, 'vertical'),
        makeSegment('inner-h', { x: 0, y: ch }, { x: cw, y: ch }, { x: 0, y: 1 }, 'horizontal'),
        makeSegment('inner-v', { x: cw, y: 0 }, { x: cw, y: ch }, { x: 1, y: 0 }, 'vertical'),
      ];
    case 'br':
      return [
        makeSegment('top', { x: 0, y: 0 }, { x: W, y: 0 }, { x: 0, y: 1 }, 'horizontal'),
        makeSegment('right', { x: W, y: 0 }, { x: W, y: H - ch }, { x: -1, y: 0 }, 'vertical'),
        makeSegment('inner-h', { x: W - cw, y: H - ch }, { x: W, y: H - ch }, { x: 0, y: -1 }, 'horizontal'),
        makeSegment('inner-v', { x: W - cw, y: H - ch }, { x: W - cw, y: H }, { x: -1, y: 0 }, 'vertical'),
        makeSegment('bottom', { x: 0, y: H }, { x: W - cw, y: H }, { x: 0, y: -1 }, 'horizontal'),
        makeSegment('left', { x: 0, y: 0 }, { x: 0, y: H }, { x: 1, y: 0 }, 'vertical'),
      ];
    case 'bl':
      return [
        makeSegment('top', { x: 0, y: 0 }, { x: W, y: 0 }, { x: 0, y: 1 }, 'horizontal'),
        makeSegment('right', { x: W, y: 0 }, { x: W, y: H }, { x: -1, y: 0 }, 'vertical'),
        makeSegment('bottom', { x: cw, y: H }, { x: W, y: H }, { x: 0, y: -1 }, 'horizontal'),
        makeSegment('inner-v', { x: cw, y: H - ch }, { x: cw, y: H }, { x: 1, y: 0 }, 'vertical'),
        makeSegment('inner-h', { x: 0, y: H - ch }, { x: cw, y: H - ch }, { x: 0, y: -1 }, 'horizontal'),
        makeSegment('left', { x: 0, y: 0 }, { x: 0, y: H - ch }, { x: 1, y: 0 }, 'vertical'),
      ];
  }
}

export function getBoundaryAreaCm2(boundary: BoundaryShape): number {
  const rects = getBoundaryRects(boundary);
  return rects.reduce((sum, rect) => sum + rect.width * rect.height, 0);
}

export function getBoundaryAreaM2(boundary: BoundaryShape): number {
  return getBoundaryAreaCm2(boundary) / 10_000;
}

interface OpenRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Returns the open rectangle of points strictly deeper than `eps` inside the
 * L-shape cutout (Euclidean distance to the boundary > `eps`), or `null`.
 */
function getForbiddenCutoutOpenRect(boundary: BoundaryShape, eps: number): OpenRect | null {
  if (boundary.type === 'rect') {
    return null;
  }

  const norm = normalizeLShape(boundary);
  if (!norm.hasCutout) {
    return null;
  }

  const { width: W, height: H, cutWidth: cw, cutHeight: ch, cutCorner } = norm;
  const pad = Math.max(eps, 0) + 1;

  let rect: OpenRect;
  switch (cutCorner) {
    case 'tr':
      rect = { minX: W - cw + eps, maxX: W + pad, minY: -pad, maxY: ch - eps };
      break;
    case 'tl':
      rect = { minX: -pad, maxX: cw - eps, minY: -pad, maxY: ch - eps };
      break;
    case 'br':
      rect = { minX: W - cw + eps, maxX: W + pad, minY: H - ch + eps, maxY: H + pad };
      break;
    case 'bl':
      rect = { minX: -pad, maxX: cw - eps, minY: H - ch + eps, maxY: H + pad };
      break;
  }

  if (rect.minX >= rect.maxX || rect.minY >= rect.maxY) {
    return null;
  }
  return rect;
}

function isPointStrictlyInOpenRect(pt: PointCm, rect: OpenRect): boolean {
  return pt.x > rect.minX && pt.x < rect.maxX && pt.y > rect.minY && pt.y < rect.maxY;
}

/**
 * Exact Liang-Barsky test for whether closed segment `a -> b` intersects the
 * open rectangle `(rect.minX, rect.maxX) x (rect.minY, rect.maxY)`.
 */
function segmentIntersectsOpenRect(a: PointCm, b: PointCm, rect: OpenRect): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;

  const clip = (p: number, q: number): boolean => {
    if (p === 0) {
      return q > 0;
    }
    const r = q / p;
    if (p < 0) {
      if (r >= t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r <= t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };

  if (!clip(-dx, a.x - rect.minX)) return false;
  if (!clip(dx, rect.maxX - a.x)) return false;
  if (!clip(-dy, a.y - rect.minY)) return false;
  if (!clip(dy, rect.maxY - a.y)) return false;

  return t0 < t1;
}

/**
 * Ray-casting point-in-polygon check (strictly inside).
 */
function isPointInPolygon(pt: PointCm, poly: PointCm[]): boolean {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const pi = poly[i];
    const pj = poly[j];
    if (!pi || !pj) continue;

    const intersects =
      pi.y > pt.y !== pj.y > pt.y &&
      pt.x < ((pj.x - pi.x) * (pt.y - pi.y)) / (pj.y - pi.y) + pi.x;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Returns true if `pt` lies inside (or within `eps` cm of) the boundary.
 */
export function isPointInBoundary(pt: PointCm, boundary: BoundaryShape, eps = 0): boolean {
  const w = Math.max(0, boundary.width);
  const h = Math.max(0, boundary.height);

  if (pt.x < -eps || pt.x > w + eps || pt.y < -eps || pt.y > h + eps) {
    return false;
  }

  const forbidden = getForbiddenCutoutOpenRect(boundary, eps);
  if (forbidden && isPointStrictlyInOpenRect(pt, forbidden)) {
    return false;
  }

  return true;
}

/**
 * Returns true if the entire polygon lies inside (or within `eps` cm of) the
 * boundary. Uses exact edge-vs-cutout clipping so boxes spanning diagonally
 * across an L-shape inner corner are reliably caught as out-of-bounds.
 */
export function isPolygonInsideBoundary(
  poly: PointCm[],
  boundary: BoundaryShape,
  eps = 0,
): boolean {
  if (poly.length === 0) {
    return false;
  }

  for (const pt of poly) {
    if (!isPointInBoundary(pt, boundary, eps)) {
      return false;
    }
  }

  const forbidden = getForbiddenCutoutOpenRect(boundary, eps);
  if (!forbidden) {
    return true;
  }

  // Check if any polygon edge cuts across the forbidden cutout interior.
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    if (!a || !b) continue;
    if (segmentIntersectsOpenRect(a, b, forbidden)) {
      return false;
    }
  }

  // Check if the polygon completely engulfs the forbidden cutout region.
  const probe: PointCm = {
    x: (forbidden.minX + forbidden.maxX) / 2,
    y: (forbidden.minY + forbidden.maxY) / 2,
  };
  if (isPointInPolygon(probe, poly)) {
    return false;
  }

  return true;
}

/**
 * Clamps an opening's offset so the opening fits cleanly within its host wall
 * segment `[0, wall.length - effectiveWidth]`.
 */
export function clampOpeningOffset(
  opening: Pick<WallOpening, 'wall' | 'offset' | 'width'>,
  boundary: BoundaryShape,
): number {
  const segment = getWallSegments(boundary).find((seg) => seg.side === opening.wall);
  if (!segment) {
    return 0;
  }
  const effectiveWidth = Math.max(0, Math.min(opening.width, segment.length));
  const maxOffset = Math.max(0, segment.length - effectiveWidth);
  return Math.max(0, Math.min(opening.offset, maxOffset));
}
