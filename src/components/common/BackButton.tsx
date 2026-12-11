import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useNavigationHistory } from '../../context/NavigationHistoryContext';
import {
  isRootNoBackPath,
  isSafePreviousPathForSession,
  resolveDefaultFallbackPath
} from '../../config/navigation';

export interface BackButtonProps {
  fallbackPath?: string;
  label?: string;
  showLabel?: boolean;
  className?: string;
  onBeforeNavigate?: () => boolean | void;
}

export const BackButton: React.FC<BackButtonProps> = ({
  fallbackPath,
  label = 'Back',
  showLabel = true,
  className = '',
  onBeforeNavigate
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, isAuthenticated, verifiedAdminTier } = useApp();
  const { previousPath, hasInAppHistory } = useNavigationHistory();

  if (isRootNoBackPath(location.pathname)) {
    return null;
  }

  const handleBack = () => {
    // Allow pages with open modals/drawers to close the overlay before navigating away
    if (onBeforeNavigate) {
      const handled = onBeforeNavigate();
      if (handled === true) {
        return;
      }
    }

    const defaultFallback =
      fallbackPath ||
      resolveDefaultFallbackPath(
        location.pathname,
        isAuthenticated,
        currentUser.role,
        verifiedAdminTier
      );

    const historyIdx =
      typeof window !== 'undefined' && typeof window.history?.state?.idx === 'number'
        ? window.history.state.idx
        : 0;

    if (
      hasInAppHistory &&
      historyIdx > 0 &&
      previousPath &&
      isSafePreviousPathForSession(
        previousPath,
        location.pathname,
        isAuthenticated,
        currentUser.role,
        verifiedAdminTier,
        currentUser.onboardingCompleted,
        currentUser.profileCompleted
      )
    ) {
      navigate(-1);
      return;
    }

    navigate(defaultFallback, { replace: true });
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      aria-label={label || 'Go back'}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-[#14264B] hover:text-[#2563EB] font-bold text-xs border border-slate-200/90 shadow-2xs transition-colors cursor-pointer group whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${className}`}
    >
      <ArrowLeft className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#2563EB] group-hover:-translate-x-0.5 transition-transform shrink-0" />
      {showLabel && <span>{label}</span>}
    </button>
  );
};
