import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// `adminOnly` (legacy) restricts to the admin role. `roles` (new) restricts to
// any of the listed roles, e.g. roles={['officer','dept_head','admin']}.
const PrivateRoute = ({ children, adminOnly = false, roles = null }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (adminOnly && user.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
};

export default PrivateRoute;
