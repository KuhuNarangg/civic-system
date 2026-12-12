import { openDB } from 'idb';

// IndexedDB queue for reports submitted while offline. Images are stored as a
// base64 data URL so the whole report survives a reload/restart.
const DB_NAME = 'nagarsetu';
const STORE = 'pendingReports';

const db = () =>
  openDB(DB_NAME, 1, {
    upgrade(d) {
      if (!d.objectStoreNames.contains(STORE)) {
        d.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
      }
    }
  });

export const enqueueReport = async (report) => {
  const d = await db();
  return d.add(STORE, { ...report, queuedAt: Date.now() });
};

export const getQueuedReports = async () => {
  const d = await db();
  return d.getAll(STORE);
};

export const removeQueuedReport = async (id) => {
  const d = await db();
  return d.delete(STORE, id);
};

export const queuedCount = async () => {
  const d = await db();
  return d.count(STORE);
};

// --- helpers shared with the report form / sync hook ---
export const fileToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export const dataUrlToBlob = (dataUrl) => {
  const [meta, b64] = dataUrl.split(',');
  const mime = (meta.match(/:(.*?);/) || [])[1] || 'image/jpeg';
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
};
