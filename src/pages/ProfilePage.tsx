import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { sendEmailVerification } from 'firebase/auth';
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Github,
  GraduationCap,
  IdCard,
  Layers,
  Linkedin,
  Lock,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import {
  deskService,
  membershipService,
  profileMediaService,
  userService
} from '../services';
import { isValidExternalProfileUrl } from '../services/userService';
import { GroupTeam, User, UserGender, UserPrivacySettings } from '../types';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { BackButton } from '../components/common/BackButton';
import { GenderSelectorField } from '../components/common/GenderSelectorField';
import { UserAvatar, hasCustomAvatarUrl } from '../components/common/UserAvatar';
import { ImageCropModal } from '../components/profile/ImageCropModal';
import { ResumePreviewModal } from '../components/profile/ResumePreviewModal';
import { CLOUDINARY_IMAGE_ACCEPT, isSafeImageUrl, optimizeCloudinaryImageUrl } from '../utils/cloudinaryMedia';
import {
  isValidFullNameInput,
  needsFullNameCorrection,
  resolveUserDisplayName,
  sanitizeFullNameInput
} from '../utils/userDisplayName';
import { formatUserGenderLabel, normalizeUserGender } from '../utils/userGender';

interface ProfilePageProps {
  expectedRole: 'student' | 'faculty';
}

type EditableSection = 'all' | 'basic' | 'professional' | 'about' | 'tags' | null;

const DEPARTMENTS_LIST = [
  'Computer Science & Engineering',
  'AI & Data Science',
  'Information Technology',
  'Electronics & Communication',
  'Electrical & Electronics',
  'Mechanical Engineering',
  'Civil Engineering'
];

const STUDENT_YEARS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  'Final Year',
  'I Year',
  'II Year',
  'III Year',
  'IV Year'
];

const FACULTY_DESIGNATIONS = [
  'Professor',
  'Associate Professor',
  'Assistant Professor',
  'Lab Instructor',
  'Professor & Coordinator'
];

const DEFAULT_PRIVACY: UserPrivacySettings = {
  showEmail: true,
  showPhone: false,
  showWhatsapp: false,
  publicProfileEnabled: true
};

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const formatPhoneValid = (val: string): boolean => {
  const trimmed = val.trim();
  if (!trimmed) return true;
  return /^[+\d\s()-]{7,20}$/.test(trimmed);
};

interface ProfileDraft {
  name: string;
  department: string;
  year: string;
  designation: string;
  residentialStatus: string;
  gender: UserGender | '';
  phone: string;
  whatsappNumber: string;
  linkedinUrl: string;
  githubUrl: string;
  bio: string;
  skills: string[];
  interests: string[];
  areasOfExpertise: string[];
}

const buildDraftFromUser = (user: User): ProfileDraft => ({
  name: resolveUserDisplayName(user, ''),
  department: user.department || 'Computer Science & Engineering',
  year: user.year || '3rd Year',
  designation: user.designation || 'Assistant Professor',
  residentialStatus: user.residentialStatus || '',
  gender: normalizeUserGender(user.gender) || '',
  phone: user.phone || '',
  whatsappNumber: user.whatsappNumber ?? user.phone ?? '',
  linkedinUrl: user.linkedinUrl || '',
  githubUrl: user.githubUrl || '',
  bio: user.bio || '',
  skills: Array.isArray(user.skills) ? [...user.skills] : [],
  interests: Array.isArray(user.interests) ? [...user.interests] : [],
  areasOfExpertise: Array.isArray(user.areasOfExpertise) ? [...user.areasOfExpertise] : []
});

