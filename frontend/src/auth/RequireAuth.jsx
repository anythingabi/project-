import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider.jsx';
import { FullLoader } from '../components/ui.jsx';

export function RequireAuth({ children }) {
  const { session, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullLoader label="Checking your session…" />;
  if (!session) return <Navigate to="/signin" replace state={{ from: location.pathname }} />;
  return children;
}

export function RequireAdmin({ children }) {
  const { session, loading, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) return <FullLoader label="Checking your session…" />;
  if (!session) return <Navigate to="/signin" replace state={{ from: location.pathname }} />;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  return children;
}
