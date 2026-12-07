import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const GlobalBackButton: React.FC<{ fallbackPath?: string }> = ({ fallbackPath }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useApp();

  const handleBack = () => {
    // If fallbackPath is provided or if at certain root pages, route accordingly
    if (fallbackPath) {
      navigate(fallbackPath);
      return;
    }

    const path = location.pathname;
    if (path === '/' || path === '/welcome' || path === '/login' || path === '/register') {
      navigate('/');
      return;
    }

    if (path.includes('/student/dashboard') || path.startsWith('/faculty') || path.startsWith('/admin')) {
      navigate('/');
      return;
    }

    // Otherwise go back in history
    navigate(-1);
  };

  // Do not show back button on landing / welcome page
  if (location.pathname === '/' || location.pathname === '/welcome') {
    return null;
  }

  return (
    <button
      onClick={handleBack}
      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/95 hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm shadow-xs border border-slate-200/80 transition-all cursor-pointer backdrop-blur-md group mb-4"
      aria-label="Go back"
    >
      <ArrowLeft className="w-4 h-4 text-slate-500 group-hover:-translate-x-0.5 transition-transform" />
      <span>Back</span>
    </button>
  );
};
