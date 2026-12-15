import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where
} from 'firebase/firestore';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FolderGit2,
  Github,
  GraduationCap,
  IdCard,
  Linkedin,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Sparkles,
  User as UserIcon
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { auth, db } from '../lib/firebase';
import { DayTimetable, GroupProject, GroupTeam, User } from '../types';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { BackButton } from '../components/common/BackButton';
import { UserAvatar } from '../components/common/UserAvatar';
import { TimetableGrid } from '../components/common/TimetableGrid';
import { isGroupLeader, isGroupMember, isSafeExternalUrl } from '../utils/groupGovernance';
import { getGroupParentDeskId } from '../utils/groupGovernance';
import {
  buildMemberDisplayTimetable,
  RawMemberTimetableDoc,
  resolveMemberProfileBackPath,
  sanitizePublicMemberProfile
} from '../utils/memberProfile';
import { formatFirestoreErrorMessage } from '../utils/firestoreError';
import { optimizeCloudinaryImageUrl } from '../utils/cloudinaryMedia';

interface SharedMemberProjectItem {
  project: GroupProject;
  groupName: string;
  groupId: string;
  deskId: string;
}

const STATUS_BADGE_MAP: Record<
  User['status'],
  { label: string; dotClass: string; pillClass: string }
> = {
  free: {
    label: 'Free',
    dotClass: 'bg-emerald-500',
    pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  },
  busy: {
    label: 'Busy',
    dotClass: 'bg-amber-500',
    pillClass: 'bg-amber-50 text-amber-800 border-amber-200'
  },
  'in-class': {
    label: 'In Class',
    dotClass: 'bg-rose-500',
    pillClass: 'bg-rose-50 text-rose-700 border-rose-200'
  },
  'in-lab': {
    label: 'In Lab',
    dotClass: 'bg-purple-500',
    pillClass: 'bg-purple-50 text-purple-700 border-purple-200'
  },
  offline: {
    label: 'Offline',
    dotClass: 'bg-slate-400',
    pillClass: 'bg-slate-100 text-slate-600 border-slate-200'
  }
};

