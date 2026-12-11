import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Upload, X } from 'lucide-react';
import { DeskIconKey, GroupTeam } from '../../types';
import {
  DESK_CATEGORIES,
  DeskFormPayload,
  deskService,
  isSoftDeletedDesk,
  isValidDeskImageUrl
} from '../../services/deskService';
import { DESK_ICON_OPTIONS, DeskIconBadge } from './DeskIconBadge';

interface DeskFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialDesk: GroupTeam | null;
  existingDesks: GroupTeam[];
  suggestedFeaturedOrder: number;
  onClose: () => void;
  onSubmit: (payload: DeskFormPayload) => Promise<void>;
}

const JOINING_POLICY_OPTIONS: Array<{
  value: 'open' | 'approval' | 'restricted';
  codeLabel: string;
  title: string;
  description: string;
}> = [
  {
    value: 'open',
    codeLabel: 'OPEN',
    title: 'Open Joining',
    description: 'Students and Faculty can join immediately under existing eligibility rules.'
  },
  {
    value: 'approval',
    codeLabel: 'APPROVAL_REQUIRED',
    title: 'Approval Required',
    description: 'Students and Faculty submit membership requests requiring Admin approval.'
  },
  {
    value: 'restricted',
    codeLabel: 'RESTRICTED',
    title: 'Restricted',
    description: 'Users cannot join or submit requests through ordinary discovery.'
  }
];

