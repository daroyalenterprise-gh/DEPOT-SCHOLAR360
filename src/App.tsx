import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppRole, AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/UiPrimitives';
import { LoginView } from './components/LoginView';
import { Layout } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { StudentsPage } from './pages/StudentsPage';
import { ClassesSubjectsPage } from './pages/ClassesSubjectsPage';
import { AssessmentsPage } from './pages/AssessmentsPage';
import { BestSixRankingsPage } from './pages/BestSixRankingsPage';
import { ReportCardsPage } from './pages/ReportCardsPage';
import { ExportCentrePage } from './pages/ExportCentrePage';
import { WhatsAppPage } from './pages/WhatsAppPage';
import { AttendancePage } from './pages/AttendancePage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AcademicCalendarPage } from './pages/AcademicCalendarPage';
import { SettingsUsersPage } from './pages/SettingsUsersPage';
import { AboutSystemPage } from './pages/AboutSystemPage';

const RoleGuard: React.FC<{ allowed: AppRole[]; children: React.ReactNode }> = ({
  allowed,
  children,
}) => {
  const { me } = useAuth();
  if (!me) return null;
  if (!allowed.includes(me.effectiveRole)) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
};

const AppShell: React.FC = () => {
  const { firebaseUser, me, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#091322] text-slate-600 dark:text-slate-300 text-sm">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#0B1F3A] border-t-[#C89B3C] rounded-full animate-spin mx-auto" />
          <p>Loading DEPOT SCHOLAR360...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !me) {
    return <LoginView />;
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route
          path="/students"
          element={
            <RoleGuard allowed={['super_admin', 'school_admin', 'teacher']}>
              <StudentsPage />
            </RoleGuard>
          }
        />
        <Route
          path="/classes-subjects"
          element={
            <RoleGuard allowed={['super_admin', 'school_admin', 'teacher']}>
              <ClassesSubjectsPage />
            </RoleGuard>
          }
        />
        <Route
          path="/assessments"
          element={
            <RoleGuard allowed={['super_admin', 'school_admin', 'teacher']}>
              <AssessmentsPage />
            </RoleGuard>
          }
        />
        <Route
          path="/best-six-rankings"
          element={
            <RoleGuard allowed={['super_admin', 'school_admin', 'teacher']}>
              <BestSixRankingsPage />
            </RoleGuard>
          }
        />
        <Route path="/report-cards" element={<ReportCardsPage />} />
        <Route
          path="/export-centre"
          element={
            <RoleGuard allowed={['super_admin', 'school_admin', 'teacher']}>
              <ExportCentrePage />
            </RoleGuard>
          }
        />
        <Route
          path="/whatsapp"
          element={
            <RoleGuard allowed={['super_admin', 'school_admin']}>
              <WhatsAppPage />
            </RoleGuard>
          }
        />
        <Route path="/attendance" element={<AttendancePage />} />
        <Route
          path="/analytics"
          element={
            <RoleGuard allowed={['super_admin', 'school_admin', 'teacher']}>
              <AnalyticsPage />
            </RoleGuard>
          }
        />
        <Route
          path="/calendar"
          element={
            <RoleGuard allowed={['super_admin', 'school_admin']}>
              <AcademicCalendarPage />
            </RoleGuard>
          }
        />
        <Route
          path="/settings"
          element={
            <RoleGuard allowed={['super_admin', 'school_admin']}>
              <SettingsUsersPage />
            </RoleGuard>
          }
        />
        <Route path="/about" element={<AboutSystemPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
};

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
