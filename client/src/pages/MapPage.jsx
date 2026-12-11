import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../utils/api';
import MapView from '../components/MapView';
import { useAuth } from '../context/AuthContext';

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'All Categories' },
  { value: 'pothole', label: 'Pothole' },
  { value: 'garbage', label: 'Garbage' },
  { value: 'water_leak', label: 'Water Leak' },
  { value: 'streetlight', label: 'Streetlight' },
  { value: 'drainage', label: 'Drainage' },
  { value: 'other', label: 'Other' }
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_review', label: 'In Review' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' }
];

const Legend = ({ color, label }) => (
  <span className="inline-flex items-center gap-1.5 px-2 py-1 bg-white rounded border border-slate-200 text-xs text-slate-600">
    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
    {label}
  </span>
);

const MapPage = () => {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState([]);
  const [filters, setFilters] = useState({ category: 'all', status: 'all' });
  const [loading, setLoading] = useState(true);
  const [center, setCenter] = useState([28.6139, 77.209]);
  const [showHotspots, setShowHotspots] = useState(false);
  const [hotspots, setHotspots] = useState([]);

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setCenter([pos.coords.latitude, pos.coords.longitude]),
        () => {}
      );
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const params = { limit: 500 };
        if (filters.category !== 'all') params.category = filters.category;
        if (filters.status !== 'all') params.status = filters.status;
        const { data } = await api.get('/complaints', { params });
        if (!cancelled) setComplaints(data.complaints || []);
      } catch {
        if (!cancelled) setComplaints([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [filters]);

  // Load hotspot clusters lazily the first time they're toggled on.
  useEffect(() => {
    if (!showHotspots || hotspots.length) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/analytics/hotspots');
        if (!cancelled) setHotspots(data.features || []);
      } catch {
        if (!cancelled) setHotspots([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showHotspots, hotspots.length]);

  const reportHref = user ? '/report' : '/register';
  const filtered = filters.category !== 'all' || filters.status !== 'all';

  return (
    <section className="flex-1 bg-surface py-10">
      <div className="max-w-[1200px] mx-auto px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold tracking-wide uppercase text-saffron-text">Live map</p>
            <h1 className="mt-1 font-display font-bold text-teal-dark text-3xl sm:text-4xl">
              Issues happening near you
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Legend color="#ef4444" label="Pending" />
            <Legend color="#3b82f6" label="In Review" />
            <Legend color="#f59e0b" label="In Progress" />
            <Legend color="#15803D" label="Resolved" />
          </div>
        </div>

        {/* Filter bar */}
        <div className="mt-6 bg-white border border-slate-200 rounded-t-[14px] px-4 py-3 flex flex-wrap items-center gap-3">
          <select
            value={filters.category}
            onChange={(e) => setFilters({ ...filters, category: e.target.value })}
            className="min-h-[44px] px-3 border border-slate-300 rounded-md text-sm bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
            aria-label="Filter by category"
          >
            {CATEGORY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <select
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            className="min-h-[44px] px-3 border border-slate-300 rounded-md text-sm bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
            aria-label="Filter by status"
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <span className="text-sm text-slate-500">
            {loading ? 'Loading…' : `${complaints.length} issue${complaints.length === 1 ? '' : 's'}`}
          </span>
          <label className="flex items-center gap-1.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={showHotspots}
              onChange={(e) => setShowHotspots(e.target.checked)}
            />
            Hotspots
          </label>
          {filtered && (
            <button
              onClick={() => setFilters({ category: 'all', status: 'all' })}
              className="ml-auto text-xs text-teal hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>

        {/* Map */}
        <div
          className="relative border-x border-b border-slate-200 rounded-b-[14px] overflow-hidden"
          style={{ height: 560 }}
        >
          <MapView
            complaints={complaints}
            hotspots={showHotspots ? hotspots : []}
            center={center}
            zoom={13}
            height="100%"
          />
          <Link
            to={reportHref}
            className="absolute bottom-5 right-5 z-[500] inline-flex items-center gap-2 bg-saffron text-teal-dark px-5 py-3 rounded-full shadow-xl hover:bg-saffron/90 font-semibold"
          >
            <span className="text-xl leading-none">+</span>
            Report an issue
          </Link>

          {complaints.length === 0 && !loading && (
            <div className="absolute inset-0 z-[400] flex items-center justify-center pointer-events-none">
              <div className="bg-white/95 rounded-xl shadow-lg px-6 py-4 border border-slate-200 text-center max-w-sm">
                <p className="text-slate-700 font-medium">No issues match your filters</p>
                <p className="text-sm text-slate-500 mt-1">
                  Be the first to report — your community will thank you.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default MapPage;
