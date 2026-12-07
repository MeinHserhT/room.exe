import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  getItemAabb,
  getItemCenter,
  getItemClearancePolygons,
  getItemCorners,
  getOpeningGeometry,
  isPointInBoundary,
  type BoundaryShape,
  type DoorSwing,
  type PlacedItem,
  type WallOpening,
} from './index';

function makeItem(overrides: Partial<PlacedItem> = {}): PlacedItem {
  return {
    id: 'item-1',
    presetId: 'wardrobe-120',
    category: 'storage',
    label: 'Wardrobe',
    x: 100,
    y: 50,
    width: 120,
    depth: 60,
    rotation: 0,
    color: '#94a3b8',
    ...overrides,
  };
}

describe('bounds.ts', () => {
  it('computes exact corners and AABB at 0, 90, 180, and 45 degree rotations', () => {
    const base = makeItem({ x: 100, y: 50, width: 120, depth: 60, rotation: 0 });
    assert.deepEqual(getItemCenter(base), { x: 160, y: 80 });
    assert.deepEqual(getItemCorners(base), [
      { x: 100, y: 50 },
      { x: 220, y: 50 },
      { x: 220, y: 110 },
      { x: 100, y: 110 },
    ]);
    assert.deepEqual(getItemAabb(base), {
      minX: 100,
      minY: 50,
      maxX: 220,
      maxY: 110,
      width: 120,
      height: 60,
    });

    // 90 deg clockwise around (160, 80): visual footprint becomes 60 wide x 120 tall.
    const rot90 = makeItem({ x: 100, y: 50, width: 120, depth: 60, rotation: 90 });
    const aabb90 = getItemAabb(rot90);
    assert.deepEqual(aabb90, {
      minX: 130,
      minY: 20,
      maxX: 190,
      maxY: 140,
      width: 60,
      height: 120,
    });

    // 180 deg clockwise around (160, 80): same AABB, corners inverted.
    const rot180 = makeItem({ x: 100, y: 50, width: 120, depth: 60, rotation: 180 });
    const aabb180 = getItemAabb(rot180);
    assert.deepEqual(aabb180, {
      minX: 100,
      minY: 50,
      maxX: 220,
      maxY: 110,
      width: 120,
      height: 60,
    });

    // 45 deg rotation of 100x100 square centered at (100, 100): AABB width/height = 100 * sqrt(2).
    const sq45 = makeItem({ x: 50, y: 50, width: 100, depth: 100, rotation: 45 });
    const aabb45 = getItemAabb(sq45);
    const expectedSpan = 100 * Math.SQRT2;
    assert.ok(Math.abs(aabb45.width - expectedSpan) < 1e-6);
    assert.ok(Math.abs(aabb45.height - expectedSpan) < 1e-6);
  });

  it('computes rotated clearance polygons on front/back/left/right sides', () => {
    // At rotation 0, front (+y) is [100, 220] x [110, 165].
    const item0 = makeItem({ clearance: { front: 55, back: 10 } });
    const c0 = getItemClearancePolygons(item0);
    assert.equal(c0.length, 2);
    const front0 = c0.find((c) => c.side === 'front');
    assert.deepEqual(front0?.polygon, [
      { x: 100, y: 110 },
      { x: 220, y: 110 },
      { x: 220, y: 165 },
      { x: 100, y: 165 },
    ]);

    // At rotation 90 clockwise, local +y (front) points left (-x) from x=130 to x=75.
    const item90 = makeItem({ rotation: 90, clearance: { front: 55 } });
    const c90 = getItemClearancePolygons(item90);
    assert.equal(c90.length, 1);
    const xs = c90[0]!.polygon.map((p) => p.x);
    const ys = c90[0]!.polygon.map((p) => p.y);
    assert.equal(Math.min(...xs), 75);
    assert.equal(Math.max(...xs), 130);
    assert.equal(Math.min(...ys), 20);
    assert.equal(Math.max(...ys), 140);

    // At rotation 180, local +y (front) points up (-y) from y=50 to y=-5.
    const item180 = makeItem({ rotation: 180, clearance: { front: 55 } });
    const c180 = getItemClearancePolygons(item180);
    const ys180 = c180[0]!.polygon.map((p) => p.y);
    assert.equal(Math.min(...ys180), -5);
    assert.equal(Math.max(...ys180), 50);
  });

  it('computes exact door swing arcs and polygons for all 4 swing directions', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 350, height: 400 };
    const swings: DoorSwing[] = ['in-left', 'in-right', 'out-left', 'out-right'];

    for (const swing of swings) {
      const door: WallOpening = {
        id: `door-${swing}`,
        kind: 'door',
        wall: 'top',
        offset: 100,
        width: 85,
        swing,
      };
      const geo = getOpeningGeometry(door, boundary);
      assert.ok(geo?.doorArc, `Expected doorArc for ${swing}`);
      const arc = geo.doorArc;

      assert.equal(arc.radius, 85);
      assert.ok(arc.swingPolygon.length >= 14, 'swingPolygon must approximate arc with >= 12 segments');
      assert.ok(arc.arcPath.startsWith('M '));
      assert.ok(arc.sectorPath.endsWith(' Z'));

      // Check hinge and latchClosed endpoints.
      if (swing.endsWith('-left')) {
        assert.deepEqual(arc.hinge, { x: 100, y: 0 });
        assert.deepEqual(arc.latchClosed, { x: 185, y: 0 });
      } else {
        assert.deepEqual(arc.hinge, { x: 185, y: 0 });
        assert.deepEqual(arc.latchClosed, { x: 100, y: 0 });
      }

      // Check latchOpen direction (y = +85 inward, y = -85 outward).
      if (swing.startsWith('in-')) {
        assert.equal(arc.latchOpen.y, 85);
        assert.equal(isPointInBoundary(arc.latchOpen, boundary), true);
      } else {
        assert.equal(arc.latchOpen.y, -85);
        assert.equal(isPointInBoundary(arc.latchOpen, boundary), false);
      }

      // Verify all non-hinge vertices lie on the exact quarter-circle radius.
      for (let i = 1; i < arc.swingPolygon.length; i++) {
        const pt = arc.swingPolygon[i]!;
        const r = Math.hypot(pt.x - arc.hinge.x, pt.y - arc.hinge.y);
        assert.ok(Math.abs(r - 85) < 1e-6, `Arc point ${i} radius mismatch: ${r}`);
      }
    }
  });

  it('handles vertical and L-shape inner walls for openings and returns null for missing walls', () => {
    const rect: BoundaryShape = { type: 'rect', width: 350, height: 400 };
    const win: WallOpening = { id: 'w1', kind: 'window', wall: 'right', offset: 80, width: 120 };
    const winGeo = getOpeningGeometry(win, rect);
    assert.ok(winGeo);
    assert.equal(winGeo.doorArc, undefined);
    assert.deepEqual(winGeo.start, { x: 350, y: 80 });
    assert.deepEqual(winGeo.end, { x: 350, y: 200 });

    const invalid: WallOpening = { id: 'bad', kind: 'door', wall: 'inner-v', offset: 10, width: 80 };
    assert.equal(getOpeningGeometry(invalid, rect), null);
  });

  it('produces clockwise door swing polygons across bottom, left, right, and L-shape inner-v walls', () => {
    const lShape: BoundaryShape = {
      type: 'l-shape',
      width: 360,
      height: 420,
      cutWidth: 120,
      cutHeight: 140,
      cutCorner: 'tr',
    };
    const cases: Array<{ wall: WallOpening['wall']; swing: DoorSwing }> = [
      { wall: 'bottom', swing: 'in-left' },
      { wall: 'bottom', swing: 'in-right' },
      { wall: 'left', swing: 'in-left' },
      { wall: 'left', swing: 'out-right' },
      { wall: 'right', swing: 'in-right' },
      { wall: 'inner-v', swing: 'in-left' },
    ];

    for (const c of cases) {
      const geo = getOpeningGeometry(
        { id: `d-${c.wall}-${c.swing}`, kind: 'door', wall: c.wall, offset: 20, width: 80, swing: c.swing },
        lShape,
      );
      assert.ok(geo?.doorArc);
      const poly = geo.doorArc.swingPolygon;
      let signedArea = 0;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i]!;
        const b = poly[(i + 1) % poly.length]!;
        signedArea += a.x * b.y - b.x * a.y;
      }
      assert.ok(signedArea > 0, `Expected clockwise swingPolygon on ${c.wall}/${c.swing}`);
      assert.equal(
        isPointInBoundary(geo.doorArc.latchOpen, lShape),
        c.swing.startsWith('in-'),
        `Expected latchOpen containment match for ${c.wall}/${c.swing}`,
      );
    }
  });
});
