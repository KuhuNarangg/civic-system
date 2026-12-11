import { useEffect, useState } from 'react';
import api from '../utils/api';

// Phase 3: per-department SLA compliance + average resolution time.
const DepartmentPerformance = () => {
  const [rows, setRows] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/analytics/departments');
        if (!cancelled) setRows(data.departments || []);
      } catch {
        if (!cancelled) setRows([]);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loaded && rows.length === 0) return null;

  return (
    <div className="mb-6">
      <h2 className="text-lg font-bold text-gray-900 mb-4">Department performance</h2>
      <div className="overflow-x-auto border border-gray-200 rounded-lg">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className="px-4 py-2">Department</th>
              <th className="px-4 py-2">Total</th>
              <th className="px-4 py-2">Resolved</th>
              <th className="px-4 py-2">SLA breaches</th>
              <th className="px-4 py-2">SLA compliance</th>
              <th className="px-4 py-2">Avg resolution</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code} className="border-t border-gray-100">
                <td className="px-4 py-2 font-medium text-gray-800">{r.department}</td>
                <td className="px-4 py-2">{r.total}</td>
                <td className="px-4 py-2">{r.resolved}</td>
                <td className="px-4 py-2">{r.breached}</td>
                <td className="px-4 py-2">
                  <span
                    className={
                      r.slaCompliance >= 80
                        ? 'text-green-700'
                        : r.slaCompliance >= 50
                          ? 'text-amber-700'
                          : 'text-red-700'
                    }
                  >
                    {r.slaCompliance}%
                  </span>
                </td>
                <td className="px-4 py-2">{r.avgResolutionDays} d</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DepartmentPerformance;
