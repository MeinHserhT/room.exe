import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { compressToEncodedURIComponent } from 'lz-string';
import type { LayoutProject, PlacedItem } from './geometry/types';
import {
  MAX_HASH_LENGTH,
  decodeProjectFromHash,
  encodeProjectToHash,
  sanitizeProductUrl,
  validateLayoutProject,
} from './share';
import {
  MAX_CUSTOM_MODEL_BYTES,
  deleteCustomModel,
  getCustomModelUrl,
  listCustomModels,
  revokeAllCustomModelUrls,
  saveCustomModelFile,
  validateCustomModelFile,
} from './custom-models';

function makeSampleProject(itemCount = 20): LayoutProject {
  const items: PlacedItem[] = Array.from({ length: itemCount }, (_, index) => ({
    id: `item-${index + 1}`,
    presetId: index === 0 ? 'rug-160x230' : `preset-${index + 1}`,
    category: index === 0 ? 'decor' : 'furniture',
    label: `Item ${index + 1}`,
    x: 10 + (index % 5) * 60,
    y: 15 + Math.floor(index / 5) * 70,
    width: 50 + (index % 4) * 15,
    depth: 40 + (index % 3) * 10,
    rotation: (index * 90) % 360,
    clearance: index % 2 === 0 ? { front: 55, left: 10 } : undefined,
    color: '#CBD5E1',
    price: 250_000 * (index + 1),
    link:
      index % 3 === 0
        ? `https://example.com/products/item-${index + 1}?ref=room`
        : undefined,
    note: index === 1 ? 'Place near power outlet' : undefined,
    locked: index === 2 ? true : undefined,
    nonBlocking: index === 0 ? true : undefined,
  }));

  return {
    version: 1,
    id: 'proj-lshape-20',
    name: 'L-Shape Bedroom Plan',
    mode: 'room',
    unit: 'metric',
    currency: 'USD',
    activeVariantId: 'var-a',
    variants: [
      {
        id: 'var-a',
        label: 'Phương án A',
        boundary: {
          type: 'l-shape',
          width: 420,
          height: 380,
          cutWidth: 120,
          cutHeight: 110,
          cutCorner: 'tr',
        },
        openings: [
          {
            id: 'op-door',
            kind: 'door',
            wall: 'bottom',
            offset: 40,
            width: 85,
            swing: 'in-left',
          },
          {
            id: 'op-window',
            kind: 'window',
            wall: 'top',
            offset: 60,
            width: 140,
          },
          {
            id: 'op-outlet',
            kind: 'outlet',
            wall: 'inner-v',
            offset: 20,
            width: 15,
          },
        ],
        items,
      },
    ],
    updatedAt: 1_730_000_000_000,
  };
}

describe('sanitizeProductUrl', () => {
  it('accepts valid http and https URLs and trims whitespace', () => {
    assert.equal(
      sanitizeProductUrl('  https://example.com/item/123?a=1  '),
      'https://example.com/item/123?a=1',
    );
    assert.equal(
      sanitizeProductUrl('http://shop.local/desk'),
      'http://shop.local/desk',
    );
  });

  it('rejects javascript:, data:, file:, relative paths, and empty values', () => {
    assert.equal(sanitizeProductUrl('javascript:alert(1)'), undefined);
    assert.equal(sanitizeProductUrl('JAVASCRIPT:alert(document.cookie)'), undefined);
    assert.equal(sanitizeProductUrl('data:text/html,<script>alert(1)</script>'), undefined);
    assert.equal(sanitizeProductUrl('file:///etc/passwd'), undefined);
    assert.equal(sanitizeProductUrl('/relative/path'), undefined);
    assert.equal(sanitizeProductUrl('//example.com/protocol-relative'), undefined);
    assert.equal(sanitizeProductUrl('not a url'), undefined);
    assert.equal(sanitizeProductUrl('   '), undefined);
    assert.equal(sanitizeProductUrl(undefined), undefined);
  });
});

