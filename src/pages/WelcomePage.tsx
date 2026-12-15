import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { RoleCard } from '../components/welcome/RoleCard';

export const WelcomePage: React.FC = () => {
  const { switchRole, isAuthenticated, currentUser, logout } = useApp();
  const navigate = useNavigate();
  const isNavigatingRef = useRef(false);
  const [navigatingRole, setNavigatingRole] = useState<'admin' | 'student' | 'faculty' | null>(null);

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
            src="/sec.png"
            alt="Saveetha Engineering College"
            className="h-6 sm:h-11 w-auto object-contain shrink-0"
          />
          <img
            src="/sd.png"
            alt="Sync Desk"
            className="h-6 sm:h-11 w-auto object-contain shrink-0"
          />
          <img
            src="/il.png"
            alt="AICTE Idea Lab"
            className="h-9 sm:h-14 w-auto object-contain shrink-0"
          />
        </header>

        {/* Role Selection Section */}
        <section className="space-y-6 max-w-4xl mx-auto py-6">
          <div className="text-center space-y-2 mb-8">
            <h1 className="welcome-enter-heading text-3xl sm:text-4xl font-black text-[#14264B] tracking-tight">
              Welcome to Sync Desk
            </h1>
            <p className="welcome-enter-subtitle text-sm sm:text-base text-slate-500 font-medium">
              Choose how you&apos;re joining to get started
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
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
            <div className="welcome-enter-card-3 h-full">
              <RoleCard
                role="admin"
                title="Admin"
                description="Create and manage desks, teams and timetables."
                onClick={() => handleRoleSelect('admin')}
                disabled={navigatingRole !== null}
              />
            </div>
          </div>
        </section>

      </div>

      {/* Footer */}
      <footer className="max-w-[1120px] w-full mx-auto text-center text-[11px] sm:text-xs text-slate-500 py-4 mt-auto relative z-10">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>
    </div>
  );
};

