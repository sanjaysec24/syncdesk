import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { db } from '../lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { User } from '../types';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { BackButton } from '../components/common/BackButton';
import { UserAvatar } from '../components/common/UserAvatar';
import { TimetableGrid } from '../components/common/TimetableGrid';
import {
  Mail,
  Phone,
  MessageCircle,
  MapPin,
  CheckCircle2,
  Lock,
  FileText,
  Download,
  Linkedin,
  Github,
  MessageSquare,
  AlertTriangle,
  ExternalLink
} from 'lucide-react';

import { timetableService } from '../services';
import { DayTimetable } from '../types';

export const MemberProfilePage: React.FC = () => {
  const { id, deskId } = useParams<{ id: string; deskId?: string }>();
  const { currentUser } = useApp();
  const navigate = useNavigate();

  const [memberUser, setMemberUser] = useState<User | null>(null);
  const [memberTimetable, setMemberTimetable] = useState<DayTimetable | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    const fetchMember = async () => {
      if (!id) return;
      setLoading(true);
      setLoadError('');

      try {
        const [snap, t] = await Promise.all([
          getDoc(doc(db, 'users', id)),
          timetableService.getTimetable(id)
        ]);

        if (active) {
          if (snap.exists()) {
            setMemberUser({ ...(snap.data() as User), id: snap.id });
            setMemberTimetable(t);
          } else {
            setLoadError('Member profile could not be found in the system.');
          }
        }
      } catch (err: any) {
        if (active) {
          setLoadError(err?.message || 'Unable to load member profile.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchMember();
    return () => {
      active = false;
    };
  }, [id]);

  const fallbackBackPath = deskId ? `/desks/${deskId}/members` : '/members';

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F7FB] flex items-center justify-center font-['Plus_Jakarta_Sans',sans-serif]">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (loadError || !memberUser) {
    return (
      <div className="min-h-screen bg-[#F6F7FB] flex items-center justify-center p-4 font-['Plus_Jakarta_Sans',sans-serif]">
        <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-lg text-center space-y-4 max-w-md w-full">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-black text-[#14264B]">Profile Unavailable</h2>
          <p className="text-xs text-slate-600">{loadError || 'Member profile does not exist.'}</p>
          <button
            type="button"
            onClick={() => navigate(fallbackBackPath)}
            className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-bold text-xs cursor-pointer"
          >
            Back to Directory
          </button>
        </div>
      </div>
    );
  }

  const isFaculty = memberUser.role === 'faculty';
  const identityLabel = isFaculty ? 'Faculty ID' : 'Registration Number';
  const identityValue = isFaculty ? memberUser.employeeId : memberUser.regNumber;
  const hasPhone = Boolean(memberUser.phone && memberUser.phone.trim());
  const hasWhatsapp = Boolean(memberUser.whatsappNumber && memberUser.whatsappNumber.trim());
  const hasResume = Boolean(memberUser.resume?.url);
  const isFree = memberUser.status === 'free';

  return (
    <div className="min-h-screen bg-[#F6F7FB] pb-24 md:pb-12 font-['Plus_Jakarta_Sans',sans-serif] text-slate-900">
      <Header />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <BackButton fallbackPath={fallbackBackPath} />

        {/* Hack2Skill-Inspired Profile Card */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
          {/* Cover Banner */}
          <div className="relative h-44 sm:h-56 w-full overflow-hidden bg-gradient-to-r from-[#14264B] via-[#1E3A8A] to-[#2563EB]">
            {memberUser.coverPhoto ? (
              <img
                src={memberUser.coverPhoto}
                alt={`${memberUser.name} cover`}
                referrerPolicy="no-referrer"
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

          <div className="px-6 sm:px-8 pb-8 pt-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 -mt-16 sm:-mt-20 relative z-10 pb-6 border-b border-slate-100">
              <div className="flex items-end gap-5">
                <div className="relative">
                  <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full ring-4 ring-white bg-white shadow-lg overflow-hidden flex items-center justify-center">
                    <UserAvatar
                      src={memberUser.avatar}
                      name={memberUser.name}
                      className="w-full h-full"
                      iconClassName="w-12 h-12"
                      roundedClassName="rounded-full"
                    />
                  </div>
                  <span
                    className={`absolute bottom-1 right-1 w-5 h-5 rounded-full border-2 border-white shadow-xs ${
                      isFree ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                    title={memberUser.status}
                  />
                </div>

                <div className="space-y-1.5 pb-1">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-blue-50 text-[#2563EB] border border-blue-100 font-extrabold text-[10px] uppercase tracking-wider">
                      {memberUser.role}
                    </span>
                    {memberUser.emailVerified && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                      </span>
                    )}
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-black text-[#14264B] tracking-tight">
                    {memberUser.name}
                  </h1>
                  <p className="text-xs sm:text-sm font-semibold text-slate-600">
                    {memberUser.department} • {memberUser.designation || memberUser.year || ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {hasPhone && (
                  <a
                    href={`tel:${memberUser.phone?.trim()}`}
                    className="px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all flex items-center gap-2"
                  >
                    <Phone className="w-4 h-4" /> Call Member
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => navigate('/chat')}
                  className="px-5 py-3 rounded-2xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" /> Direct Message
                </button>
              </div>
            </div>

            {/* Profile Information Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-6">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center font-bold shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Email Address</span>
                  <p className="text-xs font-bold text-slate-900 truncate">{memberUser.email}</p>
                </div>
              </div>

              {identityValue && (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shrink-0">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">{identityLabel}</span>
                    <p className="text-xs font-mono font-bold text-slate-900 truncate">{identityValue}</p>
                  </div>
                </div>
              )}

              {hasPhone && (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Phone Number</span>
                    <p className="text-xs font-bold text-slate-900 truncate">{memberUser.phone}</p>
                  </div>
                </div>
              )}

              {hasWhatsapp && (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">WhatsApp</span>
                    <p className="text-xs font-bold text-slate-900 truncate">{memberUser.whatsappNumber}</p>
                  </div>
                </div>
              )}

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Current Location</span>
                  <p className="text-xs font-bold text-slate-900 truncate">{memberUser.currentLocation || 'AICTE Idea Lab'}</p>
                </div>
              </div>
            </div>

            {/* Professional Links & Resume Section */}
            {(memberUser.linkedinUrl || memberUser.githubUrl || hasResume) && (
              <div className="flex flex-wrap items-center gap-3 pt-6 mt-6 border-t border-slate-100">
                {memberUser.linkedinUrl && (
                  <a
                    href={memberUser.linkedinUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs transition-colors inline-flex items-center gap-2"
                  >
                    <Linkedin className="w-4 h-4" />
                    <span>LinkedIn Profile</span>
                    <ExternalLink className="w-3 h-3 ml-0.5 opacity-70" />
                  </a>
                )}
                {memberUser.githubUrl && (
                  <a
                    href={memberUser.githubUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-colors inline-flex items-center gap-2"
                  >
                    <Github className="w-4 h-4" />
                    <span>GitHub Profile</span>
                    <ExternalLink className="w-3 h-3 ml-0.5 opacity-70" />
                  </a>
                )}
                {hasResume && memberUser.resume && (
                  <a
                    href={memberUser.resume.url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs transition-colors inline-flex items-center gap-2"
                  >
                    <FileText className="w-4 h-4 text-emerald-600" />
                    <span>Download Resume ({memberUser.resume.fileName})</span>
                    <Download className="w-3.5 h-3.5 ml-0.5 text-emerald-600" />
                  </a>
                )}
              </div>
            )}

            {/* About / Bio Section */}
            {memberUser.bio && (
              <div className="space-y-2 pt-6 mt-6 border-t border-slate-100">
                <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">About &amp; Focus</h3>
                <p className="text-sm text-slate-700 leading-relaxed bg-slate-50/70 p-4 rounded-2xl border border-slate-100">
                  {memberUser.bio}
                </p>
              </div>
            )}

            {/* Skills & Interests Tags */}
            {memberUser.skills && memberUser.skills.length > 0 && (
              <div className="space-y-2 pt-6">
                <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">Skills &amp; Tech Stack</h3>
                <div className="flex flex-wrap gap-2">
                  {memberUser.skills.map((skill, idx) => (
                    <span key={idx} className="px-3 py-1 rounded-xl bg-blue-50 text-[#2563EB] text-xs font-bold border border-blue-100">
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {memberUser.interests && memberUser.interests.length > 0 && (
              <div className="space-y-2 pt-4">
                <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">Interests &amp; Domains</h3>
                <div className="flex flex-wrap gap-2">
                  {memberUser.interests.map((interest, idx) => (
                    <span key={idx} className="px-3 py-1 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-100">
                      {interest}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Member Timetable Schedule */}
        <div className="space-y-4 pt-2">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-extrabold text-[#14264B]">{memberUser.name}&apos;s Weekly Schedule</h3>
            {memberTimetable && (
              <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Live Timetable Synced
              </span>
            )}
          </div>
          {memberTimetable ? (
            <TimetableGrid timetable={memberTimetable} />
          ) : (
            <div className="p-8 text-center bg-white rounded-2xl border border-slate-200/80 space-y-2">
              <p className="text-xs font-bold text-slate-700">No Timetable Submitted</p>
              <p className="text-[11px] text-slate-400">This member has not yet published an academic timetable.</p>
            </div>
          )}
        </div>
      </main>

      <BottomNav />
    </div>
  );
};
