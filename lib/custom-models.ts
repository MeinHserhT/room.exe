export const MAX_CUSTOM_MODEL_BYTES = 25 * 1024 * 1024; // 25 MB

const DB_NAME = 'room-exe-custom-models-v1';
const DB_VERSION = 1;
const STORE_NAME = 'models';
const MAX_MODEL_NAME_LENGTH = 120;

export interface CustomModelMeta {
  id: string;
  name: string;
  sizeBytes: number;
  addedAt: number;
}

export type CustomModelValidationError = 'invalid-extension' | 'too-large' | 'empty';

export type CustomModelValidationResult =
  | { ok: true }
  | { ok: false; error: CustomModelValidationError };

interface StoredCustomModelRecord extends CustomModelMeta {
  mimeType: string;
  data: ArrayBuffer;
}

const memoryStore = new Map<string, StoredCustomModelRecord>();
const objectUrlCache = new Map<string, string>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
let modelIdCounter = 0;

function createModelId(): string {
  modelIdCounter += 1;
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return `glb-${globalThis.crypto.randomUUID().slice(0, 10)}`;
  }
  return `glb-${Date.now().toString(36)}-${modelIdCounter.toString(36)}`;
}

function getModelMimeType(fileName: string): string {
  return fileName.trim().toLowerCase().endsWith('.gltf')
    ? 'model/gltf+json'
    : 'model/gltf-binary';
}

function sanitizeModelName(rawName: string): string {
  const trimmed = rawName.trim();
  if (trimmed.length <= MAX_MODEL_NAME_LENGTH) return trimmed;
  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx > 0) {
    const ext = trimmed.slice(dotIdx);
    const stemMax = Math.max(1, MAX_MODEL_NAME_LENGTH - ext.length);
    return `${trimmed.slice(0, stemMax)}${ext}`;
  }
  return trimmed.slice(0, MAX_MODEL_NAME_LENGTH);
}

function createObjectUrl(data: ArrayBuffer, mimeType: string): string {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('URL.createObjectURL is unavailable in this environment.');
  }
  const blob = new Blob([data], { type: mimeType });
  return URL.createObjectURL(blob);
}

function safeRevokeObjectUrl(url: string): void {
  if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') {
    return;
  }
  try {
    URL.revokeObjectURL(url);
  } catch {
    // Ignore revoke failures on non-blob URLs or closed contexts
  }
}

function openModelsDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise !== null) {
    return dbPromise;
  }

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };

      request.onblocked = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

