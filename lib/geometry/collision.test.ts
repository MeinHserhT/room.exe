import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  analyzeSpatialIssues,
  getItemCorners,
  getPolygonOverlap,
  polygonDistance,
  polygonsIntersect,
  type BoundaryShape,
  type LayoutVariant,
  type PlacedItem,
} from './index';

function makeItem(overrides: Partial<PlacedItem> = {}): PlacedItem {
  return {
    id: 'item-1',
    presetId: 'bed-160',
    category: 'sleep',
    label: 'Bed',
    x: 0,
    y: 0,
    width: 160,
    depth: 200,
    rotation: 0,
    color: '#94a3b8',
    ...overrides,
  };
}

function makeVariant(overrides: Partial<LayoutVariant> = {}): LayoutVariant {
  return {
    id: 'v1',
    label: 'Option A',
    boundary: { type: 'rect', width: 400, height: 450 },
    openings: [],
    items: [],
    ...overrides,
  };
}

describe('collision.ts', () => {
  it('detects SAT intersections and exact penetration depth including 45 deg rotations', () => {
    const a = getItemCorners(makeItem({ x: 0, y: 0, width: 100, depth: 100 }));
    const touching = getItemCorners(makeItem({ x: 100, y: 0, width: 100, depth: 100 }));
    const overlapping = getItemCorners(makeItem({ x: 90, y: 0, width: 100, depth: 100 }));

    assert.equal(polygonsIntersect(a, touching), false);
    assert.equal(getPolygonOverlap(a, touching), 0);
    assert.equal(polygonDistance(a, touching), 0);

    assert.equal(polygonsIntersect(a, overlapping, 0.5), true);
    assert.equal(getPolygonOverlap(a, overlapping), 10);

    // Two 45-degree rotated squares (side 100, half-diagonal ~70.71).
    const r1 = getItemCorners(makeItem({ x: 0, y: 0, width: 100, depth: 100, rotation: 45 }));
    const r2Close = getItemCorners(makeItem({ x: 130, y: 0, width: 100, depth: 100, rotation: 45 }));
    const r2Far = getItemCorners(makeItem({ x: 160, y: 0, width: 100, depth: 100, rotation: 45 }));
    assert.equal(polygonsIntersect(r1, r2Close, 0.5), true);
    assert.equal(polygonsIntersect(r1, r2Far, 0.5), false);
    assert.ok(polygonDistance(r1, r2Far) > 10);
  });

  it('reports OUT_OF_BOUNDS with 0.5 cm tolerance on rect and L-shape inner corner', () => {
    const rectBoundary: BoundaryShape = { type: 'rect', width: 300, height: 300 };
    const okVariant = makeVariant({
      boundary: rectBoundary,
      items: [makeItem({ id: 'bed', x: 140.4, y: 0, width: 160, depth: 200 })],
    });
    assert.equal(
      analyzeSpatialIssues(okVariant, 'room').some((i) => i.code === 'OUT_OF_BOUNDS'),
      false,
    );

    const oobVariant = makeVariant({
      boundary: rectBoundary,
      items: [makeItem({ id: 'bed', x: 140.8, y: 0, width: 160, depth: 200 })],
    });
    const issues = analyzeSpatialIssues(oobVariant, 'room');
    assert.equal(issues.filter((i) => i.code === 'OUT_OF_BOUNDS').length, 1);

    // Rotated item cutting across L-shape inner corner.
    const lBoundary: BoundaryShape = {
      type: 'l-shape',
      width: 360,
      height: 420,
      cutWidth: 120,
      cutHeight: 140,
      cutCorner: 'tr',
    };
    const cutItem = makeItem({
      id: 'diag',
      x: 190,
      y: 125,
      width: 100,
      depth: 30,
      rotation: 45,
    });
    const lIssues = analyzeSpatialIssues(
      makeVariant({ boundary: lBoundary, items: [cutItem] }),
      'room',
    );
    assert.equal(
      lIssues.some((i) => i.code === 'OUT_OF_BOUNDS' && i.itemIds.includes('diag')),
      true,
    );
  });

  it('enforces nonBlocking rug rules: checks OUT_OF_BOUNDS but ignores overlap, door, clearance, and walkway', () => {
    const variant = makeVariant({
      boundary: { type: 'rect', width: 350, height: 400 },
      openings: [
        { id: 'd1', kind: 'door', wall: 'top', offset: 20, width: 85, swing: 'in-left' },
      ],
      items: [
        makeItem({
          id: 'wardrobe',
          x: 200,
          y: 0,
          width: 120,
          depth: 60,
          clearance: { front: 55 },
        }),
        makeItem({
          id: 'rug-inside',
          presetId: 'rug-160',
          x: 25, // 25 cm from left wall (would trigger walkway if blocking), covers door swing & wardrobe clearance
          y: 25,
          width: 260,
          depth: 180,
          nonBlocking: true,
        }),
        makeItem({
          id: 'rug-oob',
          presetId: 'rug-160',
          x: 300,
          y: 250,
          width: 100,
          depth: 100,
          nonBlocking: true,
        }),
      ],
    });

    const issues = analyzeSpatialIssues(variant, 'room');
    // Only rug-oob should have OUT_OF_BOUNDS (plus wardrobe might have 30 cm gap to right wall at x=350 -> 350-320=30).
    assert.equal(
      issues.some((i) => i.code === 'OUT_OF_BOUNDS' && i.itemIds.includes('rug-oob')),
      true,
    );
    assert.equal(
      issues.some((i) => i.itemIds.includes('rug-inside')),
      false,
      `Expected no issues referencing rug-inside, got: ${JSON.stringify(issues)}`,
    );
  });

  it('flags ITEM_OVERLAP only when penetration exceeds 0.5 cm', () => {
    const variant = makeVariant({
      items: [
        makeItem({ id: 'a', x: 0, y: 0, width: 100, depth: 100 }),
        makeItem({ id: 'b', x: 99.6, y: 0, width: 100, depth: 100 }), // 0.4 cm overlap -> ok
        makeItem({ id: 'c', x: 0, y: 98, width: 100, depth: 100 }), // 2 cm overlap with a -> error
      ],
    });
    const overlaps = analyzeSpatialIssues(variant, 'room').filter((i) => i.code === 'ITEM_OVERLAP');
    assert.equal(overlaps.length, 1);
    assert.deepEqual(overlaps[0]?.itemIds, ['a', 'c']);
  });

  it('detects DOOR_SWING_BLOCKED for inward swings and stays clear for outward swings', () => {
    const blockedVariant = makeVariant({
      openings: [{ id: 'door-1', kind: 'door', wall: 'top', offset: 100, width: 85, swing: 'in-left' }],
      items: [makeItem({ id: 'desk', x: 110, y: 40, width: 120, depth: 60 })],
    });
    const blockedIssues = analyzeSpatialIssues(blockedVariant, 'room').filter(
      (i) => i.code === 'DOOR_SWING_BLOCKED',
    );
    assert.equal(blockedIssues.length, 1);
    assert.equal(blockedIssues[0]?.openingId, 'door-1');
    assert.deepEqual(blockedIssues[0]?.itemIds, ['desk']);

    // Same placement with outward-swinging door is clear.
    const outwardVariant = makeVariant({
      openings: [{ id: 'door-1', kind: 'door', wall: 'top', offset: 100, width: 85, swing: 'out-left' }],
      items: [makeItem({ id: 'desk', x: 110, y: 40, width: 120, depth: 60 })],
    });
    const outwardIssues = analyzeSpatialIssues(outwardVariant, 'room').filter(
      (i) => i.code === 'DOOR_SWING_BLOCKED',
    );
    assert.equal(outwardIssues.length, 0);
  });

  it('detects CLEARANCE_BLOCKED against another blocking item and against boundary walls', () => {
    const variant = makeVariant({
      boundary: { type: 'rect', width: 350, height: 300 },
      items: [
        // Wardrobe facing bottom wall with only 30 cm available vs 55 cm clearance -> wall blocked.
        makeItem({
          id: 'w-wall',
          x: 0,
          y: 210,
          width: 120,
          depth: 60,
          clearance: { front: 55 },
        }),
        // Wardrobe whose front clearance is blocked by a table 25 cm away -> item blocked.
        makeItem({
          id: 'w-item',
          x: 200,
          y: 0,
          width: 120,
          depth: 60,
          clearance: { front: 55 },
        }),
        makeItem({
          id: 'table',
          x: 200,
          y: 85,
          width: 100,
          depth: 60,
        }),
      ],
    });

    const clearanceIssues = analyzeSpatialIssues(variant, 'room').filter(
      (i) => i.code === 'CLEARANCE_BLOCKED',
    );
    assert.equal(
      clearanceIssues.some((i) => i.itemIds.length === 1 && i.itemIds[0] === 'w-wall'),
      true,
    );
    const itemBlock = clearanceIssues.find(
      (i) => i.itemIds.includes('w-item') && i.itemIds.includes('table'),
    );
    assert.ok(itemBlock);
    assert.equal(itemBlock.clearanceCm, 25);
  });

  it('enforces NARROW_WALKWAY thresholds: 4 cm flush OK, 55 cm warning, 65 cm OK, and disabled in desk mode', () => {
    // 4 cm flush from left wall + nightstand 3 cm from bed => 0 narrow walkways.
    const flushVariant = makeVariant({
      boundary: { type: 'rect', width: 400, height: 400 },
      items: [
        makeItem({ id: 'bed', x: 4, y: 0, width: 160, depth: 200 }),
        makeItem({ id: 'nightstand', x: 167, y: 0, width: 45, depth: 40 }),
      ],
    });
    assert.equal(
      analyzeSpatialIssues(flushVariant, 'room').filter((i) => i.code === 'NARROW_WALKWAY').length,
      0,
    );

    // 55 cm gap between bed and desk + 55 cm gap between bed and left wall => 2 warnings with clearanceCm = 55.
    const narrowVariant = makeVariant({
      boundary: { type: 'rect', width: 450, height: 400 },
      items: [
        makeItem({ id: 'bed', x: 55, y: 0, width: 160, depth: 200 }),
        makeItem({ id: 'desk', x: 270, y: 0, width: 180, depth: 70 }), // 270 - 215 = 55 cm, flush right wall
      ],
    });
    const narrowIssues = analyzeSpatialIssues(narrowVariant, 'room').filter(
      (i) => i.code === 'NARROW_WALKWAY',
    );
    assert.equal(narrowIssues.length, 2);
    for (const issue of narrowIssues) {
      assert.equal(issue.severity, 'warning');
      assert.equal(issue.clearanceCm, 55);
    }

    // Same layout in desk mode emits ZERO NARROW_WALKWAY issues.
    assert.equal(
      analyzeSpatialIssues(narrowVariant, 'desk').filter((i) => i.code === 'NARROW_WALKWAY').length,
      0,
    );

    // 65 cm gaps => 0 narrow walkways.
    const wideVariant = makeVariant({
      boundary: { type: 'rect', width: 500, height: 400 },
      items: [
        makeItem({ id: 'bed', x: 65, y: 0, width: 160, depth: 200 }),
        makeItem({ id: 'desk', x: 290, y: 0, width: 210, depth: 70 }), // 290 - 225 = 65 cm
      ],
    });
    assert.equal(
      analyzeSpatialIssues(wideVariant, 'room').filter((i) => i.code === 'NARROW_WALKWAY').length,
      0,
    );
  });

  it('avoids L-shape inner-corner false positives for NARROW_WALKWAY while catching real inner-wall tight gaps', () => {
    const lBoundary: BoundaryShape = {
      type: 'l-shape',
      width: 360,
      height: 420,
      cutWidth: 120,
      cutHeight: 140,
      cutCorner: 'tr', // inner-v at x=240 y in [0,140], inner-h at y=140 x in [240,360]
    };

    // Item placed in bottom-left area (x in [100, 200], y in [170, 230]):
    // diagonally close to inner corner (240, 140) (~50 cm), but does NOT face inner-v or inner-h!
    const noArtifact = makeVariant({
      boundary: lBoundary,
      items: [makeItem({ id: 'sofa', x: 100, y: 170, width: 100, depth: 60 })],
    });
    assert.equal(
      analyzeSpatialIssues(noArtifact, 'room').filter((i) => i.code === 'NARROW_WALKWAY').length,
      0,
    );

    // Item placed directly below inner-h at y=170 (30 cm gap to inner-h at y=140) => SHOULD warn 30 cm!
    const realTightGap = makeVariant({
      boundary: lBoundary,
      items: [makeItem({ id: 'desk', x: 260, y: 170, width: 100, depth: 60 })],
    });
    const warnings = analyzeSpatialIssues(realTightGap, 'room').filter(
      (i) => i.code === 'NARROW_WALKWAY',
    );
    assert.equal(warnings.length, 1);
    assert.equal(warnings[0]?.clearanceCm, 30);
  });

  it('returns zero issues for a well-spaced room layout and catches 45 deg rotated door swing collision', () => {
    const clean = makeVariant({
      boundary: { type: 'rect', width: 400, height: 420 },
      openings: [{ id: 'd1', kind: 'door', wall: 'bottom', offset: 280, width: 85, swing: 'in-right' }],
      items: [
        makeItem({ id: 'bed', x: 0, y: 0, width: 160, depth: 200 }),
        makeItem({ id: 'wardrobe', x: 280, y: 0, width: 120, depth: 60, clearance: { front: 55 } }),
      ],
    });
    assert.deepEqual(analyzeSpatialIssues(clean, 'room'), []);

    const rotatedDoorHit = makeVariant({
      boundary: { type: 'rect', width: 400, height: 420 },
      openings: [{ id: 'd1', kind: 'door', wall: 'top', offset: 150, width: 85, swing: 'in-left' }],
      items: [
        makeItem({ id: 'chair', x: 145, y: 45, width: 65, depth: 65, rotation: 45 }),
      ],
    });
    assert.equal(
      analyzeSpatialIssues(rotatedDoorHit, 'room').some((i) => i.code === 'DOOR_SWING_BLOCKED'),
      true,
    );
  });
});