describe('encodeProjectToHash / decodeProjectFromHash', () => {
  it('round-trips a 20-item L-shape project with nonBlocking and currency', () => {
    const project = makeSampleProject(20);
    const hash = encodeProjectToHash(project);

    assert.ok(hash.startsWith('#s='));
    assert.ok(hash.length < MAX_HASH_LENGTH);

    const decoded = decodeProjectFromHash(hash);
    assert.ok(decoded !== null);
    assert.equal(decoded.version, 1);
    assert.equal(decoded.id, project.id);
    assert.equal(decoded.currency, 'USD');
    assert.equal(decoded.variants.length, 1);

    const variant = decoded.variants[0];
    assert.ok(variant);
    assert.deepEqual(variant.boundary, project.variants[0]?.boundary);
    assert.equal(variant.openings.length, 3);
    assert.equal(variant.items.length, 20);
    assert.equal(variant.items[0]?.nonBlocking, true);
    assert.equal(
      variant.items[0]?.link,
      'https://example.com/products/item-1?ref=room',
    );
    assert.equal(variant.items[2]?.locked, true);
    assert.deepEqual(variant.items[0]?.clearance, { front: 55, left: 10 });

    // Also accepts hash without leading '#'
    const decodedWithoutPound = decodeProjectFromHash(hash.slice(1));
    assert.deepEqual(decodedWithoutPound, decoded);
  });

  it('returns null for corrupted, truncated, empty, or unrelated hashes', () => {
    const validHash = encodeProjectToHash(makeSampleProject(3));
    const truncated = validHash.slice(0, Math.floor(validHash.length / 2));

    assert.equal(decodeProjectFromHash(''), null);
    assert.equal(decodeProjectFromHash('#'), null);
    assert.equal(decodeProjectFromHash('#s='), null);
    assert.equal(decodeProjectFromHash('#other=abc'), null);
    assert.equal(decodeProjectFromHash('#s=%%%not-valid-lz%%%'), null);
    assert.equal(decodeProjectFromHash(truncated), null);
  });

  it('rejects oversized hashes exceeding MAX_HASH_LENGTH', () => {
    const oversized = `#s=${'A'.repeat(MAX_HASH_LENGTH + 1)}`;
    assert.equal(decodeProjectFromHash(oversized), null);
  });

  it('strips javascript: and data: links while preserving valid https:// links', () => {
    const project = makeSampleProject(3);
    const items = project.variants[0]?.items;
    assert.ok(items && items[0] && items[1] && items[2]);

    items[0].link = 'javascript:alert(1)';
    items[1].link = 'data:text/html,<svg onload=alert(1)>';
    items[2].link = 'https://ikea.com/vn/p/desk-140';

    const decoded = decodeProjectFromHash(encodeProjectToHash(project));
    assert.ok(decoded !== null);

    const decodedItems = decoded.variants[0]?.items;
    assert.ok(decodedItems);
    assert.equal(decodedItems[0]?.link, undefined);
    assert.equal(decodedItems[1]?.link, undefined);
    assert.equal(decodedItems[2]?.link, 'https://ikea.com/vn/p/desk-140');
  });

  it('rejects NaN, Infinity, zero, and negative dimensions', () => {
    const base = makeSampleProject(1);

    const badCases: unknown[] = [
      // Negative rect width
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            boundary: { type: 'rect', width: -300, height: 400 },
          },
        ],
      },
      // Zero height
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            boundary: { type: 'rect', width: 300, height: 0 },
          },
        ],
      },
      // L-shape cutout >= outer dimension
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            boundary: {
              type: 'l-shape',
              width: 300,
              height: 400,
              cutWidth: 300,
              cutHeight: 100,
              cutCorner: 'tl',
            },
          },
        ],
      },
      // NaN item width
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], width: Number.NaN }],
          },
        ],
      },
      // Infinity item depth
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], depth: Number.POSITIVE_INFINITY }],
          },
        ],
      },
      // Negative item depth
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], depth: -20 }],
          },
        ],
      },
      // Negative opening offset
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            openings: [{ ...base.variants[0]!.openings[0], offset: -5 }],
          },
        ],
      },
      // Invalid wall side
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            openings: [{ ...base.variants[0]!.openings[0], wall: 'diagonal' }],
          },
        ],
      },
      // Invalid nonBlocking type
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], nonBlocking: 'yes' }],
          },
        ],
      },
      // Mismatched activeVariantId
      {
        ...base,
        activeVariantId: 'non-existent-variant',
      },
      // Oversized boundary (> 2000 cm)
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            boundary: { type: 'rect', width: 2500, height: 400 },
          },
        ],
      },
      // Oversized item width (> 2000 cm)
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], width: 2500 }],
          },
        ],
      },
      // Invalid version
      {
        ...base,
        version: 2,
      },
    ];

    for (const bad of badCases) {
      assert.equal(validateLayoutProject(bad), null);
      const hash = `#s=${compressToEncodedURIComponent(JSON.stringify(bad))}`;
      assert.equal(decodeProjectFromHash(hash), null);
    }
  });

  it('round-trips roomStyle, styleVariant, height, and customModel metadata while staying compatible with v1 payloads', () => {
    const project = makeSampleProject(2);
    const variant = project.variants[0]!;
    variant.roomStyle = {
      floorFinish: 'tatami-mat',
      wallFinish: 'sage-mist',
      lightingMood: 'night',
    };
    variant.items[0]!.styleVariant = 'japanese-low';
    variant.items[0]!.height = 42;
    variant.items[1]!.height = 145;
    variant.items[1]!.customModelId = 'glb-abc12345';
    variant.items[1]!.customModelName = 'cozy-lamp.glb';

    const decoded = decodeProjectFromHash(encodeProjectToHash(project));
    assert.ok(decoded !== null);
    assert.deepEqual(decoded.variants[0]?.roomStyle, {
      floorFinish: 'tatami-mat',
      wallFinish: 'sage-mist',
      lightingMood: 'night',
    });
    assert.equal(decoded.variants[0]?.items[0]?.styleVariant, 'japanese-low');
    assert.equal(decoded.variants[0]?.items[0]?.height, 42);
    assert.equal(decoded.variants[0]?.items[1]?.height, 145);
    assert.equal(decoded.variants[0]?.items[1]?.customModelId, 'glb-abc12345');
    assert.equal(decoded.variants[0]?.items[1]?.customModelName, 'cozy-lamp.glb');

    // Partial roomStyle fills safe defaults for missing sub-fields
    const partialStylePayload = {
      ...makeSampleProject(1),
      variants: [
        {
          ...makeSampleProject(1).variants[0]!,
          roomStyle: { lightingMood: 'morning' },
        },
      ],
    };
    const decodedPartial = validateLayoutProject(partialStylePayload);
    assert.ok(decodedPartial !== null);
    assert.deepEqual(decodedPartial.variants[0]?.roomStyle, {
      floorFinish: 'warm-oak',
      wallFinish: 'washi-cream',
      lightingMood: 'morning',
    });

    // Legacy v1 project omitting roomStyle, styleVariant, and height still validates cleanly
    const legacyV1 = makeSampleProject(1);
    const decodedV1 = validateLayoutProject(legacyV1);
    assert.ok(decodedV1 !== null);
    assert.equal(decodedV1.variants[0]?.roomStyle, undefined);
    assert.equal(decodedV1.variants[0]?.items[0]?.styleVariant, undefined);
    assert.equal(decodedV1.variants[0]?.items[0]?.height, undefined);
  });

  it('rejects invalid roomStyle unions, out-of-range item height, and overlong 3D strings', () => {
    const base = makeSampleProject(1);

    const invalid3DCases: unknown[] = [
      // Invalid floorFinish
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            roomStyle: {
              floorFinish: 'marble-gold',
              wallFinish: 'washi-cream',
              lightingMood: 'afternoon',
            },
          },
        ],
      },
      // Invalid wallFinish
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            roomStyle: {
              floorFinish: 'warm-oak',
              wallFinish: 'neon-pink',
              lightingMood: 'afternoon',
            },
          },
        ],
      },
      // Invalid lightingMood
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            roomStyle: {
              floorFinish: 'warm-oak',
              wallFinish: 'washi-cream',
              lightingMood: 'midnight-disco',
            },
          },
        ],
      },
      // Non-object roomStyle
      {
        ...base,
        variants: [{ ...base.variants[0], roomStyle: 'warm-oak' }],
      },
      // Item height below 2 cm
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], height: 1.5 }],
          },
        ],
      },
      // Item height above 320 cm
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], height: 321 }],
          },
        ],
      },
      // styleVariant exceeding 64 chars
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], styleVariant: 'x'.repeat(65) }],
          },
        ],
      },
      // Empty customModelId
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], customModelId: '   ' }],
          },
        ],
      },
      // customModelId exceeding 80 chars
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], customModelId: 'm'.repeat(81) }],
          },
        ],
      },
      // customModelName exceeding 120 chars
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], customModelName: 'n'.repeat(121) }],
          },
        ],
      },
    ];

    for (const bad of invalid3DCases) {
      assert.equal(validateLayoutProject(bad), null);
    }
  });

  it('round-trips volumetric elevationCm, supportItemId, placementZone, and 10 cm tabletop dimensions while rejecting invalid values', () => {
    const project = makeSampleProject(2);
    const variant = project.variants[0]!;
    variant.items[0]!.presetId = 'desk-120';
    variant.items[0]!.nonBlocking = false;
    variant.items[1]!.presetId = 'mug-tray';
    variant.items[1]!.width = 10;
    variant.items[1]!.depth = 10;
    variant.items[1]!.height = 12;
    variant.items[1]!.elevationCm = 75;
    variant.items[1]!.supportItemId = variant.items[0]!.id;
    variant.items[1]!.placementZone = 'surface';

    const decoded = decodeProjectFromHash(encodeProjectToHash(project));
    assert.ok(decoded !== null);
    const decodedMug = decoded.variants[0]?.items[1];
    assert.ok(decodedMug);
    assert.equal(decodedMug.width, 10);
    assert.equal(decodedMug.depth, 10);
    assert.equal(decodedMug.elevationCm, 75);
    assert.equal(decodedMug.supportItemId, variant.items[0]!.id);
    assert.equal(decodedMug.placementZone, 'surface');

    const base = makeSampleProject(1);
    const invalidVolumetricCases: unknown[] = [
      // Negative elevationCm
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], elevationCm: -5 }],
          },
        ],
      },
      // elevationCm above 250 cm
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], elevationCm: 255 }],
          },
        ],
      },
      // Invalid placementZone union
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], placementZone: 'ceiling' }],
          },
        ],
      },
      // Empty supportItemId
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], supportItemId: '   ' }],
          },
        ],
      },
      // Overlong supportItemId (> 80 chars)
      {
        ...base,
        variants: [
          {
            ...base.variants[0],
            items: [{ ...base.variants[0]!.items[0], supportItemId: 's'.repeat(81) }],
          },
        ],
      },
    ];

    for (const bad of invalidVolumetricCases) {
      assert.equal(validateLayoutProject(bad), null);
    }
  });

  it('round-trips placementZone: wall and wallSide via hash encoding and rejects invalid wallSide cleanly', () => {
    const project = makeSampleProject(1);
    const item = project.variants[0]!.items[0]!;
    item.presetId = 'wall-art';
    item.category = 'wall';
    item.width = 90;
    item.depth = 4;
    item.height = 60;
    item.elevationCm = 135;
    item.placementZone = 'wall';
    item.wallSide = 'inner-v';

    const hash = encodeProjectToHash(project);
    const decoded = decodeProjectFromHash(hash);
    assert.ok(decoded !== null);

    const decodedItem = decoded.variants[0]?.items[0];
    assert.ok(decodedItem);
    assert.equal(decodedItem.placementZone, 'wall');
    assert.equal(decodedItem.wallSide, 'inner-v');
    assert.equal(decodedItem.elevationCm, 135);
    assert.equal(decodedItem.depth, 4);

    // Invalid wallSide is rejected cleanly by validator and hash decoder
    const invalidWallSidePayload = {
      ...project,
      variants: [
        {
          ...project.variants[0],
          items: [{ ...item, wallSide: 'ceiling' }],
        },
      ],
    };
    assert.equal(validateLayoutProject(invalidWallSidePayload), null);
    const badHash = `#s=${compressToEncodedURIComponent(JSON.stringify(invalidWallSidePayload))}`;
    assert.equal(decodeProjectFromHash(badHash), null);
  });
});

