import { useEffect, useState } from 'react';
import api from '../utils/api';

const TABS = [
  { id: 'users', label: 'Users & Roles' },
  { id: 'departments', label: 'Departments' },
  { id: 'wards', label: 'Wards' }
];

const CATEGORIES = ['pothole', 'garbage', 'water_leak', 'streetlight', 'other'];
const ROLES = ['citizen', 'officer', 'dept_head', 'admin'];

const AdminConfig = () => {
  const [tab, setTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [wards, setWards] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const loadAll = async () => {
    try {
      const [u, d, w] = await Promise.all([
        api.get('/admin/users'),
        api.get('/admin/departments'),
        api.get('/admin/wards')
      ]);
      setUsers(u.data.users || []);
      setDepartments(d.data.departments || []);
      setWards(w.data.wards || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load configuration');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const flash = (m) => {
    setMsg(m);
    setTimeout(() => setMsg(''), 2500);
  };

  const updateRole = async (id, role, department) => {
    setError('');
    try {
      await api.patch(`/admin/users/${id}/role`, {
        role,
        department: department || null
      });
      flash('Role updated');
      loadAll();
    } catch (err) {
      setError(err.response?.data?.error || 'Role update failed');
    }
  };

  const createDepartment = async (form) => {
    setError('');
    try {
      await api.post('/admin/departments', form);
      flash('Department created');
      loadAll();
    } catch (err) {
      setError(err.response?.data?.error || 'Create failed');
    }
  };

  const createWard = async (form) => {
    setError('');
    try {
      await api.post('/admin/wards', form);
      flash('Ward created');
      loadAll();
    } catch (err) {
      setError(err.response?.data?.error || 'Create failed (check the boundary GeoJSON)');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-slate-900">Configuration</h1>
      <p className="text-sm text-slate-500">Manage staff roles, departments and wards.</p>

      <div className="flex gap-2 mt-5 border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm font-medium -mb-px border-b-2 ${
              tab === t.id
                ? 'border-teal-600 text-teal-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mt-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded text-sm">{error}</div>
      )}
      {msg && (
        <div className="mt-4 p-3 bg-green-50 border border-green-200 text-green-700 rounded text-sm">{msg}</div>
      )}

      {tab === 'users' && (
        <UsersTab users={users} departments={departments} onUpdate={updateRole} />
      )}
      {tab === 'departments' && (
        <DepartmentsTab departments={departments} onCreate={createDepartment} />
      )}
      {tab === 'wards' && <WardsTab wards={wards} onCreate={createWard} />}
    </div>
  );
};

const UsersTab = ({ users, departments, onUpdate }) => (
  <div className="mt-5 overflow-x-auto">
    <table className="w-full text-sm">
      <thead className="text-left text-slate-500 border-b border-slate-200">
        <tr>
          <th className="py-2 pr-4">Name</th>
          <th className="py-2 pr-4">Email</th>
          <th className="py-2 pr-4">Role</th>
          <th className="py-2 pr-4">Department</th>
        </tr>
      </thead>
      <tbody>
        {users.map((u) => (
          <UserRow key={u._id} user={u} departments={departments} onUpdate={onUpdate} />
        ))}
      </tbody>
    </table>
  </div>
);

const UserRow = ({ user, departments, onUpdate }) => {
  const [role, setRole] = useState(user.role);
  const [dept, setDept] = useState(user.department?._id || user.department || '');
  const needsDept = role === 'officer' || role === 'dept_head';
  return (
    <tr className="border-b border-slate-100">
      <td className="py-2 pr-4 font-medium text-slate-800">{user.name}</td>
      <td className="py-2 pr-4 text-slate-500">{user.email}</td>
      <td className="py-2 pr-4">
        <select value={role} onChange={(e) => setRole(e.target.value)} className="border border-slate-300 rounded px-2 py-1">
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </td>
      <td className="py-2 pr-4 flex items-center gap-2">
        <select
          value={dept}
          disabled={!needsDept}
          onChange={(e) => setDept(e.target.value)}
          className="border border-slate-300 rounded px-2 py-1 disabled:bg-slate-50"
        >
          <option value="">—</option>
          {departments.map((d) => (
            <option key={d._id} value={d._id}>
              {d.name}
            </option>
          ))}
        </select>
        <button
          onClick={() => onUpdate(user._id, role, needsDept ? dept : null)}
          className="px-3 py-1 text-xs rounded bg-teal-600 text-white hover:bg-teal-700"
        >
          Save
        </button>
      </td>
    </tr>
  );
};

const DepartmentsTab = ({ departments, onCreate }) => {
  const [form, setForm] = useState({ name: '', code: '', categories: [] });
  const toggleCat = (cat) =>
    setForm((f) => ({
      ...f,
      categories: f.categories.includes(cat)
        ? f.categories.filter((c) => c !== cat)
        : [...f.categories, cat]
    }));

  return (
    <div className="mt-5 grid md:grid-cols-2 gap-6">
      <div>
        <h2 className="font-semibold text-slate-800 mb-2">Existing</h2>
        <ul className="space-y-1 text-sm">
          {departments.map((d) => (
            <li key={d._id} className="border border-slate-200 rounded px-3 py-2">
              <span className="font-medium">{d.name}</span>{' '}
              <span className="text-slate-400">({d.code})</span>
              <span className="text-slate-500"> — {d.categories.join(', ')}</span>
            </li>
          ))}
        </ul>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onCreate(form);
          setForm({ name: '', code: '', categories: [] });
        }}
        className="space-y-3"
      >
        <h2 className="font-semibold text-slate-800">New department</h2>
        <input
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="Name"
          className="w-full border border-slate-300 rounded px-3 py-2 text-sm"
        />
        <input
          required
          value={form.code}
          onChange={(e) => setForm({ ...form, code: e.target.value })}
          placeholder="Code (e.g. ROADS)"
          className="w-full border border-slate-300 rounded px-3 py-2 text-sm"
        />
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <label key={c} className="flex items-center gap-1 text-xs">
              <input type="checkbox" checked={form.categories.includes(c)} onChange={() => toggleCat(c)} />
              {c}
            </label>
          ))}
        </div>
        <button className="px-4 py-2 text-sm rounded bg-teal-600 text-white hover:bg-teal-700">
          Create
        </button>
      </form>
    </div>
  );
};

