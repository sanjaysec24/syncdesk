import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Trash2,
  X
} from 'lucide-react';
import { GroupAnnouncement, GroupTeam } from '../../types';
import { GroupActor, groupService } from '../../services/groupService';
import { useUserProfilesMap } from '../../hooks/useUserProfilesMap';
import { resolveNameByUid } from '../../utils/userDisplayName';

interface GroupAnnouncementsTabProps {
  group: GroupTeam;
  deskId: string;
  canManage: boolean;
  isGroupMember: boolean;
  isGroupActive: boolean;
  actor: GroupActor;
  onStatusBanner: (banner: { type: 'success' | 'error'; text: string }) => void;
}

const PRIORITY_STYLES: Record<GroupAnnouncement['priority'], string> = {
  normal: 'bg-blue-50 text-blue-700 border-blue-200',
  important: 'bg-amber-50 text-amber-800 border-amber-200',
  urgent: 'bg-rose-50 text-rose-700 border-rose-200'
};

export const GroupAnnouncementsTab: React.FC<GroupAnnouncementsTabProps> = ({
  group,
  deskId,
  canManage,
  isGroupMember,
  isGroupActive,
  actor,
  onStatusBanner
}) => {
  const [announcements, setAnnouncements] = useState<GroupAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);

  const authorUids = useMemo(() => announcements.map(a => a.createdBy), [announcements]);
  const profilesMap = useUserProfilesMap(authorUids);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GroupAnnouncement | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState<GroupAnnouncement['priority']>('normal');
  const [pinned, setPinned] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!group.id || !isGroupMember) {
      setAnnouncements([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    const unsub = groupService.subscribeToGroupAnnouncements(
      group.id,
      list => {
        setAnnouncements(list);
        setLoading(false);
      },
      err => {
        setError(err?.message || 'Unable to load group announcements.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [group.id, isGroupMember, retryNonce]);

  const openCreateModal = () => {
    setEditing(null);
    setTitle('');
    setContent('');
    setPriority('normal');
    setPinned(false);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (item: GroupAnnouncement) => {
    setEditing(item);
    setTitle(item.title);
    setContent(item.content);
    setPriority(item.priority || 'normal');
    setPinned(Boolean(item.pinned));
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError('');

    if (!title.trim() || !content.trim()) {
      setFormError('Title and announcement message are required.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await groupService.updateGroupAnnouncement({
          groupId: group.id,
          deskId,
          announcementId: editing.id,
          title: title.trim(),
          content: content.trim(),
          priority,
          pinned,
          actor
        });
        onStatusBanner({ type: 'success', text: `Updated announcement "${title.trim()}".` });
      } else {
        await groupService.createGroupAnnouncement({
          groupId: group.id,
          deskId,
          title: title.trim(),
          content: content.trim(),
          priority,
          pinned,
          actor
        });
        onStatusBanner({ type: 'success', text: `Posted announcement "${title.trim()}".` });
      }
      setModalOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to save announcement.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: GroupAnnouncement) => {
    if (deletingId) return;
    setDeletingId(item.id);
    try {
      await groupService.deleteGroupAnnouncement({
        groupId: group.id,
        deskId,
        announcementId: item.id,
        title: item.title,
        actor
      });
      setConfirmDeleteId(null);
      onStatusBanner({ type: 'success', text: `Deleted announcement "${item.title}".` });
    } catch (err: any) {
      onStatusBanner({ type: 'error', text: err?.message || 'Unable to delete announcement.' });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="bg-white rounded-[24px] p-5 sm:p-8 shadow-sm border border-slate-200/80 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-black text-[#101B45]">
            Announcements ({announcements.length})
          </h3>
          <p className="text-xs text-slate-500 font-medium">
            Official updates and milestone reminders posted by the Group Leader.
          </p>
        </div>

        {canManage && isGroupActive && (
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold text-xs shadow-md shadow-blue-500/20 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Post Announcement</span>
          </button>
        )}
      </div>

      {!isGroupMember ? (
        <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200/80 text-center space-y-2">
          <Bell className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            Join this group to view internal team announcements.
          </p>
        </div>
      ) : loading ? (
        <div className="space-y-3">
          <div className="h-24 rounded-2xl bg-slate-100 animate-pulse" />
          <div className="h-24 rounded-2xl bg-slate-100 animate-pulse" />
        </div>
      ) : error ? (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setRetryNonce(n => n + 1)}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      ) : announcements.length === 0 ? (
        <div className="p-10 rounded-2xl bg-slate-50 border border-slate-200/70 text-center space-y-2">
          <Megaphone className="w-9 h-9 text-slate-400 mx-auto" />
          <h4 className="text-sm font-extrabold text-slate-800">No group announcements yet</h4>
          <p className="text-xs text-slate-500">
            {canManage
              ? 'Post a pinned milestone, lab meeting reminder, or deadline for your team.'
              : 'Your Group Leader has not posted any announcements yet.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {announcements.map(item => (
            <div
              key={item.id}
              className="p-5 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                        PRIORITY_STYLES[item.priority || 'normal']
                      }`}
                    >
                      {item.priority}
                    </span>
                    {item.pinned && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-extrabold">
                        <Pin className="w-3 h-3" />
                        <span>Pinned</span>
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm sm:text-base font-black text-slate-900">{item.title}</h4>
                </div>

                {canManage && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                      aria-label={`Edit ${item.title}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDeleteId(confirmDeleteId === item.id ? null : item.id)
                      }
                      className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 cursor-pointer"
                      aria-label={`Delete ${item.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {item.content}
              </p>

              <div className="text-[11px] text-slate-500 font-semibold">
                Posted by {resolveNameByUid(item.createdBy, profilesMap, item.createdByName, 'User')} •{' '}
                {item.createdAt
                  ? new Date(item.createdAt).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })
                  : 'Just now'}
              </div>

              {confirmDeleteId === item.id && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-rose-900">Delete this announcement?</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-3 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => handleDelete(item)}
                      className="px-3.5 py-1 rounded-lg bg-rose-600 text-white font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      {deletingId === item.id ? 'Deleting...' : 'Confirm Delete'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !saving && setModalOpen(false)}
        >
          <div
            className="bg-white rounded-[28px] border border-slate-200 shadow-2xl max-w-lg w-full p-6 sm:p-8 space-y-5"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-black text-slate-900">
                {editing ? 'Edit Announcement' : 'Post Group Announcement'}
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="e.g. Lab Prototype Check-in Tomorrow"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-sm font-semibold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={e => setPriority(e.target.value as GroupAnnouncement['priority'])}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-sm font-semibold text-slate-900 cursor-pointer"
                  >
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer self-end">
                  <input
                    type="checkbox"
                    checked={pinned}
                    onChange={e => setPinned(e.target.checked)}
                    className="w-4 h-4 accent-[#2563EB]"
                  />
                  <span className="text-xs font-extrabold text-slate-800">Pin to top</span>
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                  Message
                </label>
                <textarea
                  rows={4}
                  required
                  value={content}
                  onChange={e => setContent(e.target.value)}
                  placeholder="Share schedule updates, action items, or lab notes..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-sm font-semibold text-slate-900"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-extrabold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-extrabold shadow-md cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Publish Announcement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
