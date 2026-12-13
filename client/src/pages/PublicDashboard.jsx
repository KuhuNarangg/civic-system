import { useEffect, useState } from 'react';
import api from '../utils/api';
import AdminCharts from '../components/AdminCharts';

const CATEGORY_LABEL = {
  pothole: 'Potholes',
  garbage: 'Garbage',
  water_leak: 'Water Leaks',
  streetlight: 'Streetlights',
  other: 'Other'
};

const Stat = ({ label, value }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-5">
    <p className="text-sm text-slate-500">{label}</p>
    <p className="text-3xl font-bold text-slate-900 mt-1">{value}</p>
  </div>
);

const PublicDashboard = () => {
  const [summary, setSummary] = useState(null);
  const [board, setBoard] = useState([]);
  const [hotspots, setHotspots] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [s, l, h] = await Promise.all([
          api.get('/analytics/public'),
          api.get('/analytics/leaderboard'),
          api.get('/analytics/hotspots')
        ]);
        if (cancelled) return;
        setSummary(s.data);
        setBoard(l.data.leaderboard || []);
        setHotspots((h.data.features || []).length);
      } catch {
        /* public page — fail quietly */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-bold text-slate-900">Transparency dashboard</h1>
      <p className="text-slate-500 mt-1">A public view of civic issues and how quickly they get resolved.</p>

      {summary && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6">
            <Stat label="Total reports" value={summary.total} />
            <Stat label="Resolved" value={summary.resolved} />
            <Stat label="Resolution rate" value={`${summary.resolutionRate}%`} />
            <Stat label="Active hotspots" value={hotspots} />
          </div>

          <div className="mt-8">
            <h2 className="text-lg font-bold text-slate-900 mb-4">Reports by category</h2>
            <AdminCharts byCategory={summary.byCategory} perDay={[]} />
          </div>
        </>
      )}

      <div className="mt-10">
        <h2 className="text-lg font-bold text-slate-900 mb-4">🏅 Top contributors</h2>
        {board.length === 0 ? (
          <p className="text-slate-500 text-sm">No contributors yet.</p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr>
                  <th className="px-4 py-2">#</th>
                  <th className="px-4 py-2">Citizen</th>
                  <th className="px-4 py-2">Reports</th>
                  <th className="px-4 py-2">Resolved</th>
                  <th className="px-4 py-2">Points</th>
                </tr>
              </thead>
              <tbody>
                {board.map((row, i) => (
                  <tr key={`${row.name}-${i}`} className="border-t border-slate-100">
                    <td className="px-4 py-2 text-slate-500">{i + 1}</td>
                    <td className="px-4 py-2 font-medium text-slate-800">{row.name}</td>
                    <td className="px-4 py-2">{row.total}</td>
                    <td className="px-4 py-2">{row.resolved}</td>
                    <td className="px-4 py-2 font-semibold text-teal-700">{row.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="sr-only">Category key: {Object.values(CATEGORY_LABEL).join(', ')}</p>
    </div>
  );
};

export default PublicDashboard;
