import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DOOR_OPENING_HEIGHT_CM,
  WALL_DEFAULT_ELEVATION_BY_PRESET_ID,
  WALL_HEIGHT_CM,
  WALL_MOUNT_MIN_ELEVATION_CM,
  WALL_MOUNT_TOP_MARGIN_CM,
  WINDOW_SILL_CM,
  WINDOW_TOP_CM,
  analyzeSpatialIssues,
  evaluateWallPlacement,
  findBestWallPlacement,
  getItemAabb,
  getItemCorners,
  getItemHeightCm,
  getItemPlacementZone,
  getWallFacingRotation,
  getWallSegments,
  isPolygonInsideBoundary,
  isWallMountedItem,
  itemXYToWallOffset,
  wallOffsetToItemXY,
  type BoundaryShape,
  type LayoutProject,
  type PlacedItem,
  type WallOpening,
} from './index';
import { decodeProjectFromHash, encodeProjectToHash, validateLayoutProject } from '../share';

function makeItem(overrides: Partial<PlacedItem> & { id: string }): PlacedItem {
  return {
    presetId: 'wall-art',
    category: 'wall',
    label: 'Wall Art',
    x: 0,
    y: 0,
    width: 80,
    depth: 5,
    rotation: 0,
    color: '#c9a66b',
    placementZone: 'wall',
    ...overrides,
  };
}

