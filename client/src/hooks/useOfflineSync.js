import { useCallback, useEffect, useState } from 'react';
import api from '../utils/api';
import { getQueuedReports, removeQueuedReport, queuedCount, dataUrlToBlob } from '../utils/offlineQueue';

const buildFormData = (report) => {
  const form = new FormData();
  form.append('title', report.title);
  form.append('description', report.description);
  form.append('category', report.category || 'auto');
  form.append('latitude', report.latitude);
  form.append('longitude', report.longitude);
  form.append('address', report.address || '');
  if (report.image && report.image.dataUrl) {
    const blob = dataUrlToBlob(report.image.dataUrl);
    form.append('image', blob, report.image.name || 'photo.jpg');
  }
  return form;
};

/**
 * Tracks the offline report queue and replays it when connectivity returns.
 * Returns { pending, syncing, syncNow }.
 */
export const useOfflineSync = () => {
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setPending(await queuedCount());
    } catch {
      setPending(0);
    }
  }, []);

  const syncNow = useCallback(async () => {
    if (syncing || !navigator.onLine) return;
    setSyncing(true);
    try {
      const reports = await getQueuedReports();
      for (const report of reports) {
        try {
          // eslint-disable-next-line no-await-in-loop
          await api.post('/complaints', buildFormData(report), {
            headers: { 'Content-Type': 'multipart/form-data' }
          });
          // eslint-disable-next-line no-await-in-loop
          await removeQueuedReport(report.id);
        } catch {
          // Still offline or server error — stop and retry on the next trigger.
          break;
        }
      }
    } finally {
      setSyncing(false);
      refresh();
    }
  }, [syncing, refresh]);

  useEffect(() => {
    refresh();
    const onOnline = () => syncNow();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [refresh, syncNow]);

  return { pending, syncing, syncNow, refreshPending: refresh };
};
