import React, { useEffect } from 'react';
import { hasAnyAdminAccess, hasPermission } from './lib/access';
import { AuthProvider, useAuth } from './lib/auth';
import { RealtimeProvider } from './lib/realtime';
import { RouterProvider, useRouter } from './lib/router';
import type { PermissionKey } from './lib/types';
import { ToastProvider } from './components/shared/Bits';

import PublicSite from './pages/PublicSite';
import ApplyPage from './pages/ApplyPage';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from './pages/AuthPages';
import PortalChooser from './pages/PortalChooser';
import AdminLayout from './pages/admin/AdminLayout';
import AdminDashboard from './pages/admin/AdminDashboard';
import { AdminApplicationDetail, AdminApplicationsList } from './pages/admin/AdminApplications';
import { AdminStudentFile, AdminStudentsPage } from './pages/admin/AdminStudents';
import {
  AdminAttendanceHistoryPage,
  AdminAttendancePage,
  AdminNoticesPage,
  AdminPaymentsPage,
  AdminPlansPage,
} from './pages/admin/AdminOperations';
import {
  AdminAuditPage,
  AdminExportPage,
  AdminReportsPage,
  AdminSettingsPage,
  AdminStaffPage,
  AdminUsersPage,
} from './pages/admin/AdminGovernance';
import { AdminEmailsPage } from './pages/admin/AdminEmailsPage';
import StudentPortal from './pages/student/StudentPortal';

function RequireSignedIn({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { navigate } = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      navigate('/login', { replace: true });
    }
  }, [loading, user, navigate]);

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-cream flex items-center justify-center text-sm text-muted-foreground">
        Loading workspace...
      </div>
    );
  }
  return <>{children}</>;
}

function RequireAdminRoute({
  permission,
  children,
}: {
  permission?: PermissionKey;
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const { navigate } = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate('/login', { replace: true });
    } else if (!hasAnyAdminAccess(user)) {
      navigate('/student', { replace: true });
    } else if (permission && !hasPermission(user, permission)) {
      navigate('/admin', { replace: true });
    }
  }, [loading, user, permission, navigate]);

  if (loading || !user || !hasAnyAdminAccess(user)) {
    return (
      <div className="min-h-screen bg-cream flex items-center justify-center text-sm text-muted-foreground">
        Verifying permissions...
      </div>
    );
  }

  if (permission && !hasPermission(user, permission)) {
    return null;
  }

  return <AdminLayout>{children}</AdminLayout>;
}

function AppRoutes() {
  const { pathname } = useRouter();

  // Public routes (no login required)
  if (pathname === '/' || pathname === '') return <PublicSite />;
  if (pathname === '/apply') return <ApplyPage />;
  if (pathname === '/login' || pathname === '/mfa') return <LoginPage />;
  if (pathname === '/register') return <RegisterPage />;
  if (pathname === '/forgot-password') return <ForgotPasswordPage />;
  if (pathname === '/reset-password') return <ResetPasswordPage />;

  // Authenticated shared route
  if (pathname === '/portal') {
    return (
      <RequireSignedIn>
        <PortalChooser />
      </RequireSignedIn>
    );
  }

  // Student Portal routes
  if (pathname === '/student' || pathname.startsWith('/student/')) {
    return (
      <RequireSignedIn>
        <StudentPortal />
      </RequireSignedIn>
    );
  }

  // Admin Panel routes
  if (pathname === '/admin' || pathname === '/admin/') {
    return (
      <RequireAdminRoute>
        <AdminDashboard />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/applications') {
    return (
      <RequireAdminRoute permission="applications.view">
        <AdminApplicationsList />
      </RequireAdminRoute>
    );
  }

  const appDetailMatch = pathname.match(/^\/admin\/applications\/([^/]+)$/);
  if (appDetailMatch) {
    return (
      <RequireAdminRoute permission="applications.view">
        <AdminApplicationDetail applicationId={appDetailMatch[1]} />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/students') {
    return (
      <RequireAdminRoute permission="students.view">
        <AdminStudentsPage mode="table" />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/records') {
    return (
      <RequireAdminRoute permission="students.view">
        <AdminStudentsPage mode="cards" />
      </RequireAdminRoute>
    );
  }

  const studentFileMatch = pathname.match(/^\/admin\/records\/([^/]+)$/);
  if (studentFileMatch) {
    return (
      <RequireAdminRoute permission="students.view">
        <AdminStudentFile studentId={studentFileMatch[1]} />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/attendance') {
    return (
      <RequireAdminRoute permission="attendance.view">
        <AdminAttendancePage />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/attendance-history') {
    return (
      <RequireAdminRoute permission="attendance.view">
        <AdminAttendanceHistoryPage />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/payments') {
    return (
      <RequireAdminRoute permission="payments.view">
        <AdminPaymentsPage />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/plans') {
    return (
      <RequireAdminRoute permission="plans.manage">
        <AdminPlansPage />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/notices') {
    return (
      <RequireAdminRoute permission="notices.manage">
        <AdminNoticesPage />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/staff') {
    return (
      <RequireAdminRoute permission="staff.manage">
        <AdminStaffPage />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/users') {
    return (
      <RequireAdminRoute permission="staff.manage">
        <AdminUsersPage />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/reports') {
    return (
      <RequireAdminRoute>
        <AdminReportsPage />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/audit') {
    return (
      <RequireAdminRoute permission="audit.view">
        <AdminAuditPage />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/export') {
    return (
      <RequireAdminRoute permission="export.manage">
        <AdminExportPage />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/settings') {
    return (
      <RequireAdminRoute permission="settings.manage">
        <AdminSettingsPage />
      </RequireAdminRoute>
    );
  }

  if (pathname === '/admin/emails') {
    return (
      <RequireAdminRoute permission="students.manage">
        <AdminEmailsPage />
      </RequireAdminRoute>
    );
  }

  // Fallback to public site
  return <PublicSite />;
}

export default function App() {
  return (
    <RouterProvider>
      <AuthProvider>
        <RealtimeProvider>
          <ToastProvider>
            <AppRoutes />
          </ToastProvider>
        </RealtimeProvider>
      </AuthProvider>
    </RouterProvider>
  );
}