describe('custom-models validation and fallback storage', () => {
  it('validates .glb/.gltf extensions, non-empty size, and the 25 MB limit', () => {
    assert.deepEqual(validateCustomModelFile({ name: 'sofa.glb', size: 1024 }), {
      ok: true,
    });
    assert.deepEqual(validateCustomModelFile({ name: 'lamp.GLTF', size: 512 }), {
      ok: true,
    });
    assert.deepEqual(
      validateCustomModelFile({ name: 'exact-max.glb', size: MAX_CUSTOM_MODEL_BYTES }),
      { ok: true },
    );

    assert.deepEqual(validateCustomModelFile({ name: 'model.obj', size: 1024 }), {
      ok: false,
      error: 'invalid-extension',
    });
    assert.deepEqual(validateCustomModelFile({ name: '.glb', size: 1024 }), {
      ok: false,
      error: 'invalid-extension',
    });
    assert.deepEqual(validateCustomModelFile({ name: '   ', size: 1024 }), {
      ok: false,
      error: 'invalid-extension',
    });
    assert.deepEqual(validateCustomModelFile({ name: 'empty.glb', size: 0 }), {
      ok: false,
      error: 'empty',
    });
    assert.deepEqual(validateCustomModelFile({ name: 'bad.glb', size: -10 }), {
      ok: false,
      error: 'empty',
    });
    assert.deepEqual(
      validateCustomModelFile({ name: 'huge.glb', size: MAX_CUSTOM_MODEL_BYTES + 1 }),
      { ok: false, error: 'too-large' },
    );
  });

  it('saves, resolves, lists, revokes, and deletes custom models via in-memory fallback when IndexedDB is unavailable', async () => {
    const payload = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 0x02, 0x00, 0x00, 0x00]);
    const file = new File([payload], 'anime-chair.glb', {
      type: 'model/gltf-binary',
    });

    const { meta, objectUrl } = await saveCustomModelFile(file);
    assert.ok(meta.id.startsWith('glb-'));
    assert.equal(meta.name, 'anime-chair.glb');
    assert.equal(meta.sizeBytes, payload.byteLength);
    assert.ok(objectUrl.startsWith('blob:'));

    // Immediate cache hit returns the exact cached object URL
    const resolved = await getCustomModelUrl(meta.id);
    assert.equal(resolved, objectUrl);

    // Listing includes the stored model metadata
    const listed = await listCustomModels();
    assert.ok(listed.some((entry) => entry.id === meta.id && entry.name === 'anime-chair.glb'));

    // Revoking object URLs clears cache while allowing re-hydration from memory store
    revokeAllCustomModelUrls();
    const rehydrated = await getCustomModelUrl(meta.id);
    assert.ok(rehydrated !== null && rehydrated.startsWith('blob:'));
    assert.notEqual(rehydrated, objectUrl);

    // Deleting removes the model completely
    await deleteCustomModel(meta.id);
    assert.equal(await getCustomModelUrl(meta.id), null);
    const listedAfterDelete = await listCustomModels();
    assert.equal(
      listedAfterDelete.some((entry) => entry.id === meta.id),
      false,
    );
  });
});
