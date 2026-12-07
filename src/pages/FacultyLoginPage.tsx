import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { authService, facultyOnboardingService } from '../services';
import { InstitutionalLogos } from '../components/branding/InstitutionalLogos';
import { BackgroundWaves } from '../components/welcome/BackgroundWaves';
import { GlobalBackButton } from '../components/common/GlobalBackButton';
import { User, Lock, ArrowRight, Eye, EyeOff, UserCheck } from 'lucide-react';

export const FacultyLoginPage: React.FC = () => {
  const { login } = useApp();
  const navigate = useNavigate();

  const [facultyId, setFacultyId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    if (!facultyId || !password) {
      setError('Please enter both Faculty ID and Password.');
      return;
    }

    setLoading(true);
    try {
      const signedInUser = await login(facultyId, password, 'faculty');
      if (!signedInUser) {
        setError('Unable to sign in. Please try again.');
        return;
      }

      const resolved = await facultyOnboardingService.syncAndResolveFacultyState(
        signedInUser.id,
        signedInUser
      );
      navigate(resolved.route, { replace: true });
    } catch (err: any) {
      setError(err.message || 'Invalid Faculty ID or Password.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setError('');
    setInfoMessage('');
    if (!facultyId.trim()) {
      setError('Enter your Faculty ID or registered email above to reset your password.');
      return;
    }
    try {
      await authService.sendPasswordReset(facultyId);
      setInfoMessage('Password reset instructions have been sent to your registered email.');
    } catch (err: any) {
      setError(err?.message || 'Unable to send password reset email.');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F3EEFF] via-[#FFFFFF] to-[#EEF2FF] flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      <BackgroundWaves />

      <header className="max-w-[1120px] w-full mx-auto bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-slate-200/80 px-6 py-3.5 flex items-center justify-between">
        <InstitutionalLogos compact />
      </header>

      <main className="max-w-[500px] w-full mx-auto my-auto py-8 space-y-4">
        <GlobalBackButton fallbackPath="/" />

        <div className="bg-white rounded-[28px] shadow-xl shadow-indigo-950/10 border border-slate-100 p-8 sm:p-10 space-y-6">
          <div className="text-center space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-blue-50 text-blue-600 font-extrabold text-[10px] uppercase tracking-wider border border-blue-100 flex items-center justify-center gap-1 w-max mx-auto">
              <UserCheck className="w-3.5 h-3.5" /> FACULTY PORTAL
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#14264B] tracking-tight">
              Faculty Sign In
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Enter your Faculty ID to access Sync Desk
            </p>
          </div>

          {infoMessage && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              {infoMessage}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider px-1">
                Faculty ID
              </label>
              <div className="relative">
                <User className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={facultyId}
                  onChange={e => setFacultyId(e.target.value)}
                  placeholder="e.g. FAC101"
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
              <span className="text-slate-500 font-medium">Faculty Authentication</span>
              <button
                type="button"
                onClick={handleForgotPassword}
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
                  <span>Sign In as Faculty</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="text-center pt-2 text-xs font-semibold text-slate-500">
            Don't have a faculty account?{' '}
            <button onClick={() => navigate('/register/faculty')} className="text-[#2563EB] font-bold hover:underline cursor-pointer">
              Create Faculty Account
            </button>
          </div>
        </div>
      </main>

      <footer className="max-w-[1120px] w-full mx-auto text-center text-xs text-slate-500 py-4 mt-auto">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>
    </div>
  );
};
