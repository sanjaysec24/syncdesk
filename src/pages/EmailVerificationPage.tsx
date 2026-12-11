import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import { sendEmailVerification } from 'firebase/auth';
import { onboardingService } from '../services';
import { AuthBrandingHeader } from '../components/branding/AuthBrandingHeader';
import { PureBlissBackground } from '../components/welcome/PureBlissBackground';
import { BackButton } from '../components/common/BackButton';
import { Mail, CheckCircle2, RefreshCw, ArrowRight, ShieldAlert } from 'lucide-react';

export const EmailVerificationPage: React.FC = () => {
  const { currentUser, updateUserProfile, refreshCurrentUser, logout } = useApp();
  const navigate = useNavigate();
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // If an already-verified Student or Faculty user lands on /verify-email, persist & advance to their next step
  useEffect(() => {
    let active = true;
    const checkInitial = async () => {
      const fbUser = auth.currentUser;
      if (!fbUser || (currentUser.role !== 'faculty' && currentUser.role !== 'student')) return;

      try {
        if (!fbUser.emailVerified) {
          await fbUser.reload().catch(() => {});
        }
        if (fbUser.emailVerified) {
          await fbUser.getIdToken(true);
          const resolved = await onboardingService.syncAndResolveUserOnboarding(fbUser.uid, {
            ...currentUser,
            emailVerified: true
          });
          await refreshCurrentUser().catch(() => null);
          if (active && resolved.step !== 'email_verification') {
            navigate(resolved.route, { replace: true });
          }
        }
      } catch (err) {
        console.warn('Auto verification sync warning:', err);
      }
    };
    checkInitial();
    return () => {
      active = false;
    };
  }, [currentUser.id, currentUser.role]);

  const handleCheckVerification = async () => {
    setError('');
    setMessage('');
    setChecking(true);
    try {
      const fbUser = auth.currentUser;
      if (!fbUser) {
        setError('No active session found. Please sign in again.');
        return;
      }

      await fbUser.reload();
      if (!fbUser.emailVerified) {
        setError('Email is not verified yet. Please check your inbox or spam folder and click the verification link.');
        return;
      }
      await fbUser.getIdToken(true);

      const isFaculty = currentUser.role === 'faculty';
      const nextCanonicalStep = currentUser.profileCompleted
        ? currentUser.timetableCompleted
          ? isFaculty && !currentUser.onboardingCompleted
            ? 'desk_discovery'
            : 'completed'
          : 'timetable_setup'
        : 'profile_completion';

      await updateUserProfile(
        {
          emailVerified: true,
          onboardingStep: nextCanonicalStep,
          ...(isFaculty
            ? {
                currentOnboardingStep: currentUser.profileCompleted
                  ? currentUser.currentOnboardingStep
                  : 'PROFILE_COMPLETE'
              }
            : {})
        },
        { throwOnError: true, preserveProfileCompleted: true }
      );

      const resolved = await onboardingService.syncAndResolveUserOnboarding(fbUser.uid, {
        ...currentUser,
        emailVerified: true
      });
      await refreshCurrentUser().catch(() => null);
      setMessage('Email verified and saved! Continuing your onboarding...');
      navigate(resolved.route, { replace: true });
    } catch (err: any) {
      setError(err.message || 'Failed to save verification status. Please try again.');
    } finally {
      setChecking(false);
    }
  };

  const handleResendEmail = async () => {
    setError('');
    setMessage('');
    setResending(true);
    try {
      if (auth.currentUser && !auth.currentUser.emailVerified) {
        await sendEmailVerification(auth.currentUser);
        setMessage('A new verification link has been sent to your email.');
      } else {
        setError('User is already verified or no user logged in.');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to resend verification email. Please try again later.');
    } finally {
      setResending(false);
    }
  };

  const handleLogoutAndSwitch = async () => {
    const roleAtSignOut = currentUser.role;
    await logout();
    navigate(roleAtSignOut === 'faculty' ? '/login/faculty' : '/', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      <PureBlissBackground />

      <main className="max-w-[520px] w-full mx-auto my-auto py-4 sm:py-6 relative z-10">
        <div className="mb-6 sm:mb-7">
          <AuthBrandingHeader />
        </div>
        <div className="space-y-4">
          <BackButton fallbackPath={currentUser.role === 'faculty' ? '/login/faculty' : '/login/student'} />

        <div className="bg-white rounded-[28px] shadow-xl shadow-indigo-950/10 border border-slate-100 p-8 sm:p-10 space-y-6 text-center">
          
          <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-3xl mx-auto flex items-center justify-center shadow-inner">
            <Mail className="w-8 h-8 animate-pulse" />
          </div>

          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-blue-50 text-blue-600 font-extrabold text-[10px] uppercase tracking-wider border border-blue-100">
              EMAIL VERIFICATION REQUIRED
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#14264B] tracking-tight">
              Check Your Inbox
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              We have sent a secure verification link to <span className="font-bold text-slate-800">{currentUser?.email || auth.currentUser?.email || 'your email'}</span>. Please verify your email to activate your account.
            </p>
          </div>

          {message && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" /> <span>{message}</span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5">
              <ShieldAlert className="w-4 h-4 shrink-0" /> <span>{error}</span>
            </div>
          )}

          <div className="space-y-3 pt-2">
            <button
              onClick={handleCheckVerification}
              disabled={checking}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#2563EB] to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm shadow-lg shadow-blue-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {checking ? (
                <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
              ) : (
                <>
                  <span>I've Verified My Email</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <button
              onClick={handleResendEmail}
              disabled={resending}
              className="w-full py-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {resending ? (
                <span className="w-5 h-5 border-2 border-slate-700 border-t-transparent rounded-full animate-spin"></span>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>Resend Verification Email</span>
                </>
              )}
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 text-xs text-slate-400">
            Already verified on another device?{' '}
            <button onClick={handleLogoutAndSwitch} className="text-blue-600 font-bold hover:underline cursor-pointer">
              Sign in again
            </button>
          </div>

        </div>
        </div>
      </main>

      <footer className="max-w-[1120px] w-full mx-auto text-center text-xs text-slate-500 py-4 mt-auto relative z-10">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>
    </div>
  );
};
