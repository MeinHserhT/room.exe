import { getOpeningGeometry } from './bounds';
import { polygonsIntersect } from './collision';
import { getBoundaryRects, isPolygonInsideBoundary } from './polygon';
import type { BoundaryShape, Locale, PlacedItem, PointCm, WallOpening } from './types';

export const BASE_GRID_CM = 5;
export const GRID_CELL_CM = 25;
export const GRID_STEP_OPTIONS = [5, 10, 25] as const;
export type GridStepCm = (typeof GRID_STEP_OPTIONS)[number];
export const DEFAULT_GRID_STEP_CM: GridStepCm = 5;

const L_SHAPE_MIN_CLEARANCE_CM = 75;
const TILE_EPS = 1e-6;
const DOOR_TILE_INTERSECT_EPS_CM = 1.5;

export type QuarterRotation = 0 | 90 | 180 | 270;

export interface TileCoord {
  col: number;
  row: number;
}

export interface TileFootprint {
  col: number;
  row: number;
  cols: number;
  rows: number;
  cellCm: number;
  cells: TileCoord[];
}

export type TileCellStatus = 'valid' | 'out-of-bounds' | 'occupied' | 'door-blocked';
export type TileBlockedReason = 'out-of-bounds' | 'occupied' | 'door-blocked';

export interface EvaluatedTile {
  col: number;
  row: number;
  status: TileCellStatus;
}

export interface TilePlacementEvaluation {
  valid: boolean;
  footprint: TileFootprint;
  tiles: EvaluatedTile[];
  blockedReasons: TileBlockedReason[];
  itemX: number;
  itemY: number;
}

export interface EvaluateTilePlacementArgs {
  item: Pick<PlacedItem, 'id' | 'width' | 'depth' | 'rotation' | 'nonBlocking'>;
  col: number;
  row: number;
  boundary: BoundaryShape;
  otherItems: PlacedItem[];
  openings: WallOpening[];
  cellCm?: number;
}

export interface EvaluatePlacementAtCmArgs {
  item: Pick<PlacedItem, 'id' | 'width' | 'depth' | 'rotation' | 'nonBlocking'>;
  minXCm: number;
  minYCm: number;
  boundary: BoundaryShape;
  otherItems: PlacedItem[];
  openings: WallOpening[];
  cellCm?: number;
}

export interface FindNearestValidTilePlacementArgs {
  item: Pick<PlacedItem, 'id' | 'width' | 'depth' | 'rotation' | 'nonBlocking'>;
  preferredCol: number;
  preferredRow: number;
  boundary: BoundaryShape;
  otherItems: PlacedItem[];
  openings: WallOpening[];
  maxRadius?: number;
  cellCm?: number;
}

export interface NearestValidTilePlacement {
  col: number;
  row: number;
  x: number;
  y: number;
  footprint: TileFootprint;
}

function cleanZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

function resolveCellCm(cellCm: number | undefined, fallback: number): number {
  return cellCm !== undefined && Number.isFinite(cellCm) && cellCm > 0 ? cellCm : fallback;
}

export function tileKey(col: number, row: number): string {
  return `${col},${row}`;
}

/**
 * Rounds any angle in degrees to the nearest 90° quarter-turn in `0 | 90 | 180 | 270`.
 */
export function normalizeQuarterRotation(deg: number): QuarterRotation {
  if (!Number.isFinite(deg)) {
    return 0;
  }
  const snapped = Math.round(deg / 90) * 90;
  const mod = ((snapped % 360) + 360) % 360;
  if (mod === 90) return 90;
  if (mod === 180) return 180;
  if (mod === 270) return 270;
  return 0;
}

/**
 * Snaps a centimeter measurement to an integer multiple of `stepCm`, clamped
 * to `[minCm, maxCm]`.
 */
