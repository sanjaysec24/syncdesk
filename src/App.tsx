/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { NavigationHistoryProvider } from './context/NavigationHistoryContext';
import { FacultyOnboardingStep, Role } from './types';
import { auth } from './lib/firebase';
import { resolveFacultyOnboardingStep, getRouteForFacultyStep } from './services';
import { resolveOnboardingStep, getRouteForOnboardingStep } from './utils/onboardingProgress';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { MandatoryGenderModal } from './components/common/MandatoryGenderModal';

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
import { ProfilePage } from './pages/ProfilePage';
import { SubmitTimetablePage } from './pages/SubmitTimetablePage';
import { FacultyTimetablePage } from './pages/FacultyTimetablePage';
import { FacultyAvailableDesksPage } from './pages/FacultyAvailableDesksPage';
import { FacultyDashboardPage } from './pages/FacultyDashboardPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminDesksPage } from './pages/AdminDesksPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AdminMembershipsPage } from './pages/AdminMembershipsPage';
import { AdminAnalyticsPage } from './pages/AdminAnalyticsPage';
import { AdminAnnouncementsPage } from './pages/AdminAnnouncementsPage';
import { AdminActivityLogsPage } from './pages/AdminActivityLogsPage';
import { AdminAccountsPage } from './pages/AdminAccountsPage';
import { AdminGroupsPage } from './pages/AdminGroupsPage';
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
    const pathname = window.location.pathname;
    const target = pathname.startsWith('/admin')
      ? '/login/admin'
      : pathname.startsWith('/faculty')
      ? '/login/faculty'
      : '/';
    navigate(target, { replace: true });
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
  const { currentUser, isAuthenticated, loadingAuth, authProfileError, verifiedAdminTier } = useApp();

  if (loadingAuth) return <AuthLoadingFallback />;
  if (!isAuthenticated || !auth.currentUser) return <Navigate to="/login/admin" replace />;
  if (authProfileError) return <AuthProfileErrorFallback />;
  if (currentUser.role !== 'admin' || !verifiedAdminTier) {
    const step = resolveOnboardingStep(currentUser, Boolean(auth.currentUser?.emailVerified));
    return <Navigate to={getRouteForOnboardingStep(currentUser.role, step)} replace />;
  }
  return <>{children}</>;
};

const RequireSuperAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { verifiedAdminTier } = useApp();

  return (
    <RequireAdmin>
      {verifiedAdminTier === 'super_admin' ? <>{children}</> : <Navigate to="/admin/dashboard" replace />}
    </RequireAdmin>
  );
};

const PublicAuthRoute: React.FC<{ children: React.ReactNode; expectedRole?: Role }> = ({
  children,
  expectedRole
}) => {
  const { currentUser, isAuthenticated, loadingAuth, authProfileError, verifiedAdminTier } = useApp();

  if (loadingAuth) return <AuthLoadingFallback />;
  if (isAuthenticated && auth.currentUser && !authProfileError && currentUser.id) {
    if (expectedRole) {
      if (currentUser.role === expectedRole) {
        if (currentUser.role === 'admin' && verifiedAdminTier) {
          return <Navigate to="/admin/dashboard" replace />;
        }
        const step = resolveOnboardingStep(currentUser, Boolean(auth.currentUser?.emailVerified));
        return <Navigate to={getRouteForOnboardingStep(currentUser.role, step)} replace />;
      }
      // If user's authenticated role does not match expectedRole (e.g. Admin on /login/student),
      // allow rendering children so they can log in as or view the intended role without being bounced back.
      return <>{children}</>;
    }

    if (currentUser.role === 'admin' && verifiedAdminTier) {
      return <Navigate to="/admin/dashboard" replace />;
    }
    const step = resolveOnboardingStep(currentUser, Boolean(auth.currentUser?.emailVerified));
    return <Navigate to={getRouteForOnboardingStep(currentUser.role, step)} replace />;
  }

  return <>{children}</>;
};

const RequireVerificationRoute: React.FC = () => {
  const { currentUser, isAuthenticated, loadingAuth, authProfileError, verifiedAdminTier } = useApp();

  if (loadingAuth) return <AuthLoadingFallback />;
  if (!isAuthenticated || !auth.currentUser) return <Navigate to="/" replace />;
  if (authProfileError) return <AuthProfileErrorFallback />;
  if (!currentUser.id) return <AuthLoadingFallback />;
  if (currentUser.role === 'admin' && verifiedAdminTier) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const requiredStep = resolveOnboardingStep(currentUser, Boolean(auth.currentUser?.emailVerified));
  if (requiredStep !== 'email_verification') {
    return <Navigate to={getRouteForOnboardingStep(currentUser.role, requiredStep)} replace />;
  }

  return <EmailVerificationPage />;
};

