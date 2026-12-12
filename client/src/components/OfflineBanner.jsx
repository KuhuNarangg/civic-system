import { useOfflineSync } from '../hooks/useOfflineSync';

// App-wide banner: shows pending offline reports and replays them when online.
// Mounting the hook here keeps the 'online' replay listener active everywhere.
const OfflineBanner = () => {
  const { pending, syncing, syncNow } = useOfflineSync();
  if (!pending) return null;
  return (
    <div role="status" className="bg-amber-100 text-amber-900 text-sm px-4 py-2 text-center">
      {pending} report{pending > 1 ? 's' : ''} waiting to sync
      {syncing ? (
        <span className="ml-1">(syncing…)</span>
      ) : (
        <button onClick={syncNow} className="underline ml-2 font-medium">
          Retry now
        </button>
      )}
    </div>
  );
};

export default OfflineBanner;
