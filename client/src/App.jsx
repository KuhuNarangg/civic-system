import { Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Landing from './pages/Landing';
import MapPage from './pages/MapPage';
import ReportForm from './pages/ReportForm';
import ComplaintDetail from './pages/ComplaintDetail';
import MyComplaints from './pages/MyComplaints';
import AdminDashboard from './pages/AdminDashboard';
import AdminConfig from './pages/AdminConfig';
import OfficerDashboard from './pages/OfficerDashboard';
import PublicDashboard from './pages/PublicDashboard';
import Login from './pages/Login';
import Register from './pages/Register';
import PrivateRoute from './components/PrivateRoute';
import OfflineBanner from './components/OfflineBanner';

// Wraps inner-app pages with the semantic <main>. The landing page ("/")
// provides its own <main id="main">, so it is rendered without this wrapper.
const AppPage = ({ children }) => (
  <main id="main" className="flex-1 flex flex-col">
    {children}
  </main>
);

const App = () => {
  const { pathname } = useLocation();
  const isLanding = pathname === '/';

  return (
    <div className="min-h-screen flex flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-[2000] focus:top-2 focus:left-2 focus:bg-white focus:text-slate-900 focus:px-4 focus:py-2 focus:rounded focus:shadow-lg"
      >
        Skip to content
      </a>
      {!isLanding && <Navbar />}
      <OfflineBanner />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/map" element={<AppPage><MapPage /></AppPage>} />
        <Route path="/dashboard" element={<AppPage><PublicDashboard /></AppPage>} />
        <Route path="/login" element={<AppPage><Login /></AppPage>} />
        <Route path="/register" element={<AppPage><Register /></AppPage>} />
        <Route path="/complaint/:id" element={<AppPage><ComplaintDetail /></AppPage>} />
        {/* Alias so the landing "Track status" form (/complaints/:id) resolves */}
        <Route path="/complaints/:id" element={<AppPage><ComplaintDetail /></AppPage>} />
        <Route
          path="/report"
          element={
            <AppPage>
              <PrivateRoute>
                <ReportForm />
              </PrivateRoute>
            </AppPage>
          }
        />
        <Route
          path="/my-complaints"
          element={
            <AppPage>
              <PrivateRoute>
                <MyComplaints />
              </PrivateRoute>
            </AppPage>
          }
        />
        <Route
          path="/officer"
          element={
            <AppPage>
              <PrivateRoute roles={['officer', 'dept_head', 'admin']}>
                <OfficerDashboard />
              </PrivateRoute>
            </AppPage>
          }
        />
        <Route
          path="/admin"
          element={
            <AppPage>
              <PrivateRoute adminOnly>
                <AdminDashboard />
              </PrivateRoute>
            </AppPage>
          }
        />
        <Route
          path="/admin/config"
          element={
            <AppPage>
              <PrivateRoute adminOnly>
                <AdminConfig />
              </PrivateRoute>
            </AppPage>
          }
        />
        <Route
          path="*"
          element={
            <AppPage>
              <div className="flex flex-col items-center justify-center py-20">
                <h1 className="text-4xl font-bold text-slate-900">404</h1>
                <p className="text-slate-600">Page not found</p>
              </div>
            </AppPage>
          }
        />
      </Routes>
    </div>
  );
};

export default App;
