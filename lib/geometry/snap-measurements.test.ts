import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  computeMeasurementRays,
  computeSnappedPosition,
  getItemAabb,
  type BoundaryShape,
  type LayoutVariant,
  type PlacedItem,
} from './index';

function makeItem(overrides: Partial<PlacedItem> = {}): PlacedItem {
  return {
    id: 'item-1',
    presetId: 'desk-120',
    category: 'work',
    label: 'Desk',
    x: 100,
    y: 100,
    width: 120,
    depth: 60,
    rotation: 0,
    color: '#94a3b8',
    ...overrides,
  };
}

describe('snap.ts', () => {
  const rect: BoundaryShape = { type: 'rect', width: 400, height: 400 };

  it('snaps to 5 cm grid in room mode and 1 cm grid in desk mode', () => {
    const item = makeItem();
    const roomSnap = computeSnappedPosition({
      item,
      rawX: 103.2,
      rawY: 147.8,
      boundary: rect,
      otherItems: [],
      mode: 'room',
    });
    assert.equal(roomSnap.x, 105);
    assert.equal(roomSnap.y, 150);
    assert.equal(roomSnap.guides.length, 0);

    const deskSnap = computeSnappedPosition({
      item,
      rawX: 103.4,
      rawY: 147.6,
      boundary: rect,
      otherItems: [],
      mode: 'desk',
    });
    assert.equal(deskSnap.x, 103);
    assert.equal(deskSnap.y, 148);
    assert.equal(deskSnap.guides.length, 0);
  });

  it('rounds to 0.5 cm with zero guides when disableSnap is true', () => {
    const item = makeItem();
    const res = computeSnappedPosition({
      item,
      rawX: 3.3,
      rawY: 2.8,
      boundary: rect,
      otherItems: [],
      mode: 'room',
      disableSnap: true,
    });
    assert.equal(res.x, 3.5);
    assert.equal(res.y, 3);
    assert.deepEqual(res.guides, []);
  });

  it('snaps to walls within 8 cm and emits wall guides (including for 90 deg rotated items)', () => {
    const item = makeItem({ width: 120, depth: 60, rotation: 0 });
    const res = computeSnappedPosition({
      item,
      rawX: 6.5,
      rawY: 334, // bottom edge at 394 -> within 8 cm of y=400 wall
      boundary: rect,
      otherItems: [],
      mode: 'room',
    });
    assert.equal(res.x, 0);
    assert.equal(res.y, 340);
    assert.equal(res.guides.length, 2);
    assert.equal(res.guides.some((g) => g.orientation === 'vertical' && g.pos === 0 && g.kind === 'wall'), true);
    assert.equal(res.guides.some((g) => g.orientation === 'horizontal' && g.pos === 400 && g.kind === 'wall'), true);

    // Rotated 90 deg item (120x60 -> visual AABB is 60x120, offsetMinX = +30).
    // Visual left edge at rawX=-24 is +6 cm from left wall x=0 => should snap visual minX to 0 (x = -30).
    const rotItem = makeItem({ width: 120, depth: 60, rotation: 90 });
    const rotRes = computeSnappedPosition({
      item: rotItem,
      rawX: -24,
      rawY: 150,
      boundary: rect,
      otherItems: [],
      mode: 'room',
    });
    const snappedAabb = getItemAabb({ ...rotItem, x: rotRes.x, y: rotRes.y });
    assert.equal(snappedAabb.minX, 0);
  });

  it('snaps to other item edges and centers within 6 cm and emits corresponding guides', () => {
    const anchor = makeItem({ id: 'anchor', x: 100, y: 100, width: 120, depth: 60 }); // centerX = 160, right = 220
    const moving = makeItem({ id: 'moving', x: 0, y: 0, width: 80, depth: 40 });

    // Edge snap: moving.minX (224) within 6 cm of anchor.maxX (220), moving.minY (104) within 6 cm of anchor.minY (100).
    const edgeSnap = computeSnappedPosition({
      item: moving,
      rawX: 224,
      rawY: 104,
      boundary: rect,
      otherItems: [anchor],
      mode: 'room',
    });
    assert.equal(edgeSnap.x, 220);
    assert.equal(edgeSnap.y, 100);
    assert.equal(edgeSnap.guides.some((g) => g.orientation === 'vertical' && g.kind === 'item-edge' && g.pos === 220), true);
    assert.equal(edgeSnap.guides.some((g) => g.orientation === 'horizontal' && g.kind === 'item-edge' && g.pos === 100), true);

    // Center snap: moving width 80 => center at rawX + 40; target anchor centerX = 160 => rawX=123 gives center 163 (dist 3 <= 6).
    const centerSnap = computeSnappedPosition({
      item: moving,
      rawX: 123,
      rawY: 220,
      boundary: rect,
      otherItems: [anchor],
      mode: 'room',
    });
    assert.equal(centerSnap.x, 120);
    assert.equal(
      centerSnap.guides.some((g) => g.orientation === 'vertical' && g.kind === 'item-center' && g.pos === 160),
      true,
    );
  });
});

