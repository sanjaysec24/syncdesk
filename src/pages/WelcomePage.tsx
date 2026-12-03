import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { BackgroundWaves } from '../components/welcome/BackgroundWaves';
import { RoleCard } from '../components/welcome/RoleCard';

export const WelcomePage: React.FC = () => {
  const { switchRole } = useApp();
  const navigate = useNavigate();

  const handleRoleSelect = (role: 'admin' | 'student' | 'faculty') => {
    switchRole(role);
    if (role === 'admin') navigate('/login/admin');
    else if (role === 'student') navigate('/login/student');
    else navigate('/login/faculty');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F3EEFF] via-[#FFFFFF] to-[#EEF2FF] flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Background Waves */}
      <BackgroundWaves />

      {/* Outer Container (max-width ~1120px) */}
      <div className="max-w-[1120px] w-full mx-auto space-y-6 my-auto">
        
        {/* Role Selection Section */}
        <section className="space-y-6 max-w-4xl mx-auto py-12">
          <div className="text-center space-y-2 mb-8">
            <h1 className="text-3xl sm:text-4xl font-black text-[#14264B] tracking-tight">
              Welcome to Sync Desk
            </h1>
            <p className="text-sm sm:text-base text-slate-500 font-medium">
              Choose how you're joining to get started
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <RoleCard
              role="admin"
              title="Admin"
              description="Create and manage desks, teams and timetables."
              onClick={() => handleRoleSelect('admin')}
            />
            <RoleCard
              role="student"
              title="Student"
              description="Join a desk and submit your timetable."
              onClick={() => handleRoleSelect('student')}
            />
            <RoleCard
              role="faculty"
              title="Faculty"
              description="Join a desk and submit your timetable."
              onClick={() => handleRoleSelect('faculty')}
            />
          </div>
        </section>

      </div>

      {/* 4. Minimal Footer */}
      <footer className="max-w-[1120px] w-full mx-auto text-center text-xs text-slate-500 py-4 mt-auto">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>
    </div>
  );
};
