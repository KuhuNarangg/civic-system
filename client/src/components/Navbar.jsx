import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Logo, Wordmark } from './landing/icons';

// Shared top nav for the inner app pages (the public landing uses its own Header).
const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user && user.role === 'admin';
  const isStaff = user && (user.role === 'officer' || user.role === 'dept_head');

  const linkClass = ({ isActive }) =>
    `px-3 py-2 rounded-md text-sm font-medium transition ${
      isActive ? 'bg-teal text-white' : 'text-slate-700 hover:bg-teal-tint'
    }`;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <nav className="bg-white border-b border-slate-200 sticky top-0 z-[1000]">
      <div className="max-w-[1200px] mx-auto px-6">
        <div className="flex justify-between h-16 items-center">
          <Link to="/" className="flex items-center gap-2.5">
            <Logo className="w-9 h-9" />
            <Wordmark className="text-lg" />
            {isAdmin && (
              <span className="hidden sm:inline ml-1 px-2 py-0.5 text-xs font-semibold bg-saffron-soft text-saffron-text rounded-full">
                ADMIN
              </span>
            )}
          </Link>

          <div className="hidden md:flex items-center gap-2">
            <NavLink to="/map" className={linkClass}>
              Live map
            </NavLink>
            {user && !isAdmin && (
              <>
                <NavLink to="/report" className={linkClass}>
                  Report Issue
                </NavLink>
                <NavLink to="/my-complaints" className={linkClass}>
                  My Reports
                </NavLink>
              </>
            )}
            {!user && (
              <NavLink to="/report" className={linkClass}>
                Report Issue
              </NavLink>
            )}
            {isStaff && (
              <NavLink to="/officer" className={linkClass}>
                Work Queue
              </NavLink>
            )}
            {isAdmin && (
              <>
                <NavLink to="/officer" className={linkClass}>
                  Work Queue
                </NavLink>
                <NavLink to="/admin" className={linkClass}>
                  Admin Dashboard
                </NavLink>
                <NavLink to="/admin/config" className={linkClass}>
                  Config
                </NavLink>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <span className="hidden sm:inline text-sm text-slate-600">Hi, {user.name}</span>
                <button
                  onClick={handleLogout}
                  className="px-3 py-1.5 text-sm border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="px-3 py-1.5 text-sm text-slate-700 hover:bg-teal-tint rounded-md">
                  Login
                </Link>
                <Link to="/register" className="px-3 py-1.5 text-sm bg-teal text-white rounded-md hover:bg-teal-dark">
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Mobile nav */}
        <div className="md:hidden flex items-center gap-1 pb-2 overflow-x-auto">
          <NavLink to="/map" className={linkClass}>
            Map
          </NavLink>
          {user && !isAdmin && (
            <>
              <NavLink to="/report" className={linkClass}>
                Report
              </NavLink>
              <NavLink to="/my-complaints" className={linkClass}>
                My Reports
              </NavLink>
            </>
          )}
          {!user && (
            <NavLink to="/report" className={linkClass}>
              Report
            </NavLink>
          )}
          {isStaff && (
            <NavLink to="/officer" className={linkClass}>
              Queue
            </NavLink>
          )}
          {isAdmin && (
            <>
              <NavLink to="/officer" className={linkClass}>
                Queue
              </NavLink>
              <NavLink to="/admin" className={linkClass}>
                Admin
              </NavLink>
              <NavLink to="/admin/config" className={linkClass}>
                Config
              </NavLink>
            </>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
