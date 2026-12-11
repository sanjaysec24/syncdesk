import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import { getRouteForOnboardingStep, resolveOnboardingStep } from '../utils/onboardingProgress';
import { AuthBrandingHeader } from '../components/branding/AuthBrandingHeader';
import { PureBlissBackground } from '../components/welcome/PureBlissBackground';
import { BackButton } from '../components/common/BackButton';
import { User, Lock, ArrowRight, Eye, EyeOff, GraduationCap } from 'lucide-react';

export const StudentLoginPage: React.FC = () => {
  const { login } = useApp();
  const navigate = useNavigate();

  const [regNumber, setRegNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!regNumber || !password) {
      setError('Please enter both Registration Number and Password.');
      return;
    }

    setLoading(true);
    try {
      const signedInUser = await login(regNumber, password, 'student');
      if (!signedInUser) {
        setError('Unable to sign in. Please try again.');
        return;
      }
      const step = resolveOnboardingStep(signedInUser, Boolean(auth.currentUser?.emailVerified));
      navigate(getRouteForOnboardingStep(signedInUser.role, step), { replace: true });
    } catch (err: any) {
      setError(err.message || 'Invalid Registration Number or Password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      <PureBlissBackground />

      <main className="max-w-[500px] w-full mx-auto my-auto py-4 sm:py-6 relative z-10">
        <div className="mb-6 sm:mb-7">
          <AuthBrandingHeader />
        </div>

        <div className="space-y-4">
          <BackButton fallbackPath="/" />

        <div className="bg-white rounded-[28px] shadow-xl shadow-indigo-950/10 border border-slate-100 p-8 sm:p-10 space-y-6">
          <div className="text-center space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-blue-50 text-blue-600 font-extrabold text-[10px] uppercase tracking-wider border border-blue-100 flex items-center justify-center gap-1 w-max mx-auto">
              <GraduationCap className="w-3.5 h-3.5" /> STUDENT PORTAL
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#14264B] tracking-tight">
              Student Sign In
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Enter your Registration Number to access Sync Desk
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider px-1">
                Registration Number
              </label>
              <div className="relative">
                <User className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={regNumber}
                  onChange={e => setRegNumber(e.target.value)}
                  placeholder="e.g. 212301045"
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider px-1">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter password"
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3.5 pl-11 pr-12 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-3.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-slate-500 font-medium">Secure Campus Auth</span>
              <button
                type="button"
                onClick={() => alert('Password reset link sent to your registered email.')}
                className="text-blue-600 font-bold hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#2563EB] to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm shadow-lg shadow-blue-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer mt-2"
            >
              {loading ? (
                <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
              ) : (
                <>
                  <span>Sign In as Student</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="text-center pt-2 text-xs font-semibold text-slate-500">
            Don't have a student account?{' '}
            <button onClick={() => navigate('/register/student')} className="text-[#2563EB] font-bold hover:underline cursor-pointer">
              Create Student Account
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