export function quantizeCmToStep(
  cm: number,
  stepCm = BASE_GRID_CM,
  minCm = stepCm,
  maxCm?: number,
): number {
  const safeStep = resolveCellCm(stepCm, BASE_GRID_CM);
  const rawMin = Number.isFinite(minCm) ? minCm : safeStep;
  const snappedMin = Math.ceil((rawMin - TILE_EPS) / safeStep) * safeStep;

  let snappedMax: number | undefined;
  if (maxCm !== undefined && Number.isFinite(maxCm)) {
    const rawMax = Math.max(rawMin, maxCm);
    snappedMax = Math.max(snappedMin, Math.floor((rawMax + TILE_EPS) / safeStep) * safeStep);
  }

  const raw = Number.isFinite(cm) ? Math.round(cm / safeStep) * safeStep : snappedMin;
  let result = Math.max(snappedMin, raw);
  if (snappedMax !== undefined) {
    result = Math.min(result, snappedMax);
  }
  return cleanZero(result);
}

/**
 * Snaps `rawCm` (an item's AABB min coordinate along one axis) to integer
 * multiples of `gridStepCm`. When `wallPositionsCm` is provided, also checks
 * wall-flush candidates `w` and `w - itemEffSizeCm` (each quantized to
 * `BASE_GRID_CM`) and selects the nearest candidate within `gridStepCm * 0.6`
 * so odd-5cm items can sit flush against walls on coarser grid steps.
 */
export function snapCoordToGridStep(
  rawCm: number,
  itemEffSizeCm: number,
  gridStepCm: GridStepCm,
  wallPositionsCm?: number[],
): number {
  if (!Number.isFinite(rawCm)) {
    return 0;
  }

  const safeStep = resolveCellCm(gridStepCm, DEFAULT_GRID_STEP_CM);
  const safeSize = Number.isFinite(itemEffSizeCm) ? Math.max(0, itemEffSizeCm) : 0;

  let best = Math.round(rawCm / safeStep) * safeStep;
  let bestDist = Math.abs(rawCm - best);
  let bestIsWall = false;

  if (wallPositionsCm && wallPositionsCm.length > 0) {
    const threshold = safeStep * 0.6;
    for (const w of wallPositionsCm) {
      if (!Number.isFinite(w)) continue;

      const c1 = Math.round(w / BASE_GRID_CM) * BASE_GRID_CM;
      const c2 = Math.round((w - safeSize) / BASE_GRID_CM) * BASE_GRID_CM;

      for (const candidate of [c1, c2]) {
        const dist = Math.abs(rawCm - candidate);
        if (dist > threshold + TILE_EPS) continue;

        const isStrictlyCloser = dist < bestDist - TILE_EPS;
        const isTiePreferWall = !bestIsWall && Math.abs(dist - bestDist) <= TILE_EPS;
        if (isStrictlyCloser || isTiePreferWall) {
          best = candidate;
          bestDist = dist;
          bestIsWall = true;
        }
      }
    }
  }

  return cleanZero(best);
}

/**
 * Quantizes a centimeter dimension to an integer multiple of `cellCm`
 * (defaults to `GRID_CELL_CM` = 25 cm for backward compatibility),
 * clamped to `[minCells, maxCells]` tiles.
 */
export function quantizeSizeToGrid(
  cm: number,
  minCells = 1,
  maxCells?: number,
  cellCm = GRID_CELL_CM,
): number {
  const safeCell = resolveCellCm(cellCm, GRID_CELL_CM);
  const safeMin = Math.max(0, Math.round(minCells));
  const rawCells = Number.isFinite(cm) ? Math.round(cm / safeCell) : safeMin;
  let cells = Math.max(safeMin, rawCells);

  if (maxCells !== undefined && Number.isFinite(maxCells)) {
    const safeMax = Math.max(safeMin, Math.floor(maxCells));
    cells = Math.min(cells, safeMax);
  }

  return cleanZero(cells * safeCell);
}

/**
 * Snaps room boundary dimensions cleanly to `cellCm` (default `BASE_GRID_CM` = 5 cm)
 * multiples while preserving valid L-shape arm clearance of at least `75 cm`.
 */
