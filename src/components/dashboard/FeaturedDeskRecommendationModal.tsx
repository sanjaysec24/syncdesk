import React, { useEffect } from 'react';
import { GroupTeam } from '../../types';
import { CoverBanner } from '../common/CoverBanner';
import { DeskIconBadge } from '../admin/DeskIconBadge';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  MapPin,
  Users,
  X
} from 'lucide-react';

interface FeaturedDeskRecommendationModalProps {
  isOpen: boolean;
  desks: GroupTeam[];
  pendingDeskIds: Set<string>;
  submittingDeskId: string | null;
  errorMessage?: string;
  onClearError?: () => void;
  onJoinDesk: (desk: GroupTeam) => Promise<void> | void;
  onExploreDesks: () => void;
  onMaybeLater: () => void;
}

export const FeaturedDeskRecommendationModal: React.FC<FeaturedDeskRecommendationModalProps> = ({
  isOpen,
  desks,
  pendingDeskIds,
  submittingDeskId,
  errorMessage,
  onClearError,
  onJoinDesk,
  onExploreDesks,
  onMaybeLater
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onMaybeLater();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onMaybeLater]);

  if (!isOpen || desks.length === 0) {
    return null;
  }

  const isTwoCards = desks.length >= 2;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 font-['Plus_Jakarta_Sans',sans-serif]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="featured-desk-popup-title"
      aria-describedby="featured-desk-popup-subtitle"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-xs transition-opacity"
        onClick={onMaybeLater}
        aria-hidden="true"
      />

      {/* Dialog Surface */}
      <div
        className={`relative z-10 w-full ${
          isTwoCards ? 'max-w-3xl' : 'max-w-lg'
        } max-h-[90vh] overflow-y-auto bg-white rounded-3xl shadow-2xl shadow-blue-950/15 border border-blue-100/80`}
      >
        {/* Soft Blue Gradient Header */}
        <div className="relative bg-gradient-to-br from-[#EFF6FF] via-[#F8FAFF] to-white px-6 pt-6 pb-5 sm:px-8 sm:pt-7 sm:pb-6 border-b border-blue-100/70">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5 pr-2">
              <p className="text-xs font-semibold text-[#2563EB]">
                Recommended Campus Workspaces
              </p>
              <h2
                id="featured-desk-popup-title"
                className="text-2xl sm:text-3xl font-extrabold text-[#14264B] tracking-tight text-balance"
              >
                Find Your Campus Desk!
              </h2>
              <p
                id="featured-desk-popup-subtitle"
                className="text-sm text-slate-600 leading-relaxed max-w-xl"
              >
                Discover a desk that matches your interests and get connected.
              </p>
            </div>

            <button
              type="button"
              onClick={onMaybeLater}
              aria-label="Close featured desks popup"
              className="w-10 h-10 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-white/90 border border-transparent hover:border-slate-200 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-6 sm:p-8 space-y-5 bg-white">
          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              {onClearError && (
                <button
                  type="button"
                  onClick={onClearError}
                  aria-label="Dismiss error message"
                  className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-100 transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Featured Desk Cards */}
          <div
            className={`grid gap-4 sm:gap-5 ${
              isTwoCards ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {desks.map(desk => {
              const policy = desk.joiningPolicy || 'open';
              const isApproval = policy === 'approval';
              const isPending = pendingDeskIds.has(desk.id);
              const isSubmitting = submittingDeskId === desk.id;
              const isAnySubmitting = Boolean(submittingDeskId);
              const memberCount =
                typeof desk.membersCount === 'number' && Number.isFinite(desk.membersCount)
                  ? desk.membersCount
                  : Array.isArray(desk.members)
                  ? desk.members.length
                  : 0;

              return (
                <article
                  key={desk.id}
                  className="bg-gradient-to-b from-white to-[#F8FAFF] rounded-2xl overflow-hidden border border-slate-200/90 hover:border-blue-300 shadow-sm hover:shadow-md hover:shadow-blue-950/5 transition-all flex flex-col justify-between"
                >
                  {desk.coverImage ? (
                    <CoverBanner
                      src={desk.coverImage}
                      alt={`${desk.name} banner`}
                      heightClass="h-28"
                    />
                  ) : null}

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-3.5">
                      {/* Icon + Policy */}
                      <div className="flex items-start justify-between gap-3">
                        <DeskIconBadge
                          name={desk.name}
                          avatar={desk.avatar}
                          iconKey={desk.iconKey}
                          sizeClass="w-12 h-12"
                          iconClass="w-6 h-6"
                        />

                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${
                            isPending
                              ? 'text-amber-700'
                              : isApproval
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {isPending || isApproval ? (
                            <Clock className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {isPending
                              ? 'Pending Approval'
                              : isApproval
                              ? 'Approval Required'
                              : 'Open Desk'}
                          </span>
                        </span>
                      </div>

                      {/* Metadata & Title & Description */}
                      <div className="space-y-1.5">
                        <div className="text-xs text-slate-500 font-medium truncate">
                          {desk.category}
                          {desk.department ? ` · ${desk.department}` : ''}
                        </div>
                        <h3 className="text-lg font-extrabold text-[#14264B] leading-snug line-clamp-1">
                          {desk.name}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-2">
                          {desk.description || desk.purpose}
                        </p>
                      </div>

                      {/* Relevant Desk Info */}
                      <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 font-medium">
                        <span className="inline-flex items-center gap-1.5 tabular-nums font-semibold text-slate-700">
                          <Users className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                          <span>
                            {memberCount} {memberCount === 1 ? 'Member' : 'Members'}
                          </span>
                        </span>

                        {desk.room && (
                          <span className="inline-flex items-center gap-1.5 truncate max-w-[160px]">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{desk.room}</span>
                          </span>
                        )}

                        {desk.meetingTime && (
                          <span className="inline-flex items-center gap-1.5 truncate max-w-[180px]">
                            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{desk.meetingTime}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Join Action */}
                    <div className="pt-3 border-t border-slate-100">
                      {isPending ? (
                        <button
                          type="button"
                          disabled
                          className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-not-allowed whitespace-nowrap"
                        >
                          <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>Pending Approval</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isAnySubmitting}
                          aria-label={
                            isApproval ? `Request to join ${desk.name}` : `Join ${desk.name}`
                          }
                          onClick={() => onJoinDesk(desk)}
                          className={`w-full min-h-[42px] px-4 py-2.5 rounded-xl font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 whitespace-nowrap ${
                            isApproval
                              ? 'bg-amber-500 hover:bg-amber-600 text-white'
                              : 'bg-[#2563EB] hover:bg-blue-700 text-white shadow-sm shadow-blue-600/20'
                          }`}
                        >
                          {isSubmitting ? (
                            <>
                              <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
                              <span>{isApproval ? 'Submitting...' : 'Joining...'}</span>
                            </>
                          ) : isApproval ? (
                            <>
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>Request to Join</span>
                            </>
                          ) : (
                            <>
                              <span>Join Desk</span>
                              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={onMaybeLater}
              disabled={Boolean(submittingDeskId)}
              className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              Maybe Later
            </button>

            <button
              type="button"
              onClick={onExploreDesks}
              disabled={Boolean(submittingDeskId)}
              className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#2563EB] border border-blue-200 font-bold text-xs sm:text-sm transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span>Explore Desks</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
