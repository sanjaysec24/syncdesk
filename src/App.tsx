/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { FacultyOnboardingStep, Role } from './types';
import { auth } from './lib/firebase';
import { resolveFacultyOnboardingStep, getRouteForFacultyStep } from './services';
import { InstitutionalLogos } from './components/branding/InstitutionalLogos';
import { BackgroundWaves } from './components/welcome/BackgroundWaves';
import { Shield, LogOut, AlertTriangle, RefreshCw } from 'lucide-react';

import { WelcomePage } from './pages/WelcomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { StudentLoginPage } from './pages/StudentLoginPage';
import { FacultyLoginPage } from './pages/FacultyLoginPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { StudentRegisterPage } from './pages/StudentRegisterPage';
import { FacultyRegisterPage } from './pages/FacultyRegisterPage';
import { EmailVerificationPage } from './pages/EmailVerificationPage';
import { ProfileSetupPage } from './pages/ProfileSetupPage';
import { JoinDeskPage } from './pages/JoinDeskPage';
import { SubmitTimetablePage } from './pages/SubmitTimetablePage';
import { FacultyTimetablePage } from './pages/FacultyTimetablePage';
import { FacultyAvailableDesksPage } from './pages/FacultyAvailableDesksPage';
import { FacultyDashboardPage } from './pages/FacultyDashboardPage';
import { WorkspacePage } from './pages/WorkspacePage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { MembersPage } from './pages/MembersPage';
import { MemberProfilePage } from './pages/MemberProfilePage';
import { GroupsPage } from './pages/GroupsPage';
import { GroupWorkspacePage } from './pages/GroupWorkspacePage';
import { TimetableManagementPage } from './pages/TimetableManagementPage';
import { ChatPage } from './pages/ChatPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ActivityLogsPage } from './pages/ActivityLogsPage';
import { SettingsPage } from './pages/SettingsPage';

const AuthLoadingFallback: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#F6F5FB]">
    <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
  </div>
);

const AuthProfileErrorFallback: React.FC = () => {
  const { authProfileError, retryLoadProfile, logout } = useApp();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await logout();
    navigate('/login/faculty', { replace: true });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F3EEFF] via-[#FFFFFF] to-[#EEF2FF] flex items-center justify-center p-4 font-['Plus_Jakarta_Sans',sans-serif]">
      <div className="bg-white rounded-[28px] shadow-xl border border-slate-100 max-w-md w-full p-8 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-black text-[#14264B]">Unable to Restore Session</h2>
        <p className="text-xs sm:text-sm text-slate-600">
          {authProfileError || 'We could not load your saved onboarding progress. Please retry.'}
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={retryLoadProfile}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
};

const RequireAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, isAuthenticated, loadingAuth, authProfileError } = useApp();

  if (loadingAuth) return <AuthLoadingFallback />;
  if (!isAuthenticated) return <Navigate to="/login/admin" replace />;
  if (authProfileError) return <AuthProfileErrorFallback />;
  if (currentUser.role !== 'admin') {
    return <Navigate to={currentUser.role === 'faculty' ? '/faculty' : '/student/dashboard'} replace />;
  }
  return <>{children}</>;
};

const RequireVerificationRoute: React.FC = () => {
  const { currentUser, isAuthenticated, loadingAuth, authProfileError } = useApp();

  if (loadingAuth) return <AuthLoadingFallback />;
  if (isAuthenticated && authProfileError) return <AuthProfileErrorFallback />;

  if (isAuthenticated && currentUser.role === 'faculty') {
    const requiredStep = resolveFacultyOnboardingStep(currentUser, Boolean(auth.currentUser?.emailVerified));
    if (requiredStep !== 'VERIFY_EMAIL') {
      return <Navigate to={getRouteForFacultyStep(requiredStep)} replace />;
    }
  }

  return <EmailVerificationPage />;
};