export function quantizeBoundaryToGrid(
  boundary: BoundaryShape,
  cellCm = BASE_GRID_CM,
): BoundaryShape {
  const safeCell = resolveCellCm(cellCm, BASE_GRID_CM);

  if (boundary.type === 'rect') {
    return {
      type: 'rect',
      width: quantizeSizeToGrid(boundary.width, 1, undefined, safeCell),
      height: quantizeSizeToGrid(boundary.height, 1, undefined, safeCell),
    };
  }

  const minClearanceCells = Math.ceil(L_SHAPE_MIN_CLEARANCE_CM / safeCell);
  const minTotalCells = minClearanceCells + 1;
  const width = quantizeSizeToGrid(boundary.width, minTotalCells, undefined, safeCell);
  const height = quantizeSizeToGrid(boundary.height, minTotalCells, undefined, safeCell);
  const maxCutWidthCells = Math.floor(width / safeCell) - minClearanceCells;
  const maxCutHeightCells = Math.floor(height / safeCell) - minClearanceCells;

  return {
    type: 'l-shape',
    width,
    height,
    cutWidth: quantizeSizeToGrid(boundary.cutWidth, 1, maxCutWidthCells, safeCell),
    cutHeight: quantizeSizeToGrid(boundary.cutHeight, 1, maxCutHeightCells, safeCell),
    cutCorner: boundary.cutCorner,
  };
}

/**
 * Returns the bounding grid dimensions `(cols, rows)` in full `cellCm` tiles for a boundary.
 */
export function getRoomGridDimensions(
  boundary: BoundaryShape,
  cellCm = BASE_GRID_CM,
): { cols: number; rows: number } {
  const safeCell = resolveCellCm(cellCm, BASE_GRID_CM);
  const w = Number.isFinite(boundary.width) ? Math.max(0, boundary.width) : 0;
  const h = Number.isFinite(boundary.height) ? Math.max(0, boundary.height) : 0;
  return {
    cols: Math.floor((w + TILE_EPS) / safeCell),
    rows: Math.floor((h + TILE_EPS) / safeCell),
  };
}

/**
 * Returns `true` iff both the tile center and the entire `cellCm x cellCm` tile
 * rectangle lie strictly inside the room boundary (supports `rect` and all 4
 * `l-shape` cut corners).
 */
export function isTileInsideRoom(
  col: number,
  row: number,
  boundary: BoundaryShape,
  cellCm = BASE_GRID_CM,
): boolean {
  if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0) {
    return false;
  }

  const rects = getBoundaryRects(boundary);
  if (rects.length === 0) {
    return false;
  }

  const safeCell = resolveCellCm(cellCm, BASE_GRID_CM);
  const minX = col * safeCell;
  const minY = row * safeCell;
  const maxX = minX + safeCell;
  const maxY = minY + safeCell;
  const cx = minX + safeCell / 2;
  const cy = minY + safeCell / 2;

  let centerInside = false;
  for (const r of rects) {
    if (r.width <= 0 || r.height <= 0) {
      continue;
    }
    const rMaxX = r.x + r.width;
    const rMaxY = r.y + r.height;

    if (
      minX >= r.x - TILE_EPS &&
      maxX <= rMaxX + TILE_EPS &&
      minY >= r.y - TILE_EPS &&
      maxY <= rMaxY + TILE_EPS
    ) {
      return true;
    }

    if (
      cx >= r.x - TILE_EPS &&
      cx <= rMaxX + TILE_EPS &&
      cy >= r.y - TILE_EPS &&
      cy <= rMaxY + TILE_EPS
    ) {
      centerInside = true;
    }
  }

  if (!centerInside) {
    return false;
  }

  // Fallback for non-grid-aligned L-shapes where a tile spans the seam between
  // the two boundary rects while still lying completely inside the room polygon.
  const tilePoly: PointCm[] = [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];
  return isPolygonInsideBoundary(tilePoly, boundary, TILE_EPS);
}

/**
 * Returns all playable floor tile coordinates inside `boundary` in row-major order.
 */
export function getRoomFloorTiles(
  boundary: BoundaryShape,
  cellCm = BASE_GRID_CM,
): TileCoord[] {
  const safeCell = resolveCellCm(cellCm, BASE_GRID_CM);
  const { cols, rows } = getRoomGridDimensions(boundary, safeCell);
  const tiles: TileCoord[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (isTileInsideRoom(col, row, boundary, safeCell)) {
        tiles.push({ col, row });
      }
    }
  }
  return tiles;
}

