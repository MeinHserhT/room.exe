import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { CatalogPreset, PlacedItem } from '../lib/geometry/types';
import { getItemAabb, getItemCenter } from '../lib/geometry/bounds';
import { getItemFootprint, tileKey } from '../lib/geometry/tileGrid';
import {
  DEFAULT_ROOM_STYLE,
  MAX_HISTORY,
  MAX_VARIANTS,
  STORAGE_KEY,
  clearPersistedProject,
  createEmptyRoomProject,
  getActiveVariant,
  loadPersistedProject,
  useLayoutStore,
} from './useLayoutStore';
import { useUiStore } from './useUiStore';

function createBaseItem(overrides: Partial<Omit<PlacedItem, 'id'>> = {}): Omit<PlacedItem, 'id'> {
  return {
    presetId: 'desk-140',
    category: 'work',
    label: 'Bàn làm việc 1m4',
    x: 50,
    y: 60,
    width: 140,
    depth: 70,
    rotation: 0,
    clearance: { front: 75 },
    color: '#CBD5E1',
    price: 2_500_000,
    ...overrides,
  };
}

describe('useLayoutStore', () => {
  beforeEach(() => {
    clearPersistedProject();
    useLayoutStore.getState().loadProject(createEmptyRoomProject(), {
      resetHistory: true,
      markHydrated: false,
    });
  });

  it('supports undo and redo stacks and enforces the 50-step history cap', () => {
    const store = useLayoutStore.getState();
    const itemId = store.addItem(createBaseItem());

    assert.equal(useLayoutStore.getState().past.length, 1);
    assert.equal(useLayoutStore.getState().future.length, 0);

    // Perform 60 updates -> past must stay capped at 50
    for (let i = 1; i <= 60; i += 1) {
      useLayoutStore.getState().updateItem(itemId, { x: 50 + i });
    }

    assert.equal(useLayoutStore.getState().past.length, MAX_HISTORY);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.x, 110);

    // Undo one step
    useLayoutStore.getState().undo();
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.x, 109);
    assert.equal(useLayoutStore.getState().past.length, MAX_HISTORY - 1);
    assert.equal(useLayoutStore.getState().future.length, 1);

    // Redo restores the undone state
    useLayoutStore.getState().redo();
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.x, 110);
    assert.equal(useLayoutStore.getState().future.length, 0);

    // Undo then new edit clears redo stack
    useLayoutStore.getState().undo();
    assert.equal(useLayoutStore.getState().future.length, 1);
    useLayoutStore.getState().updateItem(itemId, { y: 99 });
    assert.equal(useLayoutStore.getState().future.length, 0);
  });

  it('coalesces pointer drag updates into exactly 1 undo step', () => {
    const itemId = useLayoutStore.getState().addItem(createBaseItem({ x: 20, y: 30 }));
    assert.equal(useLayoutStore.getState().past.length, 1);

    // Begin drag and emit 10 high-frequency preview updates
    useLayoutStore.getState().beginInteraction();
    for (let step = 1; step <= 10; step += 1) {
      useLayoutStore.getState().previewUpdateItem(itemId, {
        x: 20 + step * 5,
        y: 30 + step * 3,
      });
    }

    // While dragging, past must NOT grow
    assert.equal(useLayoutStore.getState().past.length, 1);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.x, 70);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.y, 60);

    // Commit drag -> pushes exactly 1 snapshot
    useLayoutStore.getState().commitInteraction();
    assert.equal(useLayoutStore.getState().past.length, 2);
    assert.equal(useLayoutStore.getState().pendingSnapshot, null);

    // Single undo reverts entire drag back to (20, 30)
    useLayoutStore.getState().undo();
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.x, 20);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.y, 30);

    // No-op interaction must not push a redundant history entry
    const pastBeforeNoOp = useLayoutStore.getState().past.length;
    useLayoutStore.getState().beginInteraction();
    useLayoutStore.getState().commitInteraction();
    assert.equal(useLayoutStore.getState().past.length, pastBeforeNoOp);

    // Cancel interaction restores pre-drag coordinates without pushing history
    useLayoutStore.getState().beginInteraction();
    useLayoutStore.getState().previewUpdateItem(itemId, { x: 250, y: 250 });
    useLayoutStore.getState().cancelInteraction();
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.x, 20);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeNoOp);
    assert.equal(useLayoutStore.getState().pendingSnapshot, null);
  });

  it('never mutates previous project snapshots (strict immutability)', () => {
    const itemId = useLayoutStore.getState().addItem(createBaseItem());
    const openingId = useLayoutStore.getState().addOpening({
      kind: 'door',
      wall: 'bottom',
      offset: 30,
      width: 85,
      swing: 'in-left',
    });

    const snapshotBefore = useLayoutStore.getState().project;
    const itemBefore = snapshotBefore.variants[0]?.items[0];
    const openingBefore = snapshotBefore.variants[0]?.openings[0];
    assert.ok(itemBefore && openingBefore);

    useLayoutStore.getState().updateItem(itemId, {
      x: 190,
      clearance: { front: 90 },
      label: 'Updated Desk',
    });
    useLayoutStore.getState().updateOpening(openingId, { offset: 120 });
    useLayoutStore.getState().updateBoundary({
      type: 'l-shape',
      width: 400,
      height: 450,
      cutWidth: 100,
      cutHeight: 120,
      cutCorner: 'br',
    });

    // Original snapshot must remain untouched
    assert.equal(itemBefore.x, 50);
    assert.equal(itemBefore.label, 'Bàn làm việc 1m4');
    assert.equal(itemBefore.clearance?.front, 75);
    assert.equal(openingBefore.offset, 30);
    assert.equal(snapshotBefore.variants[0]?.boundary.type, 'rect');
  });

  it('deep-clones variants on duplicateActiveVariant with complete isolation', () => {
    const itemId = useLayoutStore.getState().addItem(createBaseItem());
    useLayoutStore.getState().addOpening({
      kind: 'window',
      wall: 'top',
      offset: 50,
      width: 120,
    });

    const originalVariantId = useLayoutStore.getState().project.activeVariantId;
    const duplicatedId = useLayoutStore.getState().duplicateActiveVariant('Phương án B');

    assert.ok(duplicatedId !== null);
    assert.equal(useLayoutStore.getState().project.activeVariantId, duplicatedId);
    assert.equal(useLayoutStore.getState().project.variants.length, 2);

    // Mutate item, clearance, opening, and boundary inside duplicated variant
    useLayoutStore.getState().updateItem(itemId, {
      x: 220,
      clearance: { front: 100 },
    });
    const dupOpeningId = getActiveVariant(useLayoutStore.getState()).openings[0]?.id;
    assert.ok(dupOpeningId);
    useLayoutStore.getState().updateOpening(dupOpeningId, { width: 160 });
    useLayoutStore.getState().updateBoundary({ type: 'rect', width: 500, height: 500 });

    // Switch back to original variant and verify zero leakage
    useLayoutStore.getState().switchVariant(originalVariantId);
    const original = getActiveVariant(useLayoutStore.getState());
    assert.equal(original.items[0]?.x, 50);
    assert.equal(original.items[0]?.clearance?.front, 75);
    assert.equal(original.openings[0]?.width, 120);
    assert.deepEqual(original.boundary, { type: 'rect', width: 350, height: 425 });
  });

  it('enforces max 5 variants cap and refuses to delete the last variant', () => {
    // Starts with 1 variant; add 4 more to reach 5
    for (let i = 2; i <= MAX_VARIANTS; i += 1) {
      const id = useLayoutStore.getState().addVariant(`Phương án ${i}`);
      assert.ok(id !== null);
    }
    assert.equal(useLayoutStore.getState().project.variants.length, MAX_VARIANTS);

    // 6th variant must be refused
    assert.equal(useLayoutStore.getState().addVariant('Overflow'), null);
    assert.equal(useLayoutStore.getState().duplicateActiveVariant('Overflow Dup'), null);
    assert.equal(useLayoutStore.getState().project.variants.length, MAX_VARIANTS);

    // Delete down to 1 variant
    while (useLayoutStore.getState().project.variants.length > 1) {
      const activeId = useLayoutStore.getState().project.activeVariantId;
      useLayoutStore.getState().deleteVariant(activeId);
    }
    assert.equal(useLayoutStore.getState().project.variants.length, 1);

    // Attempting to delete the last remaining variant must be refused
    const lastId = useLayoutStore.getState().project.variants[0]?.id;
    assert.ok(lastId);
    useLayoutStore.getState().deleteVariant(lastId);
    assert.equal(useLayoutStore.getState().project.variants.length, 1);
    assert.equal(useLayoutStore.getState().project.activeVariantId, lastId);
  });

  it('protects locked items from nudgeItem and supports duplicateItem, rotateItem, and link sanitization', () => {
    const itemId = useLayoutStore.getState().addItem(
      createBaseItem({
        x: 50,
        y: 50,
        width: 100,
        depth: 50,
        rotation: 0,
        link: 'https://example.com/desk',
      }),
    );

    // Unlocked nudge steps in 25 cm tiles
    const nudged = useLayoutStore.getState().nudgeItem(itemId, 25, -25);
    assert.equal(nudged, true);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.x, 75);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.y, 25);

    // Rotation locks strictly to quarter turns (0 | 90 | 180 | 270)
    assert.equal(useLayoutStore.getState().rotateItem(itemId, 90), true);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.rotation, 90);
    assert.equal(useLayoutStore.getState().rotateItem(itemId, 90), true);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.rotation, 180);

    // Lock item -> nudgeItem and rotateItem become no-ops returning false
    useLayoutStore.getState().toggleLockItem(itemId);
    const lockedItem = getActiveVariant(useLayoutStore.getState()).items[0]!;
    assert.equal(lockedItem.locked, true);

    const pastBeforeLockedNudge = useLayoutStore.getState().past.length;
    assert.equal(useLayoutStore.getState().nudgeItem(itemId, 25, 25), false);
    assert.equal(useLayoutStore.getState().rotateItem(itemId, 90), false);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.x, lockedItem.x);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.y, lockedItem.y);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.rotation, 180);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeLockedNudge);

    // duplicateItem places on nearest unoccupied tiles with a new id and unlocked state
    const dupId = useLayoutStore.getState().duplicateItem(itemId);
    assert.ok(dupId !== null && dupId !== itemId);
    const items = getActiveVariant(useLayoutStore.getState()).items;
    const dup = items.find((item) => item.id === dupId);
    assert.ok(dup);
    assert.equal(dup.locked, false);
    assert.ok(dup.x % 25 === 0 && dup.y % 25 === 0);

    // updateItem strips unsafe links while keeping valid https links
    useLayoutStore.getState().updateItem(dupId, { link: 'javascript:alert(1)' });
    assert.equal(
      getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === dupId)?.link,
      undefined,
    );
    useLayoutStore.getState().updateItem(dupId, { link: 'https://shop.example.com/item' });
    assert.equal(
      getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === dupId)?.link,
      'https://shop.example.com/item',
    );
  });

  it('validates persisted localStorage payloads safely via loadPersistedProject', () => {
    const storage = new Map<string, string>();
    const previousWindow = globalThis.window;

    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (key: string) => storage.get(key) ?? null,
          setItem: (key: string, val: string) => {
            storage.set(key, val);
          },
          removeItem: (key: string) => {
            storage.delete(key);
          },
        },
      },
      configurable: true,
    });

    try {
      // Corrupted JSON returns null safely
      storage.set(STORAGE_KEY, '{broken-json');
      assert.equal(loadPersistedProject(), null);

      // Invalid schema returns null safely
      storage.set(STORAGE_KEY, JSON.stringify({ version: 99, variants: [] }));
      assert.equal(loadPersistedProject(), null);

      // Valid project loads cleanly
      const valid = createEmptyRoomProject();
      storage.set(STORAGE_KEY, JSON.stringify(valid));
      const loaded = loadPersistedProject();
      assert.ok(loaded !== null);
      assert.equal(loaded.id, valid.id);
      assert.equal(loaded.variants.length, 1);

      clearPersistedProject();
      assert.equal(storage.has(STORAGE_KEY), false);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: previousWindow,
        configurable: true,
      });
    }
  });

  it('guards against NaN, negative, zero, and >2000cm values and reconciles openings on boundary change', () => {
    const store = useLayoutStore.getState();

    // Oversized boundary (> 2000 cm) and negative/zero boundaries are ignored
    store.updateBoundary({ type: 'rect', width: 2500, height: 400 });
    store.updateBoundary({ type: 'rect', width: -100, height: 400 });
    store.updateBoundary({ type: 'rect', width: 0, height: 400 });
    store.updateBoundary({ type: 'rect', width: Number.NaN, height: 400 });
    assert.deepEqual(getActiveVariant(useLayoutStore.getState()).boundary, {
      type: 'rect',
      width: 350,
      height: 425,
    });

    // Item creation & patch guard NaN, negative, and huge values safely
    const itemId = store.addItem(
      createBaseItem({
        x: Number.NaN,
        y: -999_999,
        width: 5000,
        depth: -50,
        price: Number.NaN,
      }),
    );
    const added = getActiveVariant(useLayoutStore.getState()).items.find(
      (i) => i.id === itemId,
    );
    assert.ok(added);
    assert.equal(added.x, 0);
    assert.equal(added.y, -10_000);
    assert.equal(added.width, 2000);
    assert.equal(added.depth, 1);
    assert.equal(added.price, undefined);

    store.updateItem(itemId, {
      width: Number.NaN,
      depth: -10,
      x: Number.POSITIVE_INFINITY,
      price: -500,
    });
    const afterBadPatch = getActiveVariant(useLayoutStore.getState()).items.find(
      (i) => i.id === itemId,
    );
    assert.ok(afterBadPatch);
    assert.equal(afterBadPatch.width, 2000);
    assert.equal(afterBadPatch.depth, 1);
    assert.equal(afterBadPatch.x, 0);
    assert.equal(afterBadPatch.price, undefined);

    // L-shape openings on inner-v are cleaned up and remaining openings clamped when switching to smaller rect
    store.updateBoundary({
      type: 'l-shape',
      width: 360,
      height: 420,
      cutWidth: 120,
      cutHeight: 140,
      cutCorner: 'tr',
    });
    store.addOpening({ kind: 'outlet', wall: 'inner-v', offset: 40, width: 15 });
    store.addOpening({
      kind: 'door',
      wall: 'bottom',
      offset: 250,
      width: 85,
      swing: 'in-right',
    });
    assert.equal(getActiveVariant(useLayoutStore.getState()).openings.length, 2);

    store.updateBoundary({ type: 'rect', width: 200, height: 200 });
    const openingsAfterRect = getActiveVariant(useLayoutStore.getState()).openings;
    assert.equal(openingsAfterRect.length, 1);
    assert.equal(openingsAfterRect[0]?.wall, 'bottom');
    assert.ok((openingsAfterRect[0]?.offset ?? 0) + (openingsAfterRect[0]?.width ?? 0) <= 200);
  });

  it('updates roomStyle immutably with DEFAULT_ROOM_STYLE initialization, undo/redo, and variant isolation', () => {
    assert.deepEqual(DEFAULT_ROOM_STYLE, {
      floorFinish: 'warm-oak',
      wallFinish: 'washi-cream',
      lightingMood: 'afternoon',
    });

    assert.equal(getActiveVariant(useLayoutStore.getState()).roomStyle, undefined);

    // First update initializes missing fields from DEFAULT_ROOM_STYLE
    useLayoutStore.getState().updateRoomStyle({ lightingMood: 'night' });
    assert.deepEqual(getActiveVariant(useLayoutStore.getState()).roomStyle, {
      floorFinish: 'warm-oak',
      wallFinish: 'washi-cream',
      lightingMood: 'night',
    });
    assert.equal(useLayoutStore.getState().past.length, 1);

    // Redundant no-op update does not push duplicate history
    useLayoutStore.getState().updateRoomStyle({ lightingMood: 'night' });
    assert.equal(useLayoutStore.getState().past.length, 1);

    const snapshotBeforeFloorChange = useLayoutStore.getState().project;
    useLayoutStore.getState().updateRoomStyle({
      floorFinish: 'tatami-mat',
      wallFinish: 'sage-mist',
    });
    assert.deepEqual(getActiveVariant(useLayoutStore.getState()).roomStyle, {
      floorFinish: 'tatami-mat',
      wallFinish: 'sage-mist',
      lightingMood: 'night',
    });
    assert.equal(snapshotBeforeFloorChange.variants[0]?.roomStyle?.floorFinish, 'warm-oak');

    // Duplicate variant clones roomStyle with complete isolation
    const origId = useLayoutStore.getState().project.activeVariantId;
    const dupVarId = useLayoutStore.getState().duplicateActiveVariant('Phương án B');
    assert.ok(dupVarId !== null);
    useLayoutStore.getState().updateRoomStyle({ floorFinish: 'cream-tile' });
    useLayoutStore.getState().switchVariant(origId);
    assert.equal(getActiveVariant(useLayoutStore.getState()).roomStyle?.floorFinish, 'tatami-mat');

    // Undo restores previous style cleanly
    useLayoutStore.getState().undo();
    assert.equal(getActiveVariant(useLayoutStore.getState()).roomStyle?.floorFinish, 'tatami-mat');
    useLayoutStore.getState().undo();
    useLayoutStore.getState().undo();
    assert.equal(getActiveVariant(useLayoutStore.getState()).roomStyle?.floorFinish, 'warm-oak');
  });

  it('swaps item styleVariant in place with undo and preserves/clamps 3D item fields across CRUD', () => {
    const itemId = useLayoutStore.getState().addItem(
      createBaseItem({
        styleVariant: 'wood-study',
        height: 450, // clamped to 320
        customModelId: 'glb-1234',
        customModelName: 'lamp.glb',
      }),
    );

    const added = getActiveVariant(useLayoutStore.getState()).items[0];
    assert.ok(added);
    assert.equal(added.styleVariant, 'wood-study');
    assert.equal(added.height, 320);
    assert.equal(added.customModelId, 'glb-1234');
    assert.equal(added.customModelName, 'lamp.glb');

    // previewUpdateItem clamps height to [2, 320] and preserves 3D metadata
    useLayoutStore.getState().beginInteraction();
    useLayoutStore.getState().previewUpdateItem(itemId, { height: 0.5 });
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.height, 2);
    useLayoutStore.getState().commitInteraction();

    // updateItem updates height safely
    useLayoutStore.getState().updateItem(itemId, { height: 78 });
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.height, 78);

    // duplicateItem preserves styleVariant, height, customModelId, customModelName
    const dupId = useLayoutStore.getState().duplicateItem(itemId);
    assert.ok(dupId !== null);
    const dup = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === dupId);
    assert.ok(dup);
    assert.equal(dup.styleVariant, 'wood-study');
    assert.equal(dup.height, 78);
    assert.equal(dup.customModelId, 'glb-1234');
    assert.equal(dup.customModelName, 'lamp.glb');

    // swapItemStyle updates styleVariant in place and pushes 1 undo snapshot
    const pastBeforeSwap = useLayoutStore.getState().past.length;
    useLayoutStore.getState().swapItemStyle(itemId, 'lofi-gaming');
    assert.equal(
      getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === itemId)?.styleVariant,
      'lofi-gaming',
    );
    assert.equal(useLayoutStore.getState().past.length, pastBeforeSwap + 1);

    // No-op same styleVariant does not push extra history
    useLayoutStore.getState().swapItemStyle(itemId, 'lofi-gaming');
    assert.equal(useLayoutStore.getState().past.length, pastBeforeSwap + 1);

    // Undo reverts styleVariant back to 'wood-study'
    useLayoutStore.getState().undo();
    assert.equal(
      getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === itemId)?.styleVariant,
      'wood-study',
    );
  });

  it('swaps item preset in place preserving center (cx, cy) and rotation, clamping near walls, and pushing 1 undo step', () => {
    const itemId = useLayoutStore.getState().addItem(
      createBaseItem({
        presetId: 'desk-120',
        category: 'work',
        label: 'Bàn làm việc 1m25',
        x: 100,
        y: 125,
        width: 125,
        depth: 75,
        height: 75,
        rotation: 90,
        styleVariant: 'wood-study',
        customModelId: 'glb-custom',
        customModelName: 'old.glb',
        color: '#D4A373',
      }),
    );

    const beforeItem = getActiveVariant(useLayoutStore.getState()).items[0]!;
    const centerBefore = getItemCenter(beforeItem);

    const nextPreset: CatalogPreset = {
      id: 'desk-150',
      mode: 'room',
      category: 'work',
      name: { vi: 'Bàn làm việc 1m5', en: '150cm Study Desk' },
      defaultWidth: 150,
      defaultDepth: 75,
      defaultHeight: 76,
      minWidth: 100,
      minDepth: 50,
      clearance: { front: 75 },
      defaultColor: '#8B7355',
      svgKind: 'desk',
      styleVariants: [
        { id: 'lofi-gaming', name: { vi: 'Góc lofi', en: 'Lofi Gaming' } },
      ],
      nonBlocking: false,
    };

    const pastBefore = useLayoutStore.getState().past.length;
    const swapped = useLayoutStore.getState().swapItemPreset(itemId, nextPreset, 'en');
    assert.equal(swapped, true);

    const afterItem = getActiveVariant(useLayoutStore.getState()).items[0]!;
    const centerAfter = getItemCenter(afterItem);

    assert.equal(useLayoutStore.getState().past.length, pastBefore + 1);
    assert.equal(afterItem.presetId, 'desk-150');
    assert.equal(afterItem.category, 'work');
    assert.equal(afterItem.label, '150cm Study Desk');
    assert.equal(afterItem.width, 150);
    assert.equal(afterItem.depth, 75);
    assert.equal(afterItem.height, 76);
    assert.equal(afterItem.rotation, 90);
    assert.deepEqual(afterItem.clearance, { front: 75 });
    assert.equal(afterItem.nonBlocking, false);
    assert.equal(afterItem.styleVariant, 'lofi-gaming');
    assert.equal(afterItem.color, '#D4A373');
    assert.equal(afterItem.customModelId, undefined);
    assert.equal(afterItem.customModelName, undefined);
    // Center stays within half a 25 cm tile when switching odd/even tile span
    assert.ok(Math.abs(centerAfter.x - centerBefore.x) <= 12.5);
    assert.ok(Math.abs(centerAfter.y - centerBefore.y) <= 12.5);

    // Undo restores the original preset, dimensions, and coordinates in 1 step
    useLayoutStore.getState().undo();
    const undoneItem = getActiveVariant(useLayoutStore.getState()).items[0]!;
    assert.equal(undoneItem.presetId, 'desk-120');
    assert.equal(undoneItem.width, 125);
    assert.equal(undoneItem.depth, 75);
    assert.equal(undoneItem.x, 100);
    assert.equal(undoneItem.y, 125);
    assert.equal(undoneItem.customModelId, 'glb-custom');

    // Swapping an item flush against the left wall slides cleanly inside the boundary
    const wallItemId = useLayoutStore.getState().addItem(
      createBaseItem({
        x: 0,
        y: 0,
        width: 75,
        depth: 50,
        rotation: 0,
      }),
    );
    const wallSwapped = useLayoutStore.getState().swapItemPreset(wallItemId, nextPreset, 'vi');
    assert.equal(wallSwapped, true);
    const clampedItem = getActiveVariant(useLayoutStore.getState()).items.find(
      (i) => i.id === wallItemId,
    )!;
    const clampedAabb = getItemAabb(clampedItem);
    assert.ok(clampedAabb.minX >= 0 && clampedAabb.minX % 25 === 0);
    assert.ok(clampedAabb.minY >= 0 && clampedAabb.minY % 25 === 0);
    assert.equal(clampedItem.label, 'Bàn làm việc 1m5');
  });

  it('locks rotateItem to quarter turns and auto-slides away from a wall when rotated adjacent to boundary', () => {
    // 150x200 bed placed flush against left & top walls at col=0, row=0
    const bedId = useLayoutStore.getState().addItem(
      createBaseItem({
        presetId: 'bed-160',
        category: 'sleep',
        label: 'Giường đôi 1m5',
        x: 0,
        y: 0,
        width: 150,
        depth: 200,
        rotation: 0,
      }),
    );

    const rotated = useLayoutStore.getState().rotateItem(bedId, 90);
    assert.equal(rotated, true);

    const after = getActiveVariant(useLayoutStore.getState()).items[0]!;
    assert.equal(after.rotation, 90);
    const aabb = getItemAabb(after);
    // Rotated footprint is 200x150, slid cleanly inside room on exact 25 cm tiles
    assert.equal(aabb.minX, 0);
    assert.equal(aabb.width, 200);
    assert.equal(aabb.height, 150);
    assert.ok(aabb.minY >= 0 && aabb.minY % 25 === 0);
  });

  it('returns false with zero history push when rotateItem is surrounded and blocked', () => {
    // Tight 150x200 room (6x8 tiles): a 100x200 item fits vertically at 0 deg,
    // but cannot fit horizontally (200 wide > 150 room width) at 90 deg.
    useLayoutStore.getState().updateBoundary({ type: 'rect', width: 150, height: 200 });
    const itemId = useLayoutStore.getState().addItem(
      createBaseItem({
        x: 25,
        y: 0,
        width: 100,
        depth: 200,
        rotation: 0,
      }),
    );

    const pastBefore = useLayoutStore.getState().past.length;
    const ok = useLayoutStore.getState().rotateItem(itemId, 90);
    assert.equal(ok, false);
    assert.equal(useLayoutStore.getState().past.length, pastBefore);

    const unchanged = getActiveVariant(useLayoutStore.getState()).items[0]!;
    assert.equal(unchanged.rotation, 0);
    assert.equal(unchanged.x, 25);
    assert.equal(unchanged.y, 0);
  });

  it('steps nudgeItem in 5 / 10 / 25 / 50 cm increments and refuses occupied or out-of-bounds tiles', () => {
    const firstId = useLayoutStore.getState().addItem(
      createBaseItem({ x: 50, y: 50, width: 50, depth: 50, rotation: 0 }),
    );
    // Blocker placed immediately to the right of first item at x=100, y=50
    useLayoutStore.getState().addItem(
      createBaseItem({ x: 100, y: 50, width: 50, depth: 50, rotation: 0 }),
    );

    // Stepping right by 5 cm onto occupied cell must fail with zero history push
    const pastBeforeBlocked = useLayoutStore.getState().past.length;
    assert.equal(useLayoutStore.getState().nudgeItem(firstId, 5, 0), false);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeBlocked);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.x, 50);

    // Fine 5 cm nudge left and down
    assert.equal(useLayoutStore.getState().nudgeItem(firstId, -5, 0), true);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.x, 45);
    assert.equal(useLayoutStore.getState().nudgeItem(firstId, 0, 10), true);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.y, 60);

    // Coarse 25 cm and 50 cm nudges
    assert.equal(useLayoutStore.getState().nudgeItem(firstId, 0, 25), true);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.y, 85);
    assert.equal(useLayoutStore.getState().nudgeItem(firstId, 0, 50), true);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.y, 135);

    // Stepping past left wall fails cleanly
    assert.equal(useLayoutStore.getState().nudgeItem(firstId, -50, 0), false);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.x, 45);
  });

  it('quantizes rect and l-shape boundaries to exact 5 cm multiples in updateBoundary', () => {
    useLayoutStore.getState().updateBoundary({
      type: 'rect',
      width: 362,
      height: 418,
    });
    assert.deepEqual(getActiveVariant(useLayoutStore.getState()).boundary, {
      type: 'rect',
      width: 360,
      height: 420,
    });

    useLayoutStore.getState().updateBoundary({
      type: 'l-shape',
      width: 362,
      height: 418,
      cutWidth: 115,
      cutHeight: 138,
      cutCorner: 'tr',
    });
    assert.deepEqual(getActiveVariant(useLayoutStore.getState()).boundary, {
      type: 'l-shape',
      width: 360,
      height: 420,
      cutWidth: 115,
      cutHeight: 140,
      cutCorner: 'tr',
    });
  });

  it('places duplicateItem on nearest free tiles without overlapping and returns null when room is full', () => {
    // 100x100 room
    useLayoutStore.getState().updateBoundary({ type: 'rect', width: 100, height: 100 });
    const firstId = useLayoutStore.getState().addItem(
      createBaseItem({ x: 0, y: 0, width: 50, depth: 100, rotation: 0 }),
    );

    const dupId = useLayoutStore.getState().duplicateItem(firstId);
    assert.ok(dupId !== null);

    const items = getActiveVariant(useLayoutStore.getState()).items;
    const orig = items.find((i) => i.id === firstId)!;
    const dup = items.find((i) => i.id === dupId)!;
    const origKeys = new Set(getItemFootprint(orig).cells.map((c) => tileKey(c.col, c.row)));
    const dupCells = getItemFootprint(dup).cells;
    for (const cell of dupCells) {
      assert.equal(origKeys.has(tileKey(cell.col, cell.row)), false);
    }
    assert.equal(dup.x, 50);
    assert.equal(dup.y, 0);

    // Room is now 100% full -> next duplicate returns null with zero history push
    const pastBeforeFull = useLayoutStore.getState().past.length;
    assert.equal(useLayoutStore.getState().duplicateItem(firstId), null);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeFull);
  });

  it('quantizes updateItem width/depth to 5 cm increments with 20 cm minimum, auto-slides near walls, and keeps previewUpdateItem raw', () => {
    useLayoutStore.getState().updateBoundary({ type: 'rect', width: 200, height: 200 });
    // Place 75x50 item flush against the right wall (x=125..200)
    const itemId = useLayoutStore.getState().addItem(
      createBaseItem({ x: 125, y: 50, width: 75, depth: 50, rotation: 0 }),
    );

    // Resize width to 112 cm -> quantizes to 110 cm and auto-slides left to x=90 (flush with 200 cm wall)
    const ok = useLayoutStore.getState().updateItem(itemId, { width: 112 });
    assert.equal(ok, true);
    const resized = getActiveVariant(useLayoutStore.getState()).items[0]!;
    assert.equal(resized.width, 110);
    assert.equal(resized.x, 90);

    // Resize below 20 cm clamps cleanly to 20 cm minimum
    assert.equal(useLayoutStore.getState().updateItem(itemId, { width: 12, depth: 15 }), true);
    const minClamped = getActiveVariant(useLayoutStore.getState()).items[0]!;
    assert.equal(minClamped.width, 20);
    assert.equal(minClamped.depth, 20);

    // previewUpdateItem remains unquantized for live drag previews
    useLayoutStore.getState().beginInteraction();
    useLayoutStore.getState().previewUpdateItem(itemId, { x: 103.5, y: 57.2 });
    const previewed = getActiveVariant(useLayoutStore.getState()).items[0]!;
    assert.equal(previewed.x, 103.5);
    assert.equal(previewed.y, 57.2);
    useLayoutStore.getState().cancelInteraction();

    // Surface tabletop items allow 10 cm minimum dimensions
    const mugId = useLayoutStore.getState().addItem(
      createBaseItem({
        presetId: 'mug-tray',
        category: 'tabletop',
        placementZone: 'surface',
        x: 10,
        y: 10,
        width: 15,
        depth: 15,
        height: 12,
      }),
    );
    assert.equal(useLayoutStore.getState().updateItem(mugId, { width: 8, depth: 11 }), true);
    const resizedMug = getActiveVariant(useLayoutStore.getState()).items.find(
      (i) => i.id === mugId,
    )!;
    assert.equal(resizedMug.width, 10);
    assert.equal(resizedMug.depth, 10);
  });

  it('synchronizes supported children on parent move, height change, 90-degree rotation, and parent deletion', () => {
    const deskId = useLayoutStore.getState().addItem(
      createBaseItem({
        presetId: 'desk-120',
        category: 'living',
        x: 100,
        y: 100,
        width: 125,
        depth: 75,
        height: 75,
        rotation: 0,
      }),
    );
    const monId = useLayoutStore.getState().addItem(
      createBaseItem({
        presetId: 'monitor',
        category: 'tabletop',
        x: 130,
        y: 105,
        width: 60,
        depth: 20,
        height: 42,
        rotation: 0,
        elevationCm: 75,
        supportItemId: deskId,
        placementZone: 'surface',
      }),
    );

    // 1. previewUpdateItem shifts supported children live and commits in 1 undo step
    useLayoutStore.getState().beginInteraction();
    useLayoutStore.getState().previewUpdateItem(deskId, { x: 125, y: 120 });
    let mon = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === monId)!;
    assert.equal(mon.x, 155);
    assert.equal(mon.y, 125);
    useLayoutStore.getState().commitInteraction();

    // 2. Changing parent height updates child elevationCm to new topSurfaceCm
    assert.equal(useLayoutStore.getState().updateItem(deskId, { height: 80 }), true);
    mon = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === monId)!;
    assert.equal(mon.elevationCm, 80);

    // 3. nudgeItem on parent shifts supported child by exact delta
    assert.equal(useLayoutStore.getState().nudgeItem(deskId, -25, -20), true);
    const deskAfterNudge = getActiveVariant(useLayoutStore.getState()).items.find(
      (i) => i.id === deskId,
    )!;
    mon = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === monId)!;
    assert.equal(deskAfterNudge.x, 100);
    assert.equal(deskAfterNudge.y, 100);
    assert.equal(mon.x, 130);
    assert.equal(mon.y, 105);

    // 4. rotateItem on parent rotates supported child 90 deg around parent center in 1 undo step
    const pastBeforeRotate = useLayoutStore.getState().past.length;
    assert.equal(useLayoutStore.getState().rotateItem(deskId, 90), true);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeRotate + 1);

    const rotatedDesk = getActiveVariant(useLayoutStore.getState()).items.find(
      (i) => i.id === deskId,
    )!;
    const rotatedMon = getActiveVariant(useLayoutStore.getState()).items.find(
      (i) => i.id === monId,
    )!;
    assert.equal(rotatedDesk.rotation, 90);
    assert.equal(rotatedMon.rotation, 90);
    const deskAabb = getItemAabb(rotatedDesk);
    const monAabb = getItemAabb(rotatedMon);
    assert.ok(monAabb.minX >= deskAabb.minX - 0.5 && monAabb.maxX <= deskAabb.maxX + 0.5);
    assert.ok(monAabb.minY >= deskAabb.minY - 0.5 && monAabb.maxY <= deskAabb.maxY + 0.5);
    assert.equal(monAabb.minX % 5, 0);
    assert.equal(monAabb.minY % 5, 0);

    // Single undo reverts BOTH desk and child monitor
    useLayoutStore.getState().undo();
    const undoneDesk = getActiveVariant(useLayoutStore.getState()).items.find(
      (i) => i.id === deskId,
    )!;
    const undoneMon = getActiveVariant(useLayoutStore.getState()).items.find(
      (i) => i.id === monId,
    )!;
    assert.equal(undoneDesk.rotation, 0);
    assert.equal(undoneMon.rotation, 0);
    assert.equal(undoneMon.x, 130);
    assert.equal(undoneMon.y, 105);

    // 5. removeItem on parent lowers supported children cleanly to the floor
    useLayoutStore.getState().removeItem(deskId);
    const remaining = getActiveVariant(useLayoutStore.getState()).items;
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0]?.id, monId);
    assert.equal(remaining[0]?.supportItemId, undefined);
    assert.equal(remaining[0]?.elevationCm, undefined);
  });

  it('supports setItemSurfaceMode toggling between surface and under-table cavity with undo, and volumetric nudgeItem on tabletops', () => {
    const deskId = useLayoutStore.getState().addItem(
      createBaseItem({
        presetId: 'desk-120',
        category: 'living',
        x: 100,
        y: 100,
        width: 125,
        depth: 75,
        height: 75,
        rotation: 0,
      }),
    );
    const pcId = useLayoutStore.getState().addItem(
      createBaseItem({
        presetId: 'pc-tower',
        category: 'tabletop',
        x: 110,
        y: 110,
        width: 25,
        depth: 45,
        height: 45,
        rotation: 0,
        placementZone: 'floor-or-surface',
      }),
    );

    // Lift PC tower from under desk onto desk surface
    const pastBeforeLift = useLayoutStore.getState().past.length;
    assert.equal(useLayoutStore.getState().setItemSurfaceMode(pcId, 'surface'), true);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeLift + 1);
    let pc = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === pcId)!;
    assert.equal(pc.elevationCm, 75);
    assert.equal(pc.supportItemId, deskId);

    // Nudge PC tower smoothly along the desk surface while staying elevated
    assert.equal(useLayoutStore.getState().nudgeItem(pcId, 15, 0), true);
    pc = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === pcId)!;
    assert.equal(pc.x, 125);
    assert.equal(pc.elevationCm, 75);
    assert.equal(pc.supportItemId, deskId);

    // Drop PC tower back down to under-table floor cavity
    assert.equal(useLayoutStore.getState().setItemSurfaceMode(pcId, 'floor'), true);
    pc = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === pcId)!;
    assert.equal(pc.elevationCm, undefined);
    assert.equal(pc.supportItemId, undefined);

    // Undo restores PC tower back onto desk surface
    useLayoutStore.getState().undo();
    pc = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === pcId)!;
    assert.equal(pc.elevationCm, 75);
    assert.equal(pc.supportItemId, deskId);

    // Switching an item over open floor to 'surface' mode fails cleanly with no history push
    const openItemId = useLayoutStore.getState().addItem(
      createBaseItem({
        presetId: 'pc-tower',
        category: 'tabletop',
        x: 10,
        y: 10,
        width: 25,
        depth: 45,
        height: 45,
        rotation: 0,
        placementZone: 'floor-or-surface',
      }),
    );
    const pastBeforeFail = useLayoutStore.getState().past.length;
    assert.equal(useLayoutStore.getState().setItemSurfaceMode(openItemId, 'surface'), false);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeFail);
  });

  it('validates wall-mounted updateItem wallSide/elevationCm with undo/redo, preserves slim depths, and blocks door/window overlaps & rotateItem', () => {
    // 350x425 default room with a window on top wall (offset 200..320, y=85..210)
    // and a door on right wall (offset 120..210, y=0..210).
    useLayoutStore.getState().addOpening({
      kind: 'window',
      wall: 'top',
      offset: 200,
      width: 120,
    });
    useLayoutStore.getState().addOpening({
      kind: 'door',
      wall: 'right',
      offset: 120,
      width: 90,
      swing: 'in-left',
    });

    const artId = useLayoutStore.getState().addItem(
      createBaseItem({
        presetId: 'wall-art',
        category: 'wall',
        label: 'Framed Art',
        x: 50,
        y: 0,
        width: 90,
        depth: 4,
        height: 60,
        rotation: 0,
        elevationCm: 135,
        placementZone: 'wall',
        wallSide: 'top',
      }),
    );

    const added = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === artId)!;
    assert.equal(added.depth, 4);
    assert.equal(added.wallSide, 'top');
    assert.equal(added.elevationCm, 135);

    // Manual rotateItem is refused for wall-mounted items with zero history push
    const pastBeforeRotate = useLayoutStore.getState().past.length;
    assert.equal(useLayoutStore.getState().rotateItem(artId, 90), false);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeRotate);

    // Slim wall depth resize stays slim (5 cm step, not forced to 20 cm)
    assert.equal(useLayoutStore.getState().updateItem(artId, { depth: 5 }), true);
    let art = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === artId)!;
    assert.equal(art.depth, 5);

    // Raising elevationCm within valid ceiling bounds succeeds and supports undo/redo
    const pastBeforeElev = useLayoutStore.getState().past.length;
    assert.equal(useLayoutStore.getState().updateItem(artId, { elevationCm: 165 }), true);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeElev + 1);
    art = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === artId)!;
    assert.equal(art.elevationCm, 165);

    // Switching wallSide to 'left' centers on left wall with inward rotation 270
    assert.equal(useLayoutStore.getState().updateItem(artId, { wallSide: 'left' }), true);
    art = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === artId)!;
    assert.equal(art.wallSide, 'left');
    assert.equal(art.rotation, 270);
    assert.equal(getItemAabb(art).minX, 0);

    // Undo restores back to 'top' wall at elevation 165, redo moves back to 'left'
    useLayoutStore.getState().undo();
    art = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === artId)!;
    assert.equal(art.wallSide, 'top');
    assert.equal(art.rotation, 0);
    assert.equal(art.elevationCm, 165);

    useLayoutStore.getState().redo();
    art = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === artId)!;
    assert.equal(art.wallSide, 'left');
    assert.equal(art.rotation, 270);

    // Moving to 'right' wall where center overlaps the door still succeeds by finding clear space on 'right'
    assert.equal(useLayoutStore.getState().updateItem(artId, { wallSide: 'right' }), true);
    art = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === artId)!;
    assert.equal(art.wallSide, 'right');
    assert.equal(art.rotation, 90);
    assert.equal(getItemAabb(art).maxX, 350);

    // Rejects sliding directly into the door on right wall with zero history push
    const pastBeforeBlocked = useLayoutStore.getState().past.length;
    assert.equal(useLayoutStore.getState().updateItem(artId, { y: 120 }), false);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeBlocked);

    // Rejects switching to a wall completely covered by a window
    useLayoutStore.getState().addOpening({
      kind: 'window',
      wall: 'bottom',
      offset: 0,
      width: 350,
    });
    const pastBeforeWindowBlock = useLayoutStore.getState().past.length;
    assert.equal(useLayoutStore.getState().updateItem(artId, { wallSide: 'bottom' }), false);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeWindowBlock);
    assert.equal(
      getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === artId)?.wallSide,
      'right',
    );
  });

  it('nudges wall-mounted items horizontally along their wall (dx) and vertically in elevation (dy < 0 raises, dy > 0 lowers)', () => {
    // Window on top wall at offset 180..300 (height 85..210)
    useLayoutStore.getState().addOpening({
      kind: 'window',
      wall: 'top',
      offset: 180,
      width: 120,
    });

    const tvId = useLayoutStore.getState().addItem(
      createBaseItem({
        presetId: 'wall-tv',
        category: 'wall',
        label: 'Wall TV',
        x: 40,
        y: 0,
        width: 110,
        depth: 10,
        height: 65,
        rotation: 0,
        elevationCm: 105,
        placementZone: 'wall',
        wallSide: 'top',
      }),
    );

    // dx > 0 slides right along top wall by 10 cm
    assert.equal(useLayoutStore.getState().nudgeItem(tvId, 10, 0), true);
    let tv = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === tvId)!;
    assert.equal(tv.x, 50);
    assert.equal(tv.y, 0);
    assert.equal(tv.elevationCm, 105);

    // dy < 0 (ArrowUp) raises elevationCm
    assert.equal(useLayoutStore.getState().nudgeItem(tvId, 0, -15), true);
    tv = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === tvId)!;
    assert.equal(tv.elevationCm, 120);

    // dy > 0 (ArrowDown) lowers elevationCm
    assert.equal(useLayoutStore.getState().nudgeItem(tvId, 0, 20), true);
    tv = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === tvId)!;
    assert.equal(tv.elevationCm, 100);

    // Sliding right into the window (offset 50 + 50 = 100 -> 100..210 overlaps 180..300) is blocked
    const pastBeforeBlocked = useLayoutStore.getState().past.length;
    assert.equal(useLayoutStore.getState().nudgeItem(tvId, 50, 0), false);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeBlocked);
    tv = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === tvId)!;
    assert.equal(tv.x, 50);

    // Sliding past the left end when already at offset 0 returns false (unchanged)
    assert.equal(useLayoutStore.getState().nudgeItem(tvId, -50, 0), true);
    tv = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === tvId)!;
    assert.equal(tv.x, 0);

    const pastAtEdge = useLayoutStore.getState().past.length;
    assert.equal(useLayoutStore.getState().nudgeItem(tvId, -10, 0), false);
    assert.equal(useLayoutStore.getState().past.length, pastAtEdge);
  });

  it('reconciles wall-mounted items in updateBoundary when shrinking or switching between rect and L-shape', () => {
    // Place wall art near far right of top wall (offset 230..330) and clock on right wall (offset 250..290)
    const artId = useLayoutStore.getState().addItem(
      createBaseItem({
        presetId: 'wall-art',
        category: 'wall',
        label: 'Wall Art',
        x: 230,
        y: 0,
        width: 100,
        depth: 5,
        height: 50,
        rotation: 0,
        elevationCm: 135,
        placementZone: 'wall',
        wallSide: 'top',
      }),
    );

    // Shrink room from 350x425 to 250x250 -> art on top wall clamps cleanly to x=150 (150..250)
    useLayoutStore.getState().updateBoundary({ type: 'rect', width: 250, height: 250 });
    let art = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === artId)!;
    assert.equal(art.wallSide, 'top');
    assert.equal(art.x, 150);
    assert.equal(art.y, 0);
    assert.equal(art.rotation, 0);

    // Switch to L-shape with top-right cutout (width 300, height 300, cutWidth 150, cutHeight 150)
    // Top wall is now length 150 (0..150), so 100cm art clamps to offset 50 (50..150)
    useLayoutStore.getState().updateBoundary({
      type: 'l-shape',
      width: 300,
      height: 300,
      cutWidth: 150,
      cutHeight: 150,
      cutCorner: 'tr',
    });
    art = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === artId)!;
    assert.equal(art.wallSide, 'top');
    assert.ok(art.x >= 0 && art.x + art.width <= 150);
    assert.equal(art.y, 0);

    // Move art onto the inner-v wall, then switch back to rect -> must relocate onto a valid outer wall
    assert.equal(useLayoutStore.getState().updateItem(artId, { wallSide: 'inner-v' }), true);
    art = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === artId)!;
    assert.equal(art.wallSide, 'inner-v');

    useLayoutStore.getState().updateBoundary({ type: 'rect', width: 300, height: 300 });
    art = getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === artId)!;
    assert.notEqual(art.wallSide, 'inner-v');
    assert.notEqual(art.wallSide, 'inner-h');
    assert.ok(
      art.wallSide === 'top' ||
        art.wallSide === 'left' ||
        art.wallSide === 'right' ||
        art.wallSide === 'bottom',
    );
  });

  it('duplicates wall-mounted items onto free wall space preferring source wallSide and preserving elevationCm', () => {
    const shelfId = useLayoutStore.getState().addItem(
      createBaseItem({
        presetId: 'wall-shelf',
        category: 'wall',
        label: 'Floating Shelf',
        x: 120,
        y: 0,
        width: 100,
        depth: 20,
        height: 20,
        rotation: 0,
        elevationCm: 155,
        placementZone: 'wall',
        wallSide: 'top',
      }),
    );

    const dupId = useLayoutStore.getState().duplicateItem(shelfId);
    assert.ok(dupId !== null && dupId !== shelfId);

    const items = getActiveVariant(useLayoutStore.getState()).items;
    const orig = items.find((i) => i.id === shelfId)!;
    const dup = items.find((i) => i.id === dupId)!;
    assert.equal(dup.wallSide, 'top');
    assert.equal(dup.elevationCm, 155);
    assert.equal(dup.rotation, 0);
    assert.equal(dup.locked, false);
    // Must not overlap original on top wall
    const origAabb = getItemAabb(orig);
    const dupAabb = getItemAabb(dup);
    assert.ok(dupAabb.maxX <= origAabb.minX + 0.5 || dupAabb.minX >= origAabb.maxX - 0.5);

    // When a wall item is wider than every wall in a tiny room, duplicateItem returns null
    useLayoutStore.getState().updateBoundary({ type: 'rect', width: 80, height: 80 });
    const pastBeforeFail = useLayoutStore.getState().past.length;
    assert.equal(useLayoutStore.getState().duplicateItem(shelfId), null);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeFail);
  });

  it('preserves 1 cm wall depths in updateItem and swaps wall presets via wall placement (clamping ceiling height & clearing floor furniture)', () => {
    // Place a low bed flush against the top wall (height 50 cm)
    useLayoutStore.getState().addItem(
      createBaseItem({
        presetId: 'bed-160',
        category: 'sleep',
        label: 'Bed',
        x: 75,
        y: 0,
        width: 150,
        depth: 200,
        height: 50,
        rotation: 0,
      }),
    );

    // Mount an AC unit high on the top wall above the bed at 205 cm elevation
    const acId = useLayoutStore.getState().addItem(
      createBaseItem({
        presetId: 'wall-ac',
        category: 'wall',
        label: 'Wall AC',
        x: 100,
        y: 0,
        width: 90,
        depth: 22,
        height: 30,
        rotation: 0,
        elevationCm: 205,
        placementZone: 'wall',
        wallSide: 'top',
      }),
    );

    // 1 cm wall depths (4, 6, 8) are preserved without snapping to 5 cm multiples; < 4 clamps to 4
    assert.equal(useLayoutStore.getState().updateItem(acId, { depth: 4 }), true);
    assert.equal(
      getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === acId)?.depth,
      4,
    );
    assert.equal(useLayoutStore.getState().updateItem(acId, { depth: 6 }), true);
    assert.equal(
      getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === acId)?.depth,
      6,
    );
    assert.equal(useLayoutStore.getState().updateItem(acId, { depth: 2 }), true);
    assert.equal(
      getActiveVariant(useLayoutStore.getState()).items.find((i) => i.id === acId)?.depth,
      4,
    );

    // Swap wall-ac (at 205 cm) -> wall-tv (height 65 cm, depth 8 cm):
    // must stay flush on top wall above the bed, clamp elevationCm to 185 cm (185 + 65 <= 250),
    // and preserve 8 cm depth.
    const tvPreset: CatalogPreset = {
      id: 'wall-tv',
      mode: 'room',
      category: 'wall',
      name: { vi: 'TV treo tường', en: 'Wall TV' },
      defaultWidth: 110,
      defaultDepth: 8,
      defaultHeight: 65,
      defaultElevationCm: 105,
      minWidth: 80,
      minDepth: 4,
      defaultColor: '#1E293B',
      svgKind: 'wall-tv',
      placementZone: 'wall',
      styleVariants: [
        { id: 'slim-cinema', name: { vi: 'Mỏng điện ảnh', en: 'Slim Cinema' } },
      ],
    };

    const pastBeforeSwap = useLayoutStore.getState().past.length;
    assert.equal(useLayoutStore.getState().swapItemPreset(acId, tvPreset, 'en'), true);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeSwap + 1);

    const swapped = getActiveVariant(useLayoutStore.getState()).items.find(
      (i) => i.id === acId,
    )!;
    assert.equal(swapped.presetId, 'wall-tv');
    assert.equal(swapped.wallSide, 'top');
    assert.equal(swapped.rotation, 0);
    assert.equal(swapped.y, 0);
    assert.equal(swapped.width, 110);
    assert.equal(swapped.depth, 8);
    assert.equal(swapped.height, 65);
    assert.equal(swapped.elevationCm, 185);
    assert.equal(swapped.styleVariant, 'slim-cinema');

    // Undo restores the original wall-ac in 1 step
    useLayoutStore.getState().undo();
    const restored = getActiveVariant(useLayoutStore.getState()).items.find(
      (i) => i.id === acId,
    )!;
    assert.equal(restored.presetId, 'wall-ac');
    assert.equal(restored.elevationCm, 205);
    assert.equal(restored.wallSide, 'top');
  });
});

