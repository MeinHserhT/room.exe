import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  clampOpeningOffset,
  getBoundaryAreaCm2,
  getBoundaryAreaM2,
  getBoundaryPolygon,
  getBoundaryRects,
  getCutoutRect,
  getWallSegments,
  isPointInBoundary,
  isPolygonInsideBoundary,
  type BoundaryShape,
  type CornerId,
  type PointCm,
} from './index';

function signedAreaSvg(poly: PointCm[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

describe('polygon.ts', () => {
  it('computes clockwise polygon, rects, walls, and area for a rectangular boundary', () => {
    const rect: BoundaryShape = { type: 'rect', width: 350, height: 420 };
    const poly = getBoundaryPolygon(rect);
    assert.equal(poly.length, 4);
    assert.equal(signedAreaSvg(poly), 350 * 420);

    const rects = getBoundaryRects(rect);
    assert.equal(rects.length, 1);
    assert.deepEqual(rects[0], { x: 0, y: 0, width: 350, height: 420 });
    assert.equal(getCutoutRect(rect), null);

    assert.equal(getBoundaryAreaCm2(rect), 147_000);
    assert.equal(getBoundaryAreaM2(rect), 14.7);

    const walls = getWallSegments(rect);
    assert.equal(walls.length, 4);
    const bySide = new Map(walls.map((w) => [w.side, w]));
    assert.deepEqual(bySide.get('top')?.inwardNormal, { x: 0, y: 1 });
    assert.deepEqual(bySide.get('right')?.inwardNormal, { x: -1, y: 0 });
    assert.deepEqual(bySide.get('bottom')?.inwardNormal, { x: 0, y: -1 });
    assert.deepEqual(bySide.get('left')?.inwardNormal, { x: 1, y: 0 });
    assert.equal(bySide.get('top')?.length, 350);
    assert.equal(bySide.get('right')?.length, 420);
  });

  const corners: CornerId[] = ['tr', 'tl', 'br', 'bl'];
  for (const cutCorner of corners) {
    it(`builds clockwise polygon, 2 non-overlapping rects, and inward normals for l-shape (${cutCorner})`, () => {
      const boundary: BoundaryShape = {
        type: 'l-shape',
        width: 360,
        height: 420,
        cutWidth: 120,
        cutHeight: 140,
        cutCorner,
      };
      const expectedArea = 360 * 420 - 120 * 140;

      const poly = getBoundaryPolygon(boundary);
      assert.equal(poly.length, 6);
      // Positive signed area in SVG (+y-down) proves clockwise winding and exact area.
      assert.equal(signedAreaSvg(poly), expectedArea);

      const rects = getBoundaryRects(boundary);
      assert.equal(rects.length, 2);
      const rectSum = rects.reduce((acc, r) => acc + r.width * r.height, 0);
      assert.equal(rectSum, expectedArea);
      assert.equal(getBoundaryAreaCm2(boundary), expectedArea);
      assert.ok(Math.abs(getBoundaryAreaM2(boundary) - expectedArea / 10_000) < 1e-9);

      const walls = getWallSegments(boundary);
      assert.equal(walls.length, 6);

      // Stepping 1 cm along each wall's inwardNormal from its midpoint MUST be inside the boundary,
      // and stepping 1 cm outward MUST be outside.
      for (const wall of walls) {
        const mid: PointCm = {
          x: (wall.start.x + wall.end.x) / 2,
          y: (wall.start.y + wall.end.y) / 2,
        };
        const insideProbe: PointCm = {
          x: mid.x + wall.inwardNormal.x * 1,
          y: mid.y + wall.inwardNormal.y * 1,
        };
        const outsideProbe: PointCm = {
          x: mid.x - wall.inwardNormal.x * 1,
          y: mid.y - wall.inwardNormal.y * 1,
        };
        assert.equal(
          isPointInBoundary(insideProbe, boundary, 0),
          true,
          `Expected inward probe on ${cutCorner}/${wall.side} to be inside`,
        );
        assert.equal(
          isPointInBoundary(outsideProbe, boundary, 0),
          false,
          `Expected outward probe on ${cutCorner}/${wall.side} to be outside`,
        );

        // Verify ascending direction convention.
        if (wall.orientation === 'horizontal') {
          assert.ok(wall.start.x < wall.end.x, `${cutCorner}/${wall.side} should run left-to-right`);
        } else {
          assert.ok(wall.start.y < wall.end.y, `${cutCorner}/${wall.side} should run top-to-bottom`);
        }
      }
    });
  }

  it('detects a rotated polygon cutting diagonally across an L-shape inner corner even when all 4 vertices are inside', () => {
    const boundary: BoundaryShape = {
      type: 'l-shape',
      width: 360,
      height: 420,
      cutWidth: 120,
      cutHeight: 140,
      cutCorner: 'tr', // cutout is x > 240, y < 140; inner corner is (240, 140)
    };

    // Diagonal rectangle whose 4 corners are all strictly inside the L-shape arms,
    // while its top-right edge runs from (220, 100) to (280, 160) — midpoint (250, 130) is 10 cm inside cutout!
    const cuttingPoly: PointCm[] = [
      { x: 220, y: 100 }, // inside top-left arm (x=220 < 240)
      { x: 280, y: 160 }, // inside bottom arm (y=160 > 140)
      { x: 260, y: 180 }, // inside bottom arm
      { x: 200, y: 120 }, // inside top-left arm
    ];

    for (const vertex of cuttingPoly) {
      assert.equal(isPointInBoundary(vertex, boundary, 0), true);
    }
    assert.equal(isPolygonInsideBoundary(cuttingPoly, boundary, 0.5), false);

    // Shifting the diagonal box 15 cm down-left keeps it completely inside the L-shape.
    const safePoly = cuttingPoly.map((p) => ({ x: p.x - 15, y: p.y + 15 }));
    assert.equal(isPolygonInsideBoundary(safePoly, boundary, 0.5), true);
  });

  it('catches diagonal inner-corner cut-through across tl, bl, and br L-shapes', () => {
    const cases: Array<{ cutCorner: CornerId; poly: PointCm[] }> = [
      {
        // tl cutout: x < 120, y < 140; edge (140, 100) -> (80, 160) has midpoint (110, 130) inside cutout
        cutCorner: 'tl',
        poly: [
          { x: 140, y: 100 },
          { x: 160, y: 120 },
          { x: 100, y: 180 },
          { x: 80, y: 160 },
        ],
      },
      {
        // bl cutout: x < 120, y > 280; edge (80, 260) -> (140, 320) has midpoint (110, 290) inside cutout
        cutCorner: 'bl',
        poly: [
          { x: 80, y: 260 },
          { x: 100, y: 240 },
          { x: 160, y: 300 },
          { x: 140, y: 320 },
        ],
      },
      {
        // br cutout: x > 240, y > 280; edge (220, 320) -> (280, 260) has midpoint (250, 290) inside cutout
        cutCorner: 'br',
        poly: [
          { x: 220, y: 320 },
          { x: 200, y: 300 },
          { x: 260, y: 240 },
          { x: 280, y: 260 },
        ],
      },
    ];

    for (const c of cases) {
      const boundary: BoundaryShape = {
        type: 'l-shape',
        width: 360,
        height: 420,
        cutWidth: 120,
        cutHeight: 140,
        cutCorner: c.cutCorner,
      };
      for (const v of c.poly) {
        assert.equal(isPointInBoundary(v, boundary, 0), true);
      }
      assert.equal(isPolygonInsideBoundary(c.poly, boundary, 0.5), false);
    }
  });

  it('respects tolerance eps in isPointInBoundary and isPolygonInsideBoundary', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 300, height: 300 };
    assert.equal(isPointInBoundary({ x: -0.4, y: 50 }, boundary, 0.5), true);
    assert.equal(isPointInBoundary({ x: -0.6, y: 50 }, boundary, 0.5), false);

    const slightlyOver: PointCm[] = [
      { x: 200, y: 200 },
      { x: 300.4, y: 200 },
      { x: 300.4, y: 250 },
      { x: 200, y: 250 },
    ];
    assert.equal(isPolygonInsideBoundary(slightlyOver, boundary, 0.5), true);
    assert.equal(isPolygonInsideBoundary(slightlyOver, boundary, 0.2), false);
  });

  it('clamps opening offsets within host wall segments', () => {
    const rect: BoundaryShape = { type: 'rect', width: 350, height: 400 };
    assert.equal(clampOpeningOffset({ wall: 'top', offset: -20, width: 85 }, rect), 0);
    assert.equal(clampOpeningOffset({ wall: 'top', offset: 300, width: 85 }, rect), 265);
    assert.equal(clampOpeningOffset({ wall: 'top', offset: 100, width: 85 }, rect), 100);
    assert.equal(clampOpeningOffset({ wall: 'inner-h', offset: 50, width: 80 }, rect), 0);

    const lShape: BoundaryShape = {
      type: 'l-shape',
      width: 360,
      height: 420,
      cutWidth: 120,
      cutHeight: 140,
      cutCorner: 'tr',
    };
    // inner-h has length 120; opening width 80 => max offset 40
    assert.equal(clampOpeningOffset({ wall: 'inner-h', offset: 80, width: 80 }, lShape), 40);
  });
});