const RequireFaculty: React.FC<{ targetStep: FacultyOnboardingStep; children: React.ReactNode }> = ({
  targetStep,
  children
}) => {
  const { currentUser, isAuthenticated, loadingAuth, authProfileError } = useApp();

  if (loadingAuth) return <AuthLoadingFallback />;
  if (!isAuthenticated) return <Navigate to="/login/faculty" replace />;
  if (authProfileError) return <AuthProfileErrorFallback />;
  if (currentUser.role !== 'faculty') {
    return <Navigate to={currentUser.role === 'admin' ? '/admin' : '/student/dashboard'} replace />;
  }

  const requiredStep = resolveFacultyOnboardingStep(currentUser, Boolean(auth.currentUser?.emailVerified));

  if (requiredStep === 'VERIFY_EMAIL') {
    return <Navigate to="/verify-email" replace />;
  }
  if (requiredStep === 'PROFILE_COMPLETE') {
    return <Navigate to="/profile/complete" replace />;
  }
  if (targetStep === 'TIMETABLE' && requiredStep === 'AVAILABLE_DESKS') {
    return <Navigate to="/faculty/desks" replace />;
  }
  if (targetStep === 'AVAILABLE_DESKS' && requiredStep === 'TIMETABLE') {
    return <Navigate to="/faculty/timetable" replace />;
  }
  if (targetStep === 'AVAILABLE_DESKS' && requiredStep === 'DASHBOARD') {
    return <Navigate to="/faculty" replace />;
  }
  if (targetStep === 'DASHBOARD' && requiredStep !== 'DASHBOARD') {
    return <Navigate to={getRouteForFacultyStep(requiredStep)} replace />;
  }

  return <>{children}</>;
};

const RequireRole: React.FC<{
  allowedRoles: Role[];
  allowFacultyStep?: FacultyOnboardingStep;
  children: React.ReactNode;
}> = ({ allowedRoles, allowFacultyStep, children }) => {
  const { currentUser, isAuthenticated, loadingAuth, authProfileError } = useApp();

  if (loadingAuth) return <AuthLoadingFallback />;
  if (isAuthenticated && authProfileError) return <AuthProfileErrorFallback />;
  if (currentUser.role === 'admin') {
    return <Navigate to="/admin" replace />;
  }
  if (!allowedRoles.includes(currentUser.role)) {
    return <Navigate to={currentUser.role === 'faculty' ? '/faculty' : '/student/dashboard'} replace />;
  }

  if (isAuthenticated && currentUser.role === 'faculty') {
    const requiredStep = resolveFacultyOnboardingStep(currentUser, Boolean(auth.currentUser?.emailVerified));
    if (allowFacultyStep === 'PROFILE_COMPLETE') {
      if (requiredStep === 'VERIFY_EMAIL') {
        return <Navigate to="/verify-email" replace />;
      }
    } else if (requiredStep !== 'DASHBOARD') {
      return <Navigate to={getRouteForFacultyStep(requiredStep)} replace />;
    }
  }

  return <>{children}</>;
};