export const ProfilePage: React.FC<ProfilePageProps> = ({ expectedRole }) => {
  const { currentUser, setCurrentUser } = useApp();
  const navigate = useNavigate();

  const uid = auth.currentUser?.uid || currentUser.id;
  const isFaculty = expectedRole === 'faculty';

  const [profileUser, setProfileUser] = useState<User>(currentUser);
  const [loadingProfile, setLoadingProfile] = useState<boolean>(true);
  const [isPublicView, setIsPublicView] = useState<boolean>(false);

  // Editing & unsaved state
  const [editingSection, setEditingSection] = useState<EditableSection>(null);
  const [draft, setDraft] = useState<ProfileDraft>(() => buildDraftFromUser(currentUser));
  const [savingForm, setSavingForm] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');
  const [feedbackMessage, setFeedbackMessage] = useState<string>('');
  const [pendingActionAfterDiscard, setPendingActionAfterDiscard] = useState<(() => void) | null>(null);

  // Tag inputs
  const [skillInput, setSkillInput] = useState('');
  const [interestInput, setInterestInput] = useState('');
  const [expertiseInput, setExpertiseInput] = useState('');

  // Email verification state
  const [authEmailVerified, setAuthEmailVerified] = useState<boolean>(
    Boolean(auth.currentUser?.emailVerified ?? currentUser.emailVerified)
  );
  const [verifyingEmailAction, setVerifyingEmailAction] = useState(false);

  // Media upload / cropper state
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const resumeInputRef = useRef<HTMLInputElement>(null);

  const [cropModalState, setCropModalState] = useState<{
    isOpen: boolean;
    mode: 'avatar' | 'cover';
    imageSrc: string;
    fileName: string;
  }>({
    isOpen: false,
    mode: 'avatar',
    imageSrc: '',
    fileName: ''
  });
  const [mediaUploading, setMediaUploading] = useState(false);
  const [mediaProgress, setMediaProgress] = useState(0);
  const [mediaError, setMediaError] = useState('');
  const [coverBroken, setCoverBroken] = useState(false);

  // Resume state
  const [resumeUploading, setResumeUploading] = useState(false);
  const [resumeProgress, setResumeProgress] = useState(0);
  const [resumeError, setResumeError] = useState('');
  const [showResumePreview, setShowResumePreview] = useState(false);

  // Confirmation modal for removing photo/cover/resume
  const [confirmRemoveTarget, setConfirmRemoveTarget] = useState<
    null | 'avatar' | 'cover' | 'resume'
  >(null);
  const [removingMedia, setRemovingMedia] = useState(false);

  // Joined Desks (real Firestore data)
  const [joinedDesks, setJoinedDesks] = useState<GroupTeam[]>([]);
  const [loadingDesks, setLoadingDesks] = useState(true);

  const isEditing = editingSection !== null;

  const isDirty = useMemo(() => {
    if (!isEditing) return false;
    const base = buildDraftFromUser(profileUser);
    return JSON.stringify(draft) !== JSON.stringify(base);
  }, [isEditing, draft, profileUser]);

  // Real-time Firestore profile listener
  useEffect(() => {
    if (!uid) {
      setLoadingProfile(false);
      return;
    }

    setLoadingProfile(true);
    const unsub = userService.subscribeToUserProfile(
      uid,
      docUser => {
        if (docUser) {
          const verifiedFlag = auth.currentUser?.uid === uid ? Boolean(auth.currentUser.emailVerified) : Boolean(docUser.emailVerified);
          const merged: User = {
            ...docUser,
            emailVerified: verifiedFlag
          };
          setProfileUser(merged);
          setCurrentUser(merged);
          setAuthEmailVerified(verifiedFlag);
          setCoverBroken(false);
        }
        setLoadingProfile(false);
      },
      () => {
        setLoadingProfile(false);
      }
    );

    return () => unsub();
  }, [uid]);

  // Keep draft synced with profileUser when not actively editing
  useEffect(() => {
    if (!isEditing) {
      setDraft(buildDraftFromUser(profileUser));
    }
  }, [profileUser, isEditing]);

  // Sync Firebase Auth emailVerified automatically if token reports verified
  useEffect(() => {
    const fbUser = auth.currentUser;
    if (!fbUser || fbUser.uid !== uid) return;
    setAuthEmailVerified(fbUser.emailVerified);
    if (fbUser.emailVerified && profileUser.emailVerified !== true) {
      fbUser
        .getIdToken(true)
        .then(() => userService.updateUserProfile(uid, { emailVerified: true }, { preserveProfileCompleted: true }))
        .catch(() => {});
    }
  }, [uid, profileUser.emailVerified]);

  // Real-time joined desks subscription (no mock projects)
  useEffect(() => {
    if (!uid) {
      setLoadingDesks(false);
      return;
    }
    let activeIds: string[] = [];
    let allDesks: GroupTeam[] = [];

    const syncJoined = () => {
      const idSet = new Set(activeIds);
      setJoinedDesks(allDesks.filter(d => idSet.has(d.id)));
      setLoadingDesks(false);
    };

    const unsubDesks = deskService.subscribeToOfficialDesks(
      desks => {
        allDesks = desks;
        syncJoined();
      },
      () => setLoadingDesks(false)
    );

    const unsubMemberships = membershipService.subscribeToUserDeskMemberships(
      uid,
      state => {
        activeIds = state.activeDeskIds;
        syncJoined();
      },
      () => setLoadingDesks(false)
    );

    return () => {
      unsubDesks();
      unsubMemberships();
    };
  }, [uid]);

  // Warn on tab close/refresh if unsaved changes exist
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Clear temporary feedback banner automatically
  useEffect(() => {
    if (!feedbackMessage) return;
    const timer = window.setTimeout(() => setFeedbackMessage(''), 4500);
    return () => window.clearTimeout(timer);
  }, [feedbackMessage]);

  const privacy: UserPrivacySettings = {
    ...DEFAULT_PRIVACY,
    ...(profileUser.privacySettings || {})
  };

  // Profile completion metric computed strictly from actual fields
  const completionStats = useMemo(() => {
    const checks = [
      { label: 'Profile Photo', done: hasCustomAvatarUrl(profileUser.avatar) },
      { label: 'Phone Number', done: Boolean(profileUser.phone?.trim()) },
      { label: 'WhatsApp Number', done: Boolean(profileUser.whatsappNumber?.trim()) },
      { label: 'About / Bio', done: Boolean(profileUser.bio?.trim()) },
      { label: 'Skills', done: Boolean(profileUser.skills && profileUser.skills.length > 0) },
      { label: 'Interests', done: Boolean(profileUser.interests && profileUser.interests.length > 0) },
      {
        label: 'Professional Links',
        done: Boolean(profileUser.linkedinUrl?.trim() || profileUser.githubUrl?.trim())
      },
      { label: 'Resume (Optional)', done: Boolean(profileUser.resume?.url) }
    ];
    const completed = checks.filter(c => c.done).length;
    return {
      completed,
      total: checks.length,
      percent: Math.round((completed / checks.length) * 100)
    };
  }, [profileUser]);

  const attemptActionWithUnsavedGuard = (action: () => void) => {
    if (isDirty) {
      setPendingActionAfterDiscard(() => action);
      return;
    }
    action();
  };

  const startEditing = (section: Exclude<EditableSection, null>) => {
    if (isPublicView) setIsPublicView(false);
    setFormError('');
    setDraft(buildDraftFromUser(profileUser));
    setEditingSection(section);
  };

  const handleCancelEditing = () => {
    attemptActionWithUnsavedGuard(() => {
      setEditingSection(null);
      setFormError('');
      setDraft(buildDraftFromUser(profileUser));
    });
  };

  const handleTogglePublicView = () => {
    attemptActionWithUnsavedGuard(() => {
      setEditingSection(null);
      setFormError('');
      setIsPublicView(prev => !prev);
    });
  };

  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError('');

    const cleanName = sanitizeFullNameInput(draft.name);
    if (!isValidFullNameInput(cleanName)) {
      setFormError('Please enter your real full name (not an email address or placeholder).');
      return;
    }
    if (!formatPhoneValid(draft.phone)) {
      setFormError('Please enter a valid phone number (7–20 digits/characters).');
      return;
    }
    if (!formatPhoneValid(draft.whatsappNumber)) {
      setFormError('Please enter a valid WhatsApp number (7–20 digits/characters).');
      return;
    }
    if (!isValidExternalProfileUrl(draft.linkedinUrl)) {
      setFormError('LinkedIn URL must start with https:// or http://');
      return;
    }
    if (!isValidExternalProfileUrl(draft.githubUrl)) {
      setFormError('GitHub URL must start with https:// or http://');
      return;
    }

    setSavingForm(true);
    try {
      const updatePayload: Partial<User> = {
        fullName: cleanName,
        name: cleanName,
        department: draft.department.trim(),
        residentialStatus: draft.residentialStatus.trim(),
        ...(draft.gender ? { gender: draft.gender } : {}),
        ...(isFaculty
          ? { designation: draft.designation.trim() }
          : { year: draft.year.trim() }),
        phone: draft.phone.trim(),
        whatsappNumber: draft.whatsappNumber.trim(),
        linkedinUrl: draft.linkedinUrl.trim(),
        githubUrl: draft.githubUrl.trim(),
        bio: draft.bio.trim(),
        skills: draft.skills,
        interests: draft.interests,
        ...(isFaculty ? { areasOfExpertise: draft.areasOfExpertise } : {})
      };

      const saved = await userService.updateOwnProfile(uid, updatePayload);
      const nextUser = { ...profileUser, ...saved };
      setProfileUser(nextUser);
      setCurrentUser(nextUser);
      setEditingSection(null);
      setFeedbackMessage('Profile changes saved successfully.');
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save profile changes. Please try again.');
    } finally {
      setSavingForm(false);
    }
  };

  // Tag helpers
  const addTag = (
    field: 'skills' | 'interests' | 'areasOfExpertise',
    rawValue: string,
    clearFn: (v: string) => void
  ) => {
    const cleaned = rawValue.trim();
    if (!cleaned) return;
    setDraft(prev => {
      const existing = prev[field];
      if (existing.length >= 25) return prev;
      if (existing.some(t => t.toLowerCase() === cleaned.toLowerCase())) return prev;
      return { ...prev, [field]: [...existing, cleaned] };
    });
    clearFn('');
  };

  const removeTag = (field: 'skills' | 'interests' | 'areasOfExpertise', index: number) => {
    setDraft(prev => ({
      ...prev,
      [field]: prev[field].filter((_, i) => i !== index)
    }));
  };

  // Privacy toggle handler
  const handlePrivacyToggle = async (key: keyof UserPrivacySettings) => {
    const nextPrivacy: UserPrivacySettings = {
      ...privacy,
      [key]: !privacy[key]
    };
    try {
      await userService.updateOwnProfile(uid, { privacySettings: nextPrivacy });
      setProfileUser(prev => ({ ...prev, privacySettings: nextPrivacy }));
      setFeedbackMessage('Privacy preferences updated.');
    } catch (err: any) {
      setFormError(err?.message || 'Could not update privacy preferences.');
    }
  };

  // Email verification refresh / resend
  const handleRefreshVerification = async () => {
    const fbUser = auth.currentUser;
    if (!fbUser) return;
    setVerifyingEmailAction(true);
    setFormError('');
    try {
      await fbUser.reload();
      await fbUser.getIdToken(true);
      setAuthEmailVerified(fbUser.emailVerified);
      if (fbUser.emailVerified) {
        await userService.updateUserProfile(uid, { emailVerified: true }, { preserveProfileCompleted: true });
        setFeedbackMessage('Email verification confirmed and synced.');
      } else {
        setFormError('Email is not verified yet. Please open the verification link in your inbox.');
      }
    } catch (err: any) {
      setFormError(err?.message || 'Unable to check verification status.');
    } finally {
      setVerifyingEmailAction(false);
    }
  };

  const handleSendVerificationEmail = async () => {
    const fbUser = auth.currentUser;
    if (!fbUser) return;
    setVerifyingEmailAction(true);
    setFormError('');
    try {
      await sendEmailVerification(fbUser);
      setFeedbackMessage(`Verification link sent to ${fbUser.email}.`);
    } catch (err: any) {
      setFormError(err?.message || 'Failed to send verification email. Please try again later.');
    } finally {
      setVerifyingEmailAction(false);
    }
  };

  // Image file selection -> opens preview/cropper modal
  const handleImageFileSelected = (
    e: React.ChangeEvent<HTMLInputElement>,
    mode: 'avatar' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validationError = profileMediaService.validateImageFile(file);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setMediaError('');
      setMediaProgress(0);
      setCropModalState({
        isOpen: true,
        mode,
        imageSrc: String(reader.result || ''),
        fileName: file.name
      });
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmCroppedImage = async (blob: Blob, fileName: string) => {
    setMediaUploading(true);
    setMediaError('');
    setMediaProgress(0);

    try {
      if (cropModalState.mode === 'avatar') {
        const result = await profileMediaService.uploadAvatar(
          uid,
          blob,
          fileName,
          profileUser.avatarPublicId,
          setMediaProgress
        );
        await userService.updateOwnProfile(uid, {
          avatar: result.url,
          avatarPublicId: result.publicId,
          avatarPath: ''
        });
        setFeedbackMessage('Profile photo updated.');
      } else {
        const result = await profileMediaService.uploadCoverPhoto(
          uid,
          blob,
          fileName,
          profileUser.coverPhotoPublicId,
          setMediaProgress
        );
        await userService.updateOwnProfile(uid, {
          coverPhoto: result.url,
          coverPhotoPublicId: result.publicId,
          coverPhotoPath: ''
        });
        setCoverBroken(false);
        setFeedbackMessage('Cover banner updated.');
      }

      setCropModalState(prev => ({ ...prev, isOpen: false, imageSrc: '' }));
    } catch (err: any) {
      setMediaError(err?.message || 'Failed to upload image. Please check permissions and try again.');
    } finally {
      setMediaUploading(false);
    }
  };

  // Resume upload
  const handleResumeSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setResumeError('');
    const validationError = profileMediaService.validateResumePdfFile(file);
    if (validationError) {
      setResumeError(validationError);
      return;
    }

    setResumeUploading(true);
    setResumeProgress(0);
    try {
      const uploadedResume = await profileMediaService.uploadResumePdf(
        uid,
        file,
        profileUser.resume?.storagePath,
        setResumeProgress
      );
      await userService.updateOwnProfile(uid, { resume: uploadedResume });
      setFeedbackMessage('Resume PDF uploaded securely.');
    } catch (err: any) {
      setResumeError(err?.message || 'Failed to upload resume PDF. Please try again.');
    } finally {
      setResumeUploading(false);
    }
  };

  // Confirmed media removal
  const handleConfirmRemoveMedia = async () => {
    if (!confirmRemoveTarget) return;
    setRemovingMedia(true);
    setFormError('');
    try {
      if (confirmRemoveTarget === 'avatar') {
        await userService.updateOwnProfile(uid, { avatar: '', avatarPublicId: '', avatarPath: '' });
        setFeedbackMessage('Profile photo removed.');
      } else if (confirmRemoveTarget === 'cover') {
        await userService.updateOwnProfile(uid, { coverPhoto: '', coverPhotoPublicId: '', coverPhotoPath: '' });
        setCoverBroken(false);
        setFeedbackMessage('Cover banner removed.');
      } else if (confirmRemoveTarget === 'resume') {
        await profileMediaService.deleteStoragePathSafe(profileUser.resume?.storagePath);
        await userService.updateOwnProfile(uid, { resume: null });
        setFeedbackMessage('Resume removed.');
      }
      setConfirmRemoveTarget(null);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to remove file right now.');
    } finally {
      setRemovingMedia(false);
    }
  };

  const identityLabel = isFaculty ? 'Faculty ID' : 'Registration Number';
  const identityValue = isFaculty
    ? profileUser.employeeId || 'Not assigned'
    : profileUser.regNumber || 'Not assigned';

  const hasCoverPhoto = Boolean(
    profileUser.coverPhoto && isSafeImageUrl(profileUser.coverPhoto) && !coverBroken
  );
  const hasAvatarPhoto = hasCustomAvatarUrl(profileUser.avatar);

  const visibleEmail = !isPublicView || privacy.showEmail;
  const visiblePhone = !isPublicView || privacy.showPhone;
  const visibleWhatsapp = !isPublicView || privacy.showWhatsapp;

  const displayName = resolveUserDisplayName(profileUser, 'User');
  const showNameBanner = !loadingProfile && Boolean(profileUser.id) && needsFullNameCorrection(profileUser);

  const canEditSection = (sec: Exclude<EditableSection, null>) =>
    !isPublicView && (editingSection === sec || editingSection === 'all');

  return (
    <div className="min-h-screen bg-[#F6F7FB] pb-24 md:pb-12 font-['Plus_Jakarta_Sans',sans-serif] text-slate-900">
      <Header />

      {/* Hidden File Inputs */}
      <input
        ref={avatarInputRef}
        type="file"
        accept={CLOUDINARY_IMAGE_ACCEPT}
        className="hidden"
        onChange={e => handleImageFileSelected(e, 'avatar')}
      />
      <input
        ref={coverInputRef}
        type="file"
        accept={CLOUDINARY_IMAGE_ACCEPT}
        className="hidden"
        onChange={e => handleImageFileSelected(e, 'cover')}
      />
      <input
        ref={resumeInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={handleResumeSelected}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        {/* Top Navigation Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BackButton fallbackPath={isFaculty ? '/faculty' : '/student/dashboard'} />

          {isPublicView && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#EFF6FF] border border-blue-200 text-[#2563EB] text-xs font-semibold">
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>Public View Preview (respecting privacy preferences)</span>
            </div>
          )}
        </div>

        {/* Feedback / Error Banners */}
        {feedbackMessage && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-semibold"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{feedbackMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackMessage('')}
              className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
              aria-label="Dismiss message"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
            <button
              type="button"
              onClick={() => setFormError('')}
              className="text-rose-700 hover:text-rose-900 cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {!isPublicView && !isEditing && showNameBanner && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-semibold">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Your account is missing a full name. Add your real name so teammates can identify you accurately.</span>
            </div>
            <button
              type="button"
              onClick={() => startEditing('basic')}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer shrink-0"
            >
              Add Full Name
            </button>
          </div>
        )}

        {/* Hack2Skill-Inspired Hero Cover + Avatar Card */}
        <section className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          {/* Cover Banner */}
          <div className="relative h-40 sm:h-52 w-full overflow-hidden bg-gradient-to-r from-[#14264B] via-[#1E3A8A] to-[#2563EB]">
            {hasCoverPhoto ? (
              <img
                src={optimizeCloudinaryImageUrl(profileUser.coverPhoto)}
                alt={`${displayName} cover`}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setCoverBroken(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <svg
                className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
                viewBox="0 0 1200 320"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <defs>
                  <pattern id="profile-grid" width="48" height="48" patternUnits="userSpaceOnUse">
                    <path d="M 48 0 L 0 0 0 48" fill="none" stroke="white" strokeWidth="1" />
                  </pattern>
                </defs>
                <rect width="1200" height="320" fill="url(#profile-grid)" />
                <circle cx="980" cy="60" r="180" fill="white" fillOpacity="0.16" />
                <circle cx="180" cy="270" r="140" fill="white" fillOpacity="0.12" />
              </svg>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/40 via-transparent to-transparent pointer-events-none" />

            {/* Cover Action Controls (Owner Only) */}
            {!isPublicView && (
              <div className="absolute top-3.5 right-3.5 flex items-center gap-2 z-10">
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 hover:bg-white text-[#14264B] text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>{hasCoverPhoto ? 'Change Cover' : 'Upload Cover'}</span>
                </button>
                {hasCoverPhoto && (
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveTarget('cover')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/70 hover:bg-slate-900 text-white text-xs font-semibold transition-colors cursor-pointer"
                    aria-label="Remove cover photo"
                    title="Remove cover photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Identity Section Below Cover */}
          <div className="px-5 sm:px-8 pb-6 sm:pb-7">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              {/* Overlapping Circular Avatar */}
              <div className="flex items-end gap-4 -mt-14 sm:-mt-16 relative z-10">
                <div className="relative">
                  <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full ring-4 ring-white bg-white shadow-md overflow-hidden flex items-center justify-center">
                    <UserAvatar
                      src={profileUser.avatar}
                      name={displayName}
                      className="w-full h-full"
                      iconClassName="w-12 h-12"
                      roundedClassName="rounded-full"
                    />
                  </div>

                  {!isPublicView && (
                    <div className="absolute -bottom-1 -right-1 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        className="w-9 h-9 rounded-full bg-[#2563EB] hover:bg-blue-700 text-white border-2 border-white shadow-sm flex items-center justify-center transition-colors cursor-pointer"
                        aria-label={hasAvatarPhoto ? 'Change profile photo' : 'Upload profile photo'}
                        title={hasAvatarPhoto ? 'Change profile photo' : 'Upload profile photo'}
                      >
                        <Camera className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {!isPublicView && hasAvatarPhoto && (
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveTarget('avatar')}
                    className="mb-1 text-xs font-semibold text-slate-500 hover:text-rose-600 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Remove photo
                  </button>
                )}
              </div>

              {/* Action Buttons: Public View Toggle & Edit Profile */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1 sm:pt-3">
                <button
                  type="button"
                  onClick={handleTogglePublicView}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isPublicView
                      ? 'bg-[#EFF6FF] border-blue-200 text-[#2563EB]'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {isPublicView ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{isPublicView ? 'Exit Public View' : 'Public View'}</span>
                </button>

                {!isPublicView && !isEditing && (
                  <button
                    type="button"
                    onClick={() => startEditing('all')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Profile</span>
                  </button>
                )}

                {!isPublicView && isEditing && (
                  <>
                    <button
                      type="button"
                      onClick={handleCancelEditing}
                      disabled={savingForm}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveProfile()}
                      disabled={savingForm}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingForm ? 'Saving...' : 'Save Changes'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Name, Role Metadata, and Email Verified Status */}
            <div className="mt-5 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14264B] tracking-tight">
                    {loadingProfile && !profileUser.id ? 'Loading Profile...' : displayName}
                  </h1>
                  {authEmailVerified ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Email Verified</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Email Not Verified</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-600 font-medium">
                  <span className="text-[#2563EB] font-semibold">
                    {isFaculty ? 'Faculty' : 'Student'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-700">{identityValue}</span>
                  <span aria-hidden="true">·</span>
                  <span>{profileUser.department || 'Saveetha Engineering College'}</span>
                  {(isFaculty ? profileUser.designation : profileUser.year) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{isFaculty ? profileUser.designation : profileUser.year}</span>
                    </>
                  )}
                </div>

                {!isPublicView && !authEmailVerified && (
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSendVerificationEmail}
                      disabled={verifyingEmailAction}
                      className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer disabled:opacity-60"
                    >
                      Send Verification Email
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={handleRefreshVerification}
                      disabled={verifyingEmailAction}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#14264B] cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3 h-3 ${verifyingEmailAction ? 'animate-spin' : ''}`} />
                      <span>Refresh Status</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Real-Field Profile Completion Indicator (Owner Only) */}
              {!isPublicView && (
                <div className="w-full lg:w-72 bg-slate-50 rounded-2xl p-3.5 border border-slate-200/80 space-y-2 shrink-0">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">Profile Completeness</span>
                    <span className="font-bold text-[#2563EB] tabular-nums">
                      {completionStats.completed} / {completionStats.total} ({completionStats.percent}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-[#2563EB] rounded-full transition-all duration-300"
                      style={{ width: `${completionStats.percent}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Main Two-Column Profile Content */}
        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column (4 cols): Basic Info, Professional Links, Privacy Controls */}
          <div className="lg:col-span-5 space-y-5">
            {/* Basic Information Card */}
            <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#2563EB]" />
                  <h2 className="text-base font-extrabold text-[#14264B]">Basic Information</h2>
                </div>
                {!isPublicView && !canEditSection('basic') && (
                  <button
                    type="button"
                    onClick={() => startEditing('basic')}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                    aria-label="Edit basic information"
                    title="Edit basic information"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
              </div>

              {canEditSection('basic') ? (
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="prof-name">
                      Full Name
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      value={draft.name}
                      onChange={e => setDraft(prev => ({ ...prev, name: e.target.value }))}
                      required
                      maxLength={120}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                    />
                  </div>

                  {/* Read-only Identity Field */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700">{identityLabel}</label>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                        <Lock className="w-3 h-3" /> Read-only
                      </span>
                    </div>
                    <input
                      type="text"
                      value={identityValue}
                      disabled
                      readOnly
                      className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-500 cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="prof-dept">
                      Department
                    </label>
                    <select
                      id="prof-dept"
                      value={draft.department}
                      onChange={e => setDraft(prev => ({ ...prev, department: e.target.value }))}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB] cursor-pointer"
                    >
                      {!DEPARTMENTS_LIST.includes(draft.department) && draft.department && (
                        <option value={draft.department}>{draft.department}</option>
                      )}
                      {DEPARTMENTS_LIST.map(dep => (
                        <option key={dep} value={dep}>
                          {dep}
                        </option>
                      ))}
                    </select>
                  </div>

                  {isFaculty ? (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="prof-designation">
                        Designation
                      </label>
                      <select
                        id="prof-designation"
                        value={draft.designation}
                        onChange={e => setDraft(prev => ({ ...prev, designation: e.target.value }))}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB] cursor-pointer"
                      >
                        {!FACULTY_DESIGNATIONS.includes(draft.designation) && draft.designation && (
                          <option value={draft.designation}>{draft.designation}</option>
                        )}
                        {FACULTY_DESIGNATIONS.map(des => (
                          <option key={des} value={des}>
                            {des}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="prof-year">
                        Academic Year
                      </label>
                      <select
                        id="prof-year"
                        value={draft.year}
                        onChange={e => setDraft(prev => ({ ...prev, year: e.target.value }))}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB] cursor-pointer"
                      >
                        {!STUDENT_YEARS.includes(draft.year) && draft.year && (
                          <option value={draft.year}>{draft.year}</option>
                        )}
                        {STUDENT_YEARS.map(yr => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="prof-residential">
                      Residential Status
                    </label>
                    <select
                      id="prof-residential"
                      value={draft.residentialStatus}
                      onChange={e => setDraft(prev => ({ ...prev, residentialStatus: e.target.value }))}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB] cursor-pointer"
                    >
                      <option value="" disabled className="text-slate-400">
                        Select Residential Status
                      </option>
                      <option value="Dayscholar" className="text-slate-900">Dayscholar</option>
                      <option value="Hosteler" className="text-slate-900">Hosteler</option>
                    </select>
                  </div>

                  <GenderSelectorField
                    idPrefix="profile-gender"
                    size="compact"
                    required={false}
                    value={draft.gender}
                    onChange={selected => setDraft(prev => ({ ...prev, gender: selected }))}
                  />

                  {/* Read-only Email */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700">Email Address</label>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                        <Lock className="w-3 h-3" /> Linked to Auth
                      </span>
                    </div>
                    <input
                      type="email"
                      value={profileUser.email || ''}
                      disabled
                      readOnly
                      className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-500 cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="prof-phone">
                      Phone Number
                    </label>
                    <input
                      id="prof-phone"
                      type="tel"
                      value={draft.phone}
                      onChange={e => {
                        const nextPhone = e.target.value;
                        setDraft(prev => ({
                          ...prev,
                          phone: nextPhone,
                          whatsappNumber:
                            !profileUser.whatsappNumber && prev.whatsappNumber === prev.phone
                              ? nextPhone
                              : prev.whatsappNumber
                        }));
                      }}
                      placeholder="e.g. +91 98765 43210"
                      maxLength={30}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700" htmlFor="prof-whatsapp">
                        WhatsApp Number
                      </label>
                      {draft.phone.trim() && draft.whatsappNumber !== draft.phone && (
                        <button
                          type="button"
                          onClick={() => setDraft(prev => ({ ...prev, whatsappNumber: prev.phone }))}
                          className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                        >
                          Use same as phone
                        </button>
                      )}
                    </div>
                    <input
                      id="prof-whatsapp"
                      type="tel"
                      value={draft.whatsappNumber}
                      onChange={e => setDraft(prev => ({ ...prev, whatsappNumber: e.target.value }))}
                      placeholder="e.g. +91 98765 43210"
                      maxLength={30}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                    />
                  </div>

                  {editingSection === 'basic' && (
                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleCancelEditing}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingForm}
                        className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        {savingForm ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <dl className="space-y-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-xs font-medium text-slate-500 flex items-center gap-1.5 shrink-0">
                      <IdCard className="w-3.5 h-3.5 text-slate-400" />
                      <span>{identityLabel}</span>
                    </dt>
                    <dd className="text-xs sm:text-sm font-semibold font-mono text-[#14264B] text-right">
                      {identityValue}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-xs font-medium text-slate-500 flex items-center gap-1.5 shrink-0">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>Department</span>
                    </dt>
                    <dd className="text-xs sm:text-sm font-semibold text-slate-800 text-right">
                      {profileUser.department || 'Not specified'}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-xs font-medium text-slate-500 flex items-center gap-1.5 shrink-0">
                      <GraduationCap className="w-3.5 h-3.5 text-slate-400" />
                      <span>{isFaculty ? 'Designation' : 'Academic Year'}</span>
                    </dt>
                    <dd className="text-xs sm:text-sm font-semibold text-slate-800 text-right">
                      {(isFaculty ? profileUser.designation : profileUser.year) || 'Not specified'}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-xs font-medium text-slate-500 flex items-center gap-1.5 shrink-0">
                      <IdCard className="w-3.5 h-3.5 text-slate-400" />
                      <span>Residential Status</span>
                    </dt>
                    <dd className="text-xs sm:text-sm font-semibold text-slate-800 text-right">
                      {profileUser.residentialStatus || 'Not specified'}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-xs font-medium text-slate-500 flex items-center gap-1.5 shrink-0">
                      <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                      <span>Gender</span>
                    </dt>
                    <dd className="text-xs sm:text-sm font-semibold text-slate-800 text-right">
                      {formatUserGenderLabel(profileUser.gender)}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-3 pt-2 border-t border-slate-100">
                    <dt className="text-xs font-medium text-slate-500 flex items-center gap-1.5 shrink-0">
                      <Mail className="w-3.5 h-3.5 text-slate-400" />
                      <span>Email</span>
                    </dt>
                    <dd className="text-xs sm:text-sm font-semibold text-slate-800 text-right break-all">
                      {visibleEmail ? (
                        profileUser.email || 'Not specified'
                      ) : (
                        <span className="text-slate-400 font-normal">Hidden by privacy settings</span>
                      )}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-xs font-medium text-slate-500 flex items-center gap-1.5 shrink-0">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span>Phone</span>
                    </dt>
                    <dd className="text-xs sm:text-sm font-semibold text-slate-800 text-right tabular-nums">
                      {visiblePhone ? (
                        profileUser.phone?.trim() || (
                          <span className="text-slate-400 font-normal">Not added</span>
                        )
                      ) : (
                        <span className="text-slate-400 font-normal">Hidden by privacy settings</span>
                      )}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-xs font-medium text-slate-500 flex items-center gap-1.5 shrink-0">
                      <MessageCircle className="w-3.5 h-3.5 text-slate-400" />
                      <span>WhatsApp</span>
                    </dt>
                    <dd className="text-xs sm:text-sm font-semibold text-slate-800 text-right tabular-nums">
                      {visibleWhatsapp ? (
                        (profileUser.whatsappNumber ?? profileUser.phone)?.trim() || (
                          <span className="text-slate-400 font-normal">Not added</span>
                        )
                      ) : (
                        <span className="text-slate-400 font-normal">Hidden by privacy settings</span>
                      )}
                    </dd>
                  </div>
                </dl>
              )}
            </section>

            {/* Professional Links Card */}
            <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Linkedin className="w-4 h-4 text-[#2563EB]" />
                  <h2 className="text-base font-extrabold text-[#14264B]">Professional Links</h2>
                </div>
                {!isPublicView && !canEditSection('professional') && (
                  <button
                    type="button"
                    onClick={() => startEditing('professional')}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                    aria-label="Edit professional links"
                    title="Edit professional links"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
              </div>

              {canEditSection('professional') ? (
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="prof-linkedin">
                      LinkedIn Profile URL
                    </label>
                    <div className="relative">
                      <Linkedin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                      <input
                        id="prof-linkedin"
                        type="url"
                        value={draft.linkedinUrl}
                        onChange={e => setDraft(prev => ({ ...prev, linkedinUrl: e.target.value }))}
                        placeholder="https://www.linkedin.com/in/username"
                        maxLength={300}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="prof-github">
                      GitHub Profile URL
                    </label>
                    <div className="relative">
                      <Github className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                      <input
                        id="prof-github"
                        type="url"
                        value={draft.githubUrl}
                        onChange={e => setDraft(prev => ({ ...prev, githubUrl: e.target.value }))}
                        placeholder="https://github.com/username"
                        maxLength={300}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                      />
                    </div>
                  </div>

                  {editingSection === 'professional' && (
                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleCancelEditing}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingForm}
                        className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        {savingForm ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {profileUser.linkedinUrl?.trim() && isValidExternalProfileUrl(profileUser.linkedinUrl) ? (
                    <a
                      href={profileUser.linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 hover:bg-[#EFF6FF] border border-slate-200/70 transition-colors group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-[#2563EB] shrink-0">
                          <Linkedin className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#14264B]">LinkedIn</div>
                          <div className="text-xs text-slate-500 truncate">{profileUser.linkedinUrl}</div>
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#2563EB] shrink-0" />
                    </a>
                  ) : (
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50/70 border border-dashed border-slate-200 text-xs text-slate-500">
                      <span className="flex items-center gap-2">
                        <Linkedin className="w-4 h-4 text-slate-400" />
                        <span>LinkedIn URL not added</span>
                      </span>
                      {!isPublicView && (
                        <button
                          type="button"
                          onClick={() => startEditing('professional')}
                          className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
                        >
                          Add
                        </button>
                      )}
                    </div>
                  )}

                  {profileUser.githubUrl?.trim() && isValidExternalProfileUrl(profileUser.githubUrl) ? (
                    <a
                      href={profileUser.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 hover:bg-[#EFF6FF] border border-slate-200/70 transition-colors group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-800 shrink-0">
                          <Github className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#14264B]">GitHub</div>
                          <div className="text-xs text-slate-500 truncate">{profileUser.githubUrl}</div>
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#2563EB] shrink-0" />
                    </a>
                  ) : (
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50/70 border border-dashed border-slate-200 text-xs text-slate-500">
                      <span className="flex items-center gap-2">
                        <Github className="w-4 h-4 text-slate-400" />
                        <span>GitHub URL not added</span>
                      </span>
                      {!isPublicView && (
                        <button
                          type="button"
                          onClick={() => startEditing('professional')}
                          className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
                        >
                          Add
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Privacy Controls Card (Owner Mode Only) */}
            {!isPublicView && (
              <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-3.5">
                <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
                  <Shield className="w-4 h-4 text-[#2563EB]" />
                  <h2 className="text-base font-extrabold text-[#14264B]">Public View Privacy</h2>
                </div>
                <p className="text-xs text-slate-500">
                  Control which contact details appear when previewing or sharing your Public View.
                </p>

                <div className="space-y-2.5">
                  {[
                    { key: 'showEmail' as const, label: 'Show Email Address' },
                    { key: 'showPhone' as const, label: 'Show Phone Number' },
                    { key: 'showWhatsapp' as const, label: 'Show WhatsApp Number' }
                  ].map(opt => (
                    <label
                      key={opt.key}
                      className="flex items-center justify-between gap-3 py-1.5 cursor-pointer"
                    >
                      <span className="text-xs font-semibold text-slate-700">{opt.label}</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={privacy[opt.key]}
                        onClick={() => handlePrivacyToggle(opt.key)}
                        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors cursor-pointer ${
                          privacy[opt.key] ? 'bg-[#2563EB]' : 'bg-slate-200'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                            privacy[opt.key] ? 'translate-x-4 ml-0.5' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </label>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right Column (7 cols): About, Skills/Interests/Expertise, Optional Resume, Active Desks */}
          <div className="lg:col-span-7 space-y-5">
            {/* About / Bio Card */}
            <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <h2 className="text-base font-extrabold text-[#14264B]">
                  {isFaculty ? 'About / Professional Bio' : 'About / Short Bio'}
                </h2>
                {!isPublicView && !canEditSection('about') && (
                  <button
                    type="button"
                    onClick={() => startEditing('about')}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                    aria-label="Edit bio"
                    title="Edit bio"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
              </div>

              {canEditSection('about') ? (
                <div className="space-y-3">
                  <textarea
                    rows={4}
                    maxLength={1500}
                    value={draft.bio}
                    onChange={e => setDraft(prev => ({ ...prev, bio: e.target.value }))}
                    placeholder={
                      isFaculty
                        ? 'Summarize your academic background, teaching focus, and research mentorship...'
                        : 'Share a short bio about your academic interests, focus areas, and goals...'
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-sm text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                  />
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="tabular-nums">{draft.bio.length} / 1500 characters</span>
                    {editingSection === 'about' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCancelEditing}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingForm}
                          className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          {savingForm ? 'Saving...' : 'Save Changes'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : profileUser.bio?.trim() ? (
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {profileUser.bio}
                </p>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50/70 border border-dashed border-slate-200 flex items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm text-slate-500">
                    {isFaculty
                      ? 'No professional bio added yet.'
                      : 'No bio added yet. Introduce yourself to peers and faculty.'}
                  </p>
                  {!isPublicView && (
                    <button
                      type="button"
                      onClick={() => startEditing('about')}
                      className="text-xs font-semibold text-[#2563EB] hover:underline shrink-0 cursor-pointer"
                    >
                      Add Bio
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Skills, Interests & Faculty Areas of Expertise */}
            <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#2563EB]" />
                  <h2 className="text-base font-extrabold text-[#14264B]">
                    {isFaculty ? 'Skills, Interests & Expertise' : 'Skills & Interests'}
                  </h2>
                </div>
                {!isPublicView && !canEditSection('tags') && (
                  <button
                    type="button"
                    onClick={() => startEditing('tags')}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                    aria-label="Edit skills and interests"
                    title="Edit skills and interests"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
              </div>

              {canEditSection('tags') ? (
                <div className="space-y-5">
                  {/* Skills Editor */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">Skills</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={skillInput}
                        onChange={e => setSkillInput(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addTag('skills', skillInput, setSkillInput);
                          }
                        }}
                        placeholder="Add a skill (e.g. React, Embedded C, Python)"
                        className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                      />
                      <button
                        type="button"
                        onClick={() => addTag('skills', skillInput, setSkillInput)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#EFF6FF] text-[#2563EB] hover:bg-blue-100 text-xs font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {draft.skills.map((item, idx) => (
                        <span
                          key={`${item}-${idx}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] text-xs font-semibold"
                        >
                          <span>{item}</span>
                          <button
                            type="button"
                            onClick={() => removeTag('skills', idx)}
                            className="hover:text-blue-900 cursor-pointer"
                            aria-label={`Remove ${item}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Interests Editor */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">Interests</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={interestInput}
                        onChange={e => setInterestInput(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addTag('interests', interestInput, setInterestInput);
                          }
                        }}
                        placeholder="Add an interest (e.g. Robotics, Open Source, UI Design)"
                        className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                      />
                      <button
                        type="button"
                        onClick={() => addTag('interests', interestInput, setInterestInput)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {draft.interests.map((item, idx) => (
                        <span
                          key={`${item}-${idx}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold"
                        >
                          <span>{item}</span>
                          <button
                            type="button"
                            onClick={() => removeTag('interests', idx)}
                            className="hover:text-slate-900 cursor-pointer"
                            aria-label={`Remove ${item}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Faculty Areas of Expertise Editor */}
                  {isFaculty && (
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-slate-700">
                        Areas of Expertise
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={expertiseInput}
                          onChange={e => setExpertiseInput(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addTag('areasOfExpertise', expertiseInput, setExpertiseInput);
                            }
                          }}
                          placeholder="Add an area of expertise (e.g. Distributed Systems, VLSI)"
                          className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                        />
                        <button
                          type="button"
                          onClick={() => addTag('areasOfExpertise', expertiseInput, setExpertiseInput)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#EFF6FF] text-[#2563EB] hover:bg-blue-100 text-xs font-bold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {draft.areasOfExpertise.map((item, idx) => (
                          <span
                            key={`${item}-${idx}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#EFF6FF] text-[#14264B] text-xs font-semibold border border-blue-100"
                          >
                            <span>{item}</span>
                            <button
                              type="button"
                              onClick={() => removeTag('areasOfExpertise', idx)}
                              className="hover:text-[#2563EB] cursor-pointer"
                              aria-label={`Remove ${item}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {editingSection === 'tags' && (
                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleCancelEditing}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingForm}
                        className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        {savingForm ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Skills Display */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-slate-500">Skills</h3>
                    {profileUser.skills && profileUser.skills.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {profileUser.skills.map((skill, idx) => (
                          <span
                            key={`${skill}-${idx}`}
                            className="px-3 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] text-xs font-semibold"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">No skills listed yet.</p>
                    )}
                  </div>

                  {/* Interests Display */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <h3 className="text-xs font-bold text-slate-500">Interests</h3>
                    {profileUser.interests && profileUser.interests.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {profileUser.interests.map((interest, idx) => (
                          <span
                            key={`${interest}-${idx}`}
                            className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold"
                          >
                            {interest}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">No interests listed yet.</p>
                    )}
                  </div>

                  {/* Faculty Areas of Expertise Display */}
                  {isFaculty && (
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <h3 className="text-xs font-bold text-slate-500">Areas of Expertise</h3>
                      {profileUser.areasOfExpertise && profileUser.areasOfExpertise.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {profileUser.areasOfExpertise.map((area, idx) => (
                            <span
                              key={`${area}-${idx}`}
                              className="px-3 py-1 rounded-lg bg-[#EFF6FF] text-[#14264B] border border-blue-100 text-xs font-semibold"
                            >
                              {area}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">No areas of expertise added yet.</p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Optional Resume Upload Card */}
            <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#2563EB]" />
                  <h2 className="text-base font-extrabold text-[#14264B]">Resume / CV</h2>
                  <span className="text-xs font-medium text-slate-400">· Optional</span>
                </div>
                {!isPublicView && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                    <Lock className="w-3 h-3" /> Private to your account
                  </span>
                )}
              </div>

              {isPublicView ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center gap-3 text-xs text-slate-600">
                  <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    Resumes are stored privately and are not exposed in Public View.
                  </span>
                </div>
              ) : (
                <div className="space-y-3">
                  {resumeError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{resumeError}</span>
                    </div>
                  )}

                  {resumeUploading && (
                    <div className="space-y-1.5 p-3.5 rounded-xl bg-[#EFF6FF] border border-blue-200">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#2563EB]">
                        <span>Uploading Resume PDF...</span>
                        <span className="tabular-nums">{resumeProgress}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-blue-100 overflow-hidden">
                        <div
                          className="h-full bg-[#2563EB] transition-all duration-150"
                          style={{ width: `${resumeProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {profileUser.resume?.url ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#14264B] truncate">
                            {profileUser.resume.fileName}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            PDF · {formatFileSize(profileUser.resume.fileSize)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setShowResumePreview(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </button>
                        <a
                          href={profileUser.resume.url}
                          download={profileUser.resume.fileName}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-blue-100 text-xs font-semibold text-[#2563EB] transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => resumeInputRef.current?.click()}
                          disabled={resumeUploading}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveTarget('resume')}
                          disabled={resumeUploading}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-60"
                          aria-label="Remove resume"
                          title="Remove resume"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-5 rounded-xl bg-slate-50/70 border border-dashed border-slate-300 flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="space-y-1 text-center sm:text-left">
                        <p className="text-sm font-semibold text-slate-800">
                          Upload your PDF resume (optional)
                        </p>
                        <p className="text-xs text-slate-500">
                          PDF format only, up to 5 MB. Not required to complete your profile.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => resumeInputRef.current?.click()}
                        disabled={resumeUploading}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload PDF</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Real Active Desks Membership Card (Grounded in Firestore) */}
            <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#2563EB]" />
                  <h2 className="text-base font-extrabold text-[#14264B]">Active Desks</h2>
                </div>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  {loadingDesks ? '—' : `${joinedDesks.length} Joined`}
                </span>
              </div>

              {loadingDesks ? (
                <div className="space-y-2">
                  <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                  <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                </div>
              ) : joinedDesks.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50/70 border border-dashed border-slate-200 flex items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm text-slate-500">
                    Not a member of any official desk yet.
                  </p>
                  {!isPublicView && (
                    <button
                      type="button"
                      onClick={() => navigate(isFaculty ? '/faculty#my-desks' : '/student/dashboard#available-desks')}
                      className="text-xs font-semibold text-[#2563EB] hover:underline shrink-0 cursor-pointer"
                    >
                      Explore Desks
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {joinedDesks.map(desk => (
                    <button
                      key={desk.id}
                      type="button"
                      onClick={() => navigate(`/desk/${desk.id}`)}
                      className="text-left p-3.5 rounded-xl bg-slate-50 hover:bg-[#EFF6FF] border border-slate-200/80 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#14264B] group-hover:text-[#2563EB] truncate">
                          {desk.name}
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {desk.category} · {desk.room || 'Campus'}
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#2563EB] shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </form>
      </main>

      <BottomNav />

      {/* Image Preview & Crop/Reposition Modal */}
      <ImageCropModal
        isOpen={cropModalState.isOpen}
        mode={cropModalState.mode}
        imageSrc={cropModalState.imageSrc}
        fileName={cropModalState.fileName}
        uploading={mediaUploading}
        progress={mediaProgress}
        error={mediaError}
        onCancel={() => {
          if (!mediaUploading) {
            setCropModalState(prev => ({ ...prev, isOpen: false, imageSrc: '' }));
          }
        }}
        onConfirm={handleConfirmCroppedImage}
      />

      {/* Resume Preview Modal */}
      <ResumePreviewModal
        isOpen={showResumePreview}
        resume={profileUser.resume}
        onClose={() => setShowResumePreview(false)}
      />

      {/* Unsaved Changes Guard Modal */}
      {pendingActionAfterDiscard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Unsaved changes"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="text-base font-extrabold text-[#14264B]">Discard unsaved changes?</h3>
            <p className="text-xs sm:text-sm text-slate-600">
              You have unsaved edits on your profile. Leaving edit mode now will discard them.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingActionAfterDiscard(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = pendingActionAfterDiscard;
                  setPendingActionAfterDiscard(null);
                  fn();
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Discard Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Removal Modal (Avatar / Cover / Resume) */}
      {confirmRemoveTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm removal"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="text-base font-extrabold text-[#14264B]">
              {confirmRemoveTarget === 'avatar'
                ? 'Remove Profile Photo?'
                : confirmRemoveTarget === 'cover'
                ? 'Remove Cover Banner?'
                : 'Remove Resume PDF?'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              {confirmRemoveTarget === 'avatar'
                ? 'Your profile will revert to the default avatar icon.'
                : confirmRemoveTarget === 'cover'
                ? 'Your profile header will revert to the default gradient banner.'
                : 'Your uploaded PDF resume will be permanently removed from your profile.'}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmRemoveTarget(null)}
                disabled={removingMedia}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRemoveMedia}
                disabled={removingMedia}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{removingMedia ? 'Removing...' : 'Remove'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
