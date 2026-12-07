import React from 'react';
import { AlertTriangle, Archive, CheckCircle2, RotateCcw, X } from 'lucide-react';
import { GroupTeam } from '../../types';

export type DeskConfirmActionType = 'soft_delete' | 'restore' | 'deactivate' | 'activate';

interface DeskConfirmDialogProps {
  isOpen: boolean;
  actionType: DeskConfirmActionType | null;
  desk: GroupTeam | null;
  processing: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}

export const DeskConfirmDialog: React.FC<DeskConfirmDialogProps> = ({
  isOpen,
  actionType,
  desk,
  processing,
  onCancel,
  onConfirm
}) => {
  if (!isOpen || !actionType || !desk) return null;

  const config: Record<
    DeskConfirmActionType,
    {
      title: string;
      confirmLabel: string;
      buttonClass: string;
      iconBg: string;
      icon: React.ComponentType<{ className?: string }>;
      summary: string;
      bullets: string[];
    }
  > = {
    soft_delete: {
      title: `Archive (Soft-Delete) "${desk.name}"?`,
      confirmLabel: 'Archive Desk',
      buttonClass: 'bg-rose-600 hover:bg-rose-700 text-white',
      iconBg: 'bg-rose-50 text-rose-600',
      icon: Archive,
      summary:
        'This performs a reversible soft deletion. The desk will never be permanently deleted from Firestore.',
      bullets: [
        'Hides the desk from Student and Faculty discovery and blocks new joins or requests.',
        'Preserves all existing memberships, pending requests, workspace chat, and group references.',
        'Preserves all historical activity logs and analytics. You can restore it anytime from Archived Desks.'
      ]
    },
    restore: {
      title: `Restore "${desk.name}"?`,
      confirmLabel: 'Restore Desk',
      buttonClass: 'bg-[#2563EB] hover:bg-blue-700 text-white',
      iconBg: 'bg-blue-50 text-[#2563EB]',
      icon: RotateCcw,
      summary: 'Clears the archived soft-deletion state while keeping historical records intact.',
      bullets: [
        desk.status !== 'inactive' && desk.isActive !== false
          ? 'Because this desk is marked Active, it will become visible in discovery again.'
          : 'Because this desk is marked Inactive, it will remain hidden until you activate it.',
        'All preserved memberships, requests, and workspace history remain attached.'
      ]
    },
    deactivate: {
      title: `Deactivate "${desk.name}"?`,
      confirmLabel: 'Deactivate Desk',
      buttonClass: 'bg-amber-600 hover:bg-amber-700 text-white',
      iconBg: 'bg-amber-50 text-amber-600',
      icon: AlertTriangle,
      summary: 'Temporarily hides this desk from Student and Faculty discovery and blocks new joins.',
      bullets: [
        'Existing active memberships, pending requests, and workspace history are preserved.',
        'Any featured placement is cleared while inactive and can be re-enabled upon reactivation.'
      ]
    },
    activate: {
      title: `Activate "${desk.name}"?`,
      confirmLabel: 'Activate Desk',
      buttonClass: 'bg-[#2563EB] hover:bg-blue-700 text-white',
      iconBg: 'bg-emerald-50 text-emerald-600',
      icon: CheckCircle2,
      summary: 'Restores active workspace visibility according to this desk’s joining policy.',
      bullets: [
        'Eligible Students and Faculty can discover and interact with this desk again.',
        'Existing memberships and workspace history remain preserved.'
      ]
    }
  };

  const current = config[actionType];
  const Icon = current.icon;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="desk-confirm-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
        <div className="p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${current.iconBg}`}>
                <Icon className="w-5 h-5" />
              </div>
              <h2 id="desk-confirm-title" className="text-base font-extrabold text-[#14264B]">
                {current.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onCancel}
              disabled={processing}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{current.summary}</p>

          <ul className="space-y-2 rounded-xl bg-slate-50 border border-slate-200/70 p-3.5 text-xs text-slate-600">
            {current.bullets.map(bullet => (
              <li key={bullet} className="flex items-start gap-2">
                <span className="text-slate-400 mt-0.5">•</span>
                <span>{bullet}</span>
              </li>
            ))}
          </ul>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              disabled={processing}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={processing}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${current.buttonClass}`}
            >
              {processing ? 'Processing...' : current.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
