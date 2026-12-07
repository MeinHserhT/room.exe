import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { PlacedItem } from '../lib/geometry/types';
import {
  MAX_HISTORY,
  MAX_VARIANTS,
  STORAGE_KEY,
  clearPersistedProject,
  createEmptyRoomProject,
  getActiveVariant,
  loadPersistedProject,
  useLayoutStore,
} from './useLayoutStore';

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
    assert.deepEqual(original.boundary, { type: 'rect', width: 350, height: 420 });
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
        x: 40,
        y: 50,
        rotation: 270,
        link: 'https://example.com/desk',
      }),
    );

    // Unlocked nudge works
    useLayoutStore.getState().nudgeItem(itemId, 10, -5);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.x, 50);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.y, 45);

    // Rotation normalizes into 0..359
    useLayoutStore.getState().rotateItem(itemId, 90);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.rotation, 0);
    useLayoutStore.getState().rotateItem(itemId, -45);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.rotation, 315);

    // Lock item -> nudgeItem and rotateItem become no-ops
    useLayoutStore.getState().toggleLockItem(itemId);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.locked, true);

    const pastBeforeLockedNudge = useLayoutStore.getState().past.length;
    useLayoutStore.getState().nudgeItem(itemId, 25, 25);
    useLayoutStore.getState().rotateItem(itemId, 90);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.x, 50);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.y, 45);
    assert.equal(getActiveVariant(useLayoutStore.getState()).items[0]?.rotation, 315);
    assert.equal(useLayoutStore.getState().past.length, pastBeforeLockedNudge);

    // duplicateItem offsets by +20cm x/y with a new id
    const dupId = useLayoutStore.getState().duplicateItem(itemId);
    assert.ok(dupId !== null && dupId !== itemId);
    const items = getActiveVariant(useLayoutStore.getState()).items;
    const dup = items.find((item) => item.id === dupId);
    assert.ok(dup);
    assert.equal(dup.x, 70);
    assert.equal(dup.y, 65);
    assert.equal(dup.locked, false);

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
      height: 420,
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
});
