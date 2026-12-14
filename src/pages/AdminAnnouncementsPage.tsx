import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  Edit3,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { announcementService, AnnouncementItem } from '../services/announcementService';
import { AdminLayout } from '../components/admin/AdminLayout';
import {
  isValidSnapshotDisplayName,
  resolveUserDisplayName,
  sanitizeFullNameInput
} from '../utils/userDisplayName';

export const AdminAnnouncementsPage: React.FC = () => {
  const { currentUser } = useApp();
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingItem, setEditingItem] = useState<AnnouncementItem | null>(null);

  const [titleInput, setTitleInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [categoryInput, setCategoryInput] = useState<AnnouncementItem['category']>('General');
  const [priorityInput, setPriorityInput] = useState<AnnouncementItem['priority']>('normal');
  const [audienceInput, setAudienceInput] = useState<AnnouncementItem['targetAudience']>('all');
  const [statusInput, setStatusInput] = useState<AnnouncementItem['status']>('published');

  const [processing, setProcessing] = useState(false);
  const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [deleteModal, setDeleteModal] = useState<{ open: boolean; item: AnnouncementItem | null }>({
    open: false,
    item: null
  });

  useEffect(() => {
    setLoading(true);
    setLoadError(null);

    const unsub = announcementService.subscribeToAnnouncements(
      items => {
        setAnnouncements(items);
        setLoading(false);
        setLoadError(null);
      },
      err => {
        setLoadError(err.message || 'Unable to load announcements.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [nonce]);

  const filteredAnnouncements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return announcements.filter(item => {
      const t = (item.title || '').toLowerCase();
      const d = (item.description || '').toLowerCase();
      if (q && !t.includes(q) && !d.includes(q)) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      return true;
    });
  }, [announcements, searchQuery, statusFilter, categoryFilter]);

  const openCreateModal = () => {
    setFormMode('create');
    setEditingItem(null);
    setTitleInput('');
    setDescInput('');
    setCategoryInput('General');
    setPriorityInput('normal');
    setAudienceInput('all');
    setStatusInput('published');
    setFormOpen(true);
  };

  const openEditModal = (item: AnnouncementItem) => {
    setFormMode('edit');
    setEditingItem(item);
    setTitleInput(item.title);
    setDescInput(item.description);
    setCategoryInput(item.category);
    setPriorityInput(item.priority);
    setAudienceInput(item.targetAudience);
    setStatusInput(item.status);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleInput.trim() || !descInput.trim() || processing) return;

    setProcessing(true);
    setActionBanner(null);

    try {
      const actorName = resolveUserDisplayName(currentUser, 'Administrator');
      if (formMode === 'create') {
        await announcementService.createAnnouncement(
          {
            title: titleInput.trim(),
            description: descInput.trim(),
            category: categoryInput,
            priority: priorityInput,
            targetAudience: audienceInput,
            status: statusInput
          },
          actorName
        );
        setActionBanner({
          type: 'success',
          text:
            statusInput === 'published'
              ? `Published announcement "${titleInput.trim()}".`
              : `Saved announcement "${titleInput.trim()}" as ${statusInput}.`
        });
      } else if (editingItem) {
        await announcementService.updateAnnouncement(
          editingItem.id,
          {
            title: titleInput.trim(),
            description: descInput.trim(),
            category: categoryInput,
            priority: priorityInput,
            targetAudience: audienceInput,
            status: statusInput
          },
          actorName
        );
        setActionBanner({ type: 'success', text: `Updated announcement "${titleInput.trim()}".` });
      }
      setFormOpen(false);
    } catch (err: any) {
      setActionBanner({ type: 'error', text: err?.message || 'Failed to save announcement.' });
    } finally {
      setProcessing(false);
    }
  };

  const handleQuickStatusChange = async (
    item: AnnouncementItem,
    nextStatus: AnnouncementItem['status']
  ) => {
    if (processing) return;
    setProcessing(true);
    setActionBanner(null);
    try {
      const actorName = resolveUserDisplayName(currentUser, 'Administrator');
      await announcementService.updateAnnouncement(
        item.id,
        { title: item.title, status: nextStatus },
        actorName
      );
      const verb =
        nextStatus === 'published'
          ? 'Published'
          : nextStatus === 'draft'
          ? 'Moved to draft'
          : 'Archived';
      setActionBanner({ type: 'success', text: `${verb}: "${item.title}".` });
    } catch (err: any) {
      setActionBanner({ type: 'error', text: err?.message || 'Failed to update announcement status.' });
    } finally {
      setProcessing(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteModal.item || processing) return;
    setProcessing(true);
    try {
      const actorName = resolveUserDisplayName(currentUser, 'Administrator');
      await announcementService.deleteAnnouncement(deleteModal.item.id, deleteModal.item.title, actorName);
      setActionBanner({ type: 'success', text: `Deleted announcement "${deleteModal.item.title}".` });
      setDeleteModal({ open: false, item: null });
    } catch (err: any) {
      setActionBanner({ type: 'error', text: err?.message || 'Failed to delete announcement.' });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <AdminLayout
      title="Announcements"
      subtitle="Saveetha Engineering College • Campus Broadcasts & Notices"
    >
      <div className="space-y-6">
        {/* Header */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#14264B] tracking-tight">
              Institutional Announcement Management
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Publish urgent notices, academic updates, and Idea Lab broadcasts visible to students and faculty.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold transition-colors inline-flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Announcement</span>
          </button>
        </section>

        {actionBanner && (
          <div
            className={`p-4 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-3 ${
              actionBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {actionBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{actionBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionBanner(null)}
              className="text-xs font-bold underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {loadError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-3">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => setNonce(n => n + 1)}
              className="px-3 py-1.5 rounded-lg bg-white border text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

        {/* Toolbar */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5 flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search announcements..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pl-10 pr-3 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
            />
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">All Categories</option>
              <option value="General">General</option>
              <option value="Academic">Academic</option>
              <option value="Idea Lab">Idea Lab</option>
              <option value="Placement">Placement</option>
              <option value="Urgent">Urgent</option>
            </select>
          </div>
        </div>

        {/* Announcements List */}
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map(i => (
              <div key={i} className="h-24 rounded-2xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : filteredAnnouncements.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-10 text-center space-y-3">
            <Megaphone className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-extrabold text-[#14264B]">No announcements found</h3>
            <p className="text-xs text-slate-500">Create the first announcement to broadcast updates to users.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAnnouncements.map(item => (
              <article
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        item.status === 'published'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : item.status === 'draft'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.status}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-[#2563EB] text-[10px] font-bold">
                      {item.category}
                    </span>
                    <span className="text-[11px] text-slate-400">Audience: {item.targetAudience}</span>
                  </div>

                  <h3 className="text-base font-extrabold text-[#14264B]">{item.title}</h3>
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{item.description}</p>

                  <div className="text-[11px] text-slate-400 flex items-center gap-2 pt-1">
                    <span>
                      By{' '}
                      {isValidSnapshotDisplayName(item.authorName)
                        ? sanitizeFullNameInput(item.authorName)
                        : 'Administrator'}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {new Date(item.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {item.status !== 'published' ? (
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => handleQuickStatusChange(item, 'published')}
                      className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Publish
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => handleQuickStatusChange(item, 'draft')}
                      className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Clock className="w-3.5 h-3.5" /> Unpublish
                    </button>
                  )}
                  {item.status !== 'archived' && (
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => handleQuickStatusChange(item, 'archived')}
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Archive className="w-3.5 h-3.5" /> Archive
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => openEditModal(item)}
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#14264B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => setDeleteModal({ open: true, item })}
                    className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setFormOpen(false)} />
          <div className="relative bg-white rounded-3xl shadow-xl border border-slate-100 max-w-lg w-full p-6 sm:p-7 space-y-5 z-10">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-[#14264B]">
                {formMode === 'create' ? 'Create Announcement' : 'Edit Announcement'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-700">Announcement Title</label>
                <input
                  type="text"
                  required
                  value={titleInput}
                  onChange={e => setTitleInput(e.target.value)}
                  placeholder="e.g., Idea Lab Special Workshop Registration Open"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-medium focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Category</label>
                  <select
                    value={categoryInput}
                    onChange={e => setCategoryInput(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-semibold focus:outline-none cursor-pointer"
                  >
                    <option value="General">General</option>
                    <option value="Academic">Academic</option>
                    <option value="Idea Lab">Idea Lab</option>
                    <option value="Placement">Placement</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Target Audience</label>
                  <select
                    value={audienceInput}
                    onChange={e => setAudienceInput(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-semibold focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Users</option>
                    <option value="students">Students Only</option>
                    <option value="faculty">Faculty Only</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Priority</label>
                  <select
                    value={priorityInput}
                    onChange={e => setPriorityInput(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-semibold focus:outline-none cursor-pointer"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Status</label>
                  <select
                    value={statusInput}
                    onChange={e => setStatusInput(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-semibold focus:outline-none cursor-pointer"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700">Announcement Description</label>
                <textarea
                  required
                  rows={4}
                  value={descInput}
                  onChange={e => setDescInput(e.target.value)}
                  placeholder="Provide complete details regarding the notice..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-medium focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processing}
                  className="px-5 py-2.5 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {processing ? 'Saving...' : formMode === 'create' ? 'Publish Announcement' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteModal.open && deleteModal.item && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setDeleteModal({ open: false, item: null })} />
          <div className="relative bg-white rounded-3xl shadow-xl border border-slate-100 max-w-md w-full p-6 text-center space-y-4 z-10">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-black text-[#14264B]">Delete Announcement?</h3>
            <p className="text-xs text-slate-600">
              Are you sure you want to delete &ldquo;{deleteModal.item.title}&rdquo;? This action cannot be undone.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteModal({ open: false, item: null })}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={handleDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {processing ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};
