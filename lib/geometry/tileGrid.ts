import { getOpeningGeometry } from './bounds';
import { polygonsIntersect } from './collision';
import { getBoundaryRects, isPolygonInsideBoundary } from './polygon';
import type { BoundaryShape, Locale, PlacedItem, PointCm, WallOpening } from './types';

export const GRID_CELL_CM = 25;

const L_SHAPE_MIN_CLEARANCE_CELLS = 3;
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
}

export interface FindNearestValidTilePlacementArgs {
  item: Pick<PlacedItem, 'id' | 'width' | 'depth' | 'rotation' | 'nonBlocking'>;
  preferredCol: number;
  preferredRow: number;
  boundary: BoundaryShape;
  otherItems: PlacedItem[];
  openings: WallOpening[];
  maxRadius?: number;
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
 * Quantizes a centimeter dimension to an integer multiple of `GRID_CELL_CM` (25 cm),
 * clamped to `[minCells, maxCells]` tiles.
 */
export function quantizeSizeToGrid(cm: number, minCells = 1, maxCells?: number): number {
  const safeMin = Math.max(0, Math.round(minCells));
  const rawCells = Number.isFinite(cm) ? Math.round(cm / GRID_CELL_CM) : safeMin;
  let cells = Math.max(safeMin, rawCells);

  if (maxCells !== undefined && Number.isFinite(maxCells)) {
    const safeMax = Math.max(safeMin, Math.floor(maxCells));
    cells = Math.min(cells, safeMax);
  }

  return cells * GRID_CELL_CM;
}

/**
 * Snaps room boundary dimensions cleanly to `25 cm` tile multiples while
 * preserving valid L-shape arm clearance of at least `75 cm` (3 cells).
 */
export function quantizeBoundaryToGrid(boundary: BoundaryShape): BoundaryShape {
  if (boundary.type === 'rect') {
    return {
      type: 'rect',
      width: quantizeSizeToGrid(boundary.width, 1),
      height: quantizeSizeToGrid(boundary.height, 1),
    };
  }

  const minTotalCells = L_SHAPE_MIN_CLEARANCE_CELLS + 1;
  const width = quantizeSizeToGrid(boundary.width, minTotalCells);
  const height = quantizeSizeToGrid(boundary.height, minTotalCells);
  const maxCutWidthCells = Math.floor(width / GRID_CELL_CM) - L_SHAPE_MIN_CLEARANCE_CELLS;
  const maxCutHeightCells = Math.floor(height / GRID_CELL_CM) - L_SHAPE_MIN_CLEARANCE_CELLS;

  return {
    type: 'l-shape',
    width,
    height,
    cutWidth: quantizeSizeToGrid(boundary.cutWidth, 1, maxCutWidthCells),
    cutHeight: quantizeSizeToGrid(boundary.cutHeight, 1, maxCutHeightCells),
    cutCorner: boundary.cutCorner,
  };
}

/**
 * Returns the bounding grid dimensions `(cols, rows)` in full `25 cm` tiles for a boundary.
 */
export function getRoomGridDimensions(boundary: BoundaryShape): { cols: number; rows: number } {
  const w = Number.isFinite(boundary.width) ? Math.max(0, boundary.width) : 0;
  const h = Number.isFinite(boundary.height) ? Math.max(0, boundary.height) : 0;
  return {
    cols: Math.floor((w + TILE_EPS) / GRID_CELL_CM),
    rows: Math.floor((h + TILE_EPS) / GRID_CELL_CM),
  };
}

/**
 * Returns `true` iff both the tile center `(col*25 + 12.5, row*25 + 12.5)` and
 * the entire `25×25 cm` tile rectangle lie strictly inside the room boundary
 * (supports `rect` and all 4 `l-shape` cut corners).
 */
export function isTileInsideRoom(col: number, row: number, boundary: BoundaryShape): boolean {
  if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0) {
    return false;
  }

  const rects = getBoundaryRects(boundary);
  if (rects.length === 0) {
    return false;
  }

