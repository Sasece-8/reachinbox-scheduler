import { Navigate, Outlet } from 'react-router-dom';
import { ErrorState } from '../../components/ui/ErrorState';
import { FullPageSpinner } from '../../components/ui/FullPageSpinner';
import { useAuth } from './authContext';

export function ProtectedRoute() {
  const { user, isLoading, isError, retry } = useAuth();

  if (isLoading) return <FullPageSpinner />;
  if (isError) return <ErrorState message="Could not reach the server." onRetry={retry} />;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}