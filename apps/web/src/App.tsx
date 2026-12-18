import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

import { fetchCurrentEmployee } from './api/auth';
import { PermissionRoute, ProtectedRoute, VisitorCountsRoute } from './components/ProtectedRoute';
import { ConfirmHost } from './components/ConfirmHost';
import { RecordInfoHost } from './components/RecordInfo';
import { useSessionWatchdog } from './lib/session-watchdog';
import { EmployeeFormPage } from './pages/EmployeeFormPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { ItemDetailPage } from './pages/ItemDetailPage';
import { ItemsPage } from './pages/ItemsPage';
import { KpiPlanFormPage } from './pages/KpiPlanFormPage';
import { KpiPlansPage } from './pages/KpiPlansPage';
import { KpiTemplateFormPage } from './pages/KpiTemplateFormPage';
import { KpiTemplatesPage } from './pages/KpiTemplatesPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { LoginPage } from './pages/LoginPage';
import { MyKpiPage } from './pages/MyKpiPage';
import { SocialAccountFormPage } from './pages/SocialAccountFormPage';
import { SocialAccountsPage } from './pages/SocialAccountsPage';
import { SettingsPage } from './pages/SettingsPage';
import { StoreDashboardPage } from './pages/StoreDashboardPage';
import { VisitorCountsPage } from './pages/VisitorCountsPage';
import { useAuthStore } from './store/auth-store';
import { useTableColumnsStore } from './store/table-columns-store';

function SessionBootstrap() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const employee = useAuthStore((state) => state.employee);
  const setEmployee = useAuthStore((state) => state.setEmployee);
  const clearSession = useAuthStore((state) => state.clearSession);

  useSessionWatchdog();

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: fetchCurrentEmployee,
    enabled: isAuthenticated && !employee,
    retry: false,
  });

  useEffect(() => {
    if (meQuery.data) {
      setEmployee(meQuery.data, meQuery.data.permissions);
      useTableColumnsStore.getState().applySaved(meQuery.data.tableColumns);
    }
  }, [meQuery.data, setEmployee]);

  useEffect(() => {
    if (meQuery.isError) {
      // The stored tokens no longer buy access, so treat it as an ended session.
      clearSession('expired');
    }
  }, [meQuery.isError, clearSession]);

  return null;
}

export function App() {
  return (
    <>
      <SessionBootstrap />
      <RecordInfoHost />
      <ConfirmHost />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/employees"
          element={
            <PermissionRoute module="employees" action="read">
              <EmployeesPage />
            </PermissionRoute>
          }
        />
        <Route
          path="/employees/new"
          element={
            <PermissionRoute module="employees" action="create">
              <EmployeeFormPage mode="create" />
            </PermissionRoute>
          }
        />
        <Route
          path="/employees/:id"
          element={
            <PermissionRoute module="employees" action="read">
              <EmployeeFormPage mode="edit" />
            </PermissionRoute>
          }
        />
        <Route
          path="/kpi-templates"
          element={
            <PermissionRoute module="kpi" action="read">
              <KpiTemplatesPage />
            </PermissionRoute>
          }
        />
        <Route
          path="/kpi-templates/new"
          element={
            <PermissionRoute module="kpi" action="create">
              <KpiTemplateFormPage mode="create" />
            </PermissionRoute>
          }
        />
        <Route
          path="/kpi-templates/:id"
          element={
            <PermissionRoute module="kpi" action="read">
              <KpiTemplateFormPage mode="edit" />
            </PermissionRoute>
          }
        />
        <Route
          path="/items"
          element={
            <ProtectedRoute>
              <ItemsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/items/:itemRef"
          element={
            <ProtectedRoute>
              <ItemDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/social-accounts"
          element={
            <ProtectedRoute>
              <SocialAccountsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/social-accounts/new"
          element={
            <PermissionRoute module="social_accounts" action="create">
              <SocialAccountFormPage mode="create" />
            </PermissionRoute>
          }
        />
        <Route
          path="/social-accounts/:id"
          element={
            <ProtectedRoute>
              <SocialAccountFormPage mode="edit" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
        <Route path="/sessions" element={<Navigate to="/settings?tab=sessions" replace />} />
        <Route
          path="/leaderboard"
          element={
            <ProtectedRoute>
              <LeaderboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/my-kpi"
          element={
            <ProtectedRoute>
              <MyKpiPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/store-dashboard"
          element={
            <PermissionRoute module="store_dashboard" action="read">
              <StoreDashboardPage />
            </PermissionRoute>
          }
        />
        <Route
          path="/kpi-plans"
          element={
            <PermissionRoute module="kpi" action="read">
              <KpiPlansPage />
            </PermissionRoute>
          }
        />
        <Route
          path="/kpi-plans/:id"
          element={
            <PermissionRoute module="kpi" action="read">
              <KpiPlanFormPage />
            </PermissionRoute>
          }
        />
        <Route
          path="/visitor-counts"
          element={
            <VisitorCountsRoute>
              <VisitorCountsPage />
            </VisitorCountsRoute>
          }
        />
        <Route path="*" element={<Navigate to="/leaderboard" replace />} />
      </Routes>
    </>
  );
}
