import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FolderGit2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { GroupProject, GroupTeam, User } from '../../types';
import { auth } from '../../lib/firebase';
import { cloudinaryService } from '../../services';
import { GroupActor, groupService } from '../../services/groupService';
import { isSafeExternalUrl } from '../../utils/groupGovernance';
import {
  CLOUDINARY_IMAGE_ACCEPT,
  isSafeImageUrl,
  optimizeCloudinaryImageUrl,
  validateCloudinaryImageFile
} from '../../utils/cloudinaryMedia';
import { ImageLightboxModal } from '../common/ImageLightboxModal';
import { useUserProfilesMap } from '../../hooks/useUserProfilesMap';
import { resolveNameByUid } from '../../utils/userDisplayName';

interface GroupProjectsTabProps {
  group: GroupTeam;
  deskId: string;
  currentUser: User;
  isGroupMember: boolean;
  canModerate: boolean;
  isGroupActive: boolean;
  actor: GroupActor;
  onStatusBanner: (banner: { type: 'success' | 'error'; text: string }) => void;
}

const PROJECT_STATUS_STYLES: Record<GroupProject['status'], string> = {
  active: 'bg-blue-50 text-blue-700 border-blue-200',
  'in-review': 'bg-amber-50 text-amber-800 border-amber-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  archived: 'bg-slate-100 text-slate-600 border-slate-200'
};

