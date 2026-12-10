import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../utils/api';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'in_review', label: 'In Review' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'reopened', label: 'Reopened' },
  { value: 'escalated', label: 'Escalated' },
  { value: 'pending_verification', label: 'Awaiting Verification' },
  { value: 'resolved', label: 'Resolved' }
];

const formatDeadline = (c) => {
  if (!c.deadlineAt) return '—';
  const diff = new Date(c.deadlineAt) - Date.now();
  const hours = Math.round(diff / 3_600_000);
  if (diff < 0) return `Overdue by ${Math.abs(hours)}h`;
  if (hours < 48) return `Due in ${hours}h`;
  return `Due in ${Math.round(hours / 24)}d`;
};

const OfficerDashboard = () => {
  const { user } = useAuth();
  const isDeptHead = user && (user.role === 'dept_head' || user.role === 'admin');

  const [stats, setStats] = useState(null);
  const [complaints, setComplaints] = useState([]);
  const [filters, setFilters] = useState({ status: 'all', overdue: false });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [notes, setNotes] = useState({});
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: 50 };
      if (filters.status !== 'all') params.status = filters.status;
      if (filters.overdue) params.overdue = 'true';
      const [queueRes, statsRes] = await Promise.all([
        api.get('/officer/queue', { params }),
        api.get('/officer/stats')
      ]);
      setComplaints(queueRes.data.complaints || []);
      setStats(statsRes.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load queue');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const changeStatus = async (id, status) => {
    setBusyId(id);
    setError('');
    try {
      await api.patch(`/officer/complaints/${id}/status`, { status, note: notes[id] || '' });
      await load();
    } catch (err) {
      setError(err.response?.data?.error || 'Update failed');
    } finally {
      setBusyId(null);
    }
  };

  const uploadProof = async (id, file) => {
    if (!file) return;
    setBusyId(id);
    setError('');
    try {
      const form = new FormData();
      form.append('image', file);
      await api.post(`/officer/complaints/${id}/proof`, form, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      await load();
    } catch (err) {
      setError(err.response?.data?.error || 'Proof upload failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Work Queue</h1>
          <p className="text-sm text-slate-500">
            {isDeptHead ? 'Department-wide complaints' : 'Complaints assigned to you'}
          </p>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
          <StatCard label="Open" value={stats.open} />
          <StatCard label="Overdue" value={stats.overdue} highlight={stats.overdue > 0} />
          <StatCard label="Escalated" value={stats.escalated} />
          <StatCard label="Resolved" value={stats.resolved} />
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mt-6">
        <select
          value={filters.status}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
          className="px-3 py-1.5 border border-slate-300 rounded-md text-sm bg-white"
        >
          {STATUS_FILTERS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={filters.overdue}
            onChange={(e) => setFilters((f) => ({ ...f, overdue: e.target.checked }))}
          />
          Overdue only
        </label>
      </div>

      {error && (
        <div className="mt-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded text-sm">{error}</div>
      )}

      {/* Queue */}
      <div className="mt-4 space-y-3">
        {loading && <p className="text-slate-500 text-sm">Loading…</p>}
        {!loading && complaints.length === 0 && (
          <p className="text-slate-500 text-sm">Nothing in your queue right now.</p>
        )}
        {complaints.map((c) => (
          <div
            key={c._id}
            className={`border rounded-lg p-4 bg-white ${
              c.overdue ? 'border-red-300 ring-1 ring-red-200' : 'border-slate-200'
            }`}
          >
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <StatusBadge status={c.status} />
                  <span className="text-xs text-slate-500">
                    #{String(c._id).slice(-6).toUpperCase()}
                  </span>
                  {c.overdue && (
                    <span className="text-xs font-semibold text-red-600">● {formatDeadline(c)}</span>
                  )}
                  {!c.overdue && (
                    <span className="text-xs text-slate-500">{formatDeadline(c)}</span>
                  )}
                </div>
                <Link to={`/complaint/${c._id}`} className="font-semibold text-slate-900 hover:underline">
                  {c.title}
                </Link>
                <p className="text-xs text-slate-500 mt-0.5">
                  {c.ward?.name || 'Unassigned ward'} · {c.department?.name || 'No department'}
                  {c.assignedTo ? ` · ${c.assignedTo.name}` : ''}
                </p>
              </div>
              <div className="text-right text-xs text-slate-500">
                Severity {c.severity}/5
              </div>
            </div>

            {/* Actions */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {['in_review', 'reopened', 'escalated'].includes(c.status) && (
                <button
                  disabled={busyId === c._id}
                  onClick={() => changeStatus(c._id, 'in_progress')}
                  className="px-3 py-1.5 text-sm rounded-md bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  Start work
                </button>
              )}
              {c.status === 'in_progress' && (
                <label className="px-3 py-1.5 text-sm rounded-md bg-purple-600 text-white hover:bg-purple-700 cursor-pointer disabled:opacity-50">
                  {busyId === c._id ? 'Uploading…' : 'Upload proof → request verification'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={busyId === c._id}
                    onChange={(e) => uploadProof(c._id, e.target.files?.[0])}
                  />
                </label>
              )}
              {isDeptHead && ['in_review', 'in_progress'].includes(c.status) && (
                <button
                  disabled={busyId === c._id}
                  onClick={() => changeStatus(c._id, 'rejected')}
                  className="px-3 py-1.5 text-sm rounded-md border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-50"
                  title="A note is required to reject"
                >
                  Reject
                </button>
              )}
              {['in_review', 'in_progress'].includes(c.status) && (
                <input
                  type="text"
                  value={notes[c._id] || ''}
                  onChange={(e) => setNotes((n) => ({ ...n, [c._id]: e.target.value }))}
                  placeholder="Add a note (required to reject)"
                  className="flex-1 min-w-[180px] px-2 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const StatCard = ({ label, value, highlight }) => (
  <div
    className={`rounded-lg border p-4 ${
      highlight ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white'
    }`}
  >
    <p className="text-xs text-slate-500">{label}</p>
    <p className="text-2xl font-bold text-slate-900">{value ?? '—'}</p>
  </div>
);

export default OfficerDashboard;