describe('measurements.ts', () => {
  it('casts 4 measurement rays to walls and closer blocking items while ignoring nonBlocking rugs', () => {
    const selected = makeItem({ id: 'sel', x: 100, y: 120, width: 80, depth: 60 });
    const blockingRight = makeItem({ id: 'right-desk', x: 225.4, y: 100, width: 60, depth: 100 });
    const rugTop = makeItem({
      id: 'rug',
      x: 80,
      y: 40,
      width: 120,
      depth: 50,
      nonBlocking: true,
    });

    const variant: LayoutVariant = {
      id: 'v1',
      label: 'A',
      boundary: { type: 'rect', width: 400, height: 350 },
      openings: [],
      items: [selected, blockingRight, rugTop],
    };

    const rays = computeMeasurementRays(selected, variant);
    assert.equal(rays.length, 4);

    const byDir = new Map(rays.map((r) => [r.direction, r]));
    // Top ray ignores rugTop and reaches top wall (y=0), distance 120 cm.
    assert.equal(byDir.get('top')?.distanceCm, 120);
    assert.equal(byDir.get('top')?.targetKind, 'wall');
    // Bottom ray reaches bottom wall (y=350), distance 350 - 180 = 170 cm.
    assert.equal(byDir.get('bottom')?.distanceCm, 170);
    assert.equal(byDir.get('bottom')?.targetKind, 'wall');
    // Left ray reaches left wall (x=0), distance 100 cm.
    assert.equal(byDir.get('left')?.distanceCm, 100);
    assert.equal(byDir.get('left')?.targetKind, 'wall');
    // Right ray hits blockingRight (225.4 - 180 = 45.4 => rounded to 0.5 cm = 45.5 cm).
    assert.equal(byDir.get('right')?.distanceCm, 45.5);
    assert.equal(byDir.get('right')?.targetKind, 'item');
    assert.equal(byDir.get('right')?.targetId, 'right-desk');
  });

  it('casts accurate rays to L-shape inner walls', () => {
    const lBoundary: BoundaryShape = {
      type: 'l-shape',
      width: 360,
      height: 420,
      cutWidth: 120,
      cutHeight: 140,
      cutCorner: 'tr',
    };
    const topArmItem = makeItem({ id: 'arm', x: 50, y: 20, width: 100, depth: 80 });
    const bottomRightItem = makeItem({ id: 'br-item', x: 250, y: 200, width: 80, depth: 80 });

    const variant: LayoutVariant = {
      id: 'v1',
      label: 'L',
      boundary: lBoundary,
      openings: [],
      items: [topArmItem, bottomRightItem],
    };

    const armRays = new Map(computeMeasurementRays(topArmItem, variant).map((r) => [r.direction, r]));
    // Right ray hits inner-v at x=240 (distance 240 - 150 = 90 cm).
    assert.equal(armRays.get('right')?.distanceCm, 90);
    assert.equal(armRays.get('right')?.targetId, 'inner-v');

    const brRays = new Map(
      computeMeasurementRays(bottomRightItem, variant).map((r) => [r.direction, r]),
    );
    // Top ray hits inner-h at y=140 (distance 200 - 140 = 60 cm).
    assert.equal(brRays.get('top')?.distanceCm, 60);
    assert.equal(brRays.get('top')?.targetId, 'inner-h');
  });

  it('snaps to L-shape inner walls and returns 0 cm rays for flush placement', () => {
    const lBoundary: BoundaryShape = {
      type: 'l-shape',
      width: 360,
      height: 420,
      cutWidth: 120,
      cutHeight: 140,
      cutCorner: 'tr', // inner-v at x=240 (y in [0, 140]), inner-h at y=140 (x in [240, 360])
    };
    const item = makeItem({ id: 'cab', x: 0, y: 0, width: 80, depth: 50 });

    // Right edge at 235 (within 8 cm of inner-v x=240) snaps right edge to 240 => x = 160.
    const snapped = computeSnappedPosition({
      item,
      rawX: 155,
      rawY: 20,
      boundary: lBoundary,
      otherItems: [],
      mode: 'room',
    });
    assert.equal(snapped.x, 160);
    assert.equal(snapped.guides.some((g) => g.kind === 'wall' && g.pos === 240), true);

    const flushItem = makeItem({ id: 'flush', x: 0, y: 0, width: 100, depth: 80 });
    const variant: LayoutVariant = {
      id: 'v-flush',
      label: 'Flush',
      boundary: { type: 'rect', width: 300, height: 300 },
      openings: [],
      items: [flushItem],
    };
    const rays = new Map(computeMeasurementRays(flushItem, variant).map((r) => [r.direction, r]));
    assert.equal(rays.get('top')?.distanceCm, 0);
    assert.equal(rays.get('left')?.distanceCm, 0);
    assert.equal(rays.get('right')?.distanceCm, 200);
    assert.equal(rays.get('bottom')?.distanceCm, 220);
  });
});
