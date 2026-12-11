import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Crown,
  LogOut,
  Save,
  Shield,
  Upload
} from 'lucide-react';
import { GroupTeam, User } from '../../types';
import { auth } from '../../lib/firebase';
import { DESK_CATEGORIES } from '../../services/deskService';
import { cloudinaryService } from '../../services';
import { GroupActor, groupService } from '../../services/groupService';
import {
  getLeaveGroupError,
  isGroupArchivedOrSuspended,
  isSafeExternalUrl
} from '../../utils/groupGovernance';
import { GroupAvatarBadge } from './GroupAvatarBadge';

interface GroupSettingsTabProps {
  group: GroupTeam;
  deskName: string;
  currentUser: User;
  memberUsers: User[];
  canManage: boolean;
  isLeader: boolean;
  isMember: boolean;
  actor: GroupActor;
  onStatusBanner: (banner: { type: 'success' | 'error'; text: string }) => void;
  onLeftGroup: () => void;
}

export const GroupSettingsTab: React.FC<GroupSettingsTabProps> = ({
  group,
  deskName,
  currentUser,
  memberUsers,
  canManage,
  isLeader,
  isMember,
  actor,
  onStatusBanner,
  onLeftGroup
}) => {
  const [name, setName] = useState(group.name || '');
  const [category, setCategory] = useState<GroupTeam['category']>(
    group.category || 'AICTE Idea Lab'
  );
  const [purpose, setPurpose] = useState(group.purpose || '');
  const [description, setDescription] = useState(group.description || '');
  const [meetingTime, setMeetingTime] = useState(group.meetingTime || '');
  const [room, setRoom] = useState(group.room || '');
  const [avatar, setAvatar] = useState(group.avatar || '');
  const [joiningPolicy, setJoiningPolicy] = useState<'open' | 'approval' | 'restricted'>(
    group.joiningPolicy || 'approval'
  );
  const [allowMemberInvites, setAllowMemberInvites] = useState(
    Boolean(group.allowMemberInvites)
  );
  const [visibility, setVisibility] = useState<'desk' | 'private'>(group.visibility || 'desk');

  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const [nextLeaderUid, setNextLeaderUid] = useState('');
  const [confirmTransfer, setConfirmTransfer] = useState(false);
  const [transferring, setTransferring] = useState(false);

  const [confirmArchive, setConfirmArchive] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setName(group.name || '');
    setCategory(group.category || 'AICTE Idea Lab');
    setPurpose(group.purpose || '');
    setDescription(group.description || '');
    setMeetingTime(group.meetingTime || '');
    setRoom(group.room || '');
    setAvatar(group.avatar || '');
    setJoiningPolicy(group.joiningPolicy || 'approval');
    setAllowMemberInvites(Boolean(group.allowMemberInvites));
    setVisibility(group.visibility || 'desk');
  }, [group]);

  const activeUid = auth.currentUser?.uid || currentUser.id;
  const otherMembers = memberUsers.filter(m => m.id !== group.leaderId);
  const leaveBlockedMessage = getLeaveGroupError(group, activeUid);
  const isArchived = isGroupArchivedOrSuspended(group);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploadingImage) return;

    setUploadingImage(true);
    setUploadProgress(0);
    try {
      const result = await cloudinaryService.uploadImage(file, {
        folder: `groups/${group.id}/avatar`,
        onProgress: pct => setUploadProgress(pct)
      });
      setAvatar(result.secureUrl);
      onStatusBanner({
        type: 'success',
        text: 'Group image uploaded to Cloudinary. Click Save Settings to apply.'
      });
    } catch (err: any) {
      onStatusBanner({
        type: 'error',
        text: err?.message || 'Unable to upload group image.'
      });
    } finally {
      setUploadingImage(false);
      setUploadProgress(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || saving || uploadingImage) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      onStatusBanner({ type: 'error', text: 'Group name cannot be empty.' });
      return;
    }
    if (avatar.trim() && !isSafeExternalUrl(avatar)) {
      onStatusBanner({ type: 'error', text: 'Group image URL must start with https:// or /.' });
      return;
    }

    setSaving(true);
    try {
      await groupService.updateGroup(
        group.id,
        {
          name: trimmedName,
          category,
          purpose: purpose.trim(),
          description: description.trim(),
          meetingTime: meetingTime.trim(),
          room: room.trim(),
          avatar: avatar.trim(),
          joiningPolicy,
          allowMemberInvites,
          visibility
        },
        actor
      );
      onStatusBanner({ type: 'success', text: 'Group details and permissions updated.' });
    } catch (err: any) {
      onStatusBanner({
        type: 'error',
        text: err?.message || 'Unable to save group settings.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTransferLeadership = async () => {
    if (!nextLeaderUid || transferring) return;
    const target = otherMembers.find(m => m.id === nextLeaderUid);
    if (!target) return;

    setTransferring(true);
    try {
      await groupService.transferGroupLeadership({
        groupId: group.id,
        nextLeaderUid: target.id,
        nextLeaderName: target.name,
        actor
      });
      setConfirmTransfer(false);
      setNextLeaderUid('');
      onStatusBanner({
        type: 'success',
        text: `Leadership transferred to ${target.name}.`
      });
    } catch (err: any) {
      onStatusBanner({
        type: 'error',
        text: err?.message || 'Unable to transfer leadership.'
      });
    } finally {
      setTransferring(false);
    }
  };

  const handleArchiveGroup = async () => {
    if (archiving) return;
    setArchiving(true);
    try {
      await groupService.archiveGroup({ groupId: group.id, actor });
      setConfirmArchive(false);
      onStatusBanner({ type: 'success', text: `Group "${group.name}" has been archived.` });
    } catch (err: any) {
      onStatusBanner({ type: 'error', text: err?.message || 'Unable to archive group.' });
    } finally {
      setArchiving(false);
    }
  };

  const handleLeaveGroup = async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      await groupService.leaveGroup(group.id, activeUid, actor);
      setConfirmLeave(false);
      onLeftGroup();
    } catch (err: any) {
      onStatusBanner({ type: 'error', text: err?.message || 'Unable to leave group.' });
      setLeaving(false);
    }
  };

  if (!canManage) {
    return (
      <div className="bg-white rounded-[24px] p-5 sm:p-8 shadow-sm border border-slate-200/80 space-y-6">
        <div className="space-y-1">
          <h3 className="text-lg font-black text-[#101B45]">Group Details & Membership</h3>
          <p className="text-xs text-slate-500 font-medium">
            Group metadata and membership permissions are managed by the Group Leader and Administrators.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
            <div className="font-bold text-slate-400 uppercase text-[10px]">Parent Desk</div>
            <div className="font-extrabold text-slate-900">{deskName}</div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
            <div className="font-bold text-slate-400 uppercase text-[10px]">Joining Policy</div>
            <div className="font-extrabold text-slate-900 capitalize">{group.joiningPolicy || 'approval'}</div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
            <div className="font-bold text-slate-400 uppercase text-[10px]">Member Invites</div>
            <div className="font-extrabold text-slate-900">
              {group.allowMemberInvites ? 'Members may invite Desk peers' : 'Group Leader only'}
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
            <div className="font-bold text-slate-400 uppercase text-[10px]">Visibility</div>
            <div className="font-extrabold text-slate-900">
              {group.visibility === 'private' ? 'Private (Members only)' : `Visible in ${deskName}`}
            </div>
          </div>
        </div>

        {isMember && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            {!confirmLeave ? (
              <button
                type="button"
                disabled={Boolean(leaveBlockedMessage)}
                onClick={() => setConfirmLeave(true)}
                className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <LogOut className="w-4 h-4" />
                <span>Leave Group</span>
              </button>
            ) : (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-xs font-bold text-rose-900">
                  Leave {group.name}? Your parent Desk membership ({deskName}) will stay intact.
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={leaving}
                    onClick={() => setConfirmLeave(false)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={leaving}
                    onClick={handleLeaveGroup}
                    className="px-4 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {leaving ? 'Leaving...' : 'Confirm Leave'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSaveSettings}
        className="bg-white rounded-[24px] p-5 sm:p-8 shadow-sm border border-slate-200/80 space-y-6"
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-lg font-black text-[#101B45]">Group Metadata & Permissions</h3>
            <p className="text-xs text-slate-500 font-medium">
              Manage identity, image, joining policy, and visibility inside {deskName}.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-extrabold uppercase">
            {isLeader ? 'Group Leader Control' : 'Admin Override'}
          </span>
        </div>

        {/* Image Upload & Preview */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <GroupAvatarBadge
            name={name || group.name}
            avatar={avatar}
            category={category}
            sizeClass="w-16 h-16"
            iconClass="w-7 h-7"
          />
          <div className="flex-1 w-full space-y-2">
            <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
              Group Image (Cloudinary Upload or HTTPS URL)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={avatar}
                onChange={e => setAvatar(e.target.value)}
                placeholder="Optional image URL (https://...)"
                className="flex-1 bg-white border border-slate-200 rounded-xl py-2 px-3 text-xs font-semibold text-slate-900"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleImageUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingImage || saving}
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingImage ? `Uploading ${uploadProgress ?? 0}%` : 'Upload Image'}</span>
              </button>
              {avatar && (
                <button
                  type="button"
                  onClick={() => setAvatar('')}
                  className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Use Icon
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
              Group Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-sm font-semibold text-slate-900"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
              Category
            </label>
            <select
              value={category}
              onChange={e => setCategory(e.target.value as GroupTeam['category'])}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-sm font-semibold text-slate-900 cursor-pointer"
            >
              {DESK_CATEGORIES.map(cat => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
              Meeting Time
            </label>
            <input
              type="text"
              value={meetingTime}
              onChange={e => setMeetingTime(e.target.value)}
              placeholder="e.g. Wednesdays 03:00 PM"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-sm font-semibold text-slate-900"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
              Workspace Room / Lab
            </label>
            <input
              type="text"
              value={room}
              onChange={e => setRoom(e.target.value)}
              placeholder="e.g. Idea Lab Pod 1"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-sm font-semibold text-slate-900"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
              Purpose / Objective
            </label>
            <input
              type="text"
              value={purpose}
              onChange={e => setPurpose(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-sm font-semibold text-slate-900"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-sm font-semibold text-slate-900"
            />
          </div>
        </div>

        {/* Access & Invite Policies */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
              Joining Policy
            </label>
            <select
              value={joiningPolicy}
              onChange={e =>
                setJoiningPolicy(e.target.value as 'open' | 'approval' | 'restricted')
              }
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-extrabold text-slate-900 cursor-pointer"
            >
              <option value="open">Open to Desk Members</option>
              <option value="approval">Leader / Approval Only</option>
              <option value="restricted">Restricted (Invite Only)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
              Visibility
            </label>
            <select
              value={visibility}
              onChange={e => setVisibility(e.target.value as 'desk' | 'private')}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-extrabold text-slate-900 cursor-pointer"
            >
              <option value="desk">Visible in {deskName}</option>
              <option value="private">Private (Members Only)</option>
            </select>
          </div>

          <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer self-end">
            <span className="text-xs font-extrabold text-slate-800">Allow Member Invites</span>
            <input
              type="checkbox"
              checked={allowMemberInvites}
              onChange={e => setAllowMemberInvites(e.target.checked)}
              className="w-4 h-4 accent-[#2563EB]"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || uploadingImage}
            className="px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-extrabold shadow-md shadow-blue-500/20 inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving Settings...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>

      {/* Transfer Leadership */}
      <div className="bg-white rounded-[24px] p-5 sm:p-8 shadow-sm border border-slate-200/80 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-base font-black text-[#101B45]">Transfer Group Leadership</h4>
            <p className="text-xs text-slate-500 font-medium">
              Promote another active group member to Group Leader. As current Leader, you must transfer leadership before leaving the group.
            </p>
          </div>
        </div>

        {otherMembers.length === 0 ? (
          <p className="text-xs font-semibold text-slate-500 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
            Add another member from {deskName} first before transferring leadership.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <select
                value={nextLeaderUid}
                onChange={e => {
                  setNextLeaderUid(e.target.value);
                  setConfirmTransfer(false);
                }}
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-bold text-slate-900 cursor-pointer"
              >
                <option value="">Select a group member...</option>
                {otherMembers.map(m => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!nextLeaderUid || transferring}
                onClick={() => setConfirmTransfer(true)}
                className="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                Transfer Leadership
              </button>
            </div>

            {confirmTransfer && nextLeaderUid && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <span className="font-bold text-amber-950">
                  Confirm transferring Group Leader permissions to{' '}
                  {otherMembers.find(m => m.id === nextLeaderUid)?.name}?
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmTransfer(false)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={transferring}
                    onClick={handleTransferLeadership}
                    className="px-4 py-1.5 rounded-lg bg-amber-600 text-white font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {transferring ? 'Transferring...' : 'Confirm Transfer'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Archive / Deactivate Group */}
      {!isArchived && (
        <div className="bg-white rounded-[24px] p-5 sm:p-8 shadow-sm border border-rose-200/80 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-base font-black text-rose-950">Archive Group</h4>
              <p className="text-xs text-slate-600 font-medium">
                Archiving freezes new messages, project uploads, and new joins while preserving history.
              </p>
            </div>
          </div>

          {!confirmArchive ? (
            <button
              type="button"
              onClick={() => setConfirmArchive(true)}
              className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <Shield className="w-4 h-4" />
              <span>Archive Group</span>
            </button>
          ) : (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-2 text-rose-900 font-bold">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>Are you sure you want to archive {group.name}?</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={archiving}
                  onClick={() => setConfirmArchive(false)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={archiving}
                  onClick={handleArchiveGroup}
                  className="px-4 py-1.5 rounded-lg bg-rose-600 text-white font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {archiving ? 'Archiving...' : 'Confirm Archive'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