/**
 * Returns the rotated effective footprint size in tiles and centimeters for an item
 * locked to quarter-turn rotation (`0 | 90 | 180 | 270`).
 */
export function getItemEffectiveTileSize(
  item: Pick<PlacedItem, 'width' | 'depth' | 'rotation'>,
  cellCm = BASE_GRID_CM,
): { cols: number; rows: number; effWidthCm: number; effDepthCm: number } {
  const safeCell = resolveCellCm(cellCm, BASE_GRID_CM);
  const rot = normalizeQuarterRotation(item.rotation);
  const isQuarterTurn = rot === 90 || rot === 270;
  const rawW = isQuarterTurn ? item.depth : item.width;
  const rawD = isQuarterTurn ? item.width : item.depth;
  const cols = Math.max(1, Math.round(rawW / safeCell));
  const rows = Math.max(1, Math.round(rawD / safeCell));

  return {
    cols,
    rows,
    effWidthCm: cols * safeCell,
    effDepthCm: rows * safeCell,
  };
}

/**
 * Converts a discrete AABB top-left tile `(col, row)` into the unrotated
 * `PlacedItem` `(x, y)` coordinates so `getItemAabb` aligns exactly to
 * `[col*cellCm, (col+cols)*cellCm] x [row*cellCm, (row+rows)*cellCm]` with
 * zero half-tile drift across all quarter-turn rotations.
 */
export function tileTopLeftToItemXY(
  col: number,
  row: number,
  width: number,
  depth: number,
  rotation: number,
  cellCm = BASE_GRID_CM,
): { x: number; y: number } {
  const safeCell = resolveCellCm(cellCm, BASE_GRID_CM);
  const rot = normalizeQuarterRotation(rotation);
  const aabbMinX = col * safeCell;
  const aabbMinY = row * safeCell;

  if (rot === 90 || rot === 270) {
    return {
      x: cleanZero(aabbMinX - (width - depth) / 2),
      y: cleanZero(aabbMinY - (depth - width) / 2),
    };
  }

  return {
    x: cleanZero(aabbMinX),
    y: cleanZero(aabbMinY),
  };
}

/**
 * Converts a `PlacedItem`'s `(x, y, width, depth, rotation)` back to its
 * discrete AABB top-left tile `(col, row)`.
 */
export function itemToTileTopLeft(
  item: Pick<PlacedItem, 'x' | 'y' | 'width' | 'depth' | 'rotation'>,
  cellCm = BASE_GRID_CM,
): TileCoord {
  const safeCell = resolveCellCm(cellCm, BASE_GRID_CM);
  const rot = normalizeQuarterRotation(item.rotation);
  const isQuarterTurn = rot === 90 || rot === 270;
  const effW = isQuarterTurn ? item.depth : item.width;
  const effD = isQuarterTurn ? item.width : item.depth;
  const aabbMinX = item.x + (item.width - effW) / 2;
  const aabbMinY = item.y + (item.depth - effD) / 2;

  return {
    col: cleanZero(Math.round(aabbMinX / safeCell)),
    row: cleanZero(Math.round(aabbMinY / safeCell)),
  };
}

/**
 * Builds a `TileFootprint` covering `[col, col+cols-1] x [row, row+rows-1]`
 * at resolution `cellCm`.
 */
export function getFootprintAtTile(
  col: number,
  row: number,
  cols: number,
  rows: number,
  cellCm = BASE_GRID_CM,
): TileFootprint {
  const safeCell = resolveCellCm(cellCm, BASE_GRID_CM);
  const safeCols = Math.max(1, Math.round(cols));
  const safeRows = Math.max(1, Math.round(rows));
  const cells: TileCoord[] = [];

  for (let r = row; r < row + safeRows; r++) {
    for (let c = col; c < col + safeCols; c++) {
      cells.push({ col: c, row: r });
    }
  }

  return {
    col,
    row,
    cols: safeCols,
    rows: safeRows,
    cellCm: safeCell,
    cells,
  };
}

/**
 * Returns the discrete `TileFootprint` currently occupied by `item`.
 */
