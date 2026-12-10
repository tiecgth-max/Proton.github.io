import { StoredEffectRecord } from '../types/widget';

const DB_NAME = 'EasyDonateWebmDB';
const DB_VERSION = 1;
const STORE_NAME = 'effects';

function openEffectDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveEffectBlob(file: File): Promise<StoredEffectRecord> {
  const db = await openEffectDB();
  const id = 'fx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const record: StoredEffectRecord = {
    id,
    name: file.name,
    size: file.size,
    createdAt: Date.now(),
    blob: file,
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getEffectRecord(id: string): Promise<StoredEffectRecord | null> {
  const db = await openEffectDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => {
      const result = req.result as StoredEffectRecord | undefined;
      if (!result) {
        resolve(null);
        return;
      }
      resolve({
        id: result.id,
        name: result.name || 'effect.webm',
        size: result.size || (result.blob ? result.blob.size : 0),
        createdAt: result.createdAt || Date.now(),
        blob: result.blob,
      });
    };
    req.onerror = () => reject(req.error);
  });
}

export async function listEffectRecords(): Promise<StoredEffectRecord[]> {
  const db = await openEffectDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const items = (req.result as StoredEffectRecord[]) || [];
      const normalized = items
        .filter((item) => item && item.blob)
        .map((item) => ({
          id: item.id,
          name: item.name || 'effect.webm',
          size: item.size || item.blob.size,
          createdAt: item.createdAt || 0,
          blob: item.blob,
        }))
        .sort((a, b) => b.createdAt - a.createdAt);
      resolve(normalized);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteEffectRecord(id: string): Promise<void> {
  const db = await openEffectDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}
