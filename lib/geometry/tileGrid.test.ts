import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  BASE_GRID_CM,
  DEFAULT_GRID_STEP_CM,
  evaluateVolumetricPlacement,
  findNearestValidTilePlacement,
  getDoorBlockedTiles,
  getFootprintAtTile,
  getItemAabb,
  getItemEffectiveTileSize,
  getItemFootprint,
  getRoomGridDimensions,
  GRID_CELL_CM,
  GRID_STEP_OPTIONS,
  isTileInsideRoom,
  itemToTileTopLeft,
  normalizeQuarterRotation,
  quantizeBoundaryToGrid,
  quantizeCmToStep,
  quantizeSizeToGrid,
  snapCoordToGridStep,
  tileKey,
  tileTopLeftToItemXY,
  type BoundaryShape,
  type CornerId,
  type PlacedItem,
  type QuarterRotation,
  type WallOpening,
} from './index';

function makeItem(overrides: Partial<PlacedItem> = {}): PlacedItem {
  return {
    id: 'item-1',
    presetId: 'desk-120',
    category: 'work',
    label: 'Desk',
    x: 0,
    y: 0,
    width: 125,
    depth: 75,
    rotation: 0,
    color: '#94a3b8',
    ...overrides,
  };
}

describe('tileGrid.ts', () => {
  it('exposes multi-scale grid constants and canonical tileKey formatting', () => {
    assert.equal(BASE_GRID_CM, 5);
    assert.equal(GRID_CELL_CM, 25);
    assert.deepEqual(GRID_STEP_OPTIONS, [5, 10, 25]);
    assert.equal(DEFAULT_GRID_STEP_CM, 5);
    assert.equal(tileKey(0, 0), '0,0');
    assert.equal(tileKey(7, 12), '7,12');
    assert.equal(tileKey(-1, 3), '-1,3');
  });

  it('normalizes arbitrary angles to nearest 90-degree quarter rotation', () => {
    assert.equal(normalizeQuarterRotation(0), 0);
    assert.equal(normalizeQuarterRotation(44), 0);
    assert.equal(normalizeQuarterRotation(45), 90);
    assert.equal(normalizeQuarterRotation(90), 90);
    assert.equal(normalizeQuarterRotation(134), 90);
    assert.equal(normalizeQuarterRotation(135), 180);
    assert.equal(normalizeQuarterRotation(225), 270);
    assert.equal(normalizeQuarterRotation(315), 0);
    assert.equal(normalizeQuarterRotation(360), 0);
    assert.equal(normalizeQuarterRotation(450), 90);
    assert.equal(normalizeQuarterRotation(-90), 270);
    assert.equal(normalizeQuarterRotation(-180), 180);
    assert.equal(normalizeQuarterRotation(-45), 0);
    assert.equal(normalizeQuarterRotation(-46), 270);
    assert.equal(normalizeQuarterRotation(Number.NaN), 0);
  });

  it('quantizes values with quantizeCmToStep across 5 / 10 / 25 cm steps and clamps cleanly', () => {
    assert.equal(quantizeCmToStep(123), 125);
    assert.equal(quantizeCmToStep(122), 120);
    assert.equal(quantizeCmToStep(123, 10), 120);
    assert.equal(quantizeCmToStep(126, 10), 130);
    assert.equal(quantizeCmToStep(123, 25), 125);
    assert.equal(quantizeCmToStep(12, 5, 20, 2000), 20);
    assert.equal(quantizeCmToStep(2005, 5, 20, 2000), 2000);
    assert.equal(quantizeCmToStep(104, 5, 0, 103), 100);
    assert.equal(quantizeCmToStep(-50, 5, 0), 0);
    assert.equal(quantizeCmToStep(Number.NaN, 5, 20), 20);
  });

  it('snaps coordinates on 5 / 10 / 25 cm grids and snaps wall-flush for odd-5cm items', () => {
    // Plain grid snapping without wall candidates
    assert.equal(snapCoordToGridStep(123, 75, 5), 125);
    assert.equal(snapCoordToGridStep(122, 75, 5), 120);
    assert.equal(snapCoordToGridStep(124, 75, 10), 120);
    assert.equal(snapCoordToGridStep(126, 75, 10), 130);
    assert.equal(snapCoordToGridStep(137, 75, 25), 125);
    assert.equal(snapCoordToGridStep(138, 75, 25), 150);

    // 75 cm item against 425 cm wall (flush minX = 350) and 400 cm wall (flush minX = 325) on 10 cm step
    assert.equal(snapCoordToGridStep(348, 75, 10, [0, 425]), 350);
    assert.equal(snapCoordToGridStep(324, 75, 10, [0, 400]), 325);
    assert.equal(snapCoordToGridStep(326, 75, 10, [0, 400]), 325);
    // Closer to 320 grid line than 325 wall-flush -> stays on 320
    assert.equal(snapCoordToGridStep(321, 75, 10, [0, 400]), 320);

    // 80 cm item against 425 cm wall (flush minX = 345) on 10 cm and 25 cm steps
    assert.equal(snapCoordToGridStep(344, 80, 10, [0, 425]), 345);
    assert.equal(snapCoordToGridStep(346, 80, 10, [0, 425]), 345);
    assert.equal(snapCoordToGridStep(342, 80, 25, [0, 425]), 345);
    // Tie at midpoint between grid (325) and wall-flush (345) within 25 * 0.6 = 15 prefers wall-flush
    assert.equal(snapCoordToGridStep(335, 80, 25, [0, 425]), 345);
    // Far from wall (310): outside 25 * 0.6 = 15 threshold -> stays on 300
    assert.equal(snapCoordToGridStep(310, 80, 25, [0, 425]), 300);

    // Inner L-shape wall at 225 cm: item left edge snaps flush to 225 even on 10 cm step
    assert.equal(snapCoordToGridStep(226, 75, 10, [0, 225, 425]), 225);
    assert.equal(snapCoordToGridStep(224, 75, 10, [0, 225, 425]), 225);

    // Guard non-finite inputs
    assert.equal(snapCoordToGridStep(Number.NaN, 75, 10, [0, 425]), 0);
  });

  it('keeps quantizeSizeToGrid backward-compatible at 25 cm default and supports custom cellCm', () => {
    assert.equal(quantizeSizeToGrid(120), 125);
    assert.equal(quantizeSizeToGrid(60), 50);
    assert.equal(quantizeSizeToGrid(63), 75);
    assert.equal(quantizeSizeToGrid(5), 25);
    assert.equal(quantizeSizeToGrid(-100), 25);
    assert.equal(quantizeSizeToGrid(40, 3), 75);
    assert.equal(quantizeSizeToGrid(500, 1, 10), 250);
    assert.equal(quantizeSizeToGrid(Number.POSITIVE_INFINITY, 2), 50);

    // Explicit 5 cm cellCm
    assert.equal(quantizeSizeToGrid(123, 4, 400, BASE_GRID_CM), 125);
    assert.equal(quantizeSizeToGrid(12, 4, 400, BASE_GRID_CM), 20);
  });

  it('quantizes rect and L-shape boundaries at 5 cm default and 25 cm explicit while preserving >= 75 cm arm clearance', () => {
    // Default 5 cm quantization
    const rect5 = quantizeBoundaryToGrid({ type: 'rect', width: 362, height: 418 });
    assert.deepEqual(rect5, { type: 'rect', width: 360, height: 420 });

    const lNormal5 = quantizeBoundaryToGrid({
      type: 'l-shape',
      width: 362,
      height: 418,
      cutWidth: 118,
      cutHeight: 142,
      cutCorner: 'tr',
    });
    assert.deepEqual(lNormal5, {
      type: 'l-shape',
      width: 360,
      height: 420,
      cutWidth: 120,
      cutHeight: 140,
      cutCorner: 'tr',
    });

    // Cutout too large -> clamped so remaining arm width/height is >= 75 cm (15 base cells)
    const lTight5 = quantizeBoundaryToGrid({
      type: 'l-shape',
      width: 200,
      height: 200,
      cutWidth: 175,
      cutHeight: 180,
      cutCorner: 'bl',
    });
    assert.equal(lTight5.type, 'l-shape');
    if (lTight5.type === 'l-shape') {
      assert.equal(lTight5.width, 200);
      assert.equal(lTight5.height, 200);
      assert.equal(lTight5.cutWidth, 125);
      assert.equal(lTight5.cutHeight, 125);
      assert.ok(lTight5.width - lTight5.cutWidth >= 75);
      assert.ok(lTight5.height - lTight5.cutHeight >= 75);
    }

    // Explicit 25 cm legacy quantization
    const rect25 = quantizeBoundaryToGrid({ type: 'rect', width: 360, height: 420 }, GRID_CELL_CM);
    assert.deepEqual(rect25, { type: 'rect', width: 350, height: 425 });

    const lTiny25 = quantizeBoundaryToGrid(
      {
        type: 'l-shape',
        width: 60,
        height: 70,
        cutWidth: 50,
        cutHeight: 50,
        cutCorner: 'tl',
      },
      GRID_CELL_CM,
    );
    assert.deepEqual(lTiny25, {
      type: 'l-shape',
      width: 100,
      height: 100,
      cutWidth: 25,
      cutHeight: 25,
      cutCorner: 'tl',
    });
  });

  it('computes room grid dimensions and tile containment at default 5 cm and explicit 25 cm', () => {
    const rect: BoundaryShape = { type: 'rect', width: 350, height: 400 };
    assert.deepEqual(getRoomGridDimensions(rect), { cols: 70, rows: 80 });
    assert.deepEqual(getRoomGridDimensions(rect, GRID_CELL_CM), { cols: 14, rows: 16 });

    assert.equal(isTileInsideRoom(0, 0, rect), true);
    assert.equal(isTileInsideRoom(69, 79, rect), true);
    assert.equal(isTileInsideRoom(70, 0, rect), false);
    assert.equal(isTileInsideRoom(0, 80, rect), false);
    assert.equal(isTileInsideRoom(-1, 0, rect), false);
    assert.equal(isTileInsideRoom(1.5, 2, rect), false);

    assert.equal(isTileInsideRoom(13, 15, rect, GRID_CELL_CM), true);
    assert.equal(isTileInsideRoom(14, 0, rect, GRID_CELL_CM), false);
  });

  const lCornerCases: Array<{
    corner: CornerId;
    insideTiles: Array<[number, number]>;
    cutoutTiles: Array<[number, number]>;
  }> = [
    {
      corner: 'tr',
      insideTiles: [
        [44, 0],
        [44, 29],
        [45, 30],
        [69, 30],
        [0, 84],
      ],
      cutoutTiles: [
        [45, 0],
        [69, 0],
        [45, 29],
        [69, 29],
      ],
    },
    {
      corner: 'tl',
      insideTiles: [
        [25, 0],
        [25, 29],
        [24, 30],
        [0, 30],
        [69, 84],
      ],
      cutoutTiles: [
        [0, 0],
        [24, 0],
        [0, 29],
        [24, 29],
      ],
    },
    {
      corner: 'br',
      insideTiles: [
        [45, 54],
        [69, 54],
        [44, 55],
        [44, 84],
        [0, 0],
      ],
      cutoutTiles: [
        [45, 55],
        [69, 55],
        [45, 84],
        [69, 84],
      ],
    },
    {
      corner: 'bl',
      insideTiles: [
        [0, 54],
        [24, 54],
        [25, 55],
        [25, 84],
        [69, 0],
      ],
      cutoutTiles: [
        [0, 55],
        [24, 55],
        [0, 84],
        [24, 84],
      ],
    },
  ];

  for (const tc of lCornerCases) {
    it(`checks 5 cm tile containment for L-shape (${tc.corner})`, () => {
      const boundary: BoundaryShape = {
        type: 'l-shape',
        width: 350, // 70 cols at 5 cm
        height: 425, // 85 rows at 5 cm
        cutWidth: 125, // 25 cols
        cutHeight: 150, // 30 rows
        cutCorner: tc.corner,
      };
      assert.deepEqual(getRoomGridDimensions(boundary), { cols: 70, rows: 85 });

      for (const [col, row] of tc.insideTiles) {
        assert.equal(
          isTileInsideRoom(col, row, boundary),
          true,
          `Expected (${col},${row}) inside ${tc.corner}`,
        );
      }
      for (const [col, row] of tc.cutoutTiles) {
        assert.equal(
          isTileInsideRoom(col, row, boundary),
          false,
          `Expected (${col},${row}) excluded in ${tc.corner} cutout`,
        );
      }
    });
  }

  it('handles non-grid-aligned L-shape seam tiles accurately at 25 cm and 5 cm', () => {
    const unquantized: BoundaryShape = {
      type: 'l-shape',
      width: 350,
      height: 420,
      cutWidth: 120,
      cutHeight: 140,
      cutCorner: 'tr',
    };
    // At 25 cm: tile (0, 5) crosses y=140 seam inside room; tile (9, 5) enters cutout [230,350]x[0,140]
    assert.equal(isTileInsideRoom(0, 5, unquantized, GRID_CELL_CM), true);
    assert.equal(isTileInsideRoom(8, 5, unquantized, GRID_CELL_CM), true);
    assert.equal(isTileInsideRoom(9, 5, unquantized, GRID_CELL_CM), false);
    assert.equal(isTileInsideRoom(0, 16, unquantized, GRID_CELL_CM), false);

    // At 5 cm: x=230 is col 46, y=140 is row 28
    assert.equal(isTileInsideRoom(45, 27, unquantized), true);
    assert.equal(isTileInsideRoom(46, 27, unquantized), false);
    assert.equal(isTileInsideRoom(46, 28, unquantized), true);
  });

  it('computes effective tile sizes across quarter-turn rotations at 5 cm and 25 cm', () => {
    assert.deepEqual(getItemEffectiveTileSize({ width: 125, depth: 75, rotation: 0 }), {
      cols: 25,
      rows: 15,
      effWidthCm: 125,
      effDepthCm: 75,
    });
    assert.deepEqual(getItemEffectiveTileSize({ width: 125, depth: 75, rotation: 90 }), {
      cols: 15,
      rows: 25,
      effWidthCm: 75,
      effDepthCm: 125,
    });
    assert.deepEqual(getItemEffectiveTileSize({ width: 140, depth: 65, rotation: 270 }), {
      cols: 13,
      rows: 28,
      effWidthCm: 65,
      effDepthCm: 140,
    });
    assert.deepEqual(
      getItemEffectiveTileSize({ width: 150, depth: 75, rotation: 270 }, GRID_CELL_CM),
      {
        cols: 3,
        rows: 6,
        effWidthCm: 75,
        effDepthCm: 150,
      },
    );
  });

  it('prevents half-tile drift on rotated 90/270 items at 5 cm and 25 cm with 0 cm AABB error', () => {
    const sizes: Array<[number, number]> = [
      [125, 75],
      [150, 75],
      [150, 225],
      [100, 125],
      [75, 40], // odd x even in 5 cm cells (15x8 -> 8x15, half-cell offset 17.5 cm)
      [135, 65],
      [25, 20],
    ];
    const rotations: QuarterRotation[] = [0, 90, 180, 270];

    for (const [width, depth] of sizes) {
      for (const rotation of rotations) {
        const col = 7;
        const row = 9;
        const { x, y } = tileTopLeftToItemXY(col, row, width, depth, rotation);
        const { cols, rows } = getItemEffectiveTileSize({ width, depth, rotation });
        const aabb = getItemAabb({ x, y, width, depth, rotation });

        assert.equal(Math.abs(aabb.minX - col * BASE_GRID_CM), 0);
        assert.equal(Math.abs(aabb.minY - row * BASE_GRID_CM), 0);
        assert.equal(Math.abs(aabb.maxX - (col + cols) * BASE_GRID_CM), 0);
        assert.equal(Math.abs(aabb.maxY - (row + rows) * BASE_GRID_CM), 0);

        const roundTrip = itemToTileTopLeft({ x, y, width, depth, rotation });
        assert.deepEqual(roundTrip, { col, row });
      }
    }

    // Explicit 25 cm round-trip check
    const { x, y } = tileTopLeftToItemXY(3, 4, 150, 75, 90, GRID_CELL_CM);
    const aabb25 = getItemAabb({ x, y, width: 150, depth: 75, rotation: 90 });
    assert.equal(aabb25.minX, 75);
    assert.equal(aabb25.minY, 100);
    assert.equal(aabb25.maxX, 150);
    assert.equal(aabb25.maxY, 250);
    assert.deepEqual(
      itemToTileTopLeft({ x, y, width: 150, depth: 75, rotation: 90 }, GRID_CELL_CM),
      { col: 3, row: 4 },
    );
  });

  it('builds footprints with cellCm via getFootprintAtTile and getItemFootprint', () => {
    const fp = getFootprintAtTile(2, 3, 2, 3);
    assert.equal(fp.col, 2);
    assert.equal(fp.row, 3);
    assert.equal(fp.cols, 2);
    assert.equal(fp.rows, 3);
    assert.equal(fp.cellCm, BASE_GRID_CM);
    assert.equal(fp.cells.length, 6);

    const { x, y } = tileTopLeftToItemXY(5, 10, 150, 75, 90);
    const rotatedItem = makeItem({ x, y, width: 150, depth: 75, rotation: 90 });
    const itemFp = getItemFootprint(rotatedItem);
    assert.equal(itemFp.col, 5);
    assert.equal(itemFp.row, 10);
    assert.equal(itemFp.cols, 15);
    assert.equal(itemFp.rows, 30);
    assert.equal(itemFp.cellCm, 5);
    assert.equal(itemFp.cells.length, 450);

    const itemFp25 = getItemFootprint(rotatedItem, GRID_CELL_CM);
    assert.equal(itemFp25.col, 1);
    assert.equal(itemFp25.row, 2);
    assert.equal(itemFp25.cols, 3);
    assert.equal(itemFp25.rows, 6);
    assert.equal(itemFp25.cellCm, 25);
  });

  it('marks interior inward door swing tiles blocked at 5 cm precision without blocking adjacent grazing tiles', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 350, height: 400 };
    // Top wall door: x in [25, 100] (cols 5..19), width 75 cm (15 base cells), swings inward (y in [0, 75], rows 0..14).
    const door: WallOpening = {
      id: 'd1',
      kind: 'door',
      wall: 'top',
      offset: 25,
      width: 75,
      swing: 'in-left',
    };

    const blocked = getDoorBlockedTiles([door], boundary);
    // Interior swing cells must be blocked.
    assert.equal(blocked.has('5,0'), true);
    assert.equal(blocked.has('10,0'), true);
    assert.equal(blocked.has('19,0'), true);
    assert.equal(blocked.has('5,14'), true);
    assert.equal(blocked.has('10,10'), true);

    // Corner outside the quarter-circle arc (x=[95,100], y=[70,75]) is NOT blocked at 5 cm precision!
    assert.equal(blocked.has('19,14'), false);

    // Adjacent flush wall tiles grazing x=25 (col 4), x=100 (col 20), and y=75 (row 15) MUST NOT be blocked.
    assert.equal(blocked.has('4,0'), false);
    assert.equal(blocked.has('4,5'), false);
    assert.equal(blocked.has('20,0'), false);
    assert.equal(blocked.has('5,15'), false);
    assert.equal(blocked.has('10,15'), false);

    // Backward-compatible 25 cm check
    const blocked25 = getDoorBlockedTiles([door], boundary, GRID_CELL_CM);
    assert.equal(blocked25.has('1,0'), true);
    assert.equal(blocked25.has('0,0'), false);
    assert.equal(blocked25.has('4,0'), false);
    assert.equal(blocked25.has('1,3'), false);
  });

  it('ignores outward doors, windows, and outlets in getDoorBlockedTiles', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 350, height: 400 };
    const openings: WallOpening[] = [
      { id: 'd-out-l', kind: 'door', wall: 'top', offset: 25, width: 75, swing: 'out-left' },
      { id: 'd-out-r', kind: 'door', wall: 'bottom', offset: 50, width: 75, swing: 'out-right' },
      { id: 'win-1', kind: 'window', wall: 'right', offset: 50, width: 125 },
      { id: 'out-1', kind: 'outlet', wall: 'left', offset: 100, width: 25 },
    ];

    const blocked = getDoorBlockedTiles(openings, boundary);
    assert.equal(blocked.size, 0);
  });

  it('detects inward door swing blocked tiles on L-shape inner walls at 5 cm precision', () => {
    const lShape: BoundaryShape = {
      type: 'l-shape',
      width: 350,
      height: 425,
      cutWidth: 125,
      cutHeight: 150,
      cutCorner: 'tr',
    };
    // inner-v runs along x = 225 (col 45) from y = 0 to y = 150 with inwardNormal = (-1, 0).
    const innerDoor: WallOpening = {
      id: 'd-inner',
      kind: 'door',
      wall: 'inner-v',
      offset: 25,
      width: 75,
      swing: 'in-left',
    };

    const blocked = getDoorBlockedTiles([innerDoor], lShape);
    // Tile (44, 5) is [220, 225] x [25, 30], directly inside the inward swing.
    assert.equal(blocked.has('44,5'), true);
    assert.equal(blocked.has('35,5'), true);
    assert.equal(blocked.has('44,10'), true);
    // Cutout tile (45, 5) is outside room and never included.
    assert.equal(blocked.has('45,5'), false);
    // Grazing tile (44, 4) above y=25 is not blocked.
    assert.equal(blocked.has('44,4'), false);
  });

  it('returns preferred tile immediately in findNearestValidTilePlacement when unobstructed', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 250, height: 250 };
    const item = makeItem({ id: 'chair', width: 50, depth: 50, rotation: 0 });

    const found = findNearestValidTilePlacement({
      item,
      preferredCol: 15,
      preferredRow: 20,
      boundary,
      otherItems: [],
      openings: [],
    });

    assert.ok(found);
    assert.equal(found.col, 15);
    assert.equal(found.row, 20);
    assert.equal(found.x, 75);
    assert.equal(found.y, 100);
    assert.equal(found.footprint.cellCm, 5);
    assert.equal(found.footprint.cells.length, 100);
  });

  it('spirals around occupied furniture, door swings, and L-shape cutouts to find nearest valid 5 cm placement', () => {
    const boundary: BoundaryShape = {
      type: 'l-shape',
      width: 200, // 40 cols at 5 cm
      height: 200, // 40 rows at 5 cm
      cutWidth: 75, // 15 cols -> cutout cols 25..39, rows 0..14
      cutHeight: 75,
      cutCorner: 'tr',
    };
    const openings: WallOpening[] = [
      { id: 'd1', kind: 'door', wall: 'top', offset: 0, width: 75, swing: 'in-left' },
    ];
    // Occupy x=[75, 125], y=[0, 75] (cols 15..24, rows 0..14)
    const blocker = makeItem({ id: 'blk', x: 75, y: 0, width: 50, depth: 75, rotation: 0 });
    const probe = makeItem({ id: 'probe', width: 50, depth: 50, rotation: 0 }); // 10x10 cells

    // Preferred (15, 0) is occupied; nearest open 10x10 is (15, 15) at Manhattan distance 15!
    const found = findNearestValidTilePlacement({
      item: probe,
      preferredCol: 15,
      preferredRow: 0,
      boundary,
      otherItems: [blocker],
      openings,
    });

    assert.ok(found);
    assert.equal(found.col, 15);
    assert.equal(found.row, 15);
    assert.equal(found.x, 75);
    assert.equal(found.y, 75);

    const check = evaluateVolumetricPlacement({
      item: probe,
      minXCm: found.col * BASE_GRID_CM,
      minYCm: found.row * BASE_GRID_CM,
      boundary,
      otherItems: [blocker],
      openings,
    });
    assert.equal(check.valid, true);
  });

  it('respects maxRadius and returns null when no valid placement exists', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 100, height: 100 }; // 20x20 base cells
    // Fill x=[0, 75], y=[0, 100] (15x20), leaving only cols 15..19 free.
    const bigBlocker = makeItem({ id: 'blk', x: 0, y: 0, width: 75, depth: 100, rotation: 0 });
    const smallItem = makeItem({ id: 's', width: 25, depth: 25, rotation: 0 });

    // Preferred (0, 0) needs col=15 -> Manhattan distance 15.
    const tooTight = findNearestValidTilePlacement({
      item: smallItem,
      preferredCol: 0,
      preferredRow: 0,
      boundary,
      otherItems: [bigBlocker],
      openings: [],
      maxRadius: 14,
    });
    assert.equal(tooTight, null);

    const exactRadius = findNearestValidTilePlacement({
      item: smallItem,
      preferredCol: 0,
      preferredRow: 0,
      boundary,
      otherItems: [bigBlocker],
      openings: [],
      maxRadius: 15,
    });
    assert.ok(exactRadius);
    assert.equal(exactRadius.col, 15);
    assert.equal(exactRadius.row, 0);

    const tooBig = findNearestValidTilePlacement({
      item: makeItem({ id: 'm', width: 50, depth: 50, rotation: 0 }),
      preferredCol: 0,
      preferredRow: 0,
      boundary,
      otherItems: [bigBlocker],
      openings: [],
    });
    assert.equal(tooBig, null);

    const oversized = findNearestValidTilePlacement({
      item: makeItem({ id: 'xl', width: 150, depth: 50, rotation: 0 }),
      preferredCol: 0,
      preferredRow: 0,
      boundary,
      otherItems: [],
      openings: [],
    });
    assert.equal(oversized, null);
  });

  it('handles rotated odd x even items and far out-of-bounds preferred coords in findNearestValidTilePlacement', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 250, height: 250 }; // 50x50 base cells
    const rotatedDesk = makeItem({ id: 'd', width: 150, depth: 75, rotation: 270 }); // eff 75x150 (15x30 cells)

    const found = findNearestValidTilePlacement({
      item: rotatedDesk,
      preferredCol: 500,
      preferredRow: 500,
      boundary,
      otherItems: [],
      openings: [],
    });

    assert.ok(found);
    assert.equal(found.col, 35);
    assert.equal(found.row, 20);

    const aabb = getItemAabb({
      x: found.x,
      y: found.y,
      width: rotatedDesk.width,
      depth: rotatedDesk.depth,
      rotation: rotatedDesk.rotation,
    });
    assert.equal(aabb.minX, 175);
    assert.equal(aabb.minY, 100);
    assert.equal(aabb.maxX, 250);
    assert.equal(aabb.maxY, 250);
  });
});