export const DeskFormModal: React.FC<DeskFormModalProps> = ({
  isOpen,
  mode,
  initialDesk,
  existingDesks,
  suggestedFeaturedOrder,
  onClose,
  onSubmit
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GroupTeam['category']>('AICTE Idea Lab');
  const [department, setDepartment] = useState('');
  const [room, setRoom] = useState('');
  const [meetingTime, setMeetingTime] = useState('');
  const [avatar, setAvatar] = useState('');
  const [iconKey, setIconKey] = useState<DeskIconKey>('building');
  const [joiningPolicy, setJoiningPolicy] = useState<'open' | 'approval' | 'restricted'>('open');
  const [isActive, setIsActive] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [featuredOrderInput, setFeaturedOrderInput] = useState('1');

  const [validationError, setValidationError] = useState('');
  const [awaitingPolicyConfirm, setAwaitingPolicyConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setValidationError('');
    setAwaitingPolicyConfirm(false);
    setSubmitting(false);
    setUploadingImage(false);
    setUploadProgress(null);

    if (mode === 'edit' && initialDesk) {
      const activeFlag =
        initialDesk.status !== 'inactive' &&
        initialDesk.status !== 'archived' &&
        initialDesk.isActive !== false;
      const featuredFlag = Boolean(
        initialDesk.isFeatured ||
          initialDesk.featured ||
          (typeof initialDesk.featuredOrder === 'number' && Number.isFinite(initialDesk.featuredOrder))
      );
      const orderVal =
        typeof initialDesk.featuredOrder === 'number' && Number.isFinite(initialDesk.featuredOrder)
          ? initialDesk.featuredOrder
          : typeof initialDesk.featuredRank === 'number' && Number.isFinite(initialDesk.featuredRank)
          ? initialDesk.featuredRank
          : suggestedFeaturedOrder;

      setName(initialDesk.name || '');
      setDescription(initialDesk.description || '');
      setCategory(
        DESK_CATEGORIES.includes(initialDesk.category) ? initialDesk.category : 'AICTE Idea Lab'
      );
      setDepartment(initialDesk.department || '');
      setRoom(initialDesk.room || '');
      setMeetingTime(initialDesk.meetingTime || '');
      setAvatar(initialDesk.avatar || '');
      setIconKey(initialDesk.iconKey || 'building');
      setJoiningPolicy(initialDesk.joiningPolicy || 'open');
      setIsActive(activeFlag);
      setIsFeatured(activeFlag && featuredFlag);
      setFeaturedOrderInput(String(orderVal));
    } else {
      setName('');
      setDescription('');
      setCategory('AICTE Idea Lab');
      setDepartment('');
      setRoom('');
      setMeetingTime('');
      setAvatar('');
      setIconKey('lightbulb');
      setJoiningPolicy('open');
      setIsActive(true);
      setIsFeatured(false);
      setFeaturedOrderInput(String(suggestedFeaturedOrder));
    }
  }, [isOpen, mode, initialDesk, suggestedFeaturedOrder]);

  if (!isOpen) return null;

  const originalPolicy = initialDesk?.joiningPolicy || 'open';
  const policyChanged = mode === 'edit' && Boolean(initialDesk) && originalPolicy !== joiningPolicy;

  const handleActiveToggle = (nextActive: boolean) => {
    setIsActive(nextActive);
    if (!nextActive) {
      setIsFeatured(false);
    }
  };

  const handleDeskImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploadingImage) return;

    setValidationError('');
    setUploadingImage(true);
    setUploadProgress(0);
    try {
      const slugHint = initialDesk?.id || name.trim() || 'desk';
      const downloadUrl = await deskService.uploadDeskImage(slugHint, file, pct => {
        setUploadProgress(pct);
      });
      setAvatar(downloadUrl);
    } catch (err: any) {
      setValidationError(err?.message || 'Unable to upload desk image. Please try again.');
    } finally {
      setUploadingImage(false);
      setUploadProgress(null);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || uploadingImage) return;
    setValidationError('');

    const trimmedName = name.trim();
    const trimmedDesc = description.trim();

    if (!trimmedName) {
      setValidationError('Desk Name is required.');
      return;
    }
    if (!trimmedDesc) {
      setValidationError('Description is required.');
      return;
    }
    if (!DESK_CATEGORIES.includes(category)) {
      setValidationError('Please select a valid category.');
      return;
    }
    if (!['open', 'approval', 'restricted'].includes(joiningPolicy)) {
      setValidationError('Please select a valid joining policy.');
      return;
    }
    if (!isValidDeskImageUrl(avatar)) {
      setValidationError('Custom image URL must start with https:// or a local / path.');
      return;
    }

    const duplicateDesk = existingDesks.find(
      d =>
        !isSoftDeletedDesk(d) &&
        d.id !== initialDesk?.id &&
        (d.name || '').trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicateDesk) {
      setValidationError(`An official desk named "${duplicateDesk.name}" already exists.`);
      return;
    }

    let parsedOrder: number | null = null;
    if (isActive && isFeatured) {
      if (!/^\d+$/.test(featuredOrderInput.trim())) {
        setValidationError('Featured Display Order must be a valid non-negative integer (0 or higher).');
        return;
      }
      parsedOrder = Number.parseInt(featuredOrderInput.trim(), 10);
      if (!Number.isInteger(parsedOrder) || parsedOrder < 0) {
        setValidationError('Featured Display Order must be a valid non-negative integer.');
        return;
      }
    }

    if (policyChanged && !awaitingPolicyConfirm) {
      setAwaitingPolicyConfirm(true);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        description: trimmedDesc,
        purpose: trimmedDesc,
        category,
        department: department.trim(),
        room: room.trim(),
        meetingTime: meetingTime.trim(),
        avatar: avatar.trim(),
        iconKey,
        joiningPolicy,
        isFeatured: isActive && isFeatured,
        featuredOrder: parsedOrder,
        isActive
      });
    } catch (err: any) {
      setValidationError(err?.message || 'Unable to save desk changes. Please try again.');
      setAwaitingPolicyConfirm(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="desk-form-modal-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl my-auto overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div>
            <h2 id="desk-form-modal-title" className="text-lg font-extrabold text-[#14264B]">
              {mode === 'create' ? 'Create New Official Desk' : `Edit Desk — ${initialDesk?.name || ''}`}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {mode === 'create'
                ? 'Published to the shared /desks catalog for Admin, Student, and Faculty workflows.'
                : 'Preserves desk ID, active memberships, pending requests, and workspace history.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close desk form"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {validationError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {/* Core Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="desk-name" className="block text-xs font-bold text-slate-700">
                Desk Name <span className="text-rose-600">*</span>
              </label>
              <input
                id="desk-name"
                type="text"
                value={name}
                onChange={e => {
                  setName(e.target.value);
                  setValidationError('');
                }}
                placeholder="e.g. AICTE IDEA Lab Core Innovators"
                required
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="desk-category" className="block text-xs font-bold text-slate-700">
                Category <span className="text-rose-600">*</span>
              </label>
              <select
                id="desk-category"
                value={category}
                onChange={e => setCategory(e.target.value as GroupTeam['category'])}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB] cursor-pointer"
              >
                {DESK_CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="desk-department" className="block text-xs font-bold text-slate-700">
                Department <span className="text-slate-400 font-medium">(Optional)</span>
              </label>
              <input
                id="desk-department"
                type="text"
                value={department}
                onChange={e => setDepartment(e.target.value)}
                placeholder="e.g. CSE / All Departments"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="desk-description" className="block text-xs font-bold text-slate-700">
                Description <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="desk-description"
                rows={3}
                value={description}
                onChange={e => {
                  setDescription(e.target.value);
                  setValidationError('');
                }}
                placeholder="Describe the purpose, workspace activities, and collaboration goals..."
                required
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="desk-room" className="block text-xs font-bold text-slate-700">
                Room / Lab Location <span className="text-slate-400 font-medium">(Optional)</span>
              </label>
              <input
                id="desk-room"
                type="text"
                value={room}
                onChange={e => setRoom(e.target.value)}
                placeholder="e.g. Idea Lab Main Hall"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="desk-meeting" className="block text-xs font-bold text-slate-700">
                Meeting Schedule <span className="text-slate-400 font-medium">(Optional)</span>
              </label>
              <input
                id="desk-meeting"
                type="text"
                value={meetingTime}
                onChange={e => setMeetingTime(e.target.value)}
                placeholder="e.g. Wednesdays 02:30 PM"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
              />
            </div>
          </div>

          {/* Icon & Optional Image */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="block text-xs font-bold text-slate-700">Desk Icon or Image</span>
                <p className="text-[11px] text-slate-500">
                  Select an institutional icon preset or provide a verified image URL.
                </p>
              </div>
              <DeskIconBadge
                name={name || 'Desk Preview'}
                avatar={avatar}
                iconKey={iconKey}
                sizeClass="w-12 h-12"
                iconClass="w-6 h-6"
              />
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {DESK_ICON_OPTIONS.map(option => {
                const IconComp = option.icon;
                const selected = iconKey === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setIconKey(option.key)}
                    title={option.label}
                    className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'bg-blue-50 border-[#2563EB] text-[#2563EB]'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <IconComp className="w-4 h-4" />
                    <span className="truncate max-w-full">{option.label.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={avatar}
                onChange={e => setAvatar(e.target.value)}
                placeholder="Optional image URL (https://... or /il.png)"
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleDeskImageFileChange}
                className="hidden"
              />
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={uploadingImage || submitting}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#2563EB] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingImage ? `Uploading ${uploadProgress ?? 0}%` : 'Upload Image'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAvatar('/il.png')}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  IDEA Logo
                </button>
                {avatar && (
                  <button
                    type="button"
                    onClick={() => setAvatar('')}
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    Use Icon
                  </button>
                )}
              </div>
            </div>
            {uploadingImage && (
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-[#2563EB] h-full transition-all duration-150"
                  style={{ width: `${uploadProgress ?? 10}%` }}
                />
              </div>
            )}
          </div>

          {/* Joining Policy */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <span className="block text-xs font-bold text-slate-700">
              Joining Policy <span className="text-rose-600">*</span>
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {JOINING_POLICY_OPTIONS.map(option => {
                const selected = joiningPolicy === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      setJoiningPolicy(option.value);
                      setAwaitingPolicyConfirm(false);
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
                      selected
                        ? 'bg-blue-50/70 border-[#2563EB]'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold text-[#14264B]">{option.title}</span>
                      {selected && <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0" />}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug">{option.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Status & Featured Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-[#14264B]">Active Status</div>
                <div className="text-[11px] text-slate-500">
                  {isActive ? 'Visible in Student & Faculty discovery' : 'Hidden from new discovery'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isActive}
                onClick={() => handleActiveToggle(!isActive)}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                  isActive ? 'bg-[#2563EB]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform mt-0.5 ${
                    isActive ? 'translate-x-5.5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold text-[#14264B]">Featured Desk</div>
                  <div className="text-[11px] text-slate-500">
                    {isActive
                      ? 'Promote in Faculty Featured Desks'
                      : 'Activate desk before featuring'}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isFeatured}
                  disabled={!isActive}
                  onClick={() => setIsFeatured(prev => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                    !isActive
                      ? 'bg-slate-200 cursor-not-allowed'
                      : isFeatured
                      ? 'bg-[#2563EB] cursor-pointer'
                      : 'bg-slate-300 cursor-pointer'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform mt-0.5 ${
                      isFeatured ? 'translate-x-5.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {isActive && isFeatured && (
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/70">
                  <label htmlFor="featured-order" className="text-xs font-bold text-slate-700">
                    Featured Display Order
                  </label>
                  <input
                    id="featured-order"
                    type="number"
                    min={0}
                    step={1}
                    value={featuredOrderInput}
                    onChange={e => setFeaturedOrderInput(e.target.value)}
                    className="w-24 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#14264B] tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                  />
                </div>
              )}
            </div>
          </div>

          {awaitingPolicyConfirm && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
              <div className="font-extrabold flex items-center gap-1.5">
                <Info className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Confirm Joining Policy Change</span>
              </div>
              <p>
                Changing joining policy from <span className="font-bold uppercase">{originalPolicy}</span> to{' '}
                <span className="font-bold uppercase">{joiningPolicy}</span> affects how new members join. Existing
                active memberships and pending requests will remain preserved. Click{' '}
                <span className="font-bold">Confirm & Save Changes</span> to apply.
              </p>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingImage}
              className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              {uploadingImage
                ? 'Uploading Image...'
                : submitting
                ? mode === 'create'
                  ? 'Creating Desk...'
                  : 'Saving Changes...'
                : mode === 'create'
                ? 'Create Official Desk'
                : awaitingPolicyConfirm
                ? 'Confirm & Save Changes'
                : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