export function getItemFootprint(
  item: Pick<PlacedItem, 'x' | 'y' | 'width' | 'depth' | 'rotation'>,
  cellCm = BASE_GRID_CM,
): TileFootprint {
  const safeCell = resolveCellCm(cellCm, BASE_GRID_CM);
  const { col, row } = itemToTileTopLeft(item, safeCell);
  const { cols, rows } = getItemEffectiveTileSize(item, safeCell);
  return getFootprintAtTile(col, row, cols, rows, safeCell);
}

/**
 * Returns the set of tile keys (`"col,row"`) intersected by any inward `door`
 * swing polygon. Loops strictly over each swing polygon's bounded AABB so
 * 5 cm resolution stays fast even in large rooms.
 */
export function getDoorBlockedTiles(
  openings: WallOpening[],
  boundary: BoundaryShape,
  cellCm = BASE_GRID_CM,
): Set<string> {
  const safeCell = resolveCellCm(cellCm, BASE_GRID_CM);
  const swingPolys: PointCm[][] = [];

  for (const opening of openings) {
    if (opening.kind !== 'door') continue;
    const geo = getOpeningGeometry(opening, boundary);
    if (!geo?.doorArc) continue;
    if (!geo.doorArc.swing.startsWith('in-')) continue;
    swingPolys.push(geo.doorArc.swingPolygon);
  }

  const blocked = new Set<string>();
  if (swingPolys.length === 0) {
    return blocked;
  }

  const { cols: roomCols, rows: roomRows } = getRoomGridDimensions(boundary, safeCell);
  if (roomCols <= 0 || roomRows <= 0) {
    return blocked;
  }

  const doorEps = Math.min(DOOR_TILE_INTERSECT_EPS_CM, safeCell * 0.1);

  for (const swingPoly of swingPolys) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const pt of swingPoly) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }

    const minCol = Math.max(0, Math.floor((minX - TILE_EPS) / safeCell));
    const maxCol = Math.min(roomCols - 1, Math.ceil((maxX + TILE_EPS) / safeCell) - 1);
    const minRow = Math.max(0, Math.floor((minY - TILE_EPS) / safeCell));
    const maxRow = Math.min(roomRows - 1, Math.ceil((maxY + TILE_EPS) / safeCell) - 1);

    for (let row = minRow; row <= maxRow; row++) {
      const y0 = row * safeCell;
      const y1 = y0 + safeCell;
      for (let col = minCol; col <= maxCol; col++) {
        const key = tileKey(col, row);
        if (blocked.has(key)) continue;
        if (!isTileInsideRoom(col, row, boundary, safeCell)) continue;

        const x0 = col * safeCell;
        const x1 = x0 + safeCell;
        const tilePoly: PointCm[] = [
          { x: x0, y: y0 },
          { x: x1, y: y0 },
          { x: x1, y: y1 },
          { x: x0, y: y1 },
        ];

        if (polygonsIntersect(tilePoly, swingPoly, doorEps)) {
          blocked.add(key);
        }
      }
    }
  }

  return blocked;
}

/**
 * Collects all tile keys (`"col,row"`) occupied by blocking items
 * (`!item.nonBlocking`), optionally excluding `excludeItemId`.
 */
export function getOccupiedTileSet(
  items: PlacedItem[],
  excludeItemId?: string,
  cellCm = BASE_GRID_CM,
): Set<string> {
  const safeCell = resolveCellCm(cellCm, BASE_GRID_CM);
  const occupied = new Set<string>();

  for (const item of items) {
    if (item.nonBlocking) continue;
    if (excludeItemId !== undefined && item.id === excludeItemId) continue;

    const footprint = getItemFootprint(item, safeCell);
    for (const cell of footprint.cells) {
      occupied.add(tileKey(cell.col, cell.row));
    }
  }

  return occupied;
}

/**
 * Evaluates placing `item` at tile top-left `(col, row)`, returning per-tile
 * statuses (`valid`, `out-of-bounds`, `occupied`, `door-blocked`), deduplicated
 * `blockedReasons`, and exact target `(itemX, itemY)` coordinates.
 *
 * Layer rules:
 * - Blocking items (`!item.nonBlocking`): must fit inside room tiles, avoid
 *   other blocking items' tiles, and avoid inward door swing tiles.
 * - Non-blocking items (`item.nonBlocking === true`, e.g. rugs): must fit inside
 *   room tiles only; freely coexist beneath blocking furniture and door swings.
 */
