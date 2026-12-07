import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { facultyOnboardingService } from '../services';
import { InstitutionalLogos } from '../components/branding/InstitutionalLogos';
import { BackgroundWaves } from '../components/welcome/BackgroundWaves';
import { BackButton } from '../components/common/BackButton';
import { User, Lock, ArrowRight, Eye, EyeOff, Shield, GraduationCap, UserCheck } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { login } = useApp();
  const navigate = useNavigate();

  const [loginRole, setLoginRole] = useState<'student' | 'faculty' | 'admin'>('student');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resetNotice, setResetNotice] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!username || !password) {
      setError('Please enter both username and password.');
      return;
    }

    setLoading(true);
    try {
      const signedInUser = await login(username, password, loginRole);
      if (loginRole === 'admin') {
        navigate('/admin/dashboard', { replace: true });
      } else if (loginRole === 'faculty') {
        if (signedInUser) {
          const resolved = await facultyOnboardingService.syncAndResolveFacultyState(
            signedInUser.id,
            signedInUser
          );
          navigate(resolved.route, { replace: true });
        } else {
          navigate('/faculty');
        }
      } else {
        navigate('/student/dashboard');
      }
    } catch (err: any) {
      setError(err.message || 'Invalid username or password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F3EEFF] via-[#FFFFFF] to-[#EEF2FF] flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Background Waves */}
      <BackgroundWaves />

      {/* Top Header with Institutional Logos */}
      <header className="max-w-[1120px] w-full mx-auto bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-slate-200/80 px-6 py-3.5 flex items-center justify-between">
        <InstitutionalLogos compact />
      </header>

      {/* Main Centered Login Card */}
      <main className="max-w-[500px] w-full mx-auto my-auto py-8 space-y-4">
        <BackButton fallbackPath="/" />
        <div className="bg-white rounded-[28px] shadow-xl shadow-indigo-950/10 border border-slate-100 p-8 sm:p-10 space-y-6">
          
          {/* Header Section */}
          <div className="text-center space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-blue-50 text-blue-600 font-extrabold text-[10px] uppercase tracking-wider border border-blue-100">
              SIGN IN PORTAL
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#14264B] tracking-tight">
              Welcome Back to Sync Desk
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Select your role to sign in securely
            </p>
          </div>

          {/* Role Selection Tabs */}
          <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1.5 rounded-2xl">
            <button
              type="button"
              onClick={() => { setLoginRole('student'); setUsername(''); setPassword(''); setError(''); }}
              className={`py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                loginRole === 'student' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GraduationCap className="w-4 h-4" /> Student
            </button>
            <button
              type="button"
              onClick={() => { setLoginRole('faculty'); setUsername(''); setPassword(''); setError(''); }}
              className={`py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                loginRole === 'faculty' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-4 h-4" /> Faculty
            </button>
            <button
              type="button"
              onClick={() => { setLoginRole('admin'); setUsername(''); setPassword(''); setError(''); }}
              className={`py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                loginRole === 'admin' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Shield className="w-4 h-4" /> Admin
            </button>
          </div>

          {resetNotice && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              {resetNotice}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {error}
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="relative">
              <User className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder={
                  loginRole === 'student'
                    ? 'Registration Number (e.g. 212301045)'
                    : loginRole === 'faculty'
                    ? 'Faculty ID (e.g. FAC101)'
                    : 'Authorized Admin Email'
                }
                required
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
              />
            </div>

            <div className="relative">
              <Lock className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Password"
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

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">
                {loginRole === 'admin' ? 'Restricted Admin Access' : 'Secure Campus Login'}
              </span>
              <button
                type="button"
                onClick={() => setResetNotice('Password recovery instructions can be requested from your role sign-in portal.')}
                className="text-blue-600 font-bold hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#2563EB] to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm shadow-lg shadow-blue-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
              ) : (
                <>
                  <span>Sign In as {loginRole.charAt(0).toUpperCase() + loginRole.slice(1)}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Footer switch */}
          {loginRole !== 'admin' ? (
            <div className="text-center pt-2 text-xs font-semibold text-slate-500">
              Don't have an account?{' '}
              <button onClick={() => navigate('/register')} className="text-[#2563EB] font-bold hover:underline cursor-pointer">
                Create {loginRole} account
              </button>
            </div>
          ) : (
            <div className="text-center pt-2 text-xs font-semibold text-slate-400">
              Admin accounts are authorized by SEC IT Services.
            </div>
          )}

        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-[1120px] w-full mx-auto text-center text-xs text-slate-500 py-4 mt-auto">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>
    </div>
  );
};
