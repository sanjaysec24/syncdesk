import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, Star, X } from 'lucide-react';
import { GroupTeam } from '../../types';
import { getFeaturedOrderValue } from '../../services/deskService';
import { DeskIconBadge } from './DeskIconBadge';

interface FeaturedOrderModalProps {
  isOpen: boolean;
  featuredDesks: GroupTeam[];
  onClose: () => void;
  onSaveOrder: (items: Array<{ desk: GroupTeam; featuredOrder: number }>) => Promise<void>;
}

export const FeaturedOrderModal: React.FC<FeaturedOrderModalProps> = ({
  isOpen,
  featuredDesks,
  onClose,
  onSaveOrder
}) => {
  const [items, setItems] = useState<Array<{ desk: GroupTeam; orderInput: string }>>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setSaving(false);
    const sorted = [...featuredDesks].sort((a, b) => {
      const diff = getFeaturedOrderValue(a) - getFeaturedOrderValue(b);
      if (diff !== 0) return diff;
      return (a.name || '').localeCompare(b.name || '');
    });
    setItems(
      sorted.map((desk, idx) => ({
        desk,
        orderInput: String(
          typeof desk.featuredOrder === 'number' && Number.isFinite(desk.featuredOrder)
            ? desk.featuredOrder
            : idx + 1
        )
      }))
    );
  }, [isOpen, featuredDesks]);

  if (!isOpen) return null;

  const moveItem = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    setItems(next.map((entry, idx) => ({ ...entry, orderInput: String(idx + 1) })));
    setError('');
  };

  const handleSave = async () => {
    if (saving) return;
    setError('');

    const parsed: Array<{ desk: GroupTeam; featuredOrder: number }> = [];
    for (const entry of items) {
      const raw = entry.orderInput.trim();
      if (!/^\d+$/.test(raw)) {
        setError(`Featured order for "${entry.desk.name}" must be a non-negative integer.`);
        return;
      }
      parsed.push({
        desk: entry.desk,
        featuredOrder: Number.parseInt(raw, 10)
      });
    }

    setSaving(true);
    try {
      await onSaveOrder(parsed);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to save featured desk order.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="featured-order-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div>
            <h2 id="featured-order-title" className="text-lg font-extrabold text-[#14264B] flex items-center gap-2">
              <Star className="w-4 h-4 text-[#2563EB]" />
              <span>Featured Desks & Display Order</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Only active, non-deleted desks appear here. The top 3 ordered desks populate Faculty Featured Discovery.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No active official desks are currently marked as featured. Edit a desk or toggle Featured on any active desk.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
              {items.map((entry, idx) => (
                <div key={entry.desk.id} className="px-4 py-3 flex items-center justify-between gap-3 bg-white">
                  <div className="flex items-center gap-3 min-w-0">
                    <DeskIconBadge
                      name={entry.desk.name}
                      avatar={entry.desk.avatar}
                      iconKey={entry.desk.iconKey}
                      sizeClass="w-9 h-9"
                      iconClass="w-4 h-4"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#14264B] truncate">{entry.desk.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {entry.desk.category}
                        {idx < 3 ? ' · Eligible for Top 3 Faculty Featured' : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      aria-label={`Order for ${entry.desk.name}`}
                      value={entry.orderInput}
                      onChange={e => {
                        const val = e.target.value;
                        setItems(prev =>
                          prev.map((row, rIdx) => (rIdx === idx ? { ...row, orderInput: val } : row))
                        );
                      }}
                      className="w-16 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-bold text-[#14264B] tabular-nums text-center"
                    />
                    <button
                      type="button"
                      onClick={() => moveItem(idx, -1)}
                      disabled={idx === 0 || saving}
                      aria-label={`Move ${entry.desk.name} up`}
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(idx, 1)}
                      disabled={idx === items.length - 1 || saving}
                      aria-label={`Move ${entry.desk.name} down`}
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
          >
            Cancel
          </button>
          {items.length > 0 && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving Order...' : 'Save Featured Order'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