const RequireStudentTimetable: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, isAuthenticated, loadingAuth, authProfileError, verifiedAdminTier } = useApp();

  if (loadingAuth) return <AuthLoadingFallback />;
  if (!isAuthenticated || !auth.currentUser) return <Navigate to="/login/student" replace />;
  if (authProfileError) return <AuthProfileErrorFallback />;
  if (!currentUser.id) return <AuthLoadingFallback />;
  if (currentUser.role === 'admin' && verifiedAdminTier) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const requiredStep = resolveOnboardingStep(currentUser, Boolean(auth.currentUser?.emailVerified));
  if (currentUser.role !== 'student') {
    return <Navigate to={getRouteForOnboardingStep(currentUser.role, requiredStep)} replace />;
  }
  if (requiredStep === 'email_verification') {
    return <Navigate to="/verify-email" replace />;
  }
  if (requiredStep === 'profile_completion') {
    return <Navigate to="/profile/complete" replace />;
  }

  return <>{children}</>;
};

const RequireFaculty: React.FC<{ targetStep: FacultyOnboardingStep; children: React.ReactNode }> = ({
  targetStep,
  children
}) => {
  const { currentUser, isAuthenticated, loadingAuth, authProfileError, verifiedAdminTier } = useApp();

  if (loadingAuth) return <AuthLoadingFallback />;
  if (!isAuthenticated || !auth.currentUser) return <Navigate to="/login/faculty" replace />;
  if (authProfileError) return <AuthProfileErrorFallback />;
  if (!currentUser.id) return <AuthLoadingFallback />;
  if (currentUser.role !== 'faculty') {
    if (currentUser.role === 'admin' && verifiedAdminTier) {
      return <Navigate to="/admin/dashboard" replace />;
    }
    const studentStep = resolveOnboardingStep(currentUser, Boolean(auth.currentUser?.emailVerified));
    return <Navigate to={getRouteForOnboardingStep(currentUser.role, studentStep)} replace />;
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
  const { currentUser, isAuthenticated, loadingAuth, authProfileError, verifiedAdminTier } = useApp();

  if (loadingAuth) return <AuthLoadingFallback />;
  if (!isAuthenticated || !auth.currentUser) {
    return <Navigate to="/" replace />;
  }
  if (authProfileError) return <AuthProfileErrorFallback />;
  if (!currentUser.id) return <AuthLoadingFallback />;
  if (currentUser.role === 'admin' && verifiedAdminTier) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const requiredStep = resolveOnboardingStep(currentUser, Boolean(auth.currentUser?.emailVerified));

  if (!allowedRoles.includes(currentUser.role)) {
    return <Navigate to={getRouteForOnboardingStep(currentUser.role, requiredStep)} replace />;
  }

  if (allowFacultyStep === 'PROFILE_COMPLETE') {
    if (requiredStep !== 'profile_completion') {
      return <Navigate to={getRouteForOnboardingStep(currentUser.role, requiredStep)} replace />;
    }
  } else if (requiredStep !== 'completed') {
    return <Navigate to={getRouteForOnboardingStep(currentUser.role, requiredStep)} replace />;
  }

  return <>{children}</>;
};

const RequireMemberProfileAccess: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, isAuthenticated, loadingAuth, authProfileError, verifiedAdminTier } = useApp();

  if (loadingAuth) return <AuthLoadingFallback />;
  if (!isAuthenticated || !auth.currentUser) {
    return <Navigate to="/" replace />;
  }
  if (authProfileError) return <AuthProfileErrorFallback />;
  if (!currentUser.id) return <AuthLoadingFallback />;

  if (currentUser.role === 'admin' && verifiedAdminTier) {
    return <>{children}</>;
  }

  if (currentUser.role !== 'student' && currentUser.role !== 'faculty') {
    return <Navigate to="/" replace />;
  }

  const requiredStep = resolveOnboardingStep(currentUser, Boolean(auth.currentUser?.emailVerified));
  if (requiredStep !== 'completed') {
    return <Navigate to={getRouteForOnboardingStep(currentUser.role, requiredStep)} replace />;
  }

  return <>{children}</>;
};