describe('useUiStore 3D stage state', () => {
  it('manages cameraPreset, cameraResetCount, leftDrawerOpen, catalogTab, isDragging3D, and syncThemeFromLightingMood', () => {
    const ui = useUiStore.getState();
    assert.equal(ui.cameraPreset, 'diorama');
    assert.equal(ui.leftDrawerOpen, true);
    assert.equal(ui.catalogTab, 'furniture');
    assert.equal(ui.isDragging3D, false);

    ui.setCameraPreset('eye-level');
    assert.equal(useUiStore.getState().cameraPreset, 'eye-level');

    const prevReset = useUiStore.getState().cameraResetCount;
    ui.requestCameraReset();
    assert.equal(useUiStore.getState().cameraResetCount, prevReset + 1);

    ui.toggleLeftDrawer();
    assert.equal(useUiStore.getState().leftDrawerOpen, false);
    ui.setLeftDrawerOpen(true);
    assert.equal(useUiStore.getState().leftDrawerOpen, true);

    ui.setCatalogTab('upload');
    assert.equal(useUiStore.getState().catalogTab, 'upload');

    ui.setIsDragging3D(true);
    assert.equal(useUiStore.getState().isDragging3D, true);
    ui.setIsDragging3D(false);

    ui.syncThemeFromLightingMood('night');
    assert.equal(useUiStore.getState().theme, 'dark');
    ui.syncThemeFromLightingMood('afternoon');
    assert.equal(useUiStore.getState().theme, 'light');
    ui.syncThemeFromLightingMood('morning');
    assert.equal(useUiStore.getState().theme, 'light');

    // Reset defaults for cleanliness
    ui.setCameraPreset('diorama');
    ui.setCatalogTab('furniture');
  });

  it('cycles gridStepCm (5 -> 10 -> 25 -> 5), manages showGrid, and persists/hydrates gridStepCm safely', () => {
    const storage = new Map<string, string>();
    const previousWindow = globalThis.window;

    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (key: string) => storage.get(key) ?? null,
          setItem: (key: string, val: string) => {
            storage.set(key, val);
          },
          removeItem: (key: string) => {
            storage.delete(key);
          },
        },
      },
      configurable: true,
    });

    try {
      const ui = useUiStore.getState();
      assert.equal(ui.gridStepCm, 5);
      assert.equal(ui.showGrid, false);

      // setShowGrid / toggleGrid
      ui.setShowGrid(true);
      assert.equal(useUiStore.getState().showGrid, true);
      ui.setShowGrid(false);
      assert.equal(useUiStore.getState().showGrid, false);

      // cycleGridStepCm: 5 -> 10 -> 25 -> 5 and persists to localStorage
      assert.equal(ui.cycleGridStepCm(), 10);
      assert.equal(useUiStore.getState().gridStepCm, 10);
      assert.equal(storage.get('room-exe-grid-step'), '10');

      assert.equal(ui.cycleGridStepCm(), 25);
      assert.equal(useUiStore.getState().gridStepCm, 25);
      assert.equal(storage.get('room-exe-grid-step'), '25');

      assert.equal(ui.cycleGridStepCm(), 5);
      assert.equal(useUiStore.getState().gridStepCm, 5);
      assert.equal(storage.get('room-exe-grid-step'), '5');

      // hydratePreferences loads valid stored gridStepCm
      storage.set('room-exe-grid-step', '25');
      ui.hydratePreferences();
      assert.equal(useUiStore.getState().gridStepCm, 25);

      storage.set('room-exe-grid-step', '10');
      ui.hydratePreferences();
      assert.equal(useUiStore.getState().gridStepCm, 10);

      // hydratePreferences strictly validates stored value and falls back to 5
      storage.set('room-exe-grid-step', '15');
      ui.hydratePreferences();
      assert.equal(useUiStore.getState().gridStepCm, 5);

      storage.set('room-exe-grid-step', 'invalid');
      ui.hydratePreferences();
      assert.equal(useUiStore.getState().gridStepCm, 5);

      // Reset cleanly
      ui.setGridStepCm(5);
      ui.setShowGrid(false);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: previousWindow,
        configurable: true,
      });
    }
  });
});
