import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Shield } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RoleCard } from '../components/welcome/RoleCard';
import {
  getSyncDeskAndroidApkUrl,
  isValidApkDownloadUrl,
  SYNC_DESK_ANDROID_APK_FILENAME,
  triggerAndroidApkDownload,
  verifyApkAvailability
} from '../config/androidApp';

export const WelcomePage: React.FC = () => {
  const { switchRole, isAuthenticated, currentUser, logout } = useApp();
  const navigate = useNavigate();
  const isNavigatingRef = useRef(false);
  const [navigatingRole, setNavigatingRole] = useState<'admin' | 'student' | 'faculty' | null>(null);
  const [checkingApk, setCheckingApk] = useState(false);
  const [apkError, setApkError] = useState<string | null>(null);

  const apkUrl = getSyncDeskAndroidApkUrl();
  const hasValidApkUrl = isValidApkDownloadUrl(apkUrl);

  useEffect(() => {
    if (!apkError) return;
    const timer = window.setTimeout(() => setApkError(null), 5000);
    return () => window.clearTimeout(timer);
  }, [apkError]);

  const handleRoleSelect = async (role: 'admin' | 'student' | 'faculty') => {
    if (isNavigatingRef.current) return;
    isNavigatingRef.current = true;
    setNavigatingRole(role);

    // If an existing session is authenticated with a DIFFERENT role (e.g. Admin when Student was chosen),
    // cleanly sign out first so the user starts with a clean slate in the selected portal.
    if (isAuthenticated && currentUser?.role && currentUser.role !== role) {
      try {
        await logout();
      } catch (err) {
        console.warn('Sign out on role switch warning:', err);
      }
    }

    switchRole(role);
    if (role === 'admin') navigate('/login/admin');
    else if (role === 'student') navigate('/login/student');
    else navigate('/login/faculty');
  };

  const handleAndroidDownload = async (e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault();
    if (checkingApk) return;

    setApkError(null);
    setCheckingApk(true);

    try {
      const availability = await verifyApkAvailability(apkUrl);
      if (!availability.available) {
        setApkError(availability.message);
        return;
      }

      const result = triggerAndroidApkDownload(availability.url);
      if (!result.started) {
        setApkError('Unable to download Sync Desk APK. Please try again.');
      }
    } finally {
      setCheckingApk(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Pure Bliss Decorative Floating Bubbles & Subtle Ambient Glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0" aria-hidden="true">
        {/* Top-left large partially cropped pastel blue & periwinkle bubble */}
        <div className="absolute -top-32 -left-24 w-[440px] h-[440px] rounded-full bg-[radial-gradient(circle_at_35%_32%,rgba(255,255,255,0.92)_0%,rgba(220,235,255,0.72)_46%,rgba(224,231,255,0.58)_72%,rgba(220,235,255,0.28)_88%,transparent_100%)] shadow-[inset_0_0_40px_rgba(255,255,255,0.9)] blur-[4px]" />

        {/* Top-right medium partially cropped pale lavender bubble */}
        <div className="absolute -top-20 -right-20 w-[360px] h-[360px] rounded-full bg-[radial-gradient(circle_at_34%_32%,rgba(255,255,255,0.92)_0%,rgba(233,223,255,0.74)_48%,rgba(224,231,255,0.54)_74%,rgba(233,223,255,0.26)_89%,transparent_100%)] shadow-[inset_0_0_36px_rgba(255,255,255,0.9)] blur-[4px]" />

        {/* Mid-left smaller floating pastel blue-lavender bubble */}
        <div className="absolute top-[42%] -left-10 sm:left-[4%] w-[160px] h-[160px] sm:w-[190px] sm:h-[190px] rounded-full bg-[radial-gradient(circle_at_32%_30%,rgba(255,255,255,0.95)_0%,rgba(220,235,255,0.68)_50%,rgba(233,223,255,0.46)_78%,transparent_100%)] shadow-[inset_0_0_24px_rgba(255,255,255,0.95)] blur-[3px]" />

        {/* Mid-right smaller delicate periwinkle-lavender bubble */}
        <div className="hidden sm:block absolute top-[32%] right-[5%] w-[135px] h-[135px] rounded-full bg-[radial-gradient(circle_at_32%_30%,rgba(255,255,255,0.95)_0%,rgba(233,223,255,0.70)_50%,rgba(220,235,255,0.45)_78%,transparent_100%)] shadow-[inset_0_0_22px_rgba(255,255,255,0.95)] blur-[3px]" />

        {/* Upper-left tiny floating accent bubble */}
        <div className="hidden md:block absolute top-[20%] left-[16%] w-[84px] h-[84px] rounded-full bg-[radial-gradient(circle_at_32%_30%,rgba(255,255,255,0.96)_0%,rgba(224,231,255,0.66)_54%,rgba(220,235,255,0.34)_82%,transparent_100%)] shadow-[inset_0_0_16px_rgba(255,255,255,0.95)] blur-[2px]" />

        {/* Bottom-right large partially cropped pastel lavender-periwinkle bubble */}
        <div className="absolute -bottom-32 -right-20 w-[440px] h-[440px] rounded-full bg-[radial-gradient(circle_at_35%_32%,rgba(255,255,255,0.92)_0%,rgba(233,223,255,0.72)_46%,rgba(220,235,255,0.56)_74%,rgba(224,231,255,0.28)_89%,transparent_100%)] shadow-[inset_0_0_40px_rgba(255,255,255,0.9)] blur-[4px]" />

        {/* Bottom-left medium partially cropped pastel blue bubble */}
        <div className="absolute -bottom-24 left-[6%] w-[290px] h-[290px] rounded-full bg-[radial-gradient(circle_at_35%_32%,rgba(255,255,255,0.94)_0%,rgba(220,235,255,0.74)_48%,rgba(224,231,255,0.52)_76%,rgba(220,235,255,0.22)_90%,transparent_100%)] shadow-[inset_0_0_32px_rgba(255,255,255,0.9)] blur-[4px]" />

        {/* Lower-right small floating soft blue bubble */}
        <div className="hidden md:block absolute bottom-[18%] right-[19%] w-[104px] h-[104px] rounded-full bg-[radial-gradient(circle_at_32%_30%,rgba(255,255,255,0.96)_0%,rgba(220,235,255,0.68)_52%,rgba(233,223,255,0.38)_82%,transparent_100%)] shadow-[inset_0_0_18px_rgba(255,255,255,0.95)] blur-[2px]" />
      </div>

      {/* Outer Container */}
      <div className="max-w-[1120px] w-full mx-auto space-y-6 my-auto relative z-10">
        
        {/* Official Three-Logo Institutional Header */}
        <header className="flex flex-wrap items-center justify-center gap-4 sm:gap-10 py-4 px-2 sm:px-6 mx-auto max-w-3xl">
          <img
            src="/sec.webp"
            alt="Saveetha Engineering College"
            width={2406}
            height={551}
            decoding="async"
            className="h-6 sm:h-11 w-auto object-contain shrink-0"
          />
          <img
            src="/sd.webp"
            alt="Sync Desk"
            width={1578}
            height={344}
            decoding="async"
            className="h-6 sm:h-11 w-auto object-contain shrink-0"
          />
          <img
            src="/il.webp"
            alt="AICTE Idea Lab"
            width={821}
            height={1277}
            decoding="async"
            className="h-9 sm:h-14 w-auto object-contain shrink-0"
          />
        </header>

        {/* Role Selection Section */}
        <section className="space-y-6 max-w-3xl mx-auto py-6">
          <div className="text-center space-y-2 mb-8">
            <h1 className="welcome-enter-heading text-3xl sm:text-4xl font-black text-[#14264B] tracking-tight">
              Welcome to Sync Desk
            </h1>
            <p className="welcome-enter-subtitle text-sm sm:text-base text-slate-500 font-medium">
              Choose how you&apos;re joining to get started
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch justify-center max-w-2xl mx-auto">
            <div className="welcome-enter-card-1 h-full">
              <RoleCard
                role="student"
                title="Student"
                description="Join a desk and submit your timetable."
                onClick={() => handleRoleSelect('student')}
                disabled={navigatingRole !== null}
              />
            </div>
            <div className="welcome-enter-card-2 h-full">
              <RoleCard
                role="faculty"
                title="Faculty"
                description="Join a desk and submit your timetable."
                onClick={() => handleRoleSelect('faculty')}
                disabled={navigatingRole !== null}
              />
            </div>
          </div>

          {/* Admin Access Link */}
          <div className="pt-4 text-center">
            <button
              type="button"
              onClick={() => handleRoleSelect('admin')}
              disabled={navigatingRole !== null}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-blue-50/80 hover:bg-blue-100/80 border border-blue-200/60 text-slate-700 text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer shadow-2xs hover:shadow-xs group"
            >
              <Shield className="w-4 h-4 text-[#2563EB] shrink-0" />
              <span>
                Are you an administrator?{' '}
                <span className="text-[#2563EB] font-bold group-hover:underline">
                  Access the Admin Panel →
                </span>
              </span>
            </button>
          </div>
        </section>

      </div>

      {/* Android APK Download Badge */}
      <div className="max-w-[1120px] w-full mx-auto flex flex-col items-center justify-center gap-2.5 pt-4 pb-1 relative z-10">
        {hasValidApkUrl ? (
          <a
            href={apkUrl}
            download={SYNC_DESK_ANDROID_APK_FILENAME}
            rel="noopener noreferrer"
            onClick={handleAndroidDownload}
            aria-busy={checkingApk}
            aria-label="Download Sync Desk for Android APK"
            className="group inline-flex items-center gap-2.5 sm:gap-3 rounded-full bg-[#090D16] hover:bg-[#111827] text-white px-5 py-2.5 sm:px-6 sm:py-3 border border-slate-800/90 hover:border-[#2563EB]/55 shadow-[0_10px_28px_-6px_rgba(37,99,235,0.38),0_4px_12px_-4px_rgba(15,23,42,0.28)] hover:shadow-[0_14px_34px_-6px_rgba(37,99,235,0.52)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
          >
            <svg
              viewBox="0 0 24 24"
              className="w-6 h-6 sm:w-7 sm:h-7 text-white shrink-0 transition-transform duration-200 group-hover:scale-105"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M17.523 15.3414C17.0434 15.3414 16.6524 14.9504 16.6524 14.4708C16.6524 13.9912 17.0434 13.6002 17.523 13.6002C18.0026 13.6002 18.3936 13.9912 18.3936 14.4708C18.3936 14.9504 18.0026 15.3414 17.523 15.3414ZM6.477 15.3414C5.9974 15.3414 5.6064 14.9504 5.6064 14.4708C5.6064 13.9912 5.9974 13.6002 6.477 13.6002C6.9566 13.6002 7.3476 13.9912 7.3476 14.4708C7.3476 14.9504 6.9566 15.3414 6.477 15.3414ZM17.856 10.2282L19.634 7.1482C19.749 6.9492 19.681 6.6942 19.482 6.5792C19.283 6.4642 19.028 6.5322 18.913 6.7312L17.107 9.8592C15.605 9.1742 13.868 8.7842 12 8.7842C10.132 8.7842 8.395 9.1742 6.893 9.8592L5.087 6.7312C4.972 6.5322 4.717 6.4642 4.518 6.5792C4.319 6.6942 4.251 6.9492 4.366 7.1482L6.144 10.2282C3.095 11.8832 1.044 14.9852 1 18.6002H23C22.956 14.9852 20.905 11.8832 17.856 10.2282Z" />
            </svg>
            <span className="flex flex-col items-start text-left leading-none">
              <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-300">
                DOWNLOAD FOR
              </span>
              <span className="text-sm sm:text-[15px] font-extrabold uppercase tracking-[0.06em] text-white mt-0.5">
                ANDROID
              </span>
            </span>
          </a>
        ) : (
          <button
            type="button"
            onClick={handleAndroidDownload}
            aria-label="Download Sync Desk for Android APK"
            className="group inline-flex items-center gap-2.5 sm:gap-3 rounded-full bg-[#090D16] hover:bg-[#111827] text-white px-5 py-2.5 sm:px-6 sm:py-3 border border-slate-800/90 hover:border-[#2563EB]/55 shadow-[0_10px_28px_-6px_rgba(37,99,235,0.38),0_4px_12px_-4px_rgba(15,23,42,0.28)] hover:shadow-[0_14px_34px_-6px_rgba(37,99,235,0.52)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
          >
            <svg
              viewBox="0 0 24 24"
              className="w-6 h-6 sm:w-7 sm:h-7 text-white shrink-0 transition-transform duration-200 group-hover:scale-105"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M17.523 15.3414C17.0434 15.3414 16.6524 14.9504 16.6524 14.4708C16.6524 13.9912 17.0434 13.6002 17.523 13.6002C18.0026 13.6002 18.3936 13.9912 18.3936 14.4708C18.3936 14.9504 18.0026 15.3414 17.523 15.3414ZM6.477 15.3414C5.9974 15.3414 5.6064 14.9504 5.6064 14.4708C5.6064 13.9912 5.9974 13.6002 6.477 13.6002C6.9566 13.6002 7.3476 13.9912 7.3476 14.4708C7.3476 14.9504 6.9566 15.3414 6.477 15.3414ZM17.856 10.2282L19.634 7.1482C19.749 6.9492 19.681 6.6942 19.482 6.5792C19.283 6.4642 19.028 6.5322 18.913 6.7312L17.107 9.8592C15.605 9.1742 13.868 8.7842 12 8.7842C10.132 8.7842 8.395 9.1742 6.893 9.8592L5.087 6.7312C4.972 6.5322 4.717 6.4642 4.518 6.5792C4.319 6.6942 4.251 6.9492 4.366 7.1482L6.144 10.2282C3.095 11.8832 1.044 14.9852 1 18.6002H23C22.956 14.9852 20.905 11.8832 17.856 10.2282Z" />
            </svg>
            <span className="flex flex-col items-start text-left leading-none">
              <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-300">
                DOWNLOAD FOR
              </span>
              <span className="text-sm sm:text-[15px] font-extrabold uppercase tracking-[0.06em] text-white mt-0.5">
                ANDROID
              </span>
            </span>
          </button>
        )}

        {apkError && (
          <div
            role="alert"
            aria-live="assertive"
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-3 py-1.5 text-xs font-semibold"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{apkError}</span>
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="max-w-[1120px] w-full mx-auto text-center text-[11px] sm:text-xs text-slate-500 py-4 relative z-10">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>
    </div>
  );
};