export function evaluateTilePlacement(args: EvaluateTilePlacementArgs): TilePlacementEvaluation {
  const { item, col, row, boundary, otherItems, openings } = args;
  const safeCell = resolveCellCm(args.cellCm, BASE_GRID_CM);
  const rotation = normalizeQuarterRotation(item.rotation);
  const { cols, rows } = getItemEffectiveTileSize(
    {
      width: item.width,
      depth: item.depth,
      rotation,
    },
    safeCell,
  );
  const footprint = getFootprintAtTile(col, row, cols, rows, safeCell);
  const { x: itemX, y: itemY } = tileTopLeftToItemXY(
    col,
    row,
    item.width,
    item.depth,
    rotation,
    safeCell,
  );

  const isNonBlocking = item.nonBlocking === true;
  const occupied = isNonBlocking ? null : getOccupiedTileSet(otherItems, item.id, safeCell);
  const doorBlocked = isNonBlocking ? null : getDoorBlockedTiles(openings, boundary, safeCell);

  const tiles: EvaluatedTile[] = [];
  const reasonSet = new Set<TileBlockedReason>();

  for (const cell of footprint.cells) {
    if (!isTileInsideRoom(cell.col, cell.row, boundary, safeCell)) {
      tiles.push({ col: cell.col, row: cell.row, status: 'out-of-bounds' });
      reasonSet.add('out-of-bounds');
      continue;
    }

    if (isNonBlocking) {
      tiles.push({ col: cell.col, row: cell.row, status: 'valid' });
      continue;
    }

    const key = tileKey(cell.col, cell.row);
    const isOccupied = occupied !== null && occupied.has(key);
    const isDoor = doorBlocked !== null && doorBlocked.has(key);

    if (isOccupied) {
      reasonSet.add('occupied');
    }
    if (isDoor) {
      reasonSet.add('door-blocked');
    }

    const status: TileCellStatus = isOccupied
      ? 'occupied'
      : isDoor
        ? 'door-blocked'
        : 'valid';
    tiles.push({ col: cell.col, row: cell.row, status });
  }

  const orderedReasons: TileBlockedReason[] = ['out-of-bounds', 'occupied', 'door-blocked'];
  const blockedReasons = orderedReasons.filter((reason) => reasonSet.has(reason));

  return {
    valid: blockedReasons.length === 0,
    footprint,
    tiles,
    blockedReasons,
    itemX,
    itemY,
  };
}

/**
 * Evaluates placing `item` at centimeter AABB top-left `(minXCm, minYCm)` by
 * converting to `(col, row)` at `cellCm` (default `BASE_GRID_CM` = 5 cm) and
 * delegating to `evaluateTilePlacement`.
 */
export function evaluatePlacementAtCm(
  args: EvaluatePlacementAtCmArgs,
): TilePlacementEvaluation {
  const safeCell = resolveCellCm(args.cellCm, BASE_GRID_CM);
  const col = cleanZero(Math.round(args.minXCm / safeCell));
  const row = cleanZero(Math.round(args.minYCm / safeCell));
  return evaluateTilePlacement({
    item: args.item,
    col,
    row,
    boundary: args.boundary,
    otherItems: args.otherItems,
    openings: args.openings,
    cellCm: safeCell,
  });
}

/**
 * Finds the nearest valid discrete tile placement to `(preferredCol, preferredRow)`
 * using an expanding Manhattan ring search backed by a bounded 2D prefix-sum table
 * so every candidate check runs in O(1) even at 5 cm resolution. Returns `null` if
 * no valid placement fits within `maxRadius` (or anywhere in the room when
 * `maxRadius` is omitted).
 */