export const MemberProfilePage: React.FC = () => {
  const { id, deskId, groupId } = useParams<{
    id: string;
    deskId?: string;
    groupId?: string;
  }>();
  const [searchParams] = useSearchParams();
  const fromParam = searchParams.get('from');

  const { currentUser, verifiedAdminTier } = useApp();
  const navigate = useNavigate();

  const activeUid = auth.currentUser?.uid || currentUser.id;
  const isAdmin = currentUser.role === 'admin' && Boolean(verifiedAdminTier);

  const [memberUser, setMemberUser] = useState<User | null>(null);
  const [rawTimetableDoc, setRawTimetableDoc] = useState<RawMemberTimetableDoc | null>(null);
  const [sharedProjects, setSharedProjects] = useState<SharedMemberProjectItem[]>([]);
  const [contextDeskName, setContextDeskName] = useState<string>('');
  const [contextGroupName, setContextGroupName] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState<{
    title: string;
    message: string;
    restricted?: boolean;
  } | null>(null);
  const [coverBroken, setCoverBroken] = useState(false);

  const fallbackBackPath = useMemo(
    () =>
      resolveMemberProfileBackPath({
        deskId,
        groupId,
        from: fromParam,
        isAdmin
      }),
    [deskId, groupId, fromParam, isAdmin]
  );

  useEffect(() => {
    let active = true;

    const loadProfileAndScope = async () => {
      if (!id) {
        if (active) {
          setAccessError({
            title: 'Profile Not Found',
            message: 'No member identifier was provided.'
          });
          setLoading(false);
        }
        return;
      }

      setLoading(true);
      setAccessError(null);
      setCoverBroken(false);
      setSharedProjects([]);
      setContextDeskName('');
      setContextGroupName('');

      try {
        const isViewingSelf = Boolean(activeUid && activeUid === id);

        // 1. Verify Desk scope authorization when navigated via /desks/:deskId/...
        let verifiedDeskDoc: GroupTeam | null = null;
        if (deskId) {
          const deskSnap = await getDoc(doc(db, 'desks', deskId));
          if (!deskSnap.exists()) {
            if (active) {
              setAccessError({
                title: 'Desk Not Found',
                message: 'This Desk does not exist or is no longer active.'
              });
              setLoading(false);
            }
            return;
          }

          verifiedDeskDoc = { id: deskSnap.id, ...(deskSnap.data() as object) } as GroupTeam;
          if (active) {
            setContextDeskName(verifiedDeskDoc.name || '');
          }

          if (!isAdmin && !isViewingSelf) {
            const [viewerMembershipSnap, targetMembershipSnap] = await Promise.all([
              getDoc(doc(db, 'deskMembers', `${deskId}_${activeUid}`)),
              getDoc(doc(db, 'deskMembers', `${deskId}_${id}`))
            ]);

            const viewerInDesk =
              (viewerMembershipSnap.exists() &&
                viewerMembershipSnap.data()?.status === 'active') ||
              verifiedDeskDoc.leaderId === activeUid ||
              (Array.isArray(verifiedDeskDoc.members) &&
                verifiedDeskDoc.members.includes(activeUid));

            if (!viewerInDesk) {
              if (active) {
                setAccessError({
                  title: 'Desk Membership Required',
                  message:
                    'You must be an active member of this Desk to view member profiles inside it.',
                  restricted: true
                });
                setLoading(false);
              }
              return;
            }

            const targetInDesk =
              (targetMembershipSnap.exists() &&
                targetMembershipSnap.data()?.status === 'active') ||
              verifiedDeskDoc.leaderId === id ||
              (Array.isArray(verifiedDeskDoc.members) && verifiedDeskDoc.members.includes(id));

            if (!targetInDesk) {
              if (active) {
                setAccessError({
                  title: 'Member Not in Desk',
                  message: 'This member is not an active participant in this Desk.',
                  restricted: true
                });
                setLoading(false);
              }
              return;
            }
          }
        }

        // 2. Verify Group scope authorization when navigated via /desks/:deskId/groups/:groupId/members/:id
        let verifiedGroupDoc: GroupTeam | null = null;
        if (groupId) {
          const groupSnap = await getDoc(doc(db, 'groups', groupId));
          if (!groupSnap.exists()) {
            if (active) {
              setAccessError({
                title: 'Group Not Found',
                message: 'This group workspace could not be found.'
              });
              setLoading(false);
            }
            return;
          }

          verifiedGroupDoc = { id: groupSnap.id, ...(groupSnap.data() as object) } as GroupTeam;
          if (verifiedGroupDoc.isDeleted) {
            if (active) {
              setAccessError({
                title: 'Group Unavailable',
                message: 'This group has been removed.'
              });
              setLoading(false);
            }
            return;
          }

          const parentDesk = getGroupParentDeskId(verifiedGroupDoc);
          if (deskId && parentDesk && parentDesk !== deskId) {
            if (active) {
              setAccessError({
                title: 'Invalid Group Context',
                message: 'This group does not belong to the specified Desk.'
              });
              setLoading(false);
            }
            return;
          }

          if (active) {
            setContextGroupName(verifiedGroupDoc.name || '');
          }

          const viewerIsGroupMember = isGroupMember(verifiedGroupDoc, activeUid);
          const targetIsGroupMember = isGroupMember(verifiedGroupDoc, id);

          if (!isAdmin && !viewerIsGroupMember && !isViewingSelf) {
            // Allow Desk peers if group has desk visibility, otherwise require membership
            const hasDeskAccess = verifiedGroupDoc.visibility === 'desk' && Boolean(verifiedDeskDoc);
            if (!hasDeskAccess) {
              if (active) {
                setAccessError({
                  title: 'Group Access Restricted',
                  message: 'Join this group to view private team member profiles.',
                  restricted: true
                });
                setLoading(false);
              }
              return;
            }
          }

          if (!isAdmin && !targetIsGroupMember) {
            if (active) {
              setAccessError({
                title: 'Member Not in Group',
                message: 'This user is not currently a member of this group.',
                restricted: true
              });
              setLoading(false);
            }
            return;
          }
        }

        // 3. Load Target User Document & Raw Timetable Document
        const [userSnap, timetableSnap] = await Promise.all([
          getDoc(doc(db, 'users', id)),
          getDoc(doc(db, 'timetables', id)).catch(() => null)
        ]);

        if (!userSnap.exists()) {
          if (active) {
            setAccessError({
              title: 'Profile Unavailable',
              message: 'Member profile could not be found in Sync Desk.'
            });
            setLoading(false);
          }
          return;
        }

        const loadedUser = { ...(userSnap.data() as User), id: userSnap.id };
        const loadedTimetable =
          timetableSnap && timetableSnap.exists()
            ? (timetableSnap.data() as RawMemberTimetableDoc)
            : null;

        if (!active) return;
        setMemberUser(loadedUser);
        setRawTimetableDoc(loadedTimetable);

        // 4. Safely load shared Group Projects (only from groups the viewer is authorized to read)
        const quickAccessCheck = sanitizePublicMemberProfile(loadedUser, {
          uid: activeUid,
          isAdmin
        });

        if (quickAccessCheck.status === 'allowed') {
          try {
            const candidateGroups: GroupTeam[] = [];
            if (verifiedGroupDoc && (isAdmin || isGroupMember(verifiedGroupDoc, activeUid))) {
              candidateGroups.push(verifiedGroupDoc);
            } else if (activeUid && !isAdmin) {
              const viewerGroupsSnap = await getDocs(
                query(collection(db, 'groups'), where('members', 'array-contains', activeUid))
              );
              viewerGroupsSnap.docs.forEach(d => {
                const grp = { id: d.id, ...(d.data() as object) } as GroupTeam;
                if (!grp.isDeleted && isGroupMember(grp, id)) {
                  if (!deskId || getGroupParentDeskId(grp) === deskId) {
                    candidateGroups.push(grp);
                  }
                }
              });
            }

            if (candidateGroups.length > 0) {
              const projectResults = await Promise.allSettled(
                candidateGroups.slice(0, 5).map(async grp => {
                  const pSnap = await getDocs(collection(db, 'groups', grp.id, 'projects'));
                  return pSnap.docs
                    .map(pd => ({
                      project: { id: pd.id, ...(pd.data() as object) } as GroupProject,
                      groupName: grp.name,
                      groupId: grp.id,
                      deskId: getGroupParentDeskId(grp)
                    }))
                    .filter(
                      item =>
                        item.project.createdBy === id &&
                        item.project.status !== 'archived'
                    );
                })
              );

              const collected: SharedMemberProjectItem[] = [];
              projectResults.forEach(res => {
                if (res.status === 'fulfilled') {
                  collected.push(...res.value);
                }
              });

              collected.sort((a, b) =>
                (b.project.updatedAt || b.project.createdAt || '').localeCompare(
                  a.project.updatedAt || a.project.createdAt || ''
                )
              );

              if (active) {
                setSharedProjects(collected.slice(0, 6));
              }
            }
          } catch {
            // Non-critical enrichment; ignore silently if no shared group projects exist
          }
        }
      } catch (err: any) {
        if (active) {
          setAccessError({
            title: 'Profile Unavailable',
            message: formatFirestoreErrorMessage(
              err,
              'You do not have permission to view this member profile.'
            ),
            restricted: true
          });
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadProfileAndScope();

    return () => {
      active = false;
    };
  }, [id, deskId, groupId, activeUid, isAdmin]);

  const sanitized = useMemo(
    () =>
      sanitizePublicMemberProfile(memberUser, {
        uid: activeUid,
        isAdmin
      }),
    [memberUser, activeUid, isAdmin]
  );

  const displayTimetable: DayTimetable | null = useMemo(() => {
    if (sanitized.status !== 'allowed' || !memberUser) return null;
    return buildMemberDisplayTimetable(rawTimetableDoc, memberUser);
  }, [sanitized.status, rawTimetableDoc, memberUser]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F7FB] flex flex-col justify-between pb-24 md:pb-12 font-['Plus_Jakarta_Sans',sans-serif]">
        <Header />
        <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div className="h-9 w-24 rounded-xl bg-slate-200 animate-pulse" />
          <div className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-sm">
            <div className="h-44 sm:h-52 bg-slate-200 animate-pulse" />
            <div className="p-6 sm:p-8 space-y-4">
              <div className="flex items-end gap-4 -mt-16">
                <div className="w-28 h-28 rounded-full bg-slate-300 ring-4 ring-white animate-pulse" />
                <div className="space-y-2 pb-2">
                  <div className="h-6 w-48 bg-slate-200 rounded-lg animate-pulse" />
                  <div className="h-4 w-36 bg-slate-100 rounded-lg animate-pulse" />
                </div>
              </div>
              <div className="h-24 rounded-2xl bg-slate-100 animate-pulse" />
            </div>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  if (accessError || sanitized.status !== 'allowed') {
    const title =
      accessError?.title ||
      (sanitized.status === 'private'
        ? 'Private Profile'
        : sanitized.status === 'restricted'
        ? 'Access Restricted'
        : 'Profile Unavailable');
    const message =
      accessError?.message ||
      sanitized.reason ||
      'This member profile cannot be viewed.';
    const isLockState =
      accessError?.restricted ||
      sanitized.status === 'private' ||
      sanitized.status === 'restricted';

    return (
      <div className="min-h-screen bg-[#F6F7FB] flex flex-col justify-between pb-24 md:pb-12 font-['Plus_Jakarta_Sans',sans-serif]">
        <Header />
        <main className="max-w-xl w-full mx-auto px-4 py-12">
          <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-lg text-center space-y-4">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto ${
                isLockState ? 'bg-amber-50 text-amber-600' : 'bg-rose-50 text-rose-600'
              }`}
            >
              {isLockState ? (
                <Lock className="w-6 h-6" />
              ) : (
                <AlertTriangle className="w-6 h-6" />
              )}
            </div>
            <h1 className="text-xl font-black text-[#14264B]">{title}</h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{message}</p>
            <button
              type="button"
              onClick={() => navigate(fallbackBackPath)}
              className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs cursor-pointer transition-colors"
            >
              Go Back
            </button>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  const isFaculty = sanitized.role === 'faculty';
  const statusMeta = STATUS_BADGE_MAP[sanitized.liveStatus] || STATUS_BADGE_MAP.offline;
  const hasAcademicSection = sanitized.hasAcademicBaseFields || Boolean(displayTimetable);
  const hasSkillsInterestsSection =
    sanitized.hasSkillsInterestsTags || sharedProjects.length > 0;
  const hasActionButtons = Boolean(
    sanitized.telHref ||
      sanitized.whatsappHref ||
      sanitized.linkedinUrl ||
      sanitized.github ||
      sanitized.canEditProfile
  );

  return (
    <div className="min-h-screen bg-[#F6F7FB] pb-24 md:pb-12 font-['Plus_Jakarta_Sans',sans-serif] text-slate-900">
      <Header />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BackButton fallbackPath={fallbackBackPath} />
          {(contextDeskName || contextGroupName) && (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              {contextDeskName && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200/80 text-slate-700">
                  <Building2 className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>{contextDeskName}</span>
                </span>
              )}
              {contextGroupName && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200/80 text-slate-700">
                  <span>{contextGroupName}</span>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Profile Header Card */}
        <section
          aria-label="Member Profile Header"
          className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden"
        >
          {/* Cloudinary Cover Image with Default Gradient Fallback */}
          <div className="relative h-44 sm:h-56 w-full overflow-hidden bg-gradient-to-r from-[#14264B] via-[#1E3A8A] to-[#2563EB]">
            {sanitized.coverPhoto && !coverBroken ? (
              <img
                src={optimizeCloudinaryImageUrl(sanitized.coverPhoto)}
                alt={`${sanitized.name} cover`}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setCoverBroken(true)}
                style={
                  sanitized.coverPosition
                    ? { objectPosition: sanitized.coverPosition }
                    : undefined
                }
                className="w-full h-full object-cover"
              />
            ) : (
              <svg
                className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
                viewBox="0 0 1200 320"
                preserveAspectRatio="none"
              >
                <circle cx="980" cy="60" r="180" fill="white" fillOpacity="0.16" />
                <circle cx="180" cy="270" r="140" fill="white" fillOpacity="0.12" />
              </svg>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/40 via-transparent to-transparent pointer-events-none" />
          </div>

          <div className="px-6 sm:px-8 pb-7 pt-4">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 -mt-16 sm:-mt-20 relative z-10">
              <div className="flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-5 min-w-0">
                <div className="relative shrink-0 self-start">
                  <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full ring-4 ring-white bg-white shadow-lg overflow-hidden flex items-center justify-center">
                    <UserAvatar
                      src={sanitized.avatar || ''}
                      name={sanitized.name}
                      className="w-full h-full"
                      iconClassName="w-12 h-12"
                      roundedClassName="rounded-full"
                    />
                  </div>
                  <span
                    className={`absolute bottom-1.5 right-1.5 w-5 h-5 rounded-full border-2 border-white shadow-xs ${statusMeta.dotClass}`}
                    title={statusMeta.label}
                  />
                </div>

                <div className="space-y-1.5 pb-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-full border font-extrabold text-[10px] uppercase tracking-wider ${
                        isFaculty
                          ? 'bg-purple-50 text-purple-700 border-purple-200'
                          : 'bg-blue-50 text-[#2563EB] border-blue-100'
                      }`}
                    >
                      {isFaculty ? 'Faculty' : sanitized.role === 'student' ? 'Student' : sanitized.role}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusMeta.pillClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                      <span>{statusMeta.label}</span>
                    </span>
                    {sanitized.emailVerified && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Verified</span>
                      </span>
                    )}
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-black text-[#14264B] tracking-tight truncate">
                    {sanitized.name}
                  </h1>

                  {(sanitized.department || sanitized.designation || sanitized.year) && (
                    <p className="text-xs sm:text-sm font-semibold text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      {sanitized.department && <span>{sanitized.department}</span>}
                      {sanitized.department && (sanitized.designation || sanitized.year) && (
                        <span aria-hidden="true">•</span>
                      )}
                      {sanitized.designation && (
                        <span className="text-purple-700 font-bold">{sanitized.designation}</span>
                      )}
                      {sanitized.year && (
                        <span className="text-[#2563EB] font-bold">{sanitized.year}</span>
                      )}
                    </p>
                  )}
                </div>
              </div>

              {/* Action Row (only valid & privacy-permitted actions, plus Edit Profile for owner only) */}
              {hasActionButtons && (
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {sanitized.telHref && (
                    <a
                      href={sanitized.telHref}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call</span>
                    </a>
                  )}
                  {sanitized.whatsappHref && (
                    <a
                      href={sanitized.whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                  {sanitized.linkedinUrl && (
                    <a
                      href={sanitized.linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${sanitized.name} LinkedIn profile`}
                      className="p-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#2563EB] border border-blue-200/70 transition-colors"
                      title="LinkedIn Profile"
                    >
                      <Linkedin className="w-4 h-4" />
                    </a>
                  )}
                  {sanitized.github && (
                    <a
                      href={sanitized.github.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${sanitized.name} GitHub profile`}
                      className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 transition-colors"
                      title={`GitHub (@${sanitized.github.username})`}
                    >
                      <Github className="w-4 h-4" />
                    </a>
                  )}
                  {sanitized.canEditProfile && sanitized.editProfilePath && (
                    <button
                      type="button"
                      onClick={() => navigate(sanitized.editProfilePath!)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 cursor-pointer transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit Profile</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Body Sections Grid (empty sections hidden automatically) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Social Profiles & Contact Information */}
          {(sanitized.hasContactSection || sanitized.hasSocialSection) && (
            <div className="lg:col-span-4 space-y-6">
              {sanitized.hasContactSection && (
                <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
                  <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                    <Mail className="w-4 h-4 text-[#2563EB]" />
                    <h2 className="text-base font-extrabold text-[#14264B]">
                      Contact Information
                    </h2>
                  </div>

                  <div className="space-y-3">
                    {sanitized.email && (
                      <a
                        href={`mailto:${sanitized.email}`}
                        className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-200/70 transition-colors group"
                      >
                        <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
                          <Mail className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                            Email
                          </span>
                          <span className="text-xs font-bold text-slate-900 group-hover:text-[#2563EB] break-all">
                            {sanitized.email}
                          </span>
                        </div>
                      </a>
                    )}

                    {sanitized.telHref && sanitized.phone && (
                      <a
                        href={sanitized.telHref}
                        className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 hover:bg-emerald-50/70 border border-slate-200/70 transition-colors group"
                      >
                        <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                          <Phone className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                            Phone Number
                          </span>
                          <span className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 tabular-nums">
                            {sanitized.phone}
                          </span>
                        </div>
                      </a>
                    )}

                    {sanitized.whatsappHref && sanitized.whatsappDisplay && (
                      <a
                        href={sanitized.whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 hover:bg-emerald-50/70 border border-slate-200/70 transition-colors group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                            <MessageCircle className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                              WhatsApp
                            </span>
                            <span className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 tabular-nums">
                              {sanitized.whatsappDisplay}
                            </span>
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-700 shrink-0" />
                      </a>
                    )}
                  </div>
                </section>
              )}

              {sanitized.hasSocialSection && (
                <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
                  <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                    <ExternalLink className="w-4 h-4 text-[#2563EB]" />
                    <h2 className="text-base font-extrabold text-[#14264B]">Social Profiles</h2>
                  </div>

                  <div className="space-y-3">
                    {sanitized.linkedinUrl && (
                      <a
                        href={sanitized.linkedinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-blue-50/60 hover:bg-blue-50 border border-blue-200/70 transition-colors group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-white text-[#2563EB] border border-blue-100 flex items-center justify-center shrink-0">
                            <Linkedin className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="block text-xs font-extrabold text-[#14264B] group-hover:text-[#2563EB]">
                              LinkedIn
                            </span>
                            <span className="block text-[11px] text-slate-500 truncate">
                              {sanitized.linkedinUrl.replace(/^https?:\/\/(www\.)?/i, '')}
                            </span>
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                      </a>
                    )}

                    {sanitized.github && (
                      <a
                        href={sanitized.github.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition-colors group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-white text-slate-900 border border-slate-200 flex items-center justify-center shrink-0">
                            <Github className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="block text-xs font-extrabold text-[#14264B]">
                              GitHub
                            </span>
                            <span className="block text-[11px] font-mono text-slate-600 truncate">
                              @{sanitized.github.username}
                            </span>
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      </a>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* Main Column: About Me, Academic/Professional Info, Skills & Interests / Projects */}
          <div
            className={`${
              sanitized.hasContactSection || sanitized.hasSocialSection
                ? 'lg:col-span-8'
                : 'lg:col-span-12'
            } space-y-6`}
          >
            {sanitized.hasAboutSection && sanitized.bio && (
              <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-3">
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                  <UserIcon className="w-4 h-4 text-[#2563EB]" />
                  <h2 className="text-base font-extrabold text-[#14264B]">About Me</h2>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {sanitized.bio}
                </p>
              </section>
            )}

            {hasAcademicSection && (
              <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    {isFaculty ? (
                      <Briefcase className="w-4 h-4 text-[#2563EB]" />
                    ) : (
                      <GraduationCap className="w-4 h-4 text-[#2563EB]" />
                    )}
                    <h2 className="text-base font-extrabold text-[#14264B]">
                      {isFaculty ? 'Professional Information' : 'Academic Information'}
                    </h2>
                  </div>
                  {displayTimetable && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Timetable Synced</span>
                    </span>
                  )}
                </div>

                {sanitized.hasAcademicBaseFields && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {sanitized.department && (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                            Department
                          </span>
                          <span className="text-xs font-bold text-slate-900 block truncate">
                            {sanitized.department}
                          </span>
                        </div>
                      </div>
                    )}

                    {sanitized.year && (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                          <Calendar className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                            Academic Year
                          </span>
                          <span className="text-xs font-bold text-slate-900 block truncate">
                            {sanitized.year}
                          </span>
                        </div>
                      </div>
                    )}

                    {sanitized.designation && (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                          <Award className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                            Designation
                          </span>
                          <span className="text-xs font-bold text-slate-900 block truncate">
                            {sanitized.designation}
                          </span>
                        </div>
                      </div>
                    )}

                    {sanitized.identityLabel && sanitized.identityValue && (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-slate-200/70 text-slate-700 flex items-center justify-center shrink-0">
                          <IdCard className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                            {sanitized.identityLabel}
                          </span>
                          <span className="text-xs font-mono font-bold text-slate-900 block truncate">
                            {sanitized.identityValue}
                          </span>
                        </div>
                      </div>
                    )}

                    {sanitized.currentLocation && (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                            Current Campus Location
                          </span>
                          <span className="text-xs font-bold text-slate-900 block truncate">
                            {sanitized.currentLocation}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {displayTimetable && (
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-slate-500 uppercase tracking-wider">
                      <BookOpen className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>Weekly Schedule</span>
                    </div>
                    <TimetableGrid timetable={displayTimetable} />
                  </div>
                )}
              </section>
            )}

            {hasSkillsInterestsSection && (
              <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-5">
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                  <Sparkles className="w-4 h-4 text-[#2563EB]" />
                  <h2 className="text-base font-extrabold text-[#14264B]">
                    {isFaculty ? 'Expertise, Skills & Interests' : 'Skills & Interests'}
                  </h2>
                </div>

                {sanitized.areasOfExpertise.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Areas of Expertise
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {sanitized.areasOfExpertise.map((area, idx) => (
                        <span
                          key={`${area}-${idx}`}
                          className="px-3 py-1 rounded-lg bg-purple-50 text-purple-800 border border-purple-100 text-xs font-semibold"
                        >
                          {area}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {sanitized.skills.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Skills
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {sanitized.skills.map((skill, idx) => (
                        <span
                          key={`${skill}-${idx}`}
                          className="px-3 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] border border-blue-100 text-xs font-semibold"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {sanitized.interests.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Interests
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {sanitized.interests.map((interest, idx) => (
                        <span
                          key={`${interest}-${idx}`}
                          className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold"
                        >
                          {interest}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {sharedProjects.length > 0 && (
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider">
                      <FolderGit2 className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>Shared Group Projects</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {sharedProjects.map(item => {
                        const validResourceUrl =
                          item.project.resourceUrl &&
                          isSafeExternalUrl(item.project.resourceUrl)
                            ? item.project.resourceUrl
                            : null;
                        return (
                          <div
                            key={`${item.groupId}-${item.project.id}`}
                            className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 flex flex-col justify-between"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#2563EB] text-[10px] font-bold uppercase">
                                  {item.project.category || 'Project'}
                                </span>
                                <span className="text-[10px] font-bold text-slate-500 capitalize">
                                  {item.project.status}
                                </span>
                              </div>
                              <h4 className="text-sm font-extrabold text-[#14264B] line-clamp-1">
                                {item.project.title}
                              </h4>
                              <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                                {item.project.description}
                              </p>
                            </div>
                            <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between gap-2 text-[11px]">
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(
                                    item.deskId
                                      ? `/desks/${item.deskId}/groups/${item.groupId}`
                                      : `/groups/${item.groupId}`
                                  )
                                }
                                className="font-bold text-slate-600 hover:text-[#2563EB] truncate cursor-pointer"
                              >
                                {item.groupName}
                              </button>
                              {validResourceUrl && (
                                <a
                                  href={validResourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-bold text-[#2563EB] hover:underline shrink-0"
                                >
                                  <span>{item.project.resourceLabel || 'Open'}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      </main>

      <BottomNav />
    </div>
  );
};
