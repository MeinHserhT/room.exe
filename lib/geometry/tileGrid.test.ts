import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  evaluateTilePlacement,
  findNearestValidTilePlacement,
  formatTileDimensions,
  getDoorBlockedTiles,
  getFootprintAtTile,
  getItemAabb,
  getItemEffectiveTileSize,
  getItemFootprint,
  getOccupiedTileSet,
  getRoomFloorTiles,
  getRoomGridDimensions,
  GRID_CELL_CM,
  isTileInsideRoom,
  itemToTileTopLeft,
  normalizeQuarterRotation,
  quantizeBoundaryToGrid,
  quantizeSizeToGrid,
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
  it('exposes 25 cm cell size and canonical tileKey formatting', () => {
    assert.equal(GRID_CELL_CM, 25);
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

  it('quantizes sizes to 25 cm multiples respecting minCells and maxCells', () => {
    assert.equal(quantizeSizeToGrid(120), 125);
    assert.equal(quantizeSizeToGrid(60), 50);
    assert.equal(quantizeSizeToGrid(63), 75);
    assert.equal(quantizeSizeToGrid(5), 25);
    assert.equal(quantizeSizeToGrid(-100), 25);
    assert.equal(quantizeSizeToGrid(40, 3), 75);
    assert.equal(quantizeSizeToGrid(500, 1, 10), 250);
    assert.equal(quantizeSizeToGrid(Number.POSITIVE_INFINITY, 2), 50);
  });

  it('quantizes rect and L-shape boundaries while preserving >= 75 cm L-shape arm clearance', () => {
    const rect = quantizeBoundaryToGrid({ type: 'rect', width: 360, height: 420 });
    assert.deepEqual(rect, { type: 'rect', width: 350, height: 425 });

    const lNormal = quantizeBoundaryToGrid({
      type: 'l-shape',
      width: 360,
      height: 420,
      cutWidth: 120,
      cutHeight: 140,
      cutCorner: 'tr',
    });
    assert.deepEqual(lNormal, {
      type: 'l-shape',
      width: 350,
      height: 425,
      cutWidth: 125,
      cutHeight: 150,
      cutCorner: 'tr',
    });

    // Cutout too large -> clamped so remaining arm width/height is >= 75 cm (3 cells).
    const lTight = quantizeBoundaryToGrid({
      type: 'l-shape',
      width: 200,
      height: 200,
      cutWidth: 175,
      cutHeight: 180,
      cutCorner: 'bl',
    });
    assert.equal(lTight.type, 'l-shape');
    if (lTight.type === 'l-shape') {
      assert.equal(lTight.width, 200);
      assert.equal(lTight.height, 200);
      assert.equal(lTight.cutWidth, 125);
      assert.equal(lTight.cutHeight, 125);
      assert.ok(lTight.width - lTight.cutWidth >= 75);
      assert.ok(lTight.height - lTight.cutHeight >= 75);
    }

    // Tiny L-shape enlarged to minimum valid 100x100 with 25x25 cutout (75 cm clearance).
    const lTiny = quantizeBoundaryToGrid({
      type: 'l-shape',
      width: 60,
      height: 70,
      cutWidth: 50,
      cutHeight: 50,
      cutCorner: 'tl',
    });
    assert.deepEqual(lTiny, {
      type: 'l-shape',
      width: 100,
      height: 100,
      cutWidth: 25,
      cutHeight: 25,
      cutCorner: 'tl',
    });
  });

  it('computes room grid dimensions and floor tiles for rectangular rooms', () => {
    const rect: BoundaryShape = { type: 'rect', width: 350, height: 400 };
    assert.deepEqual(getRoomGridDimensions(rect), { cols: 14, rows: 16 });

    const tiles = getRoomFloorTiles(rect);
    assert.equal(tiles.length, 14 * 16);
    assert.deepEqual(tiles[0], { col: 0, row: 0 });
    assert.deepEqual(tiles[tiles.length - 1], { col: 13, row: 15 });

    assert.equal(isTileInsideRoom(0, 0, rect), true);
    assert.equal(isTileInsideRoom(13, 15, rect), true);
    assert.equal(isTileInsideRoom(14, 0, rect), false);
    assert.equal(isTileInsideRoom(0, 16, rect), false);
    assert.equal(isTileInsideRoom(-1, 0, rect), false);
    assert.equal(isTileInsideRoom(0, -1, rect), false);
    assert.equal(isTileInsideRoom(1.5, 2, rect), false);
  });

  const lCornerCases: Array<{
    corner: CornerId;
    insideTiles: Array<[number, number]>;
    cutoutTiles: Array<[number, number]>;
  }> = [
    {
      corner: 'tr',
      insideTiles: [
        [8, 0],
        [8, 5],
        [9, 6],
        [13, 6],
        [0, 16],
      ],
      cutoutTiles: [
        [9, 0],
        [13, 0],
        [9, 5],
        [13, 5],
      ],
    },
    {
      corner: 'tl',
      insideTiles: [
        [5, 0],
        [5, 5],
        [4, 6],
        [0, 6],
        [13, 16],
      ],
      cutoutTiles: [
        [0, 0],
        [4, 0],
        [0, 5],
        [4, 5],
      ],
    },
    {
      corner: 'br',
      insideTiles: [
        [9, 10],
        [13, 10],
        [8, 11],
        [8, 16],
        [0, 0],
      ],
      cutoutTiles: [
        [9, 11],
        [13, 11],
        [9, 16],
        [13, 16],
      ],
    },
    {
      corner: 'bl',
      insideTiles: [
        [0, 10],
        [4, 10],
        [5, 11],
        [5, 16],
        [13, 0],
      ],
      cutoutTiles: [
        [0, 11],
        [4, 11],
        [0, 16],
        [4, 16],
      ],
    },
  ];

  for (const tc of lCornerCases) {
    it(`checks tile containment and exact floor tile count for L-shape (${tc.corner})`, () => {
      const boundary: BoundaryShape = {
        type: 'l-shape',
        width: 350, // 14 cols
        height: 425, // 17 rows
        cutWidth: 125, // 5 cols
        cutHeight: 150, // 6 rows
        cutCorner: tc.corner,
      };
      assert.deepEqual(getRoomGridDimensions(boundary), { cols: 14, rows: 17 });
      const tiles = getRoomFloorTiles(boundary);
      assert.equal(tiles.length, 14 * 17 - 5 * 6);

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

  it('handles non-25cm-aligned L-shape seam tiles accurately', () => {
    // Cutout [230, 350] x [0, 140]; seam sits at y = 140 inside row 5 ([125, 150]).
    const unquantized: BoundaryShape = {
      type: 'l-shape',
      width: 350,
      height: 420,
      cutWidth: 120,
      cutHeight: 140,
      cutCorner: 'tr',
    };
    // Tile (0, 5) is [0, 25] x [125, 150] — crosses y=140 seam, fully inside room.
    assert.equal(isTileInsideRoom(0, 5, unquantized), true);
    // Tile (8, 5) is [200, 225] x [125, 150] — x <= 225 < 230, fully inside room.
    assert.equal(isTileInsideRoom(8, 5, unquantized), true);
    // Tile (9, 5) is [225, 250] x [125, 150] — top-right corner enters cutout [230,350]x[0,140].
    assert.equal(isTileInsideRoom(9, 5, unquantized), false);
    // Tile (0, 16) is [0, 25] x [400, 425] — protrudes past height 420.
    assert.equal(isTileInsideRoom(0, 16, unquantized), false);
  });

  it('computes effective tile sizes across quarter-turn rotations', () => {
    assert.deepEqual(getItemEffectiveTileSize({ width: 125, depth: 75, rotation: 0 }), {
      cols: 5,
      rows: 3,
      effWidthCm: 125,
      effDepthCm: 75,
    });
    assert.deepEqual(getItemEffectiveTileSize({ width: 125, depth: 75, rotation: 90 }), {
      cols: 3,
      rows: 5,
      effWidthCm: 75,
      effDepthCm: 125,
    });
    assert.deepEqual(getItemEffectiveTileSize({ width: 150, depth: 75, rotation: 180 }), {
      cols: 6,
      rows: 3,
      effWidthCm: 150,
      effDepthCm: 75,
    });
    assert.deepEqual(getItemEffectiveTileSize({ width: 150, depth: 75, rotation: 270 }), {
      cols: 3,
      rows: 6,
      effWidthCm: 75,
      effDepthCm: 150,
    });
  });

  it('round-trips tileTopLeftToItemXY <-> itemToTileTopLeft matching getItemAabb to 0 cm on 125x75 (5x3)', () => {
    const rotations: QuarterRotation[] = [0, 90, 180, 270];
    const width = 125;
    const depth = 75;

    for (const rotation of rotations) {
      for (const [col, row] of [
        [0, 0],
        [2, 3],
        [5, 7],
      ] as const) {
        const { x, y } = tileTopLeftToItemXY(col, row, width, depth, rotation);
        const { cols, rows } = getItemEffectiveTileSize({ width, depth, rotation });
        const aabb = getItemAabb({ x, y, width, depth, rotation });

        assert.equal(aabb.minX, col * GRID_CELL_CM, `minX mismatch at rot=${rotation}`);
        assert.equal(aabb.minY, row * GRID_CELL_CM, `minY mismatch at rot=${rotation}`);
        assert.equal(aabb.maxX, (col + cols) * GRID_CELL_CM, `maxX mismatch at rot=${rotation}`);
        assert.equal(aabb.maxY, (row + rows) * GRID_CELL_CM, `maxY mismatch at rot=${rotation}`);

        const back = itemToTileTopLeft({ x, y, width, depth, rotation });
        assert.deepEqual(back, { col, row });
      }
    }
  });

  it('prevents half-tile drift on rotated odd x even items (150x75 and 150x225) with 0 cm AABB error', () => {
    const sizes: Array<[number, number]> = [
      [150, 75], // 6x3 -> 3x6 (half-tile offset 37.5 cm)
      [150, 225], // 6x9 -> 9x6 (half-tile offset -37.5 cm)
      [100, 125], // 4x5 -> 5x4 (half-tile offset -12.5 cm)
      [75, 25], // 3x1 -> 1x3 (25 cm offset)
    ];
    const rotations: QuarterRotation[] = [0, 90, 180, 270];

    for (const [width, depth] of sizes) {
      for (const rotation of rotations) {
        const col = 3;
        const row = 4;
        const { x, y } = tileTopLeftToItemXY(col, row, width, depth, rotation);
        const { cols, rows } = getItemEffectiveTileSize({ width, depth, rotation });
        const aabb = getItemAabb({ x, y, width, depth, rotation });

        assert.equal(Math.abs(aabb.minX - col * GRID_CELL_CM), 0);
        assert.equal(Math.abs(aabb.minY - row * GRID_CELL_CM), 0);
        assert.equal(Math.abs(aabb.maxX - (col + cols) * GRID_CELL_CM), 0);
        assert.equal(Math.abs(aabb.maxY - (row + rows) * GRID_CELL_CM), 0);

        const roundTrip = itemToTileTopLeft({ x, y, width, depth, rotation });
        assert.deepEqual(roundTrip, { col, row });
      }
    }
  });

  it('builds exact footprints via getFootprintAtTile and getItemFootprint', () => {
    const fp = getFootprintAtTile(2, 3, 2, 3);
    assert.equal(fp.col, 2);
    assert.equal(fp.row, 3);
    assert.equal(fp.cols, 2);
    assert.equal(fp.rows, 3);
    assert.deepEqual(fp.cells, [
      { col: 2, row: 3 },
      { col: 3, row: 3 },
      { col: 2, row: 4 },
      { col: 3, row: 4 },
      { col: 2, row: 5 },
      { col: 3, row: 5 },
    ]);

    const { x, y } = tileTopLeftToItemXY(1, 2, 150, 75, 90);
    const rotatedItem = makeItem({ x, y, width: 150, depth: 75, rotation: 90 });
    const itemFp = getItemFootprint(rotatedItem);
    assert.equal(itemFp.col, 1);
    assert.equal(itemFp.row, 2);
    assert.equal(itemFp.cols, 3);
    assert.equal(itemFp.rows, 6);
    assert.equal(itemFp.cells.length, 18);
  });

  it('collects only blocking items in getOccupiedTileSet and respects excludeItemId', () => {
    const blockingA = makeItem({ id: 'a', x: 0, y: 0, width: 50, depth: 50, rotation: 0 });
    const blockingB = makeItem({ id: 'b', x: 75, y: 0, width: 25, depth: 50, rotation: 0 });
    const rug = makeItem({
      id: 'rug-1',
      x: 0,
      y: 0,
      width: 150,
      depth: 150,
      rotation: 0,
      nonBlocking: true,
    });

    const allOccupied = getOccupiedTileSet([blockingA, blockingB, rug]);
    assert.equal(allOccupied.size, 6); // 2x2 + 1x2 = 6 tiles, rug ignored
    assert.equal(allOccupied.has('0,0'), true);
    assert.equal(allOccupied.has('1,1'), true);
    assert.equal(allOccupied.has('3,0'), true);
    assert.equal(allOccupied.has('3,1'), true);
    assert.equal(allOccupied.has('2,0'), false);

    const excludingA = getOccupiedTileSet([blockingA, blockingB, rug], 'a');
    assert.equal(excludingA.size, 2);
    assert.equal(excludingA.has('0,0'), false);
    assert.equal(excludingA.has('3,0'), true);
    assert.equal(excludingA.has('3,1'), true);
  });

  it('marks interior inward door swing tiles blocked without falsely blocking grazing adjacent tiles', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 350, height: 400 };
    // Top wall door: x in [25, 100], width 75 cm (3 tiles), swings inward (y in [0, 75]).
    const door: WallOpening = {
      id: 'd1',
      kind: 'door',
      wall: 'top',
      offset: 25,
      width: 75,
      swing: 'in-left',
    };

    const blocked = getDoorBlockedTiles([door], boundary);
    // Interior swing tiles must be blocked.
    assert.equal(blocked.has('1,0'), true);
    assert.equal(blocked.has('2,0'), true);
    assert.equal(blocked.has('3,0'), true);
    assert.equal(blocked.has('1,1'), true);
    assert.equal(blocked.has('2,1'), true);
    assert.equal(blocked.has('1,2'), true);

    // Adjacent flush wall tiles grazing x=25, x=100, and y=75 MUST NOT be blocked.
    assert.equal(blocked.has('0,0'), false);
    assert.equal(blocked.has('0,1'), false);
    assert.equal(blocked.has('0,2'), false);
    assert.equal(blocked.has('4,0'), false);
    assert.equal(blocked.has('1,3'), false);
    assert.equal(blocked.has('2,3'), false);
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

  it('detects inward door swing blocked tiles on L-shape inner walls', () => {
    const lShape: BoundaryShape = {
      type: 'l-shape',
      width: 350,
      height: 425,
      cutWidth: 125,
      cutHeight: 150,
      cutCorner: 'tr',
    };
    // inner-v runs along x = 225 from y = 0 to y = 150 with inwardNormal = (-1, 0).
    const innerDoor: WallOpening = {
      id: 'd-inner',
      kind: 'door',
      wall: 'inner-v',
      offset: 25,
      width: 75,
      swing: 'in-left',
    };

    const blocked = getDoorBlockedTiles([innerDoor], lShape);
    // Tile (8, 1) is [200, 225] x [25, 50], directly inside the inward swing.
    assert.equal(blocked.has('8,1'), true);
    assert.equal(blocked.has('7,1'), true);
    assert.equal(blocked.has('8,2'), true);
    // Cutout tile (9, 1) is outside room and never included.
    assert.equal(blocked.has('9,1'), false);
    // Grazing tile (8, 0) above y=25 is not blocked.
    assert.equal(blocked.has('8,0'), false);
  });

  it('evaluates valid placement and returns exact itemX/itemY', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 350, height: 400 };
    const item = makeItem({ id: 'desk-1', width: 150, depth: 75, rotation: 90 });

    const res = evaluateTilePlacement({
      item,
      col: 4,
      row: 5,
      boundary,
      otherItems: [],
      openings: [],
    });

    assert.equal(res.valid, true);
    assert.deepEqual(res.blockedReasons, []);
    assert.equal(res.footprint.cols, 3);
    assert.equal(res.footprint.rows, 6);
    assert.equal(res.tiles.length, 18);
    assert.ok(res.tiles.every((t) => t.status === 'valid'));

    const aabb = getItemAabb({
      x: res.itemX,
      y: res.itemY,
      width: item.width,
      depth: item.depth,
      rotation: item.rotation,
    });
    assert.equal(aabb.minX, 100);
    assert.equal(aabb.minY, 125);
    assert.equal(aabb.maxX, 175);
    assert.equal(aabb.maxY, 275);
  });

  it('reports exact per-tile status breakdown for valid, out-of-bounds, occupied, and door-blocked cells', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 200, height: 200 }; // 8x8 tiles
    // Inward door along top wall x in [25, 100], blocks (1,0), (2,0), (3,0), ...
    const openings: WallOpening[] = [
      { id: 'door-1', kind: 'door', wall: 'top', offset: 25, width: 75, swing: 'in-left' },
    ];
    // Blocking item occupies (0, 0) and (0, 1).
    const blocker = makeItem({ id: 'blocker', x: 0, y: 0, width: 25, depth: 50, rotation: 0 });
    // Test placing a 3x2 item at (-1, 0) -> covers cols -1, 0, 1 and rows 0, 1:
    // col -1: out-of-bounds
    // col 0: occupied
    // col 1, row 0: door-blocked
    // Wait: let's also have a valid tile by making it 4x2 at (-1, 0) -> col 2, row 1?
    // Better: make it 5x2 at (-1, 0) -> col 3, row 1 is outside radius 75 from (25,0)?
    // Distance from (25,0) to (100,25) is sqrt(75^2+25^2)=79 > 75, so (4,0) and (4,1) are valid!
    const probe = makeItem({ id: 'probe', width: 150, depth: 50, rotation: 0 }); // 6x2 at col=-1, row=0

    const res = evaluateTilePlacement({
      item: probe,
      col: -1,
      row: 0,
      boundary,
      otherItems: [blocker],
      openings,
    });

    assert.equal(res.valid, false);
    assert.deepEqual(res.blockedReasons, ['out-of-bounds', 'occupied', 'door-blocked']);

    const statusByKey = new Map(res.tiles.map((t) => [tileKey(t.col, t.row), t.status]));
    assert.equal(statusByKey.get('-1,0'), 'out-of-bounds');
    assert.equal(statusByKey.get('-1,1'), 'out-of-bounds');
    assert.equal(statusByKey.get('0,0'), 'occupied');
    assert.equal(statusByKey.get('0,1'), 'occupied');
    assert.equal(statusByKey.get('1,0'), 'door-blocked');
    assert.equal(statusByKey.get('1,1'), 'door-blocked');
    assert.equal(statusByKey.get('4,0'), 'valid');
    assert.equal(statusByKey.get('4,1'), 'valid');
  });

  it('enforces two-layer occupancy between blocking furniture and nonBlocking rugs', () => {
    const boundary: BoundaryShape = {
      type: 'l-shape',
      width: 300,
      height: 300,
      cutWidth: 100,
      cutHeight: 100,
      cutCorner: 'tr',
    };
    const openings: WallOpening[] = [
      { id: 'd1', kind: 'door', wall: 'top', offset: 25, width: 75, swing: 'in-left' },
    ];
    const bed = makeItem({ id: 'bed', x: 50, y: 100, width: 150, depth: 150, rotation: 0 });
    const rug = makeItem({
      id: 'rug',
      x: 25,
      y: 0,
      width: 150,
      depth: 225,
      rotation: 0,
      nonBlocking: true,
    });

    // Rug freely sits under blocking bed AND across inward door swing inside the room.
    const rugEval = evaluateTilePlacement({
      item: rug,
      col: 1,
      row: 0,
      boundary,
      otherItems: [bed],
      openings,
    });
    assert.equal(rugEval.valid, true);
    assert.deepEqual(rugEval.blockedReasons, []);

    // Rug STILL cannot overhang outside room or into L-shape cutout.
    const rugOob = evaluateTilePlacement({
      item: rug,
      col: 7,
      row: 0,
      boundary,
      otherItems: [bed],
      openings,
    });
    assert.equal(rugOob.valid, false);
    assert.deepEqual(rugOob.blockedReasons, ['out-of-bounds']);

    // Blocking furniture freely sits on top of the nonBlocking rug.
    const deskOnRug = evaluateTilePlacement({
      item: makeItem({ id: 'desk', width: 75, depth: 50, rotation: 0 }),
      col: 2,
      row: 5,
      boundary,
      otherItems: [rug],
      openings: [],
    });
    assert.equal(deskOnRug.valid, true);
    assert.deepEqual(deskOnRug.blockedReasons, []);
  });

  it('ignores the item itself when otherItems contains the same item id', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 200, height: 200 };
    const selfItem = makeItem({ id: 'desk-self', x: 50, y: 50, width: 75, depth: 50, rotation: 0 });

    const res = evaluateTilePlacement({
      item: selfItem,
      col: 2,
      row: 2,
      boundary,
      otherItems: [selfItem],
      openings: [],
    });
    assert.equal(res.valid, true);
    assert.deepEqual(res.blockedReasons, []);
  });

  it('returns preferred tile immediately in findNearestValidTilePlacement when unobstructed', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 250, height: 250 };
    const item = makeItem({ id: 'chair', width: 50, depth: 50, rotation: 0 });

    const found = findNearestValidTilePlacement({
      item,
      preferredCol: 3,
      preferredRow: 4,
      boundary,
      otherItems: [],
      openings: [],
    });

    assert.ok(found);
    assert.equal(found.col, 3);
    assert.equal(found.row, 4);
    assert.equal(found.x, 75);
    assert.equal(found.y, 100);
    assert.equal(found.footprint.cells.length, 4);
  });

  it('spirals around occupied furniture, door swings, and L-shape cutouts to find nearest valid tile', () => {
    const boundary: BoundaryShape = {
      type: 'l-shape',
      width: 200, // 8 cols
      height: 200, // 8 rows
      cutWidth: 75, // 3 cols -> cutout cols 5..7, rows 0..2
      cutHeight: 75,
      cutCorner: 'tr',
    };
    const openings: WallOpening[] = [
      { id: 'd1', kind: 'door', wall: 'top', offset: 0, width: 75, swing: 'in-left' },
    ];
    // Occupy (3,0)-(4,2) so top strip cols 0..7 rows 0..2 is completely unavailable.
    const blocker = makeItem({ id: 'blk', x: 75, y: 0, width: 50, depth: 75, rotation: 0 });
    const probe = makeItem({ id: 'probe', width: 50, depth: 50, rotation: 0 }); // 2x2

    // Preferred (3, 0) is occupied; nearest open 2x2 is (3, 3) at Manhattan distance 3!
    const found = findNearestValidTilePlacement({
      item: probe,
      preferredCol: 3,
      preferredRow: 0,
      boundary,
      otherItems: [blocker],
      openings,
    });

    assert.ok(found);
    assert.equal(found.col, 3);
    assert.equal(found.row, 3);

    // Double-check the returned placement evaluates cleanly as valid.
    const check = evaluateTilePlacement({
      item: probe,
      col: found.col,
      row: found.row,
      boundary,
      otherItems: [blocker],
      openings,
    });
    assert.equal(check.valid, true);
  });

  it('respects maxRadius and returns null when no valid tile placement exists', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 100, height: 100 }; // 4x4 tiles
    // Fill cols 0..2, rows 0..3 (3x4), leaving only col 3 free.
    const bigBlocker = makeItem({ id: 'blk', x: 0, y: 0, width: 75, depth: 100, rotation: 0 });
    const smallItem = makeItem({ id: 's', width: 25, depth: 25, rotation: 0 });

    // Preferred (0, 0) needs col=3 -> Manhattan distance 3.
    const tooTight = findNearestValidTilePlacement({
      item: smallItem,
      preferredCol: 0,
      preferredRow: 0,
      boundary,
      otherItems: [bigBlocker],
      openings: [],
      maxRadius: 2,
    });
    assert.equal(tooTight, null);

    const exactRadius = findNearestValidTilePlacement({
      item: smallItem,
      preferredCol: 0,
      preferredRow: 0,
      boundary,
      otherItems: [bigBlocker],
      openings: [],
      maxRadius: 3,
    });
    assert.ok(exactRadius);
    assert.equal(exactRadius.col, 3);
    assert.equal(exactRadius.row, 0);

    // 2x2 item cannot fit in remaining 1x4 column at all.
    const tooBig = findNearestValidTilePlacement({
      item: makeItem({ id: 'm', width: 50, depth: 50, rotation: 0 }),
      preferredCol: 0,
      preferredRow: 0,
      boundary,
      otherItems: [bigBlocker],
      openings: [],
    });
    assert.equal(tooBig, null);

    // Item larger than the entire room returns null.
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
    const boundary: BoundaryShape = { type: 'rect', width: 250, height: 250 }; // 10x10
    const rotatedDesk = makeItem({ id: 'd', width: 150, depth: 75, rotation: 270 }); // 3x6 effective

    // Far bottom-right preferred coordinate should snap to closest valid corner (7, 4).
    const found = findNearestValidTilePlacement({
      item: rotatedDesk,
      preferredCol: 500,
      preferredRow: 500,
      boundary,
      otherItems: [],
      openings: [],
    });

    assert.ok(found);
    assert.equal(found.col, 7);
    assert.equal(found.row, 4);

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

  it('formats tile dimensions for vi and en locales with optional rotation', () => {
    assert.equal(formatTileDimensions(150, 200, 'vi'), '6×8 ô');
    assert.equal(formatTileDimensions(150, 200, 'en'), '6×8 tiles');
    assert.equal(formatTileDimensions(150, 200, 'vi', 90), '8×6 ô');
    assert.equal(formatTileDimensions(150, 200, 'en', 270), '8×6 tiles');
    assert.equal(formatTileDimensions(125, 75, 'en', 180), '5×3 tiles');
    assert.equal(formatTileDimensions(25, 25, 'vi', 0), '1×1 ô');
  });
});
