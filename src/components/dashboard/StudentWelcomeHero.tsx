import React, { useState } from 'react';
import { ArrowRight, Calendar, GraduationCap, LayoutGrid } from 'lucide-react';
import { UserGender } from '../../types';
import { getStudentWelcomeTheme } from '../../utils/userGender';

interface StudentWelcomeHeroProps {
  studentName: string;
  gender?: UserGender;
  loadingGender?: boolean;
  onExploreDesks: () => void;
  onOpenTimetable: () => void;
}

export const StudentWelcomeHero: React.FC<StudentWelcomeHeroProps> = ({
  studentName,
  gender,
  loadingGender = false,
  onExploreDesks,
  onOpenTimetable
}) => {
  const [failedDesktopSrc, setFailedDesktopSrc] = useState<string | null>(null);
  const [failedMobileSrc, setFailedMobileSrc] = useState<string | null>(null);
  const displayName = (studentName || 'Student').trim() || 'Student';

  const theme = getStudentWelcomeTheme(gender, loadingGender);
  const showMobileImage = Boolean(theme.mobileImage && failedMobileSrc !== theme.mobileImage);
  const showDesktopImage = Boolean(theme.desktopImage && failedDesktopSrc !== theme.desktopImage);

  return (
    <section
      aria-labelledby="student-workspace-heading"
      data-welcome-theme={theme.gender || 'neutral'}
      className={`relative overflow-hidden rounded-[22px] md:rounded-[24px] border transition-colors duration-300 ${theme.shellClasses}`}
    >
      {/* ==================== MOBILE HERO (< 768px) ==================== */}
      <div
        className={`md:hidden relative min-h-[128px] py-3.5 px-3.5 min-[390px]:px-4 flex items-center overflow-hidden transition-colors duration-300 ${theme.mobileContainerClasses}`}
      >
        {showMobileImage && theme.mobileImage && (
          <img
            src={theme.mobileImage}
            alt=""
            aria-hidden="true"
            width={theme.mobileImageWidth}
            height={theme.mobileImageHeight}
            loading="eager"
            decoding="async"
            onError={() => setFailedMobileSrc(theme.mobileImage)}
            className="absolute inset-0 w-full h-full object-cover object-[90%_22%] select-none pointer-events-none"
          />
        )}

        {/* Left readability feather so heading & buttons stay crisp without covering character */}
        <div
          aria-hidden="true"
          className={`absolute inset-y-0 left-0 w-[64%] pointer-events-none ${theme.mobileFeatherClasses}`}
        />

        <div className="relative z-10 max-w-[66%] min-[390px]:max-w-[64%] space-y-2">
          <div
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold shadow-2xs w-fit ${theme.badgeClasses}`}
          >
            <GraduationCap className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Student Workspace</span>
          </div>

          <h2 className="text-[15px] min-[390px]:text-[17px] font-extrabold tracking-tight text-[#14264B] leading-[1.15]">
            Welcome back,{' '}
            <span className={`block ${theme.nameHighlightClass}`}>
              {displayName}!{' '}
              <span aria-hidden="true" className="inline-block">
                👋
              </span>
            </span>
          </h2>

          <div className="pt-0.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onExploreDesks}
              className={`px-2 py-1 rounded-lg font-bold text-[10px] inline-flex items-center justify-center gap-1 shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 ${theme.primaryButtonClasses}`}
            >
              <LayoutGrid className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
              <span>Explore Desks</span>
              <ArrowRight className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenTimetable}
              className={`px-2 py-1 rounded-lg font-bold text-[10px] inline-flex items-center justify-center gap-1 shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 ${theme.secondaryButtonClasses}`}
            >
              <Calendar className={`w-2.5 h-2.5 shrink-0 ${theme.secondaryIconClass}`} aria-hidden="true" />
              <span>Open Timetable</span>
            </button>
          </div>
        </div>
      </div>

      {/* ==================== DESKTOP HERO (>= 768px) ==================== */}
      <div className="hidden md:block relative">
        {showDesktopImage && theme.desktopImage && (
          <img
            src={theme.desktopImage}
            alt=""
            aria-hidden="true"
            width={theme.desktopImageWidth}
            height={theme.desktopImageHeight}
            loading="eager"
            decoding="async"
            onError={() => setFailedDesktopSrc(theme.desktopImage)}
            className="absolute inset-0 w-full h-full object-cover object-right select-none pointer-events-none"
          />
        )}

        <div
          aria-hidden="true"
          className={`lg:hidden absolute inset-y-0 left-0 w-3/4 pointer-events-none ${theme.tabletFeatherClasses}`}
        />

        <div className="relative z-10 flex flex-row items-center min-h-[236px] lg:min-h-[258px]">
          <div className="px-8 py-7 lg:px-10 lg:py-8 max-w-[58%] lg:max-w-[56%] space-y-3.5">
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold shadow-2xs w-fit ${theme.badgeClasses}`}
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Student Workspace</span>
            </div>

            <h1
              id="student-workspace-heading"
              className="text-3xl lg:text-[34px] font-extrabold tracking-tight text-[#14264B] leading-[1.15] [text-wrap:balance]"
            >
              Welcome back,{' '}
              <span className={theme.nameHighlightClass}>{displayName}!</span>{' '}
              <span aria-hidden="true" className="inline-block">
                👋
              </span>
            </h1>

            <p className="text-sm lg:text-[15px] text-slate-600 font-medium leading-relaxed max-w-xl">
              Your academic workspace to manage desks, timetables, and campus collaboration.
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onExploreDesks}
                className={`px-5 py-2.5 rounded-xl font-bold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${theme.primaryButtonClasses}`}
              >
                <LayoutGrid className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Explore Desks</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onOpenTimetable}
                className={`px-5 py-2.5 rounded-xl font-bold text-sm inline-flex items-center gap-2 shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${theme.secondaryButtonClasses}`}
              >
                <Calendar className={`w-4 h-4 shrink-0 ${theme.secondaryIconClass}`} aria-hidden="true" />
                <span>Open Timetable</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