const WardsTab = ({ wards, onCreate }) => {
  const [form, setForm] = useState({ name: '', code: '', city: '', boundary: '' });

  const submit = (e) => {
    e.preventDefault();
    let boundary;
    try {
      boundary = JSON.parse(form.boundary);
    } catch {
      return onCreate({ ...form, boundary: null }); // triggers server validation error
    }
    onCreate({ name: form.name, code: form.code, city: form.city, boundary });
    setForm({ name: '', code: '', city: '', boundary: '' });
  };

  return (
    <div className="mt-5 grid md:grid-cols-2 gap-6">
      <div>
        <h2 className="font-semibold text-slate-800 mb-2">Existing</h2>
        <ul className="space-y-1 text-sm">
          {wards.map((w) => (
            <li key={w._id} className="border border-slate-200 rounded px-3 py-2">
              <span className="font-medium">{w.name}</span>{' '}
              <span className="text-slate-400">({w.code})</span>
              <span className="text-slate-500"> — {w.city}</span>
            </li>
          ))}
        </ul>
      </div>
      <form onSubmit={submit} className="space-y-3">
        <h2 className="font-semibold text-slate-800">New ward</h2>
        <input
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="Name"
          className="w-full border border-slate-300 rounded px-3 py-2 text-sm"
        />
        <input
          required
          value={form.code}
          onChange={(e) => setForm({ ...form, code: e.target.value })}
          placeholder="Code (e.g. WARD-A)"
          className="w-full border border-slate-300 rounded px-3 py-2 text-sm"
        />
        <input
          required
          value={form.city}
          onChange={(e) => setForm({ ...form, city: e.target.value })}
          placeholder="City"
          className="w-full border border-slate-300 rounded px-3 py-2 text-sm"
        />
        <textarea
          required
          rows={4}
          value={form.boundary}
          onChange={(e) => setForm({ ...form, boundary: e.target.value })}
          placeholder='Boundary GeoJSON, e.g. {"type":"Polygon","coordinates":[[[77.57,12.95],[77.61,12.95],[77.61,12.99],[77.57,12.99],[77.57,12.95]]]}'
          className="w-full border border-slate-300 rounded px-3 py-2 text-xs font-mono"
        />
        <button className="px-4 py-2 text-sm rounded bg-teal-600 text-white hover:bg-teal-700">
          Create
        </button>
      </form>
    </div>
  );
};

export default AdminConfig;
