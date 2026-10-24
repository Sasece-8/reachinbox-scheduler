import { Navigate, Route, Routes } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { ComposePage } from '../pages/ComposePage';
import { EmailsPage } from '../pages/EmailsPage';
import { LoginPage } from '../pages/LoginPage';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<DashboardLayout />}>
          <Route index element={<Navigate to="scheduled" replace />} />
          {/* key resets the page number and search when switching tabs */}
          <Route path="scheduled" element={<EmailsPage key="scheduled" kind="scheduled" />} />
          <Route path="sent" element={<EmailsPage key="sent" kind="sent" />} />
        </Route>
        <Route path="/compose" element={<ComposePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}