export const GroupProjectsTab: React.FC<GroupProjectsTabProps> = ({
  group,
  deskId,
  currentUser,
  isGroupMember,
  canModerate,
  isGroupActive,
  actor,
  onStatusBanner
}) => {
  const activeUid = auth.currentUser?.uid || currentUser.id;
  const [projects, setProjects] = useState<GroupProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);

  const creatorUids = useMemo(() => projects.map(p => p.createdBy), [projects]);
  const profilesMap = useUserProfilesMap(creatorUids);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<GroupProject | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Prototype');
  const [status, setStatus] = useState<GroupProject['status']>('active');
  const [description, setDescription] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [resourceLabel, setResourceLabel] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!group.id || !isGroupMember) {
      setProjects([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    const unsub = groupService.subscribeToGroupProjects(
      group.id,
      list => {
        setProjects(list);
        setLoading(false);
      },
      err => {
        setError(err?.message || 'Unable to load shared projects.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [group.id, isGroupMember, retryNonce]);

  const openCreateModal = () => {
    setEditingProject(null);
    setTitle('');
    setCategory('Prototype');
    setStatus('active');
    setDescription('');
    setResourceUrl('');
    setResourceLabel('');
    setImageUrl('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (project: GroupProject) => {
    setEditingProject(project);
    setTitle(project.title);
    setCategory(project.category || 'Prototype');
    setStatus(project.status || 'active');
    setDescription(project.description);
    setResourceUrl(project.resourceUrl || '');
    setResourceLabel(project.resourceLabel || '');
    setImageUrl(project.imageUrl || '');
    setFormError('');
    setModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploadingImage) return;

    const validationError = validateCloudinaryImageFile(file);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setFormError('');
    setUploadingImage(true);
    setUploadProgress(0);
    try {
      const result = await cloudinaryService.uploadImage(file, {
        folder: `groups/${group.id}/projects`,
        fileName: file.name,
        onProgress: pct => setUploadProgress(pct)
      });
      setImageUrl(result.secureUrl);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to upload project preview image.');
    } finally {
      setUploadingImage(false);
      setUploadProgress(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploadingImage) return;
    setFormError('');

    if (!title.trim()) {
      setFormError('Project title is required.');
      return;
    }
    if (!description.trim()) {
      setFormError('Project description is required.');
      return;
    }
    if (imageUrl.trim() && !isSafeImageUrl(imageUrl)) {
      setFormError('Preview image URL must start with https:// or /.');
      return;
    }
    if (resourceUrl.trim() && !isSafeExternalUrl(resourceUrl)) {
      setFormError('Resource / GitHub URL must start with https:// or http://.');
      return;
    }

    setSaving(true);
    try {
      if (editingProject) {
        await groupService.updateGroupProject({
          groupId: group.id,
          deskId,
          projectId: editingProject.id,
          updates: {
            title: title.trim(),
            category: category.trim() || 'Prototype',
            status,
            description: description.trim(),
            imageUrl: imageUrl.trim(),
            resourceUrl: resourceUrl.trim(),
            resourceLabel: resourceLabel.trim()
          },
          actor
        });
        onStatusBanner({ type: 'success', text: `Updated project "${title.trim()}".` });
      } else {
        await groupService.createGroupProject({
          groupId: group.id,
          deskId,
          title: title.trim(),
          category: category.trim() || 'Prototype',
          status,
          description: description.trim(),
          imageUrl: imageUrl.trim(),
          resourceUrl: resourceUrl.trim(),
          resourceLabel: resourceLabel.trim(),
          actor
        });
        onStatusBanner({ type: 'success', text: `Shared project "${title.trim()}".` });
      }
      setModalOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to save project.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (project: GroupProject) => {
    if (deletingId) return;
    setDeletingId(project.id);
    try {
      await groupService.deleteGroupProject({
        groupId: group.id,
        deskId,
        projectId: project.id,
        projectTitle: project.title,
        actor
      });
      setConfirmDeleteId(null);
      onStatusBanner({ type: 'success', text: `Deleted project "${project.title}".` });
    } catch (err: any) {
      onStatusBanner({ type: 'error', text: err?.message || 'Unable to delete project.' });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="bg-white rounded-[24px] p-5 sm:p-8 shadow-sm border border-slate-200/80 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-black text-[#101B45]">
            Shared Projects ({projects.length})
          </h3>
          <p className="text-xs text-slate-500 font-medium">
            Team deliverables, prototypes, repositories, and visual progress stored in Firestore.
          </p>
        </div>

        {isGroupMember && isGroupActive && (
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold text-xs shadow-md shadow-blue-500/20 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Share Project</span>
          </button>
        )}
      </div>

      {!isGroupMember ? (
        <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200/80 text-center space-y-2">
          <FolderGit2 className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            Join this group to view or share team projects.
          </p>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="h-44 rounded-2xl bg-slate-100 animate-pulse" />
          <div className="h-44 rounded-2xl bg-slate-100 animate-pulse" />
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
      ) : projects.length === 0 ? (
        <div className="p-10 rounded-2xl bg-slate-50 border border-slate-200/70 text-center space-y-2">
          <FolderGit2 className="w-9 h-9 text-slate-400 mx-auto" />
          <h4 className="text-sm font-extrabold text-slate-800">No shared projects yet</h4>
          <p className="text-xs text-slate-500">
            Share a prototype card, design snapshot, or repository link with your teammates.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {projects.map(project => {
            const canEditOrDelete = canModerate || project.createdBy === activeUid;
            const safeImg =
              project.imageUrl && isSafeImageUrl(project.imageUrl) ? project.imageUrl : null;
            const safeResource =
              project.resourceUrl && isSafeExternalUrl(project.resourceUrl)
                ? project.resourceUrl
                : null;

            return (
              <div
                key={project.id}
                className="rounded-2xl bg-slate-50/90 border border-slate-200/80 overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {safeImg && (
                    <button
                      type="button"
                      onClick={() => setLightboxImage(safeImg)}
                      className="block w-full h-44 bg-slate-200 overflow-hidden cursor-pointer"
                    >
                      <img
                        src={optimizeCloudinaryImageUrl(safeImg)}
                        alt={project.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                      />
                    </button>
                  )}

                  <div className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-extrabold text-slate-700 uppercase">
                        {project.category}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                          PROJECT_STATUS_STYLES[project.status || 'active']
                        }`}
                      >
                        {project.status}
                      </span>
                    </div>

                    <h4 className="text-base font-black text-slate-900">{project.title}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                      {project.description}
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-200/70 bg-white space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500 font-semibold">
                      Shared by {resolveNameByUid(project.createdBy, profilesMap, project.createdByName, 'User')}
                    </span>

                    <div className="flex items-center gap-2">
                      {safeResource && (
                        <a
                          href={safeResource}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-extrabold transition-colors"
                        >
                          <span>{project.resourceLabel || 'Open Link'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {canEditOrDelete && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(project)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            aria-label={`Edit ${project.title}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId(
                                confirmDeleteId === project.id ? null : project.id
                              )
                            }
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                            aria-label={`Delete ${project.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {confirmDeleteId === project.id && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-rose-900">Delete this project?</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === project.id}
                          onClick={() => handleDelete(project)}
                          className="px-3 py-1 rounded-lg bg-rose-600 text-white font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          {deletingId === project.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => !saving && setModalOpen(false)}
        >
          <div
            className="bg-white rounded-[28px] border border-slate-200 shadow-2xl max-w-lg w-full p-6 sm:p-8 space-y-5 my-auto max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-black text-slate-900">
                {editingProject ? 'Edit Shared Project' : 'Share Team Project'}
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
                  Project Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="e.g. Autonomous Obstacle Avoidance v2"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-sm font-semibold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    Category
                  </label>
                  <input
                    type="text"
                    value={category}
                    onChange={e => setCategory(e.target.value)}
                    placeholder="Prototype, Hardware, Docs..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-sm font-semibold text-slate-900"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={e => setStatus(e.target.value as GroupProject['status'])}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-sm font-semibold text-slate-900 cursor-pointer"
                  >
                    <option value="active">Active</option>
                    <option value="in-review">In Review</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                  Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Summarize project milestones, hardware/software stack, or review notes..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-sm font-semibold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    Repository / Drive Link
                  </label>
                  <input
                    type="url"
                    value={resourceUrl}
                    onChange={e => setResourceUrl(e.target.value)}
                    placeholder="https://github.com/..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-semibold text-slate-900"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    Link Label (Optional)
                  </label>
                  <input
                    type="text"
                    value={resourceLabel}
                    onChange={e => setResourceLabel(e.target.value)}
                    placeholder="GitHub Repo, Spec Doc..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-semibold text-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                  Preview Image (Cloudinary or HTTPS URL)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={imageUrl}
                    onChange={e => setImageUrl(e.target.value)}
                    placeholder="https://res.cloudinary.com/..."
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-semibold text-slate-900"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={CLOUDINARY_IMAGE_ACCEPT}
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingImage || saving}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImage ? `Uploading ${uploadProgress ?? 0}%` : 'Upload Image'}</span>
                  </button>
                </div>
                {imageUrl && isSafeImageUrl(imageUrl) && (
                  <img
                    src={optimizeCloudinaryImageUrl(imageUrl)}
                    alt="Project preview"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-36 object-cover rounded-xl border border-slate-200"
                  />
                )}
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
                  disabled={saving || uploadingImage}
                  className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-extrabold shadow-md cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingProject ? 'Save Project' : 'Publish Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ImageLightboxModal
        imageUrl={lightboxImage}
        alt="Project preview zoomed"
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
};
