import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { onboardingService, userService } from '../services';
import { auth } from '../lib/firebase';
import { InstitutionalLogos } from '../components/branding/InstitutionalLogos';
import { BackgroundWaves } from '../components/welcome/BackgroundWaves';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { BackButton } from '../components/common/BackButton';
import { User as UserType } from '../types';
import {
  MAX_BIO_LENGTH,
  MAX_PROFILE_TAGS,
  addProfileTag,
  buildGithubProfileUrl,
  buildProfileCompletionPayload,
  buildProfileDraftPayload,
  extractGithubUsername,
  isValidGithubUsername,
  isValidLinkedinProfileUrl,
  isValidPhoneNumber,
  removeProfileTag,
  resolveWhatsappValue
} from '../utils/profileOnboarding';
import {
  ArrowRight,
  Building2,
  ExternalLink,
  Github,
  Linkedin,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Sparkles,
  User,
  UserCheck,
  X
} from 'lucide-react';
import {
  isValidFullNameInput,
  needsFullNameCorrection,
  resolveUserDisplayName,
  sanitizeFullNameInput
} from '../utils/userDisplayName';

export const ProfileSetupPage: React.FC = () => {
  const { currentUser, setCurrentUser, updateUserProfile } = useApp();
  const navigate = useNavigate();

  const role = currentUser.role;
  const isFaculty = role === 'faculty';

  const [retrievedUser, setRetrievedUser] = useState<UserType>(currentUser);
  const [fullNameInput, setFullNameInput] = useState(() => resolveUserDisplayName(currentUser, ''));
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [whatsappNumber, setWhatsappNumber] = useState(currentUser.whatsappNumber || '');
  const [sameAsPhone, setSameAsPhone] = useState(() => {
    const p = (currentUser.phone || '').trim();
    const w = (currentUser.whatsappNumber || '').trim();
    return Boolean(p && w && p === w);
  });
  const [linkedinUrl, setLinkedinUrl] = useState(currentUser.linkedinUrl || '');
  const [githubUsername, setGithubUsername] = useState(() =>
    extractGithubUsername(currentUser.githubUrl)
  );
  const [bio, setBio] = useState(currentUser.bio || '');
  const [skills, setSkills] = useState<string[]>(
    Array.isArray(currentUser.skills) ? currentUser.skills : []
  );
  const [interests, setInterests] = useState<string[]>(
    Array.isArray(currentUser.interests) ? currentUser.interests : []
  );
  const [areasOfExpertise, setAreasOfExpertise] = useState<string[]>(
    Array.isArray(currentUser.areasOfExpertise) ? currentUser.areasOfExpertise : []
  );

  const [skillInput, setSkillInput] = useState('');
  const [interestInput, setInterestInput] = useState('');
  const [expertiseInput, setExpertiseInput] = useState('');

  const [loading, setLoading] = useState(false);
  const [hydrating, setHydrating] = useState(false);
  const [draftState, setDraftState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState('');
  const hydratedUidRef = useRef<string>('');
  const remoteHydratedRef = useRef<boolean>(false);
  const isDirtyRef = useRef<boolean>(false);
  const submittedRef = useRef<boolean>(false);
  const lastDraftHashRef = useRef<string>('');
  const latestDraftPayloadRef = useRef<Partial<UserType>>({});
  const draftTimerRef = useRef<number | null>(null);

  const hydrateFormFromProfile = (profile: UserType) => {
    setRetrievedUser(profile);
    const resolvedName = resolveUserDisplayName(profile, '');
    setFullNameInput(resolvedName);
    const nextPhone = profile.phone || '';
    const nextWhatsapp = profile.whatsappNumber || '';
    const isSynced = Boolean(
      nextPhone.trim() && nextWhatsapp.trim() && nextPhone.trim() === nextWhatsapp.trim()
    );

    setPhone(nextPhone);
    setWhatsappNumber(isSynced ? nextPhone : nextWhatsapp);
    setSameAsPhone(isSynced);
    setLinkedinUrl(profile.linkedinUrl || '');
    setGithubUsername(extractGithubUsername(profile.githubUrl));
    setBio(profile.bio || '');
    setSkills(Array.isArray(profile.skills) ? profile.skills : []);
    setInterests(Array.isArray(profile.interests) ? profile.interests : []);
    setAreasOfExpertise(
      Array.isArray(profile.areasOfExpertise) ? profile.areasOfExpertise : []
    );

    const initialDraft = buildProfileDraftPayload({
      fullName: needsFullNameCorrection(profile) ? resolvedName : undefined,
      role: profile.role,
      phone: nextPhone,
      whatsappNumber: isSynced ? nextPhone : nextWhatsapp,
      sameAsPhone: isSynced,
      linkedinUrl: profile.linkedinUrl || '',
      githubUsername: extractGithubUsername(profile.githubUrl),
      bio: profile.bio || '',
      skills: Array.isArray(profile.skills) ? profile.skills : [],
      interests: Array.isArray(profile.interests) ? profile.interests : [],
      areasOfExpertise: Array.isArray(profile.areasOfExpertise) ? profile.areasOfExpertise : [],
      existingUser: profile
    });
    lastDraftHashRef.current = JSON.stringify(initialDraft);
  };

  // Retrieve latest registration & profile details directly from Firebase profile
  useEffect(() => {
    let active = true;
    const uid = auth.currentUser?.uid || currentUser.id;
    if (!uid) return;

    if (hydratedUidRef.current !== uid) {
      isDirtyRef.current = false;
      submittedRef.current = false;
      remoteHydratedRef.current = false;
      hydrateFormFromProfile(currentUser);
      hydratedUidRef.current = uid;
    }

    setHydrating(true);
    userService
      .getUserProfile(uid)
      .then(remoteProfile => {
        if (!active) return;
        if (remoteProfile) {
          const mergedProfile = { ...currentUser, ...remoteProfile };
          setRetrievedUser(mergedProfile);
          if (!isDirtyRef.current) {
            hydrateFormFromProfile(mergedProfile);
          }
        }
        remoteHydratedRef.current = true;
      })
      .finally(() => {
        if (active) setHydrating(false);
      });

    return () => {
      active = false;
    };
  }, [currentUser.id]);

  // Keep WhatsApp synced live when "Same as phone number" is checked
  useEffect(() => {
    if (sameAsPhone) {
      setWhatsappNumber(phone);
    }
  }, [sameAsPhone, phone]);

  // Debounced auto-save for partial additional profile fields without marking Step 2 complete
  useEffect(() => {
    if (!remoteHydratedRef.current || loading || submittedRef.current) return;
    if (retrievedUser.profileCompleted === true) return;
    const targetUid = auth.currentUser?.uid || currentUser.id;
    if (!targetUid) return;

    const draftPayload = buildProfileDraftPayload({
      fullName: needsFullNameCorrection(retrievedUser) ? fullNameInput : undefined,
      role,
      phone,
      whatsappNumber,
      sameAsPhone,
      linkedinUrl,
      githubUsername,
      bio,
      skills,
      interests,
      areasOfExpertise,
      existingUser: retrievedUser
    });

    latestDraftPayloadRef.current = draftPayload;
    const nextHash = JSON.stringify(draftPayload);
    if (Object.keys(draftPayload).length === 0 || nextHash === lastDraftHashRef.current) {
      return;
    }

    if (draftTimerRef.current) {
      window.clearTimeout(draftTimerRef.current);
    }

    draftTimerRef.current = window.setTimeout(async () => {
      if (submittedRef.current) return;
      setDraftState('saving');
      try {
        await updateUserProfile(draftPayload, {
          throwOnError: false,
          preserveProfileCompleted: true
        });
        lastDraftHashRef.current = nextHash;
        setDraftState('saved');
      } catch {
        setDraftState('idle');
      }
    }, 650);

    return () => {
      if (draftTimerRef.current) {
        window.clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
    };
  }, [
    role,
    fullNameInput,
    phone,
    whatsappNumber,
    sameAsPhone,
    linkedinUrl,
    githubUsername,
    bio,
    skills,
    interests,
    areasOfExpertise,
    loading,
    retrievedUser.profileCompleted,
    currentUser.id,
    updateUserProfile
  ]);

  // Flush any pending valid draft immediately on pagehide or unmount
  useEffect(() => {
    const flushPendingDraft = () => {
      if (submittedRef.current || !remoteHydratedRef.current) return;
      if (retrievedUser.profileCompleted === true) return;
      const targetUid = auth.currentUser?.uid || currentUser.id;
      if (!targetUid) return;
      const payload = latestDraftPayloadRef.current;
      const hash = JSON.stringify(payload);
      if (Object.keys(payload).length === 0 || hash === lastDraftHashRef.current) return;
      lastDraftHashRef.current = hash;
      userService
        .updateUserProfile(targetUid, payload, {
          throwOnError: false,
          preserveProfileCompleted: true
        })
        .catch(() => {});
    };

    window.addEventListener('pagehide', flushPendingDraft);
    return () => {
      window.removeEventListener('pagehide', flushPendingDraft);
      flushPendingDraft();
    };
  }, [currentUser.id, retrievedUser.profileCompleted]);

  const markDirty = () => {
    isDirtyRef.current = true;
    setDraftState('idle');
  };

  const handleToggleSameAsPhone = (checked: boolean) => {
    markDirty();
    setSameAsPhone(checked);
    if (checked) {
      setWhatsappNumber(phone);
    }
  };

  const handleAddSkill = () => {
    if (!skillInput.trim()) return;
    markDirty();
    setSkills(prev => addProfileTag(prev, skillInput, MAX_PROFILE_TAGS));
    setSkillInput('');
  };

  const handleAddInterest = () => {
    if (!interestInput.trim()) return;
    markDirty();
    setInterests(prev => addProfileTag(prev, interestInput, MAX_PROFILE_TAGS));
    setInterestInput('');
  };

  const handleAddExpertise = () => {
    if (!expertiseInput.trim()) return;
    markDirty();
    setAreasOfExpertise(prev => addProfileTag(prev, expertiseInput, MAX_PROFILE_TAGS));
    setExpertiseInput('');
  };

  const cleanedGithubUsername = extractGithubUsername(githubUsername);
  const generatedGithubUrl = buildGithubProfileUrl(githubUsername);
  const githubValid = isValidGithubUsername(githubUsername);

  const requiresFullNameInput = needsFullNameCorrection(retrievedUser);
  const resolvedRetrievedDisplayName = resolveUserDisplayName(retrievedUser, 'User');

  const handleSaveAndContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (requiresFullNameInput && !isValidFullNameInput(fullNameInput)) {
      setError('Please enter your actual full name rather than an email address or placeholder.');
      return;
    }

    const effectiveWhatsapp = resolveWhatsappValue(whatsappNumber, phone, sameAsPhone);

    if (!isValidPhoneNumber(phone)) {
      setError('Please enter a valid phone number (7–20 digits or standard phone characters).');
      return;
    }

    if (!sameAsPhone && !isValidPhoneNumber(effectiveWhatsapp)) {
      setError('Please enter a valid WhatsApp number (7–20 digits or standard phone characters).');
      return;
    }

    if (!isValidLinkedinProfileUrl(linkedinUrl)) {
      setError('LinkedIn profile must be a valid LinkedIn URL starting with https:// or http://.');
      return;
    }

    if (!isValidGithubUsername(githubUsername)) {
      setError('Please enter a valid GitHub username (letters, numbers, or single hyphens).');
      return;
    }

    if (bio.trim().length > MAX_BIO_LENGTH) {
      setError(`Bio must be ${MAX_BIO_LENGTH} characters or fewer.`);
      return;
    }

    // Commit any uncommitted tag input text so users don't lose typed items on submit
    const finalSkills = skillInput.trim()
      ? addProfileTag(skills, skillInput, MAX_PROFILE_TAGS)
      : skills;
    const finalInterests = interestInput.trim()
      ? addProfileTag(interests, interestInput, MAX_PROFILE_TAGS)
      : interests;
    const finalExpertise = expertiseInput.trim()
      ? addProfileTag(areasOfExpertise, expertiseInput, MAX_PROFILE_TAGS)
      : areasOfExpertise;

    setSkills(finalSkills);
    setInterests(finalInterests);
    setAreasOfExpertise(finalExpertise);
    setSkillInput('');
    setInterestInput('');
    setExpertiseInput('');

    const emailVerifiedStatus = Boolean(
      auth.currentUser?.emailVerified ?? retrievedUser.emailVerified ?? currentUser.emailVerified
    );

    const payload = buildProfileCompletionPayload({
      fullName: requiresFullNameInput ? sanitizeFullNameInput(fullNameInput) : undefined,
      role,
      phone,
      whatsappNumber,
      sameAsPhone,
      linkedinUrl,
      githubUsername,
      bio,
      skills: finalSkills,
      interests: finalInterests,
      areasOfExpertise: finalExpertise,
      emailVerified: emailVerifiedStatus,
      existingUser: retrievedUser
    });

    if (draftTimerRef.current) {
      window.clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    submittedRef.current = true;
    setLoading(true);
    try {
      await updateUserProfile(payload, {
        throwOnError: true,
        preserveProfileCompleted: false
      });

      const targetUid = auth.currentUser?.uid || currentUser.id;
      const mergedProfile: UserType = {
        ...retrievedUser,
        ...payload
      };
      const resolved = await onboardingService.syncAndResolveUserOnboarding(
        targetUid,
        mergedProfile
      );
      setCurrentUser(resolved.user);
      navigate(resolved.route, { replace: true });
    } catch (err: any) {
      submittedRef.current = false;
      setError(
        err?.message ||
          `Failed to save your ${isFaculty ? 'Faculty' : 'Student'} profile. Please try again.`
      );
    } finally {
      setLoading(false);
    }
  };

  const isEditingProfile =
    (isFaculty && currentUser.onboardingCompleted) ||
    (role === 'student' && currentUser.profileCompleted);

  const identityCode = isFaculty
    ? retrievedUser.employeeId?.trim()
    : retrievedUser.regNumber?.trim();

  return (
    <div
      className={`min-h-screen bg-[#F6F7FB] flex flex-col justify-between relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif] ${
        isEditingProfile ? 'pb-20 md:pb-0' : ''
      }`}
    >
      {/* Background Waves */}
      <BackgroundWaves />

      {isEditingProfile ? (
        <Header />
      ) : (
        <header className="max-w-[1120px] w-full mx-auto mt-4 sm:mt-6 bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-slate-200/80 px-6 py-3.5 flex items-center justify-between relative z-10">
          <InstitutionalLogos compact />
        </header>
      )}

      {/* Main Centered Profile Setup Card */}
      <main className="max-w-[900px] w-full mx-auto my-auto px-4 sm:px-6 py-8 space-y-4 relative z-10">
        {isEditingProfile && (
          <BackButton
            fallbackPath={isFaculty ? '/faculty' : '/student/dashboard'}
          />
        )}

        <div className="bg-white rounded-[24px] shadow-xl shadow-indigo-950/10 border border-slate-100 p-6 sm:p-10 space-y-7">
          {/* Header Section */}
          <div className="text-center space-y-2">
            <span className="inline-block px-3.5 py-1 rounded-full bg-blue-50 text-[#2563EB] font-extrabold text-[11px] uppercase tracking-wider border border-blue-100">
              {isFaculty ? 'STEP 2 OF 4' : 'STEP 2 OF 3'}
            </span>
            <h1 className="text-3xl sm:text-4xl font-black text-[#101B49] tracking-tight">
              Complete Your Profile
            </h1>
            <p className="text-sm text-slate-500 font-medium">
              {isFaculty
                ? 'Add a few more details to personalize your faculty workspace.'
                : 'Add a few more details to personalize your student workspace.'}
            </p>
          </div>

          {/* Synced Signup Summary Strip (Read-Only, retrieved automatically from Firebase) */}
          {(resolveUserDisplayName(retrievedUser, '') || retrievedUser.department || retrievedUser.email) && (
            <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 text-[#2563EB] flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-sm font-bold text-[#14264B] truncate">
                      {resolvedRetrievedDisplayName}
                    </span>
                    {identityCode && (
                      <span className="text-xs font-mono font-semibold text-slate-500">
                        · {identityCode}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                    {retrievedUser.department && (
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                        <span>{retrievedUser.department}</span>
                      </span>
                    )}
                    {!isFaculty && retrievedUser.year && (
                      <span>· {retrievedUser.year}</span>
                    )}
                    {isFaculty && retrievedUser.designation && (
                      <span>· {retrievedUser.designation}</span>
                    )}
                    {retrievedUser.email && (
                      <span className="inline-flex items-center gap-1 break-all">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        <span>{retrievedUser.email}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {hydrating ? (
                <span className="text-[11px] font-semibold text-slate-400">Syncing...</span>
              ) : draftState === 'saving' ? (
                <span className="text-[11px] font-semibold text-slate-400">Saving draft...</span>
              ) : draftState === 'saved' ? (
                <span className="text-[11px] font-semibold text-emerald-600">Progress saved</span>
              ) : null}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold"
            >
              {error}
            </div>
          )}

          {/* Profile Completion Form */}
          <form onSubmit={handleSaveAndContinue} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {requiresFullNameInput && (
                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="setup-fullname"
                    className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                    <input
                      id="setup-fullname"
                      type="text"
                      value={fullNameInput}
                      onChange={e => { markDirty(); setFullNameInput(e.target.value); }}
                      placeholder="Enter your full name"
                      maxLength={120}
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                    />
                  </div>
                </div>
              )}
              {/* 1. Phone Number */}
              <div className="space-y-1.5">
                <label
                  htmlFor="setup-phone"
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                >
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                  <input
                    id="setup-phone"
                    type="tel"
                    value={phone}
                    onChange={e => { markDirty(); setPhone(e.target.value); }}
                    placeholder="e.g. +91 98765 43210"
                    maxLength={30}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                  />
                </div>
              </div>

              {/* 2. WhatsApp Number + "Same as phone number" */}
              <div className="space-y-1.5">
                <label
                  htmlFor="setup-whatsapp"
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                >
                  WhatsApp Number
                </label>
                <div className="relative">
                  <MessageCircle className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                  <input
                    id="setup-whatsapp"
                    type="tel"
                    value={sameAsPhone ? phone : whatsappNumber}
                    onChange={e => { markDirty(); setWhatsappNumber(e.target.value); }}
                    disabled={sameAsPhone}
                    placeholder="e.g. +91 98765 43210"
                    maxLength={30}
                    className={`w-full border border-slate-200 rounded-2xl py-3.5 pl-11 pr-4 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB] ${
                      sameAsPhone
                        ? 'bg-slate-100 text-slate-500 cursor-not-allowed'
                        : 'bg-slate-50 text-slate-900 placeholder:text-slate-400'
                    }`}
                  />
                </div>
                <label className="inline-flex items-center gap-2 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sameAsPhone}
                    onChange={e => handleToggleSameAsPhone(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-blue-500/30 cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-slate-600">
                    Same as phone number
                  </span>
                </label>
              </div>

              {/* 3. LinkedIn Profile URL */}
              <div className="space-y-1.5">
                <label
                  htmlFor="setup-linkedin"
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                >
                  {isFaculty ? 'LinkedIn Profile URL' : 'LinkedIn Profile'}
                </label>
                <div className="relative">
                  <Linkedin className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                  <input
                    id="setup-linkedin"
                    type="url"
                    value={linkedinUrl}
                    onChange={e => { markDirty(); setLinkedinUrl(e.target.value); }}
                    placeholder="https://www.linkedin.com/in/username"
                    maxLength={300}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                  />
                </div>
              </div>

              {/* 4. GitHub Username (auto-constructs https://github.com/{username} with preview) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="setup-github"
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                >
                  GitHub Username
                </label>
                <div className="relative">
                  <Github className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                  <input
                    id="setup-github"
                    type="text"
                    value={githubUsername}
                    onChange={e => { markDirty(); setGithubUsername(e.target.value); }}
                    placeholder="e.g. username"
                    maxLength={120}
                    autoComplete="off"
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                  />
                </div>
                {cleanedGithubUsername && (
                  <div className="pt-1 flex items-center gap-1.5 text-xs">
                    {githubValid && generatedGithubUrl ? (
                      <a
                        href={generatedGithubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline break-all"
                      >
                        <span>{generatedGithubUrl}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    ) : (
                      <span className="font-semibold text-rose-600">
                        Enter a valid GitHub username (letters, numbers, hyphens only).
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* 5. Bio / About Me */}
              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="setup-bio"
                    className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                  >
                    Bio / About Me
                  </label>
                  <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                    {bio.length} / {MAX_BIO_LENGTH}
                  </span>
                </div>
                <textarea
                  id="setup-bio"
                  rows={3}
                  value={bio}
                  onChange={e => { markDirty(); setBio(e.target.value); }}
                  maxLength={MAX_BIO_LENGTH}
                  placeholder={
                    isFaculty
                      ? 'Share a brief overview of your teaching focus, research background, and mentorship interests...'
                      : 'Tell peers and mentors about your background, technical focus, and learning goals...'
                  }
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                />
              </div>

              {/* 6 & 7. Role-Specific Multi-Entry Tags */}
              {isFaculty ? (
                <>
                  {/* Faculty Field 6: Areas of Expertise */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="setup-expertise"
                        className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                      >
                        Areas of Expertise
                      </label>
                      <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                        {areasOfExpertise.length}/{MAX_PROFILE_TAGS}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        id="setup-expertise"
                        type="text"
                        value={expertiseInput}
                        onChange={e => setExpertiseInput(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddExpertise();
                          }
                        }}
                        placeholder="e.g. Distributed Systems, VLSI"
                        className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                      />
                      <button
                        type="button"
                        onClick={handleAddExpertise}
                        className="inline-flex items-center gap-1 px-4 py-3 rounded-2xl bg-[#EFF6FF] hover:bg-blue-100 text-[#2563EB] text-xs font-bold transition-colors shrink-0 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add</span>
                      </button>
                    </div>
                    {areasOfExpertise.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {areasOfExpertise.map((item, idx) => (
                          <span
                            key={`${item}-${idx}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EFF6FF] text-[#14264B] border border-blue-100 text-xs font-semibold"
                          >
                            <span>{item}</span>
                            <button
                              type="button"
                              onClick={() => {
                                markDirty();
                                setAreasOfExpertise(prev => removeProfileTag(prev, idx));
                              }}
                              className="text-slate-400 hover:text-[#2563EB] cursor-pointer"
                              aria-label={`Remove ${item}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Faculty Field 7: Research Interests */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="setup-research-interests"
                        className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                      >
                        Research Interests
                      </label>
                      <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                        {interests.length}/{MAX_PROFILE_TAGS}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        id="setup-research-interests"
                        type="text"
                        value={interestInput}
                        onChange={e => setInterestInput(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddInterest();
                          }
                        }}
                        placeholder="e.g. Explainable AI, Edge IoT"
                        className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                      />
                      <button
                        type="button"
                        onClick={handleAddInterest}
                        className="inline-flex items-center gap-1 px-4 py-3 rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-colors shrink-0 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add</span>
                      </button>
                    </div>
                    {interests.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {interests.map((item, idx) => (
                          <span
                            key={`${item}-${idx}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-100 text-xs font-semibold"
                          >
                            <span>{item}</span>
                            <button
                              type="button"
                              onClick={() => {
                                markDirty();
                                setInterests(prev => removeProfileTag(prev, idx));
                              }}
                              className="text-indigo-400 hover:text-indigo-900 cursor-pointer"
                              aria-label={`Remove ${item}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {/* Student Field 6: Skills */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="setup-skills"
                        className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                      >
                        Skills
                      </label>
                      <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                        {skills.length}/{MAX_PROFILE_TAGS}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        id="setup-skills"
                        type="text"
                        value={skillInput}
                        onChange={e => setSkillInput(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddSkill();
                          }
                        }}
                        placeholder="e.g. React, Python, Embedded C"
                        className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                      />
                      <button
                        type="button"
                        onClick={handleAddSkill}
                        className="inline-flex items-center gap-1 px-4 py-3 rounded-2xl bg-[#EFF6FF] hover:bg-blue-100 text-[#2563EB] text-xs font-bold transition-colors shrink-0 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add</span>
                      </button>
                    </div>
                    {skills.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {skills.map((item, idx) => (
                          <span
                            key={`${item}-${idx}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EFF6FF] text-[#2563EB] border border-blue-100 text-xs font-semibold"
                          >
                            <span>{item}</span>
                            <button
                              type="button"
                              onClick={() => {
                                markDirty();
                                setSkills(prev => removeProfileTag(prev, idx));
                              }}
                              className="text-blue-400 hover:text-blue-900 cursor-pointer"
                              aria-label={`Remove ${item}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Student Field 7: Areas of Interest */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="setup-interests"
                        className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                      >
                        Areas of Interest
                      </label>
                      <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                        {interests.length}/{MAX_PROFILE_TAGS}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        id="setup-interests"
                        type="text"
                        value={interestInput}
                        onChange={e => setInterestInput(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddInterest();
                          }
                        }}
                        placeholder="e.g. Robotics, AI, UI Design"
                        className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                      />
                      <button
                        type="button"
                        onClick={handleAddInterest}
                        className="inline-flex items-center gap-1 px-4 py-3 rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-colors shrink-0 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add</span>
                      </button>
                    </div>
                    {interests.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {interests.map((item, idx) => (
                          <span
                            key={`${item}-${idx}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-100 text-xs font-semibold"
                          >
                            <span>{item}</span>
                            <button
                              type="button"
                              onClick={() => {
                                markDirty();
                                setInterests(prev => removeProfileTag(prev, idx));
                              }}
                              className="text-indigo-400 hover:text-indigo-900 cursor-pointer"
                              aria-label={`Remove ${item}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 rounded-2xl px-4 py-3 border border-slate-100">
              <Sparkles className="w-4 h-4 text-[#2563EB] shrink-0" />
              <span>
                Press <strong>Enter</strong> or click <strong>Add</strong> to add multiple tags. You can also update these anytime from your Profile page.
              </span>
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#2563EB] to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm shadow-lg shadow-blue-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <span>Save &amp; Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-[1120px] w-full mx-auto text-center text-xs text-slate-500 py-4 mt-auto relative z-10">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>

      {isEditingProfile && <BottomNav />}
    </div>
  );
};