export function findNearestValidTilePlacement(
  args: FindNearestValidTilePlacementArgs,
): NearestValidTilePlacement | null {
  const { item, preferredCol, preferredRow, boundary, otherItems, openings, maxRadius } = args;
  const safeCell = resolveCellCm(args.cellCm, BASE_GRID_CM);
  const rotation = normalizeQuarterRotation(item.rotation);
  const { cols, rows } = getItemEffectiveTileSize(
    {
      width: item.width,
      depth: item.depth,
      rotation,
    },
    safeCell,
  );
  const { cols: roomCols, rows: roomRows } = getRoomGridDimensions(boundary, safeCell);

  if (cols > roomCols || rows > roomRows) {
    return null;
  }

  const maxStartCol = roomCols - cols;
  const maxStartRow = roomRows - rows;
  const startCol = Math.round(preferredCol);
  const startRow = Math.round(preferredRow);

  const maxColDist = Math.max(Math.abs(startCol), Math.abs(maxStartCol - startCol));
  const maxRowDist = Math.max(Math.abs(startRow), Math.abs(maxStartRow - startRow));
  const fullRoomMaxRadius = maxColDist + maxRowDist;
  const limit =
    maxRadius !== undefined && Number.isFinite(maxRadius)
      ? Math.max(0, Math.floor(maxRadius))
      : fullRoomMaxRadius;

  // Quick reject if the entire search diamond misses `[0, maxStartCol] x [0, maxStartRow]`.
  const minClampedCol = Math.max(0, startCol - limit);
  const maxClampedCol = Math.min(maxStartCol, startCol + limit);
  const minClampedRow = Math.max(0, startRow - limit);
  const maxClampedRow = Math.min(maxStartRow, startRow + limit);
  if (minClampedCol > maxClampedCol || minClampedRow > maxClampedRow) {
    return null;
  }

  // Build a bounded 2D blocked-cell grid and prefix-sum table covering only the
  // cells reachable by candidate placements inside the clamped search region.
  const boxCol0 = minClampedCol;
  const boxCol1 = maxClampedCol + cols;
  const boxRow0 = minClampedRow;
  const boxRow1 = maxClampedRow + rows;
  const boxW = boxCol1 - boxCol0;
  const boxH = boxRow1 - boxRow0;

  const blocked = new Uint8Array(boxW * boxH);

  // Mark out-of-room cells (rectangles are guaranteed solid inside `[0, roomCols) x [0, roomRows)`).
  if (boundary.type !== 'rect') {
    for (let r = boxRow0; r < boxRow1; r++) {
      const rowOffset = (r - boxRow0) * boxW;
      for (let c = boxCol0; c < boxCol1; c++) {
        if (!isTileInsideRoom(c, r, boundary, safeCell)) {
          blocked[rowOffset + (c - boxCol0)] = 1;
        }
      }
    }
  }

  const isNonBlocking = item.nonBlocking === true;
  if (!isNonBlocking) {
    for (const other of otherItems) {
      if (other.nonBlocking) continue;
      if (other.id === item.id) continue;

      const { col: oCol, row: oRow } = itemToTileTopLeft(other, safeCell);
      const { cols: oCols, rows: oRows } = getItemEffectiveTileSize(other, safeCell);
      const cStart = Math.max(boxCol0, oCol);
      const cEnd = Math.min(boxCol1, oCol + oCols);
      const rStart = Math.max(boxRow0, oRow);
      const rEnd = Math.min(boxRow1, oRow + oRows);

      for (let r = rStart; r < rEnd; r++) {
        const rowOffset = (r - boxRow0) * boxW;
        for (let c = cStart; c < cEnd; c++) {
          blocked[rowOffset + (c - boxCol0)] = 1;
        }
      }
    }

    const doorBlocked = getDoorBlockedTiles(openings, boundary, safeCell);
    for (const key of doorBlocked) {
      const comma = key.indexOf(',');
      if (comma === -1) continue;
      const c = Number(key.slice(0, comma));
      const r = Number(key.slice(comma + 1));
      if (c >= boxCol0 && c < boxCol1 && r >= boxRow0 && r < boxRow1) {
        blocked[(r - boxRow0) * boxW + (c - boxCol0)] = 1;
      }
    }
  }

  const stride = boxW + 1;
  const ps = new Int32Array((boxH + 1) * stride);
  for (let r = 0; r < boxH; r++) {
    const srcRow = r * boxW;
    const prevRow = r * stride;
    const currRow = (r + 1) * stride;
    let rowSum = 0;
    for (let c = 0; c < boxW; c++) {
      rowSum += blocked[srcRow + c]!;
      ps[currRow + c + 1] = ps[prevRow + c + 1]! + rowSum;
    }
  }

  const isValidAt = (col: number, row: number): boolean => {
    if (
      col < minClampedCol ||
      col > maxClampedCol ||
      row < minClampedRow ||
      row > maxClampedRow
    ) {
      return false;
    }
    const r1 = row - boxRow0;
    const c1 = col - boxCol0;
    const r2 = r1 + rows;
    const c2 = c1 + cols;
    const sum =
      ps[r2 * stride + c2]! -
      ps[r1 * stride + c2]! -
      ps[r2 * stride + c1]! +
      ps[r1 * stride + c1]!;
    return sum === 0;
  };

  const makeResult = (col: number, row: number): NearestValidTilePlacement => {
    const { x, y } = tileTopLeftToItemXY(col, row, item.width, item.depth, rotation, safeCell);
    return {
      col,
      row,
      x,
      y,
      footprint: getFootprintAtTile(col, row, cols, rows, safeCell),
    };
  };

  // If the preferred origin is far outside the room, scanning the bounded valid
  // region directly avoids iterating empty rings far outside the floor.
  if (limit > roomCols + roomRows) {
    let bestCol = -1;
    let bestRow = -1;
    let bestManhattan = Infinity;
    let bestEuclidSq = Infinity;

    for (let r = minClampedRow; r <= maxClampedRow; r++) {
      for (let c = minClampedCol; c <= maxClampedCol; c++) {
        const dc = c - startCol;
        const dr = r - startRow;
        const manhattan = Math.abs(dc) + Math.abs(dr);
        if (manhattan > limit) continue;
        if (manhattan > bestManhattan) continue;

        const euclidSq = dc * dc + dr * dr;
        if (manhattan === bestManhattan && euclidSq >= bestEuclidSq) continue;

        if (isValidAt(c, r)) {
          bestCol = c;
          bestRow = r;
          bestManhattan = manhattan;
          bestEuclidSq = euclidSq;
        }
      }
    }

    return bestCol >= 0 ? makeResult(bestCol, bestRow) : null;
  }

  if (isValidAt(startCol, startRow)) {
    return makeResult(startCol, startRow);
  }

  for (let d = 1; d <= limit; d++) {
    // Clockwise Manhattan ring: |dc| + |dr| === d.
    for (let dc = 0; dc < d; dc++) {
      const dr = -(d - dc);
      if (isValidAt(startCol + dc, startRow + dr)) {
        return makeResult(startCol + dc, startRow + dr);
      }
    }
    for (let dc = d; dc > 0; dc--) {
      const dr = d - dc;
      if (isValidAt(startCol + dc, startRow + dr)) {
        return makeResult(startCol + dc, startRow + dr);
      }
    }
    for (let dc = 0; dc > -d; dc--) {
      const dr = d + dc;
      if (isValidAt(startCol + dc, startRow + dr)) {
        return makeResult(startCol + dc, startRow + dr);
      }
    }
    for (let dc = -d; dc < 0; dc++) {
      const dr = -(d + dc);
      if (isValidAt(startCol + dc, startRow + dr)) {
        return makeResult(startCol + dc, startRow + dr);
      }
    }
  }

  return null;
}

/**
 * Formats an item's effective tile footprint dimensions for UI badges
 * (e.g. `'6×8 ô'` in Vietnamese or `'6×8 tiles'` in English).
 * Defaults to `GRID_CELL_CM` (25 cm) for backward compatibility.
 */
export function formatTileDimensions(
  widthCm: number,
  depthCm: number,
  locale: Locale,
  rotation = 0,
  cellCm = GRID_CELL_CM,
): string {
  const safeCell = resolveCellCm(cellCm, GRID_CELL_CM);
  const { cols, rows } = getItemEffectiveTileSize(
    {
      width: widthCm,
      depth: depthCm,
      rotation,
    },
    safeCell,
  );
  const unit = locale === 'vi' ? 'ô' : 'tiles';
  return `${cols}×${rows} ${unit}`;
}
