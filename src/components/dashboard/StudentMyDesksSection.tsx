import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Compass, Layers, Users } from 'lucide-react';
import { GroupTeam } from '../../types';
import { isSafeImageUrl, optimizeCloudinaryImageUrl } from '../../utils/cloudinaryMedia';
import { DeskIconBadge } from '../admin/DeskIconBadge';

interface StudentMyDesksSectionProps {
  desks: GroupTeam[];
  loading: boolean;
  onEnterDesk: (deskId: string) => void;
  onViewAllDesks: () => void;
}

const DeskPreviewMedia: React.FC<{ desk: GroupTeam; compactMobile?: boolean }> = ({
  desk,
  compactMobile = false
}) => {
  const [coverFailed, setCoverFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const coverSrc = optimizeCloudinaryImageUrl(desk.coverImage);
  const avatarSrc = optimizeCloudinaryImageUrl(desk.avatar);
  const hasCover = Boolean(coverSrc && isSafeImageUrl(coverSrc) && !coverFailed);
  const hasAvatar = Boolean(avatarSrc && isSafeImageUrl(avatarSrc) && !avatarFailed);

  useEffect(() => {
    setCoverFailed(false);
    setAvatarFailed(false);
  }, [coverSrc, avatarSrc]);

  return (
    <div
      className={`w-full bg-[#F4F7FC] border-b border-slate-200/70 overflow-hidden relative flex items-center justify-center shrink-0 ${
        compactMobile ? 'h-[82px]' : 'h-[88px]'
      }`}
    >
      {hasCover ? (
        <img
          src={coverSrc}
          alt={`${desk.name} banner`}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setCoverFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : hasAvatar ? (
        <img
          src={avatarSrc}
          alt={`${desk.name} logo`}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setAvatarFailed(true)}
          className={`w-full h-full object-contain bg-white ${compactMobile ? 'p-2.5' : 'p-2'}`}
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-[#EFF5FF] via-[#E5EEFF] to-[#DBEAFE] flex items-center justify-center">
          <DeskIconBadge
            name={desk.name}
            avatar={desk.avatar}
            iconKey={desk.iconKey}
            sizeClass={compactMobile ? 'w-11 h-11' : 'w-14 h-14'}
            iconClass={compactMobile ? 'w-5 h-5' : 'w-7 h-7'}
          />
        </div>
      )}
    </div>
  );
};

export const StudentMyDesksSection: React.FC<StudentMyDesksSectionProps> = ({
  desks,
  loading,
  onEnterDesk,
  onViewAllDesks
}) => {
  const carouselRef = useRef<HTMLDivElement>(null);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  useEffect(() => {
    if (activeSlideIndex >= desks.length && desks.length > 0) {
      setActiveSlideIndex(0);
    }
  }, [desks.length, activeSlideIndex]);

  const handleCarouselScroll = () => {
    const container = carouselRef.current;
    if (!container || desks.length <= 1) return;
    const firstCard = container.firstElementChild as HTMLElement | null;
    const stepWidth = firstCard ? firstCard.offsetWidth + 12 : container.clientWidth * 0.75;
    if (stepWidth <= 0) return;
    const nextIdx = Math.min(
      desks.length - 1,
      Math.max(0, Math.round(container.scrollLeft / stepWidth))
    );
    if (nextIdx !== activeSlideIndex) {
      setActiveSlideIndex(nextIdx);
    }
  };

  const scrollToSlide = (index: number) => {
    const container = carouselRef.current;
    if (!container) return;
    const targetCard = container.children[index] as HTMLElement | undefined;
    if (targetCard) {
      container.scrollTo({
        left: targetCard.offsetLeft - container.offsetLeft,
        behavior: 'smooth'
      });
      setActiveSlideIndex(index);
    }
  };

  const desktopSectionWidthClass =
    !loading && desks.length === 1
      ? 'md:max-w-[368px]'
      : !loading && desks.length === 2
      ? 'md:max-w-[680px]'
      : !loading && desks.length === 3
      ? 'md:max-w-[1000px]'
      : 'w-full';

  const desktopGridClass =
    desks.length === 1
      ? 'hidden md:flex md:justify-start'
      : desks.length === 2
      ? 'hidden md:grid md:grid-cols-2 gap-4'
      : desks.length === 3
      ? 'hidden md:grid md:grid-cols-2 lg:grid-cols-3 gap-4'
      : 'hidden md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4';

  return (
    <section
      aria-labelledby="my-desks-heading"
      className={`w-full ${desktopSectionWidthClass} bg-white rounded-[22px] md:rounded-[24px] border border-slate-200/80 shadow-[0_4px_20px_rgba(20,38,75,0.04)] p-4 sm:p-6 md:p-4 space-y-3.5 sm:space-y-4 md:space-y-3`}
    >
      {/* Header Row */}
      <div className="flex items-start sm:items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-blue-100 text-[#2563EB] flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4 md:w-[18px] md:h-[18px]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id="my-desks-heading"
              className="text-base sm:text-xl md:text-lg font-extrabold text-[#14264B] tracking-tight leading-snug"
            >
              My Desks
            </h2>
            <p className="text-[11px] sm:text-sm md:text-xs text-slate-500 leading-tight sm:leading-normal">
              Workspaces where you have active membership.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onViewAllDesks}
          className="text-xs sm:text-sm md:text-xs font-bold text-[#2563EB] hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors pt-0.5 sm:pt-0"
        >
          <span>View All Desks</span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </button>
      </div>

      {/* Desk Cards */}
      {loading ? (
        <>
          {/* Mobile Loading Skeleton */}
          <div className="md:hidden flex gap-3 overflow-hidden">
            {[0, 1].map(i => (
              <div
                key={i}
                className="w-[74%] min-w-[238px] h-[270px] shrink-0 rounded-2xl bg-slate-100/80 border border-slate-200/60 animate-pulse"
              />
            ))}
          </div>
          {/* Desktop Loading Skeleton */}
          <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {[0, 1, 2].map(i => (
              <div
                key={i}
                className="h-[238px] rounded-2xl bg-slate-100/80 border border-slate-200/60 animate-pulse"
              />
            ))}
          </div>
        </>
      ) : desks.length > 0 ? (
        <>
          {/* ==================== MOBILE HORIZONTAL CAROUSEL (< 768px) ==================== */}
          <div className="md:hidden space-y-2.5">
            <div
              ref={carouselRef}
              onScroll={handleCarouselScroll}
              className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {desks.map(desk => {
                const deptOrCategory = desk.department || desk.category || 'All Departments';
                return (
                  <article
                    key={desk.id}
                    className={`${
                      desks.length === 1 ? 'w-[84%] max-w-[290px]' : 'w-[74%] min-w-[236px] max-w-[266px]'
                    } snap-start shrink-0 rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(20,38,75,0.04)] overflow-hidden flex flex-col justify-between`}
                  >
                    <DeskPreviewMedia desk={desk} compactMobile />

                    <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <h3 className="text-[13.5px] font-extrabold text-[#14264B] leading-snug line-clamp-1">
                          {desk.name}
                        </h3>

                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EFF6FF] text-[#1E40AF] text-[10px] font-semibold max-w-full">
                          <Users className="w-3 h-3 text-[#2563EB] shrink-0" aria-hidden="true" />
                          <span className="truncate">{deptOrCategory}</span>
                        </div>

                        {desk.description && (
                          <p className="text-[11px] text-slate-600 leading-snug line-clamp-2">
                            {desk.description}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2 pt-0.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#14264B] tabular-nums whitespace-nowrap">
                            <Users className="w-3.5 h-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                            <span>
                              {desk.membersCount} {desk.membersCount === 1 ? 'Member' : 'Members'}
                            </span>
                          </span>

                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-[10px] font-bold whitespace-nowrap shrink-0">
                            <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600 shrink-0" aria-hidden="true" />
                            <span>Active</span>
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onEnterDesk(desk.id)}
                          className="w-full py-1.5 px-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                        >
                          <span>Enter Desk</span>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Pagination Indicator Dots */}
            {desks.length > 1 && (
              <div className="flex items-center justify-center gap-1.5 pt-0.5" aria-label="Desk carousel pagination">
                {desks.map((desk, idx) => {
                  const isActive = idx === activeSlideIndex;
                  return (
                    <button
                      key={desk.id}
                      type="button"
                      onClick={() => scrollToSlide(idx)}
                      aria-label={`View ${desk.name}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        isActive ? 'w-5 bg-[#2563EB]' : 'w-1.5 bg-slate-300'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>

          {/* ==================== DESKTOP COMPACT GRID (>= 768px) ==================== */}
          <div className={desktopGridClass}>
            {desks.map(desk => {
              const deptOrCategory =
                desk.department && desk.category && desk.department !== desk.category
                  ? `${desk.department} · ${desk.category}`
                  : desk.department || desk.category || 'All Departments';

              return (
                <article
                  key={desk.id}
                  className={`${
                    desks.length === 1 ? 'w-[320px] max-w-full' : 'w-full'
                  } rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_rgba(20,38,75,0.04)] hover:border-blue-300 hover:shadow-[0_6px_20px_rgba(37,99,235,0.08)] transition-all overflow-hidden flex flex-col`}
                >
                  <DeskPreviewMedia desk={desk} />

                  <div className="flex-1 min-h-0 p-3 flex flex-col justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span className="text-[11px] font-semibold text-[#1E40AF] truncate">
                          {deptOrCategory}
                        </span>

                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-[10.5px] font-bold whitespace-nowrap shrink-0">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" aria-hidden="true" />
                          <span>Active Member</span>
                        </span>
                      </div>

                      <h3 className="text-[15px] font-extrabold text-[#14264B] leading-snug line-clamp-1">
                        {desk.name}
                      </h3>

                      {desk.description && (
                        <p className="text-xs text-slate-600 leading-snug line-clamp-2">
                          {desk.description}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14264B] tabular-nums whitespace-nowrap">
                        <Users className="w-3.5 h-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                        <span>
                          {desk.membersCount} {desk.membersCount === 1 ? 'Member' : 'Members'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onEnterDesk(desk.id)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                      >
                        <span>Enter Desk</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      ) : (
        <div className="rounded-2xl border border-slate-200/80 bg-[#FAFBFD] p-6 sm:p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#2563EB] flex items-center justify-center mx-auto">
            <Layers className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base sm:text-lg font-extrabold text-[#14264B]">
              You haven&apos;t joined any desks yet.
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              Explore official campus desks below to join open workspaces or request access.
            </p>
          </div>
          <button
            type="button"
            onClick={onViewAllDesks}
            className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs sm:text-sm transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Explore Desks</span>
          </button>
        </div>
      )}
    </section>
  );
};