const AdminPlaceholder: React.FC = () => {
  const { currentUser, logout } = useApp();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F3EEFF] via-[#FFFFFF] to-[#EEF2FF] flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      <BackgroundWaves />

      <header className="max-w-[1120px] w-full mx-auto bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-slate-200/80 px-6 py-3.5 flex items-center justify-between">
        <InstitutionalLogos compact />
        <button
          onClick={handleLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </header>

      <main className="max-w-[560px] w-full mx-auto my-auto py-12">
        <div className="bg-white rounded-[28px] shadow-xl shadow-indigo-950/10 border border-slate-100 p-8 sm:p-10 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
            <Shield className="w-7 h-7" />
          </div>
          <span className="inline-block px-3 py-1 rounded-full bg-amber-50 text-amber-700 font-extrabold text-[10px] uppercase tracking-wider border border-amber-200">
            ADMIN MODULE PLACEHOLDER
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-[#14264B] tracking-tight">
            Admin Portal Under Reconstruction
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            The Sync Desk Admin module is temporarily offline while it is being rebuilt page by page. Your Admin role and existing Firebase records remain preserved.
          </p>
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 font-semibold">
            Signed in as <span className="text-slate-900 font-bold">{currentUser.name}</span> ({currentUser.email})
          </div>
        </div>
      </main>

      <footer className="max-w-[1120px] w-full mx-auto text-center text-xs text-slate-500 py-4 mt-auto">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <Router>
        <Routes>
          <Route path="/" element={<WelcomePage />} />
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/login/student" element={<StudentLoginPage />} />
          <Route path="/login/faculty" element={<FacultyLoginPage />} />
          <Route path="/login/admin" element={<AdminLoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/register/student" element={<StudentRegisterPage />} />
          <Route path="/register/faculty" element={<FacultyRegisterPage />} />
          <Route path="/verify-email" element={<RequireVerificationRoute />} />
          <Route
            path="/profile/complete"
            element={
              <RequireRole allowedRoles={['student', 'faculty']} allowFacultyStep="PROFILE_COMPLETE">
                <ProfileSetupPage />
              </RequireRole>
            }
          />
          <Route path="/student/timetable" element={<RequireRole allowedRoles={['student']}><SubmitTimetablePage /></RequireRole>} />
          <Route
            path="/faculty"
            element={
              <RequireFaculty targetStep="DASHBOARD">
                <FacultyDashboardPage />
              </RequireFaculty>
            }
          />
          <Route
            path="/faculty/timetable"
            element={
              <RequireFaculty targetStep="TIMETABLE">
                <FacultyTimetablePage />
              </RequireFaculty>
            }
          />
          <Route
            path="/faculty/desks"
            element={
              <RequireFaculty targetStep="AVAILABLE_DESKS">
                <FacultyAvailableDesksPage />
              </RequireFaculty>
            }
          />
          <Route
            path="/faculty/*"
            element={
              <RequireFaculty targetStep="DASHBOARD">
                <Navigate to="/faculty" replace />
              </RequireFaculty>
            }
          />
          <Route path="/timetable/submit" element={<RequireRole allowedRoles={['student']}><SubmitTimetablePage /></RequireRole>} />
          <Route path="/join-desk" element={<RequireRole allowedRoles={['student']}><JoinDeskPage /></RequireRole>} />
          <Route path="/student/dashboard" element={<RequireRole allowedRoles={['student']}><StudentDashboardPage /></RequireRole>} />
          <Route path="/workspace" element={<RequireRole allowedRoles={['student', 'faculty']}><WorkspacePage /></RequireRole>} />
          <Route path="/desk/:deskId" element={<RequireRole allowedRoles={['student', 'faculty']}><WorkspacePage /></RequireRole>} />
          <Route path="/admin" element={<RequireAdmin><AdminPlaceholder /></RequireAdmin>} />
          <Route path="/admin/*" element={<RequireAdmin><Navigate to="/admin" replace /></RequireAdmin>} />
          <Route path="/members" element={<RequireRole allowedRoles={['student', 'faculty']}><MembersPage /></RequireRole>} />
          <Route path="/members/:id" element={<RequireRole allowedRoles={['student', 'faculty']}><MemberProfilePage /></RequireRole>} />
          <Route path="/groups" element={<RequireRole allowedRoles={['student', 'faculty']}><GroupsPage /></RequireRole>} />
          <Route path="/groups/:groupId" element={<RequireRole allowedRoles={['student', 'faculty']}><GroupWorkspacePage /></RequireRole>} />
          <Route path="/desks/:deskId/groups" element={<RequireRole allowedRoles={['student', 'faculty']}><GroupsPage /></RequireRole>} />
          <Route path="/desks/:deskId/groups/:groupId" element={<RequireRole allowedRoles={['student', 'faculty']}><GroupWorkspacePage /></RequireRole>} />
          <Route path="/timetable/manage" element={<RequireRole allowedRoles={['student', 'faculty']}><TimetableManagementPage /></RequireRole>} />
          <Route path="/chat" element={<RequireRole allowedRoles={['student', 'faculty']}><ChatPage /></RequireRole>} />
          <Route path="/notifications" element={<RequireRole allowedRoles={['student', 'faculty']}><NotificationsPage /></RequireRole>} />
          <Route path="/activity" element={<RequireRole allowedRoles={['student', 'faculty']}><ActivityLogsPage /></RequireRole>} />
          <Route path="/settings" element={<RequireRole allowedRoles={['student', 'faculty']}><SettingsPage /></RequireRole>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
    </AppProvider>
  );
}
