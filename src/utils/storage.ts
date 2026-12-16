import type { HistoryTake, SavedVoicePreset } from '../types/voice.ts';
import { normalizeVoiceSettings } from './voicePrompt.ts';

const PRESETS_KEY = 'moksori.presets.v1';
const DB_NAME = 'moksori-studio-v1';
const HISTORY_STORE = 'history';
const PREVIEW_STORE = 'previews';
const MAX_HISTORY = 30;

export function loadSavedPresets(): SavedVoicePreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...(item as SavedVoicePreset),
      settings: normalizeVoiceSettings((item as SavedVoicePreset)?.settings),
    }));
  } catch {
    return [];
  }
}

export function savePresetsToStorage(presets: SavedVoicePreset[]): void {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota issues silently.
  }
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(HISTORY_STORE)) {
            db.createObjectStore(HISTORY_STORE, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(PREVIEW_STORE)) {
            db.createObjectStore(PREVIEW_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  }
  return dbPromise;
}

export async function loadHistoryTakes(): Promise<HistoryTake[]> {
  try {
    const db = await openDb();
    const items = await new Promise<HistoryTake[]>((resolve, reject) => {
      const tx = db.transaction(HISTORY_STORE, 'readonly');
      const q = tx.objectStore(HISTORY_STORE).getAll();
      q.onsuccess = () => resolve((q.result as HistoryTake[]) || []);
      q.onerror = () => reject(q.error);
    });
    return items
      .map((item) => ({
        ...item,
        settings: normalizeVoiceSettings(item?.settings),
        partnerSettings: item?.partnerSettings
          ? normalizeVoiceSettings(item.partnerSettings)
          : undefined,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function putHistoryTake(take: HistoryTake): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(HISTORY_STORE, 'readwrite');
      tx.objectStore(HISTORY_STORE).put(take);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    const all = await loadHistoryTakes();
    if (all.length > MAX_HISTORY) {
      const stale = all.slice(MAX_HISTORY);
      const tx = db.transaction(HISTORY_STORE, 'readwrite');
      const store = tx.objectStore(HISTORY_STORE);
      stale.forEach((item) => store.delete(item.id));
    }
  } catch {
    // Ignore IDB errors in restricted contexts.
  }
}

export async function deleteHistoryTake(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(HISTORY_STORE, 'readwrite');
      tx.objectStore(HISTORY_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IDB errors.
  }
}

export async function clearHistoryTakes(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(HISTORY_STORE, 'readwrite');
      tx.objectStore(HISTORY_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IDB errors.
  }
}

export async function getCachedPreviewBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    const record = await new Promise<{ id: string; blob: Blob } | undefined>((resolve, reject) => {
      const tx = db.transaction(PREVIEW_STORE, 'readonly');
      const q = tx.objectStore(PREVIEW_STORE).get(key);
      q.onsuccess = () => resolve(q.result as { id: string; blob: Blob } | undefined);
      q.onerror = () => reject(q.error);
    });
    return record?.blob ?? null;
  } catch {
    return null;
  }
}

const MAX_AUDIO_CACHE = 48;

export async function putCachedPreviewBlob(key: string, blob: Blob): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PREVIEW_STORE, 'readwrite');
      tx.objectStore(PREVIEW_STORE).put({ id: key, blob, savedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    const entries = await new Promise<Array<{ id: string; savedAt?: number }>>((resolve, reject) => {
      const tx = db.transaction(PREVIEW_STORE, 'readonly');
      const q = tx.objectStore(PREVIEW_STORE).getAll();
      q.onsuccess = () =>
        resolve(
          ((q.result as Array<{ id: string; savedAt?: number }>) || []).map((r) => ({
            id: r.id,
            savedAt: r.savedAt ?? 0,
          })),
        );
      q.onerror = () => reject(q.error);
    });
    if (entries.length > MAX_AUDIO_CACHE) {
      entries.sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
      const stale = entries.slice(MAX_AUDIO_CACHE);
      const tx = db.transaction(PREVIEW_STORE, 'readwrite');
      const store = tx.objectStore(PREVIEW_STORE);
      stale.forEach((item) => store.delete(item.id));
    }
  } catch {
    // Ignore IDB errors.
  }
}
