import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  MIN_TABLETOP_DIM_CM,
  analyzeSpatialIssues,
  canItemFitUnderTable,
  doItemsVolumetricallyCollide,
  evaluateVolumetricPlacement,
  findBestPlacementForNewItem,
  findSupportingSurfaceAt,
  getItemAabb,
  getItemHeightCm,
  getItemPlacementZone,
  getItemSurfaceProfile,
  isChairItem,
  type BoundaryShape,
  type LayoutVariant,
  type PlacedItem,
} from './index';

function makeItem(overrides: Partial<PlacedItem> = {}): PlacedItem {
  return {
    id: 'item-1',
    presetId: 'desk-120',
    category: 'living',
    label: 'Desk',
    x: 100,
    y: 100,
    width: 125,
    depth: 75,
    rotation: 0,
    color: '#D9A875',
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

describe('surfaces.ts volumetric placement engine', () => {
  it('resolves tabletop surface profiles, under-table cavities, heights, and placement zones', () => {
    assert.equal(MIN_TABLETOP_DIM_CM, 10);

    // Desk clamps topSurfaceCm to [65, 82] with underClearance = top - 5
    assert.deepEqual(
      getItemSurfaceProfile({ presetId: 'desk-120', category: 'living' }),
      { topSurfaceCm: 75, underClearanceCm: 70, allowChairTuck: true },
    );
    assert.deepEqual(
      getItemSurfaceProfile({ presetId: 'desk-140', category: 'living', height: 80 }),
      { topSurfaceCm: 80, underClearanceCm: 75, allowChairTuck: true },
    );
    assert.deepEqual(
      getItemSurfaceProfile({ presetId: 'desk-120', category: 'living', height: 95 }),
      { topSurfaceCm: 82, underClearanceCm: 77, allowChairTuck: true },
    );

    // Dining table & vanity (mirror total height 135 cm, tabletop at 75 cm, clearance 68 cm)
    assert.deepEqual(
      getItemSurfaceProfile({ presetId: 'dining-table-4', category: 'living' }),
      { topSurfaceCm: 75, underClearanceCm: 70, allowChairTuck: true },
    );
    assert.deepEqual(
      getItemSurfaceProfile({ presetId: 'vanity', category: 'sleep', height: 135 }),
      { topSurfaceCm: 75, underClearanceCm: 68, allowChairTuck: true },
    );

    // Solid-body tabletop surfaces (no under-table cavity)
    assert.deepEqual(
      getItemSurfaceProfile({ presetId: 'coffee-table', category: 'living' }),
      { topSurfaceCm: 42 },
    );
    assert.deepEqual(
      getItemSurfaceProfile({ presetId: 'nightstand', category: 'sleep' }),
      { topSurfaceCm: 52 },
    );
    assert.deepEqual(
      getItemSurfaceProfile({ presetId: 'tv-stand', category: 'living' }),
      { topSurfaceCm: 52 },
    );
    assert.deepEqual(
      getItemSurfaceProfile({ presetId: 'shoe-cabinet', category: 'storage' }),
      { topSurfaceCm: 95 },
    );
    assert.deepEqual(
      getItemSurfaceProfile({ presetId: 'vinyl-console', category: 'decor' }),
      { topSurfaceCm: 80 },
    );

    // Non-surface items return empty profile
    assert.deepEqual(getItemSurfaceProfile({ presetId: 'bed-160', category: 'sleep' }), {});
    assert.deepEqual(
      getItemSurfaceProfile({ presetId: 'wardrobe-2door', category: 'storage' }),
      {},
    );
    assert.deepEqual(
      getItemSurfaceProfile({ presetId: 'desk-lamp', category: 'tabletop' }),
      {},
    );

    // Height fallbacks
    assert.equal(getItemHeightCm({ presetId: 'monitor' }), 42);
    assert.equal(getItemHeightCm({ presetId: 'keyboard-set' }), 5);
    assert.equal(getItemHeightCm({ presetId: 'pc-tower' }), 45);
    assert.equal(getItemHeightCm({ presetId: 'under-desk-drawer' }), 60);
    assert.equal(getItemHeightCm({ presetId: 'trash-bin' }), 32);
    assert.equal(getItemHeightCm({ presetId: 'rug-160x230', nonBlocking: true }), 2);
    assert.equal(getItemHeightCm({ presetId: 'monitor', height: 50 }), 50);

    // Placement zone defaults and overrides
    assert.equal(getItemPlacementZone({ presetId: 'monitor', category: 'tabletop' }), 'surface');
    assert.equal(getItemPlacementZone({ presetId: 'mug-tray', category: 'tabletop' }), 'surface');
    assert.equal(
      getItemPlacementZone({ presetId: 'pc-tower', category: 'tabletop' }),
      'floor-or-surface',
    );
    assert.equal(
      getItemPlacementZone({ presetId: 'woven-basket', category: 'decor' }),
      'floor-or-surface',
    );
    assert.equal(
      getItemPlacementZone({ presetId: 'plant', category: 'decor' }),
      'floor-or-surface',
    );
    assert.equal(getItemPlacementZone({ presetId: 'desk-120', category: 'living' }), 'floor');
    assert.equal(
      getItemPlacementZone({
        presetId: 'custom',
        category: 'decor',
        placementZone: 'surface',
      }),
      'surface',
    );

    assert.equal(isChairItem({ presetId: 'ergo-chair', category: 'living' }), true);
    assert.equal(isChairItem({ presetId: 'armchair', category: 'living' }), false);
  });

  it('detects supporting surfaces, enforces containment, picks highest surface, and avoids cycles', () => {
    const desk = makeItem({
      id: 'desk',
      presetId: 'desk-120',
      x: 100,
      y: 100,
      width: 125,
      depth: 75,
      height: 75,
    });
    const coffee = makeItem({
      id: 'coffee',
      presetId: 'coffee-table',
      x: 100,
      y: 100,
      width: 125,
      depth: 75,
      height: 42,
    });
    const monitor = makeItem({
      id: 'mon',
      presetId: 'monitor',
      category: 'tabletop',
      width: 60,
      depth: 20,
      height: 42,
    });

    // Fully inside desk picks highest surface (75 cm over 42 cm)
    const match = findSupportingSurfaceAt({
      item: monitor,
      minXCm: 130,
      minYCm: 110,
      otherItems: [coffee, desk],
    });
    assert.ok(match);
    assert.equal(match.supportItem.id, 'desk');
    assert.equal(match.elevationCm, 75);

    // Overhanging desk edge by 5 cm returns null
    const overhang = findSupportingSurfaceAt({
      item: monitor,
      minXCm: 170,
      minYCm: 110,
      otherItems: [desk],
    });
    assert.equal(overhang, null);

    // Respects excludeIds
    const excluded = findSupportingSurfaceAt({
      item: monitor,
      minXCm: 130,
      minYCm: 110,
      otherItems: [desk],
      excludeIds: new Set(['desk']),
    });
    assert.equal(excluded, null);

    // Prevents circular support
    const childDesk = makeItem({
      id: 'desk-child',
      presetId: 'nightstand',
      x: 100,
      y: 100,
      width: 100,
      depth: 75,
      supportItemId: 'mon',
    });
    const cycleCheck = findSupportingSurfaceAt({
      item: monitor,
      minXCm: 110,
      minYCm: 110,
      otherItems: [childDesk],
    });
    assert.equal(cycleCheck, null);
  });

  it('allows under-desk cavity items and blocks tall furniture under desks', () => {
    const desk = makeItem({
      id: 'desk',
      presetId: 'desk-120',
      x: 100,
      y: 100,
      width: 125,
      depth: 75,
      height: 75,
    });
    const vanity = makeItem({
      id: 'vanity',
      presetId: 'vanity',
      category: 'sleep',
      x: 250,
      y: 100,
      width: 75,
      depth: 50,
      height: 135,
    });

    const underItems = [
      makeItem({ id: 'pc', presetId: 'pc-tower', x: 110, y: 110, width: 25, depth: 45, height: 45 }),
      makeItem({
        id: 'drawer',
        presetId: 'under-desk-drawer',
        x: 150,
        y: 110,
        width: 40,
        depth: 45,
        height: 60,
      }),
      makeItem({ id: 'bin', presetId: 'trash-bin', x: 195, y: 110, width: 25, depth: 25, height: 32 }),
      makeItem({
        id: 'basket',
        presetId: 'woven-basket',
        x: 110,
        y: 110,
        width: 40,
        depth: 40,
        height: 45,
      }),
    ];

    for (const under of underItems) {
      assert.equal(canItemFitUnderTable(under, desk), true, `Expected ${under.presetId} under desk`);
      assert.equal(doItemsVolumetricallyCollide(under, desk), false);
      assert.equal(doItemsVolumetricallyCollide(desk, under), false);
      assert.equal(canItemFitUnderTable(under, vanity), true, `Expected ${under.presetId} under vanity`);
    }

    // Two under-desk items colliding with each other STILL collide
    const pc1 = underItems[0]!;
    const basketOverlap = underItems[3]!;
    assert.equal(doItemsVolumetricallyCollide(pc1, basketOverlap), true);

    // Tall wardrobe (200 cm) is strictly blocked under desk
    const wardrobe = makeItem({
      id: 'wardrobe',
      presetId: 'wardrobe-2door',
      category: 'storage',
      x: 100,
      y: 100,
      width: 125,
      depth: 50,
      height: 200,
    });
    assert.equal(canItemFitUnderTable(wardrobe, desk), false);
    assert.equal(doItemsVolumetricallyCollide(wardrobe, desk), true);

    // Coffee table (no under-table cavity) blocks pc-tower underneath it
    const coffee = makeItem({
      id: 'coffee',
      presetId: 'coffee-table',
      x: 100,
      y: 100,
      width: 100,
      depth: 50,
      height: 42,
    });
    assert.equal(canItemFitUnderTable(pc1, coffee), false);
    assert.equal(doItemsVolumetricallyCollide(pc1, coffee), true);
  });

  it('allows partial chair tuck-in up to 55% overlap and blocks buried chairs', () => {
    const desk = makeItem({
      id: 'desk',
      presetId: 'desk-120',
      x: 100,
      y: 100,
      width: 125,
      depth: 75,
      height: 75,
    });

    // Chair 75x75 tucked 30 cm under desk front (y=145..220 vs desk y=100..175 => 40% overlap)
    const chairTucked40 = makeItem({
      id: 'chair',
      presetId: 'ergo-chair',
      x: 125,
      y: 145,
      width: 75,
      depth: 75,
      height: 92,
    });
    assert.equal(canItemFitUnderTable(chairTucked40, desk), true);
    assert.equal(doItemsVolumetricallyCollide(chairTucked40, desk), false);

    // Chair tucked 40 cm under desk (40/75 = 53.3% <= 55%) -> allowed
    const chairTucked53 = makeItem({
      id: 'chair-53',
      presetId: 'ergo-chair',
      x: 125,
      y: 135,
      width: 75,
      depth: 75,
      height: 92,
    });
    assert.equal(canItemFitUnderTable(chairTucked53, desk), true);
    assert.equal(doItemsVolumetricallyCollide(chairTucked53, desk), false);

    // Chair pushed 50 cm under desk (50/75 = 66.7% > 55%) -> blocked
    const chairOverTucked = makeItem({
      id: 'chair-67',
      presetId: 'ergo-chair',
      x: 125,
      y: 125,
      width: 75,
      depth: 75,
      height: 92,
    });
    assert.equal(canItemFitUnderTable(chairOverTucked, desk), false);
    assert.equal(doItemsVolumetricallyCollide(chairOverTucked, desk), true);

    // Chair buried 100% under desk -> blocked
    const chairBuried = makeItem({
      id: 'chair-100',
      presetId: 'ergo-chair',
      x: 125,
      y: 100,
      width: 75,
      depth: 75,
      height: 92,
    });
    assert.equal(canItemFitUnderTable(chairBuried, desk), false);
    assert.equal(doItemsVolumetricallyCollide(chairBuried, desk), true);
  });

  it('evaluates monitor + keyboard side-by-side vs overlapping on desk, and tracks underItemIds', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 400, height: 400 };
    const desk = makeItem({
      id: 'desk',
      presetId: 'desk-120',
      x: 100,
      y: 100,
      width: 125,
      depth: 75,
      height: 75,
    });
    const monitor = makeItem({
      id: 'mon',
      presetId: 'monitor',
      category: 'tabletop',
      x: 130,
      y: 105,
      width: 60,
      depth: 20,
      height: 42,
      elevationCm: 75,
      supportItemId: 'desk',
      placementZone: 'surface',
    });
    const keyboard = makeItem({
      id: 'kbd',
      presetId: 'keyboard-set',
      category: 'tabletop',
      x: 135,
      y: 135,
      width: 55,
      depth: 25,
      height: 5,
      placementZone: 'surface',
    });
    const pcTower = makeItem({
      id: 'pc',
      presetId: 'pc-tower',
      category: 'tabletop',
      x: 105,
      y: 110,
      width: 25,
      depth: 45,
      height: 45,
      placementZone: 'floor-or-surface',
    });

    // Keyboard placed in front of monitor on desk -> valid & onSurface
    const kbdValid = evaluateVolumetricPlacement({
      item: keyboard,
      minXCm: 135,
      minYCm: 135,
      boundary,
      otherItems: [desk, monitor, pcTower],
      openings: [],
    });
    assert.equal(kbdValid.valid, true);
    assert.equal(kbdValid.onSurface, true);
    assert.equal(kbdValid.elevationCm, 75);
    assert.equal(kbdValid.supportItemId, 'desk');

    // Keyboard placed overlapping monitor on desk -> occupied
    const kbdOverlap = evaluateVolumetricPlacement({
      item: keyboard,
      minXCm: 135,
      minYCm: 110,
      boundary,
      otherItems: [desk, monitor, pcTower],
      openings: [],
    });
    assert.equal(kbdOverlap.valid, false);
    assert.equal(kbdOverlap.onSurface, true);
    assert.deepEqual(kbdOverlap.blockedReasons, ['occupied']);

    // Monitor overhanging desk edge in auto mode -> occupied (does not drop under desk)
    const monOverhang = evaluateVolumetricPlacement({
      item: monitor,
      minXCm: 195,
      minYCm: 110,
      boundary,
      otherItems: [desk],
      openings: [],
      placementMode: 'auto',
    });
    assert.equal(monOverhang.valid, false);
    assert.equal(monOverhang.onSurface, false);
    assert.deepEqual(monOverhang.blockedReasons, ['occupied']);

    // PC tower placed under desk -> valid on floor with underItemIds = ['desk']
    const pcUnder = evaluateVolumetricPlacement({
      item: pcTower,
      minXCm: 105,
      minYCm: 110,
      boundary,
      otherItems: [desk, monitor],
      openings: [],
      placementMode: 'auto',
    });
    assert.equal(pcUnder.valid, true);
    assert.equal(pcUnder.onSurface, false);
    assert.equal(pcUnder.elevationCm, 0);
    assert.deepEqual(pcUnder.underItemIds, ['desk']);

    // PC tower lifted onto desk via placementMode: 'surface'
    const pcOnDesk = evaluateVolumetricPlacement({
      item: pcTower,
      minXCm: 195,
      minYCm: 110,
      boundary,
      otherItems: [desk, monitor],
      openings: [],
      placementMode: 'surface',
    });
    assert.equal(pcOnDesk.valid, true);
    assert.equal(pcOnDesk.onSurface, true);
    assert.equal(pcOnDesk.elevationCm, 75);
    assert.equal(pcOnDesk.supportItemId, 'desk');
  });

  it('auto-lands tabletop items onto desks via findBestPlacementForNewItem and falls back cleanly', () => {
    const boundary: BoundaryShape = { type: 'rect', width: 350, height: 400 };
    const desk = makeItem({
      id: 'desk',
      presetId: 'desk-120',
      x: 200,
      y: 100,
      width: 125,
      depth: 75,
      height: 75,
    });
    const nightstand = makeItem({
      id: 'nightstand',
      presetId: 'nightstand',
      category: 'sleep',
      x: 20,
      y: 20,
      width: 50,
      depth: 50,
      height: 52,
    });

    // Monitor automatically lands on desk (higher priority than nightstand)
    const monSpot = findBestPlacementForNewItem({
      item: {
        id: 'mon-new',
        presetId: 'monitor',
        category: 'tabletop',
        width: 60,
        depth: 20,
        height: 42,
        rotation: 0,
        placementZone: 'surface',
      },
      boundary,
      otherItems: [nightstand, desk],
      openings: [],
    });
    assert.ok(monSpot);
    assert.equal(monSpot.supportItemId, 'desk');
    assert.equal(monSpot.elevationCm, 75);
    const monAabb = getItemAabb({
      x: monSpot.x,
      y: monSpot.y,
      width: 60,
      depth: 20,
      rotation: 0,
    });
    assert.ok(monAabb.minX >= 200 && monAabb.maxX <= 325);
    assert.ok(monAabb.minY >= 100 && monAabb.maxY <= 175);

    // Second item (mug) also lands on desk without colliding with monitor
    const placedMon = makeItem({
      id: 'mon-new',
      presetId: 'monitor',
      category: 'tabletop',
      x: monSpot.x,
      y: monSpot.y,
      width: 60,
      depth: 20,
      height: 42,
      elevationCm: monSpot.elevationCm,
      supportItemId: monSpot.supportItemId,
      placementZone: 'surface',
    });
    const mugSpot = findBestPlacementForNewItem({
      item: {
        id: 'mug-new',
        presetId: 'mug-tray',
        category: 'tabletop',
        width: 15,
        depth: 15,
        height: 12,
        rotation: 0,
        placementZone: 'surface',
      },
      boundary,
      otherItems: [nightstand, desk, placedMon],
      openings: [],
    });
    assert.ok(mugSpot);
    assert.equal(mugSpot.supportItemId, 'desk');
    assert.equal(mugSpot.elevationCm, 75);
    const placedMug = makeItem({
      id: 'mug-new',
      presetId: 'mug-tray',
      category: 'tabletop',
      x: mugSpot.x,
      y: mugSpot.y,
      width: 15,
      depth: 15,
      height: 12,
      elevationCm: mugSpot.elevationCm,
      supportItemId: mugSpot.supportItemId,
      placementZone: 'surface',
    });
    assert.equal(doItemsVolumetricallyCollide(placedMon, placedMug), false);

    // With no tables in room, monitor falls back to open floor
    const floorFallback = findBestPlacementForNewItem({
      item: {
        id: 'mon-floor',
        presetId: 'monitor',
        category: 'tabletop',
        width: 60,
        depth: 20,
        height: 42,
        rotation: 0,
        placementZone: 'surface',
      },
      boundary,
      otherItems: [],
      openings: [],
    });
    assert.ok(floorFallback);
    assert.equal(floorFallback.elevationCm, 0);
    assert.equal(floorFallback.supportItemId, undefined);
  });

  it('produces zero false spatial issues for a fully dressed desk with tabletop props, PC under desk, and tucked chair', () => {
    const desk = makeItem({
      id: 'desk',
      presetId: 'desk-120',
      x: 100,
      y: 80,
      width: 125,
      depth: 75,
      height: 75,
      clearance: { front: 70 },
    });
    const monitor = makeItem({
      id: 'mon',
      presetId: 'monitor',
      category: 'tabletop',
      x: 130,
      y: 85,
      width: 60,
      depth: 20,
      height: 42,
      elevationCm: 75,
      supportItemId: 'desk',
      placementZone: 'surface',
    });
    const keyboard = makeItem({
      id: 'kbd',
      presetId: 'keyboard-set',
      category: 'tabletop',
      x: 135,
      y: 120,
      width: 55,
      depth: 25,
      height: 5,
      elevationCm: 75,
      supportItemId: 'desk',
      placementZone: 'surface',
    });
    // PC tower tucked under far-right side of desk (x=200..225, y=95..140)
    const pcTower = makeItem({
      id: 'pc',
      presetId: 'pc-tower',
      category: 'tabletop',
      x: 200,
      y: 95,
      width: 25,
      depth: 45,
      height: 45,
      placementZone: 'floor-or-surface',
    });
    // Chair tucked 25 cm under front-left/center of desk (x=120..195, y=130..205),
    // overlapping keyboard's 2D footprint on the tabletop above without colliding!
    const chair = makeItem({
      id: 'chair',
      presetId: 'ergo-chair',
      x: 120,
      y: 130,
      width: 75,
      depth: 75,
      height: 92,
    });

    assert.equal(doItemsVolumetricallyCollide(chair, keyboard), false);
    assert.equal(doItemsVolumetricallyCollide(chair, desk), false);
    assert.equal(doItemsVolumetricallyCollide(pcTower, desk), false);

    const variant = makeVariant({
      boundary: { type: 'rect', width: 350, height: 400 },
      items: [desk, monitor, keyboard, pcTower, chair],
    });

    const issues = analyzeSpatialIssues(variant, 'room');
    assert.deepEqual(issues, []);

    // Real collision between two tabletop items on the desk IS flagged as ITEM_OVERLAP
    const overlappingLamp = makeItem({
      id: 'lamp',
      presetId: 'desk-lamp',
      category: 'tabletop',
      x: 135,
      y: 85,
      width: 20,
      depth: 20,
      height: 42,
      elevationCm: 75,
      supportItemId: 'desk',
      placementZone: 'surface',
    });
    const overlapIssues = analyzeSpatialIssues(
      makeVariant({
        boundary: { type: 'rect', width: 350, height: 400 },
        items: [desk, monitor, overlappingLamp],
      }),
      'room',
    );
    assert.equal(
      overlapIssues.some(
        (i) =>
          i.code === 'ITEM_OVERLAP' &&
          i.itemIds.includes('mon') &&
          i.itemIds.includes('lamp'),
      ),
      true,
    );
  });

  it('supports desk-175 workspace with flush desk-side-drawer tabletop and 112 cm ergo-chair tuck', () => {
    assert.deepEqual(
      getItemSurfaceProfile({ presetId: 'desk-175', category: 'living' }),
      { topSurfaceCm: 75, underClearanceCm: 70, allowChairTuck: true },
    );
    assert.deepEqual(
      getItemSurfaceProfile({ presetId: 'desk-side-drawer', category: 'living' }),
      { topSurfaceCm: 75 },
    );
    assert.equal(getItemHeightCm({ presetId: 'desk-175' }), 75);
    assert.equal(getItemHeightCm({ presetId: 'desk-side-drawer' }), 75);
    assert.equal(getItemHeightCm({ presetId: 'ergo-chair' }), 112);

    const desk175 = makeItem({
      id: 'desk-175',
      presetId: 'desk-175',
      x: 50,
      y: 0,
      width: 175,
      depth: 75,
      height: 75,
    });
    const sideDrawer = makeItem({
      id: 'side-drawer',
      presetId: 'desk-side-drawer',
      x: 225,
      y: 0,
      width: 50,
      depth: 60,
      height: 75,
    });
    const chair = makeItem({
      id: 'ergo',
      presetId: 'ergo-chair',
      x: 100,
      y: 50,
      width: 75,
      depth: 75,
      height: 112,
    });

    // Side drawer (75 cm) sits beside the desk and cannot tuck inside its 70 cm cavity
    assert.equal(canItemFitUnderTable(sideDrawer, desk175), false);
    // 112 cm ergonomic chair still tucks cleanly under the 1.75m desk
    assert.equal(canItemFitUnderTable(chair, desk175), true);

    // PC tower lifts onto top of the side drawer cabinet at elevation 75 cm
    const pcOnSideDrawer = evaluateVolumetricPlacement({
      item: {
        id: 'pc',
        presetId: 'pc-tower',
        category: 'tabletop',
        placementZone: 'floor-or-surface',
        width: 25,
        depth: 45,
        height: 45,
        rotation: 0,
      },
      minXCm: 235,
      minYCm: 5,
      boundary: { type: 'rect', width: 350, height: 400 },
      otherItems: [desk175, sideDrawer, chair],
      openings: [],
      placementMode: 'surface',
    });

    assert.equal(pcOnSideDrawer.valid, true);
    assert.equal(pcOnSideDrawer.onSurface, true);
    assert.equal(pcOnSideDrawer.supportItemId, 'side-drawer');
    assert.equal(pcOnSideDrawer.elevationCm, 75);
  });
});