export default function App() {
  return (
    <AppProvider>
      <Router>
        <NavigationHistoryProvider>
          <Routes>
          <Route path="/" element={<WelcomePage />} />
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/login" element={<PublicAuthRoute><LoginPage /></PublicAuthRoute>} />
          <Route path="/login/student" element={<PublicAuthRoute expectedRole="student"><StudentLoginPage /></PublicAuthRoute>} />
          <Route path="/login/faculty" element={<PublicAuthRoute expectedRole="faculty"><FacultyLoginPage /></PublicAuthRoute>} />
          <Route path="/login/admin" element={<AdminLoginPage />} />
          <Route path="/register" element={<PublicAuthRoute><RegisterPage /></PublicAuthRoute>} />
          <Route path="/register/student" element={<PublicAuthRoute expectedRole="student"><StudentRegisterPage /></PublicAuthRoute>} />
          <Route path="/register/faculty" element={<PublicAuthRoute expectedRole="faculty"><FacultyRegisterPage /></PublicAuthRoute>} />
          <Route path="/verify-email" element={<RequireVerificationRoute />} />
          <Route
            path="/profile/complete"
            element={
              <RequireRole allowedRoles={['student', 'faculty']} allowFacultyStep="PROFILE_COMPLETE">
                <ProfileSetupPage />
              </RequireRole>
            }
          />
          <Route path="/student/timetable" element={<RequireStudentTimetable><SubmitTimetablePage /></RequireStudentTimetable>} />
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
            path="/faculty/profile"
            element={
              <RequireFaculty targetStep="DASHBOARD">
                <ProfilePage expectedRole="faculty" />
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
          <Route path="/timetable/submit" element={<RequireStudentTimetable><SubmitTimetablePage /></RequireStudentTimetable>} />
          <Route path="/student/dashboard" element={<RequireRole allowedRoles={['student']}><StudentDashboardPage /></RequireRole>} />
          <Route path="/student/profile" element={<RequireRole allowedRoles={['student']}><ProfilePage expectedRole="student" /></RequireRole>} />
          <Route path="/workspace" element={<RequireRole allowedRoles={['student', 'faculty']}><WorkspacePage /></RequireRole>} />
          <Route path="/desk/:deskId" element={<RequireRole allowedRoles={['student', 'faculty']}><WorkspacePage /></RequireRole>} />
          <Route path="/admin" element={<RequireAdmin><Navigate to="/admin/dashboard" replace /></RequireAdmin>} />
          <Route path="/admin/dashboard" element={<RequireAdmin><AdminDashboardPage /></RequireAdmin>} />
          <Route path="/admin/desks" element={<RequireAdmin><AdminDesksPage /></RequireAdmin>} />
          <Route path="/admin/users" element={<RequireAdmin><AdminUsersPage /></RequireAdmin>} />
          <Route path="/admin/memberships" element={<RequireAdmin><AdminMembershipsPage /></RequireAdmin>} />
          <Route path="/admin/analytics" element={<RequireAdmin><AdminAnalyticsPage /></RequireAdmin>} />
          <Route path="/admin/announcements" element={<RequireAdmin><AdminAnnouncementsPage /></RequireAdmin>} />
          <Route path="/admin/groups" element={<RequireAdmin><AdminGroupsPage /></RequireAdmin>} />
          <Route path="/admin/activity" element={<RequireAdmin><AdminActivityLogsPage /></RequireAdmin>} />
          <Route path="/admin/accounts" element={<RequireSuperAdmin><AdminAccountsPage /></RequireSuperAdmin>} />
          <Route path="/admin/*" element={<RequireAdmin><Navigate to="/admin/dashboard" replace /></RequireAdmin>} />
          <Route path="/members" element={<RequireRole allowedRoles={['student', 'faculty']}><MembersPage /></RequireRole>} />
          <Route path="/desks/:deskId/members" element={<RequireRole allowedRoles={['student', 'faculty']}><MembersPage /></RequireRole>} />
          <Route path="/members/:id" element={<RequireMemberProfileAccess><MemberProfilePage /></RequireMemberProfileAccess>} />
          <Route path="/desks/:deskId/members/:id" element={<RequireMemberProfileAccess><MemberProfilePage /></RequireMemberProfileAccess>} />
          <Route path="/desks/:deskId/groups/:groupId/members/:id" element={<RequireMemberProfileAccess><MemberProfilePage /></RequireMemberProfileAccess>} />
          <Route path="/groups" element={<RequireRole allowedRoles={['student', 'faculty']}><GroupsPage /></RequireRole>} />
          <Route path="/groups/:groupId" element={<RequireRole allowedRoles={['student', 'faculty']}><GroupWorkspacePage /></RequireRole>} />
          <Route path="/desks/:deskId/groups" element={<RequireRole allowedRoles={['student', 'faculty']}><GroupsPage /></RequireRole>} />
          <Route path="/desks/:deskId/groups/:groupId" element={<RequireRole allowedRoles={['student', 'faculty']}><GroupWorkspacePage /></RequireRole>} />
          <Route path="/timetable/manage" element={<RequireRole allowedRoles={['student', 'faculty']}><TimetableManagementPage /></RequireRole>} />
          <Route path="/chat" element={<RequireRole allowedRoles={['student', 'faculty']}><ChatPage /></RequireRole>} />
          <Route path="/notifications" element={<RequireRole allowedRoles={['student', 'faculty']}><NotificationsPage /></RequireRole>} />
          <Route path="/activity" element={<RequireRole allowedRoles={['student', 'faculty']}><ActivityLogsPage /></RequireRole>} />
          <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <MandatoryGenderModal />
        </NavigationHistoryProvider>
      </Router>
    </AppProvider>
  );
}