  const minX = col * GRID_CELL_CM;
  const minY = row * GRID_CELL_CM;
  const maxX = minX + GRID_CELL_CM;
  const maxY = minY + GRID_CELL_CM;
  const cx = minX + GRID_CELL_CM / 2;
  const cy = minY + GRID_CELL_CM / 2;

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

  // Fallback for non-25cm-aligned L-shapes where a tile spans the seam between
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
export function getRoomFloorTiles(boundary: BoundaryShape): TileCoord[] {
  const { cols, rows } = getRoomGridDimensions(boundary);
  const tiles: TileCoord[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (isTileInsideRoom(col, row, boundary)) {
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
): { cols: number; rows: number; effWidthCm: number; effDepthCm: number } {
  const rot = normalizeQuarterRotation(item.rotation);
  const isQuarterTurn = rot === 90 || rot === 270;
  const rawW = isQuarterTurn ? item.depth : item.width;
  const rawD = isQuarterTurn ? item.width : item.depth;
  const cols = Math.max(1, Math.round(rawW / GRID_CELL_CM));
  const rows = Math.max(1, Math.round(rawD / GRID_CELL_CM));

  return {
    cols,
    rows,
    effWidthCm: cols * GRID_CELL_CM,
    effDepthCm: rows * GRID_CELL_CM,
  };
}

/**
 * Converts a discrete AABB top-left tile `(col, row)` into the unrotated
 * `PlacedItem` `(x, y)` coordinates so `getItemAabb` aligns exactly to
 * `[col*25, (col+cols)*25] x [row*25, (row+rows)*25]` with zero half-tile drift
 * across all quarter-turn rotations.
 */
export function tileTopLeftToItemXY(
  col: number,
  row: number,
  width: number,
  depth: number,
  rotation: number,
): { x: number; y: number } {
  const rot = normalizeQuarterRotation(rotation);
  const aabbMinX = col * GRID_CELL_CM;
  const aabbMinY = row * GRID_CELL_CM;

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
): TileCoord {
  const rot = normalizeQuarterRotation(item.rotation);
  const isQuarterTurn = rot === 90 || rot === 270;
  const effW = isQuarterTurn ? item.depth : item.width;
  const effD = isQuarterTurn ? item.width : item.depth;
  const aabbMinX = item.x + (item.width - effW) / 2;
  const aabbMinY = item.y + (item.depth - effD) / 2;

  return {
    col: cleanZero(Math.round(aabbMinX / GRID_CELL_CM)),
    row: cleanZero(Math.round(aabbMinY / GRID_CELL_CM)),
  };
}

/**
 * Builds a `TileFootprint` covering `[col, col+cols-1] x [row, row+rows-1]`.
 */
export function getFootprintAtTile(
  col: number,
  row: number,
  cols: number,
  rows: number,
): TileFootprint {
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
    cells,
  };
}

/**
 * Returns the discrete `TileFootprint` currently occupied by `item`.
 */
export function getItemFootprint(
  item: Pick<PlacedItem, 'x' | 'y' | 'width' | 'depth' | 'rotation'>,
): TileFootprint {
  const { col, row } = itemToTileTopLeft(item);
  const { cols, rows } = getItemEffectiveTileSize(item);
  return getFootprintAtTile(col, row, cols, rows);
}

/**
 * Returns the set of tile keys (`"col,row"`) intersected by any inward `door`
 * swing polygon (with `1.5 cm` grazing tolerance so adjacent flush tiles are
 * not falsely blocked).
 */
export function getDoorBlockedTiles(
  openings: WallOpening[],
  boundary: BoundaryShape,
): Set<string> {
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

  const floorTiles = getRoomFloorTiles(boundary);
  for (const tile of floorTiles) {
    const x0 = tile.col * GRID_CELL_CM;
    const y0 = tile.row * GRID_CELL_CM;
    const x1 = x0 + GRID_CELL_CM;
    const y1 = y0 + GRID_CELL_CM;
    const tilePoly: PointCm[] = [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
    ];

    for (const swingPoly of swingPolys) {
      if (polygonsIntersect(tilePoly, swingPoly, DOOR_TILE_INTERSECT_EPS_CM)) {
        blocked.add(tileKey(tile.col, tile.row));
        break;
      }
    }
  }

  return blocked;
}

/**
 * Collects all tile keys (`"col,row"`) occupied by blocking items
 * (`!item.nonBlocking`), optionally excluding `excludeItemId`.
 */
export function getOccupiedTileSet(items: PlacedItem[], excludeItemId?: string): Set<string> {
  const occupied = new Set<string>();

  for (const item of items) {
    if (item.nonBlocking) continue;
    if (excludeItemId !== undefined && item.id === excludeItemId) continue;

    const footprint = getItemFootprint(item);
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
  const rotation = normalizeQuarterRotation(item.rotation);
  const { cols, rows } = getItemEffectiveTileSize({
    width: item.width,
    depth: item.depth,
    rotation,
  });
  const footprint = getFootprintAtTile(col, row, cols, rows);
  const { x: itemX, y: itemY } = tileTopLeftToItemXY(col, row, item.width, item.depth, rotation);

  const isNonBlocking = item.nonBlocking === true;
  const occupied = isNonBlocking ? null : getOccupiedTileSet(otherItems, item.id);
  const doorBlocked = isNonBlocking ? null : getDoorBlockedTiles(openings, boundary);

  const tiles: EvaluatedTile[] = [];
  const reasonSet = new Set<TileBlockedReason>();

  for (const cell of footprint.cells) {
    if (!isTileInsideRoom(cell.col, cell.row, boundary)) {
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
 * Finds the nearest valid discrete tile placement to `(preferredCol, preferredRow)`
 * using an expanding Manhattan ring search. Returns `null` if no valid placement
 * fits within `maxRadius` (or anywhere in the room when `maxRadius` is omitted).
 */
export function findNearestValidTilePlacement(
  args: FindNearestValidTilePlacementArgs,
): NearestValidTilePlacement | null {
  const { item, preferredCol, preferredRow, boundary, otherItems, openings, maxRadius } = args;
  const rotation = normalizeQuarterRotation(item.rotation);
  const { cols, rows } = getItemEffectiveTileSize({
    width: item.width,
    depth: item.depth,
    rotation,
  });
  const { cols: roomCols, rows: roomRows } = getRoomGridDimensions(boundary);

  if (cols > roomCols || rows > roomRows) {
    return null;
  }

  const maxStartCol = roomCols - cols;
  const maxStartRow = roomRows - rows;
  const startCol = Math.round(preferredCol);
  const startRow = Math.round(preferredRow);

  const floorTileSet = new Set<string>(
    getRoomFloorTiles(boundary).map((t) => tileKey(t.col, t.row)),
  );
  const isNonBlocking = item.nonBlocking === true;
  const occupied = isNonBlocking ? null : getOccupiedTileSet(otherItems, item.id);
  const doorBlocked = isNonBlocking ? null : getDoorBlockedTiles(openings, boundary);

  const isValidAt = (col: number, row: number): boolean => {
    if (col < 0 || row < 0 || col > maxStartCol || row > maxStartRow) {
      return false;
    }
    for (let r = row; r < row + rows; r++) {
      for (let c = col; c < col + cols; c++) {
        const key = tileKey(c, r);
        if (!floorTileSet.has(key)) return false;
        if (occupied !== null && occupied.has(key)) return false;
        if (doorBlocked !== null && doorBlocked.has(key)) return false;
      }
    }
    return true;
  };

  const makeResult = (col: number, row: number): NearestValidTilePlacement => {
    const { x, y } = tileTopLeftToItemXY(col, row, item.width, item.depth, rotation);
    return {
      col,
      row,
      x,
      y,
      footprint: getFootprintAtTile(col, row, cols, rows),
    };
  };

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
 */
export function formatTileDimensions(
  widthCm: number,
  depthCm: number,
  locale: Locale,
  rotation = 0,
): string {
  const { cols, rows } = getItemEffectiveTileSize({
    width: widthCm,
    depth: depthCm,
    rotation,
  });
  const unit = locale === 'vi' ? 'ô' : 'tiles';
  return `${cols}×${rows} ${unit}`;
}