describe('wallItems.ts', () => {
  it('exports expected constants, default heights, and wall-mounted detection', () => {
    assert.equal(WALL_HEIGHT_CM, 255);
    assert.equal(WALL_MOUNT_MIN_ELEVATION_CM, 25);
    assert.equal(WALL_MOUNT_TOP_MARGIN_CM, 5);
    assert.equal(DOOR_OPENING_HEIGHT_CM, 210);
    assert.equal(WINDOW_SILL_CM, 85);
    assert.equal(WINDOW_TOP_CM, 210);

    assert.deepEqual(WALL_DEFAULT_ELEVATION_BY_PRESET_ID, {
      'wall-art': 135,
      'wall-shelf': 145,
      'wall-tv': 105,
      'wall-ac': 205,
      'wall-clock': 160,
      'wall-pegboard': 115,
    });

    assert.equal(getItemHeightCm({ presetId: 'wall-art' }), 50);
    assert.equal(getItemHeightCm({ presetId: 'wall-shelf' }), 25);
    assert.equal(getItemHeightCm({ presetId: 'wall-tv' }), 65);
    assert.equal(getItemHeightCm({ presetId: 'wall-ac' }), 30);
    assert.equal(getItemHeightCm({ presetId: 'wall-clock' }), 40);
    assert.equal(getItemHeightCm({ presetId: 'wall-pegboard' }), 55);

    assert.equal(
      getItemPlacementZone({ presetId: 'wall-tv', category: 'wall' }),
      'wall',
    );
    assert.equal(
      isWallMountedItem({ presetId: 'wall-ac', category: 'wall' }),
      true,
    );
    assert.equal(
      isWallMountedItem({
        presetId: 'custom',
        category: 'decor',
        wallSide: 'top',
      }),
      true,
    );
    assert.equal(
      isWallMountedItem({ presetId: 'bed-160', category: 'bed' }),
      false,
    );
  });

  it('maps inward normals to quarter rotations so local +Z faces into the room', () => {
    assert.equal(getWallFacingRotation({ x: 0, y: 1 }), 0);
    assert.equal(getWallFacingRotation({ x: -1, y: 0 }), 90);
    assert.equal(getWallFacingRotation({ x: 0, y: -1 }), 180);
    assert.equal(getWallFacingRotation({ x: 1, y: 0 }), 270);
  });

  it('places items flush and strictly inside the room on all 4 rect walls and all 6 L-shape walls', () => {
    const rectBoundary: BoundaryShape = { type: 'rect', width: 400, height: 320 };
    const lShapeBoundaries: BoundaryShape[] = (['tr', 'tl', 'br', 'bl'] as const).map(
      (cutCorner) => ({
        type: 'l-shape',
        width: 450,
        height: 380,
        cutWidth: 160,
        cutHeight: 140,
        cutCorner,
      }),
    );

    for (const boundary of [rectBoundary, ...lShapeBoundaries]) {
      const segments = getWallSegments(boundary);
      for (const seg of segments) {
        const widthCm = 80;
        const depthCm = 20;
        const offsetCm = 30;
        const { x, y, rotation } = wallOffsetToItemXY(seg, offsetCm, widthCm, depthCm);
        const item = { x, y, width: widthCm, depth: depthCm, rotation };
        const aabb = getItemAabb(item);

        // Must be strictly inside the room boundary (0 cm tolerance)
        assert.equal(
          isPolygonInsideBoundary(getItemCorners(item), boundary, 1e-6),
          true,
          `Expected item on wall ${seg.side} (${boundary.type}) to stay inside room`,
        );

        // Must sit flush against the wall segment
        if (seg.orientation === 'horizontal') {
          assert.equal(aabb.minX, seg.start.x + offsetCm);
          assert.equal(aabb.maxX, seg.start.x + offsetCm + widthCm);
          if (seg.inwardNormal.y > 0) {
            assert.equal(aabb.minY, seg.start.y);
            assert.equal(aabb.maxY, seg.start.y + depthCm);
          } else {
            assert.equal(aabb.maxY, seg.start.y);
            assert.equal(aabb.minY, seg.start.y - depthCm);
          }
        } else {
          assert.equal(aabb.minY, seg.start.y + offsetCm);
          assert.equal(aabb.maxY, seg.start.y + offsetCm + widthCm);
          if (seg.inwardNormal.x > 0) {
            assert.equal(aabb.minX, seg.start.x);
            assert.equal(aabb.maxX, seg.start.x + depthCm);
          } else {
            assert.equal(aabb.maxX, seg.start.x);
            assert.equal(aabb.minX, seg.start.x - depthCm);
          }
        }

        // Exact inverse round-trip
        assert.equal(itemXYToWallOffset(item, seg), offsetCm);
      }
    }
  });

  it('snaps to 5 cm grid, clamps to wall bounds, and flags out-of-bounds items', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 300, height: 280 };
    const art = makeItem({ id: 'art-1', presetId: 'wall-art', width: 80, depth: 5 });

    // Snaps offset 32 -> 30 and elevation 138 -> 140
    const snapped = evaluateWallPlacement({
      item: art,
      wallSide: 'top',
      offsetCm: 32,
      elevationCm: 138,
      boundary,
      otherItems: [],
      openings: [],
    });
    assert.equal(snapped.valid, true);
    assert.equal(snapped.offsetCm, 30);
    assert.equal(snapped.elevationCm, 140);

    // Clamps low elevation to 25 and high offset to 300 - 80 = 220
    const clamped = evaluateWallPlacement({
      item: art,
      wallSide: 'top',
      offsetCm: 999,
      elevationCm: 5,
      boundary,
      otherItems: [],
      openings: [],
    });
    assert.equal(clamped.valid, true);
    assert.equal(clamped.offsetCm, 220);
    assert.equal(clamped.elevationCm, WALL_MOUNT_MIN_ELEVATION_CM);

    // Item wider than wall -> out-of-bounds
    const tooWide = evaluateWallPlacement({
      item: makeItem({ id: 'wide-1', width: 350, depth: 5 }),
      wallSide: 'top',
      offsetCm: 0,
      elevationCm: 135,
      boundary,
      otherItems: [],
      openings: [],
    });
    assert.equal(tooWide.valid, false);
    assert.ok(tooWide.blockedReasons.includes('out-of-bounds'));

    // Item taller than wall height minus top margin and min elevation -> out-of-bounds
    const tooTall = evaluateWallPlacement({
      item: makeItem({ id: 'tall-1', width: 60, depth: 5, height: 230 }),
      wallSide: 'top',
      offsetCm: 50,
      elevationCm: 25,
      boundary,
      otherItems: [],
      openings: [],
    });
    assert.equal(tooTall.valid, false);
    assert.ok(tooTall.blockedReasons.includes('out-of-bounds'));

    // Nonexistent inner wall on rect boundary -> out-of-bounds
    const missingWall = evaluateWallPlacement({
      item: art,
      wallSide: 'inner-h',
      offsetCm: 0,
      elevationCm: 135,
      boundary,
      otherItems: [],
      openings: [],
    });
    assert.equal(missingWall.valid, false);
    assert.ok(missingWall.blockedReasons.includes('out-of-bounds'));
  });

  it('blocks door/window cutouts while allowing an AC unit at 210..240 above them', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 400, height: 300 };
    const openings: WallOpening[] = [
      { id: 'win-1', kind: 'window', wall: 'top', offset: 120, width: 140 },
      { id: 'door-1', kind: 'door', wall: 'right', offset: 60, width: 90, swing: 'in-left' },
      { id: 'outlet-1', kind: 'outlet', wall: 'top', offset: 20, width: 15 },
    ];

    // Poster overlapping window (120..260 x 85..210) -> opening-blocked
    const artOverWindow = evaluateWallPlacement({
      item: makeItem({ id: 'art-w', presetId: 'wall-art', width: 80, depth: 5 }),
      wallSide: 'top',
      offsetCm: 150,
      elevationCm: 135,
      boundary,
      otherItems: [],
      openings,
    });
    assert.equal(artOverWindow.valid, false);
    assert.deepEqual(artOverWindow.blockedReasons, ['opening-blocked']);

    // AC at 210..240 directly above the 210 cm window -> VALID
    const acAboveWindow = evaluateWallPlacement({
      item: makeItem({ id: 'ac-1', presetId: 'wall-ac', width: 90, depth: 25, height: 30 }),
      wallSide: 'top',
      offsetCm: 145,
      elevationCm: 210,
      boundary,
      otherItems: [],
      openings,
    });
    assert.equal(acAboveWindow.valid, true);
    assert.deepEqual(acAboveWindow.blockedReasons, []);

    // AC at 210..240 directly above the 210 cm door -> VALID
    const acAboveDoor = evaluateWallPlacement({
      item: makeItem({ id: 'ac-2', presetId: 'wall-ac', width: 90, depth: 25, height: 30 }),
      wallSide: 'right',
      offsetCm: 60,
      elevationCm: 210,
      boundary,
      otherItems: [],
      openings,
    });
    assert.equal(acAboveDoor.valid, true);

    // Shelf at 145..170 overlapping door -> opening-blocked
    const shelfOverDoor = evaluateWallPlacement({
      item: makeItem({ id: 'shelf-d', presetId: 'wall-shelf', width: 80, depth: 20, height: 25 }),
      wallSide: 'right',
      offsetCm: 65,
      elevationCm: 145,
      boundary,
      otherItems: [],
      openings,
    });
    assert.equal(shelfOverDoor.valid, false);
    assert.deepEqual(shelfOverDoor.blockedReasons, ['opening-blocked']);

    // Low shelf under window sill (elevation 40..65 < 85) -> VALID
    const shelfUnderWindow = evaluateWallPlacement({
      item: makeItem({ id: 'shelf-low', presetId: 'wall-shelf', width: 80, depth: 20, height: 25 }),
      wallSide: 'top',
      offsetCm: 140,
      elevationCm: 40,
      boundary,
      otherItems: [],
      openings,
    });
    assert.equal(shelfUnderWindow.valid, true);

    // Outlet does not block wall-mounted art
    const artOverOutlet = evaluateWallPlacement({
      item: makeItem({ id: 'art-out', presetId: 'wall-art', width: 60, depth: 5 }),
      wallSide: 'top',
      offsetCm: 10,
      elevationCm: 135,
      boundary,
      otherItems: [],
      openings,
    });
    assert.equal(artOverOutlet.valid, true);
  });

  it('allows poster above 85cm bed, blocks TV clipping 200cm wardrobe, and detects same-wall overlaps', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 400, height: 320 };

    const bed: PlacedItem = {
      id: 'bed-1',
      presetId: 'bed-160',
      category: 'bed',
      label: 'Bed 160',
      x: 40,
      y: 0,
      width: 160,
      depth: 200,
      height: 85,
      rotation: 0,
      color: '#a89f91',
      placementZone: 'floor',
    };

    const wardrobe: PlacedItem = {
      id: 'wardrobe-1',
      presetId: 'wardrobe-2door',
      category: 'storage',
      label: 'Wardrobe',
      x: 240,
      y: 0,
      width: 120,
      depth: 60,
      height: 200,
      rotation: 0,
      color: '#8b6f47',
      placementZone: 'floor',
    };

    // Poster at 135..185 above 85cm bed -> VALID
    const posterAboveBed = evaluateWallPlacement({
      item: makeItem({ id: 'art-bed', presetId: 'wall-art', width: 100, depth: 5, height: 50 }),
      wallSide: 'top',
      offsetCm: 70,
      elevationCm: 135,
      boundary,
      otherItems: [bed, wardrobe],
      openings: [],
    });
    assert.equal(posterAboveBed.valid, true);

    // TV at 105..170 clipping 200cm wardrobe -> BLOCKED ('occupied')
    const tvInWardrobe = evaluateWallPlacement({
      item: makeItem({ id: 'tv-1', presetId: 'wall-tv', width: 110, depth: 10, height: 65 }),
      wallSide: 'top',
      offsetCm: 245,
      elevationCm: 105,
      boundary,
      otherItems: [bed, wardrobe],
      openings: [],
    });
    assert.equal(tvInWardrobe.valid, false);
    assert.deepEqual(tvInWardrobe.blockedReasons, ['occupied']);

    // Same-wall overlap between two wall items
    const placedArt: PlacedItem = {
      ...makeItem({ id: 'art-bed', presetId: 'wall-art', width: 100, depth: 5, height: 50 }),
      x: posterAboveBed.itemX,
      y: posterAboveBed.itemY,
      rotation: posterAboveBed.rotation,
      elevationCm: posterAboveBed.elevationCm,
      wallSide: 'top',
    };

    const overlappingClock = evaluateWallPlacement({
      item: makeItem({ id: 'clock-1', presetId: 'wall-clock', width: 40, depth: 5, height: 40 }),
      wallSide: 'top',
      offsetCm: 100,
      elevationCm: 150,
      boundary,
      otherItems: [bed, wardrobe, placedArt],
      openings: [],
    });
    assert.equal(overlappingClock.valid, false);
    assert.deepEqual(overlappingClock.blockedReasons, ['occupied']);

    // Clock beside the art (offset 175) -> VALID
    const clearClock = evaluateWallPlacement({
      item: makeItem({ id: 'clock-2', presetId: 'wall-clock', width: 40, depth: 5, height: 40 }),
      wallSide: 'top',
      offsetCm: 175,
      elevationCm: 150,
      boundary,
      otherItems: [bed, wardrobe, placedArt],
      openings: [],
    });
    assert.equal(clearClock.valid, true);
  });

  it('findBestWallPlacement prefers preferredWall, falls back across walls, and returns null when none fit', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 300, height: 240 };
    const tv = makeItem({ id: 'tv-new', presetId: 'wall-tv', width: 120, depth: 10, height: 65 });

    // Prefers 'left' when requested and clear -> centered at (240 - 120) / 2 = 60
    const onLeft = findBestWallPlacement({
      item: tv,
      boundary,
      otherItems: [],
      openings: [],
      preferredWall: 'left',
    });
    assert.ok(onLeft);
    assert.equal(onLeft.wallSide, 'left');
    assert.equal(onLeft.offsetCm, 60);
    assert.equal(onLeft.elevationCm, 105);
    assert.equal(onLeft.rotation, 270);

    // When 'top' is completely blocked by a huge window, falls back to 'left'
    const openings: WallOpening[] = [
      { id: 'win-full', kind: 'window', wall: 'top', offset: 0, width: 300 },
    ];
    const fallback = findBestWallPlacement({
      item: tv,
      boundary,
      otherItems: [],
      openings,
    });
    assert.ok(fallback);
    assert.equal(fallback.wallSide, 'left');

    // When item is wider than every wall -> returns null
    const giant = makeItem({ id: 'giant', presetId: 'wall-tv', width: 500, depth: 10, height: 65 });
    const none = findBestWallPlacement({
      item: giant,
      boundary,
      otherItems: [],
      openings: [],
    });
    assert.equal(none, null);
  });

  it('integrates with analyzeSpatialIssues and share.ts validation', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 400, height: 320 };
    const door: WallOpening = {
      id: 'door-1',
      kind: 'door',
      wall: 'top',
      offset: 40,
      width: 90,
      swing: 'in-left',
    };

    const topSeg = getWallSegments(boundary).find((s) => s.side === 'top')!;
    const acPos = wallOffsetToItemXY(topSeg, 40, 90, 25);
    const acHigh: PlacedItem = {
      ...makeItem({ id: 'ac-high', presetId: 'wall-ac', width: 90, depth: 25, height: 30 }),
      x: acPos.x,
      y: acPos.y,
      rotation: acPos.rotation,
      elevationCm: 210,
      wallSide: 'top',
    };

    const shelfPos = wallOffsetToItemXY(topSeg, 200, 80, 20);
    const shelf: PlacedItem = {
      ...makeItem({ id: 'shelf-1', presetId: 'wall-shelf', width: 80, depth: 20, height: 25 }),
      x: shelfPos.x,
      y: shelfPos.y,
      rotation: shelfPos.rotation,
      elevationCm: 145,
      wallSide: 'top',
      clearance: { front: 60 },
    };

    const bed: PlacedItem = {
      id: 'bed-1',
      presetId: 'bed-160',
      category: 'bed',
      label: 'Bed',
      x: 160,
      y: 0,
      width: 160,
      depth: 200,
      height: 85,
      rotation: 0,
      color: '#aaa',
      placementZone: 'floor',
    };

    // High AC (>= 210cm) over door swing + shelf above bed should produce ZERO spatial issues
    const issues = analyzeSpatialIssues(
      {
        id: 'v1',
        label: 'A',
        boundary,
        openings: [door],
        items: [acHigh, shelf, bed],
      },
      'room',
    );
    assert.deepEqual(issues, []);

    // Low wall shelf (< 210cm) intersecting door swing SHOULD report DOOR_SWING_BLOCKED
    const lowShelfOverDoor: PlacedItem = {
      ...acHigh,
      id: 'shelf-door',
      presetId: 'wall-shelf',
      elevationCm: 145,
    };
    const doorIssues = analyzeSpatialIssues(
      {
        id: 'v1',
        label: 'A',
        boundary,
        openings: [door],
        items: [lowShelfOverDoor],
      },
      'room',
    );
    assert.ok(doorIssues.some((i) => i.code === 'DOOR_SWING_BLOCKED'));

    // share.ts round-trip preserves placementZone: 'wall' and wallSide
    const project: LayoutProject = {
      version: 1,
      id: 'proj-1',
      name: 'Wall Test',
      mode: 'room',
      unit: 'metric',
      activeVariantId: 'v1',
      variants: [
        {
          id: 'v1',
          label: 'A',
          boundary,
          openings: [door],
          items: [acHigh],
        },
      ],
      updatedAt: 1700000000000,
    };
    const decoded = decodeProjectFromHash(encodeProjectToHash(project));
    assert.ok(decoded);
    assert.equal(decoded.variants[0]?.items[0]?.placementZone, 'wall');
    assert.equal(decoded.variants[0]?.items[0]?.wallSide, 'top');

    // Invalid wallSide is rejected
    const badProject = structuredClone(project) as unknown as Record<string, unknown>;
    (
      ((badProject.variants as Array<Record<string, unknown>>)[0]?.items as Array<
        Record<string, unknown>
      >)[0] as Record<string, unknown>
    ).wallSide = 'ceiling';
    assert.equal(validateLayoutProject(badProject), null);
  });
});