async function idbPutRecord(record: StoredCustomModelRecord): Promise<void> {
  const db = await openModelsDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbGetRecord(id: string): Promise<StoredCustomModelRecord | null> {
  const db = await openModelsDb();
  if (!db) return null;

  return new Promise<StoredCustomModelRecord | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const result = req.result as StoredCustomModelRecord | undefined;
        if (
          result &&
          typeof result.id === 'string' &&
          typeof result.name === 'string' &&
          result.data instanceof ArrayBuffer
        ) {
          resolve(result);
          return;
        }
        resolve(null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbListRecords(): Promise<CustomModelMeta[]> {
  const db = await openModelsDb();
  if (!db) return [];

  return new Promise<CustomModelMeta[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        const metas: CustomModelMeta[] = [];
        for (const row of rows) {
          if (
            row &&
            typeof row === 'object' &&
            typeof row.id === 'string' &&
            typeof row.name === 'string' &&
            typeof row.sizeBytes === 'number' &&
            typeof row.addedAt === 'number'
          ) {
            metas.push({
              id: row.id,
              name: row.name,
              sizeBytes: row.sizeBytes,
              addedAt: row.addedAt,
            });
          }
        }
        resolve(metas);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function idbDeleteRecord(id: string): Promise<void> {
  const db = await openModelsDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Validates a user-selected 3D model file before reading or persisting it.
 * Accepts `.glb` and `.gltf` files between 1 byte and 25 MB.
 */
export function validateCustomModelFile(file: {
  name: string;
  size: number;
}): CustomModelValidationResult {
  const trimmedName = typeof file.name === 'string' ? file.name.trim() : '';
  if (!/^.+\.(glb|gltf)$/i.test(trimmedName)) {
    return { ok: false, error: 'invalid-extension' };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'empty' };
  }
  if (file.size > MAX_CUSTOM_MODEL_BYTES) {
    return { ok: false, error: 'too-large' };
  }
  return { ok: true };
}

/**
 * Saves a validated `.glb`/`.gltf` File into IndexedDB (with in-memory fallback)
 * and returns its metadata plus a cached object URL for Three.js `GLTFLoader`.
 */
export async function saveCustomModelFile(
  file: File,
): Promise<{ meta: CustomModelMeta; objectUrl: string }> {
  const validation = validateCustomModelFile({ name: file.name, size: file.size });
  if (!validation.ok) {
    throw new Error(`Invalid custom model file: ${validation.error}`);
  }

  const buffer = await file.arrayBuffer();
  if (buffer.byteLength <= 0) {
    throw new Error('Invalid custom model file: empty');
  }
  if (buffer.byteLength > MAX_CUSTOM_MODEL_BYTES) {
    throw new Error('Invalid custom model file: too-large');
  }

  const id = createModelId();
  const name = sanitizeModelName(file.name);
  const mimeType = getModelMimeType(name);
  const meta: CustomModelMeta = {
    id,
    name,
    sizeBytes: buffer.byteLength,
    addedAt: Date.now(),
  };

  const record: StoredCustomModelRecord = {
    ...meta,
    mimeType,
    data: buffer,
  };

  const objectUrl = createObjectUrl(buffer, mimeType);
  memoryStore.set(id, record);
  objectUrlCache.set(id, objectUrl);

  await idbPutRecord(record);

  return { meta, objectUrl };
}

/**
 * Resolves a cached or hydrated object URL for a stored custom `.glb`/`.gltf` model.
 * Returns `null` if the model does not exist on this device.
 */
export async function getCustomModelUrl(id: string): Promise<string | null> {
  const trimmedId = id.trim();
  if (trimmedId.length === 0) return null;

  const cachedUrl = objectUrlCache.get(trimmedId);
  if (cachedUrl !== undefined) {
    return cachedUrl;
  }

  const memRecord = memoryStore.get(trimmedId);
  if (memRecord) {
    const url = createObjectUrl(memRecord.data, memRecord.mimeType);
    objectUrlCache.set(trimmedId, url);
    return url;
  }

  const dbRecord = await idbGetRecord(trimmedId);
  if (!dbRecord) {
    return null;
  }

  memoryStore.set(trimmedId, dbRecord);
  const url = createObjectUrl(
    dbRecord.data,
    dbRecord.mimeType || getModelMimeType(dbRecord.name),
  );
  objectUrlCache.set(trimmedId, url);
  return url;
}

/**
 * Lists metadata for all custom models stored locally (IndexedDB merged with in-memory fallback),
 * ordered newest first.
 */
export async function listCustomModels(): Promise<CustomModelMeta[]> {
  const merged = new Map<string, CustomModelMeta>();

  const dbMetas = await idbListRecords();
  for (const meta of dbMetas) {
    merged.set(meta.id, meta);
  }

  for (const record of memoryStore.values()) {
    merged.set(record.id, {
      id: record.id,
      name: record.name,
      sizeBytes: record.sizeBytes,
      addedAt: record.addedAt,
    });
  }

  return Array.from(merged.values()).sort((a, b) => b.addedAt - a.addedAt);
}

/**
 * Revokes the cached object URL and deletes the custom model from memory and IndexedDB.
 */
export async function deleteCustomModel(id: string): Promise<void> {
  const trimmedId = id.trim();
  if (trimmedId.length === 0) return;

  const existingUrl = objectUrlCache.get(trimmedId);
  if (existingUrl !== undefined) {
    safeRevokeObjectUrl(existingUrl);
    objectUrlCache.delete(trimmedId);
  }
  memoryStore.delete(trimmedId);
  await idbDeleteRecord(trimmedId);
}

/**
 * Revokes every cached blob object URL (preserving stored model data so URLs can be re-hydrated later).
 */
export function revokeAllCustomModelUrls(): void {
  for (const url of objectUrlCache.values()) {
    safeRevokeObjectUrl(url);
  }
  objectUrlCache.clear();
}
