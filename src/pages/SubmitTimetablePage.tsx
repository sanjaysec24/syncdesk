import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  Pencil,
  Plus,
  Trash2,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import { timetableService } from '../services';
import { hasNonFreeScheduleSlots } from '../utils/onboardingProgress';
import {
  buildStudentDayTimetable,
  countFreeSlots,
  countScheduledSlots,
  DayPeriodsMap,
  findAssignmentForSlot,
  getSelectedDaysFromMap,
  normalizeDayPeriods,
  recoverAssignmentsFromDayTimetable,
  removeIndividualSlotFromAssignments,
  sortPeriodIds,
  STUDENT_DAYS,
  STUDENT_PERIODS,
  StudentPeriodId,
  StudentSubjectAssignment,
  upsertSubjectAssignment
} from '../utils/studentTimetable';
import { BackgroundWaves } from '../components/welcome/BackgroundWaves';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { BackButton } from '../components/common/BackButton';
import { DayOfWeek } from '../types';
import { resolveUserDisplayName } from '../utils/userDisplayName';

const serializeAssignments = (list: StudentSubjectAssignment[]) =>
  JSON.stringify(
    list.map(item => ({
      subCode: item.subCode,
      subName: item.subName,
      facultyName: item.facultyName,
      dayPeriods: item.dayPeriods
    }))
  );

export const SubmitTimetablePage: React.FC = () => {
  const { currentUser, updateUserProfile } = useApp();
  const navigate = useNavigate();

  const isFaculty = currentUser.role === 'faculty';
  const ownFacultyDisplayName = resolveUserDisplayName(currentUser, 'User');
  const ownFacultyInputDefault = resolveUserDisplayName(currentUser, '');

  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [facultyName, setFacultyName] = useState(isFaculty ? ownFacultyInputDefault : '');
  const [selectedDays, setSelectedDays] = useState<DayOfWeek[]>(['Monday']);
  const [dayPeriods, setDayPeriods] = useState<DayPeriodsMap>({ Monday: [] });
  const [expandedDays, setExpandedDays] = useState<Partial<Record<DayOfWeek, boolean>>>({
    Monday: true
  });
  const [editingId, setEditingId] = useState<string | null>(null);

  const [classes, setClasses] = useState<StudentSubjectAssignment[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [isLocked, setIsLocked] = useState(
    Boolean(currentUser.timetableCompleted && currentUser.timetableStatus !== 'DRAFT')
  );
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState('');
  const [actionFeedback, setActionFeedback] = useState('');
  const [success, setSuccess] = useState(false);

  const hydratedRef = useRef(false);
  const finalizedRef = useRef(false);
  const lastDraftSnapshotRef = useRef('');
  const latestClassesRef = useRef<StudentSubjectAssignment[]>([]);
  latestClassesRef.current = classes;

  useEffect(() => {
    if (!currentUser.id) {
      setLoadingInitial(false);
      return;
    }

    let active = true;
    timetableService
      .getTimetableRecordStrict(currentUser.id)
      .then(record => {
        if (!active) return;

        const recovered = recoverAssignmentsFromDayTimetable(
          record?.schedule,
          ownFacultyDisplayName
        );
        if (recovered.length > 0) {
          setClasses(recovered);
        }

        const recordStatus =
          typeof record?.status === 'string' ? record.status.toUpperCase() : undefined;
        const finalized =
          recordStatus === 'FINALIZED' ||
          recordStatus === 'LOCKED' ||
          Boolean(record && !recordStatus && hasNonFreeScheduleSlots(record.schedule));

        setIsLocked(finalized);
        lastDraftSnapshotRef.current = serializeAssignments(recovered);
        hydratedRef.current = true;
      })
      .catch(err => {
        console.warn('Error fetching initial timetable:', err);
        if (active) {
          setError(
            'Unable to load your saved timetable from Firestore. Please check your connection and refresh.'
          );
        }
      })
      .finally(() => {
        if (active) setLoadingInitial(false);
      });

    return () => {
      active = false;
    };
  }, [currentUser.id, ownFacultyDisplayName]);

  const resetComposer = () => {
    setSubCode('');
    setSubName('');
    setFacultyName(isFaculty ? ownFacultyInputDefault : '');
    setSelectedDays(['Monday']);
    setDayPeriods({ Monday: [] });
    setExpandedDays({ Monday: true });
    setEditingId(null);
  };

  const handleDayToggle = (day: DayOfWeek) => {
    if (isLocked) return;
    setError('');
    setActionFeedback('');

    if (selectedDays.includes(day)) {
      const nextDays = selectedDays.filter(d => d !== day);
      const nextMap: DayPeriodsMap = { ...dayPeriods };
      delete nextMap[day];
      setSelectedDays(nextDays);
      setDayPeriods(nextMap);
      setExpandedDays(prev => ({ ...prev, [day]: false }));
    } else {
      const nextDays = STUDENT_DAYS.filter(d => d === day || selectedDays.includes(d));
      setSelectedDays(nextDays);
      setDayPeriods(prev => ({ ...prev, [day]: prev[day] || [] }));
      setExpandedDays(prev => ({ ...prev, [day]: true }));
    }
  };

  const handleToggleDayExpand = (day: DayOfWeek) => {
    setExpandedDays(prev => ({ ...prev, [day]: !prev[day] }));
  };

  const handleDayPeriodToggle = (day: DayOfWeek, periodId: StudentPeriodId) => {
    if (isLocked) return;
    setError('');
    setActionFeedback('');

    const currentForDay = dayPeriods[day] || [];
    const isAlreadySelected = currentForDay.includes(periodId);

    if (isAlreadySelected) {
      setDayPeriods(prev => ({
        ...prev,
        [day]: currentForDay.filter(p => p !== periodId)
      }));
      return;
    }

    const conflict = findAssignmentForSlot(classes, day, periodId, editingId || undefined);
    if (conflict) {
      const periodMeta = STUDENT_PERIODS.find(p => p.id === periodId);
      setError(
        `Schedule conflict: ${day} ${periodId} (${periodMeta?.timeRange || ''}) is already occupied by ${conflict.subCode} (${conflict.subName}). Remove or edit that slot first.`
      );
      return;
    }

    setDayPeriods(prev => ({
      ...prev,
      [day]: sortPeriodIds([...currentForDay, periodId])
    }));
  };

  const handleAddOrSaveSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;
    setError('');
    setActionFeedback('');

    const result = upsertSubjectAssignment({
      assignments: classes,
      subCode,
      subName,
      facultyName,
      selectedDays,
      dayPeriods,
      editingId,
      fallbackFacultyName: ownFacultyDisplayName
    });

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setClasses(result.assignments);
    if (result.action === 'updated') {
      setActionFeedback(`Updated ${subCode.trim().toUpperCase()} (${result.slotCount} slots).`);
    } else if (result.action === 'merged') {
      setActionFeedback(
        `Added ${result.slotCount} new slot(s) to ${subCode.trim().toUpperCase()}.`
      );
    } else {
      setActionFeedback(`Added ${subCode.trim().toUpperCase()} (${result.slotCount} slots).`);
    }
    resetComposer();
  };

  const handleStartEdit = (entry: StudentSubjectAssignment) => {
    if (isLocked) return;
    setError('');
    setActionFeedback('');

    const normalized = normalizeDayPeriods(entry.dayPeriods);
    const daysForEntry = getSelectedDaysFromMap(normalized);
    const nextExpanded: Partial<Record<DayOfWeek, boolean>> = {};
    daysForEntry.forEach(d => {
      nextExpanded[d] = true;
    });

    setEditingId(entry.id);
    setSubCode(entry.subCode);
    setSubName(entry.subName);
    setFacultyName(entry.facultyName);
    setSelectedDays(daysForEntry);
    setDayPeriods(normalized);
    setExpandedDays(nextExpanded);
  };

  const handleDeleteClass = (id: string) => {
    if (isLocked) return;
    setError('');
    setActionFeedback('');
    setClasses(prev => prev.filter(c => c.id !== id));
    if (editingId === id) {
      resetComposer();
    }
  };

  const handleRemoveSingleSlot = (
    assignmentId: string,
    day: DayOfWeek,
    periodId: StudentPeriodId
  ) => {
    if (isLocked) return;
    setError('');
    setActionFeedback('');

    const next = removeIndividualSlotFromAssignments(classes, assignmentId, day, periodId);
    setClasses(next);

    if (editingId === assignmentId) {
      const updated = next.find(item => item.id === assignmentId);
      if (!updated) {
        resetComposer();
      } else {
        const normalized = normalizeDayPeriods(updated.dayPeriods);
        setSelectedDays(getSelectedDaysFromMap(normalized));
        setDayPeriods(normalized);
      }
    }
  };

  // Save draft checkpoint to Firestore without ever marking timetable or onboarding complete
  useEffect(() => {
    if (!hydratedRef.current || loadingInitial || isLocked || finalizedRef.current) return;
    if (!currentUser.id || auth.currentUser?.uid !== currentUser.id) return;

    const snapshot = serializeAssignments(classes);
    if (snapshot === lastDraftSnapshotRef.current) return;

    const timer = window.setTimeout(async () => {
      if (finalizedRef.current) return;
      setAutoSaveState('saving');
      try {
        const draftSchedule = buildStudentDayTimetable(classes);
        await timetableService.saveTimetable(currentUser.id, draftSchedule, 'DRAFT');
        await updateUserProfile(
          {
            timetableCompleted: false,
            timetableStatus: 'DRAFT',
            onboardingCompleted: false,
            onboardingStep: 'timetable_setup'
          },
          { throwOnError: false, preserveProfileCompleted: true }
        );
        lastDraftSnapshotRef.current = snapshot;
        setAutoSaveState('saved');
      } catch (err) {
        console.warn('[StudentTimetable] Auto-draft checkpoint warning:', err);
        setAutoSaveState('error');
      }
    }, 650);

    return () => window.clearTimeout(timer);
  }, [classes, loadingInitial, isLocked, currentUser.id, updateUserProfile]);

  // Flush pending draft on pagehide/unmount so exiting quickly never loses timetable progress
  useEffect(() => {
    const flushPendingDraft = () => {
      if (!hydratedRef.current || isLocked || finalizedRef.current) return;
      const activeUid = auth.currentUser?.uid;
      if (!activeUid || activeUid !== currentUser.id) return;
      const latest = latestClassesRef.current;
      const snapshot = serializeAssignments(latest);
      if (snapshot === lastDraftSnapshotRef.current) return;
      lastDraftSnapshotRef.current = snapshot;
      const draftSchedule = buildStudentDayTimetable(latest);
      timetableService.saveTimetable(activeUid, draftSchedule, 'DRAFT').catch(() => {});
    };

    window.addEventListener('pagehide', flushPendingDraft);
    return () => {
      window.removeEventListener('pagehide', flushPendingDraft);
      flushPendingDraft();
    };
  }, [currentUser.id, isLocked]);

  const handleFinalizeSubmission = async () => {
    if (isLocked || submitting) return;
    setError('');

    if (classes.length === 0 || countScheduledSlots(classes) === 0) {
      setShowReviewModal(false);
      setError('Please add at least one subject slot to your timetable before finalizing.');
      return;
    }

    if (!currentUser.id || auth.currentUser?.uid !== currentUser.id) {
      setShowReviewModal(false);
      setError('Your session has expired. Please sign in again to save your timetable.');
      return;
    }

    const schedule = buildStudentDayTimetable(classes);
    finalizedRef.current = true;
    setSubmitting(true);

    try {
      await timetableService.saveTimetable(currentUser.id, schedule, 'FINALIZED');
      await updateUserProfile(
        {
          timetableCompleted: true,
          timetableStatus: 'FINALIZED',
          timetableSubmitted: true,
          onboardingCompleted: true,
          onboardingStep: 'completed'
        },
        { throwOnError: true, preserveProfileCompleted: true }
      );

      lastDraftSnapshotRef.current = serializeAssignments(classes);
      setIsLocked(true);
      setShowReviewModal(false);
      setSuccess(true);
      navigate('/student/dashboard#available-desks', { replace: true });
    } catch (err: any) {
      finalizedRef.current = false;
      setShowReviewModal(false);
      setError(
        err?.message ||
          'Failed to save your timetable. Please check your internet connection and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const totalScheduledSlots = useMemo(() => countScheduledSlots(classes), [classes]);
  const freePeriods = useMemo(() => countFreeSlots(classes), [classes]);
  const orderedSelectedDays = useMemo(
    () => STUDENT_DAYS.filter(d => selectedDays.includes(d)),
    [selectedDays]
  );

  return (
    <div className="min-h-screen bg-[#F6F7FB] flex flex-col justify-between pb-24 md:pb-12 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      <BackgroundWaves />

      <Header />

      <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 relative z-10">
        {(currentUser.onboardingCompleted || isLocked) && (
          <BackButton fallbackPath="/student/dashboard" />
        )}

        {/* Hero Section */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/80 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#2563EB] font-bold uppercase tracking-wider text-[10px]">
                Student Timetable Submission
              </span>
              <span className="text-xs text-slate-400">Saveetha Engineering College</span>
              {!isLocked && autoSaveState === 'saving' && (
                <span className="text-[11px] font-bold text-slate-500">Saving draft...</span>
              )}
              {!isLocked && autoSaveState === 'saved' && (
                <span className="text-[11px] font-bold text-emerald-600">Draft saved</span>
              )}
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-[#14264B]">
              Submit Weekly Schedule
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Select days and assign independent periods (P1 – P4) for each day from Monday to
              Saturday to reflect live presence across desk workspaces.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {isLocked ? (
              <span className="px-4 py-2 rounded-xl bg-emerald-50 text-emerald-700 font-bold text-xs flex items-center gap-1.5 border border-emerald-200">
                <CheckCircle2 className="w-4 h-4" /> Timetable Locked &amp; Finalized
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setShowReviewModal(true)}
                disabled={totalScheduledSlots === 0}
                className="px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs shadow-lg shadow-blue-500/25 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Lock className="w-4 h-4" /> Finalize &amp; Lock Timetable
              </button>
            )}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {actionFeedback && !error && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{actionFeedback}</span>
          </div>
        )}

        {success && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Timetable finalized and synced! Redirecting to dashboard...</span>
          </div>
        )}

        {/* Responsive Workspace Grid: fits 1024px+ and 1280px+ cleanly with minmax(0,1fr) */}
        <div className="grid grid-cols-1 lg:grid-cols-[295px_minmax(0,1fr)] xl:grid-cols-[305px_minmax(0,1fr)_285px] gap-5 items-start">
          {/* LEFT COLUMN — DAY-WISE SUBJECT COMPOSER */}
          <div className="min-w-0 bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider">
                  {editingId ? 'Edit Subject Slots' : 'Add Subject / Slot'}
                </h3>
              </div>
              {isLocked ? (
                <span className="text-[10px] text-rose-600 font-bold">Locked</span>
              ) : editingId ? (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    resetComposer();
                  }}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancel Edit
                </button>
              ) : null}
            </div>

            <form onSubmit={handleAddOrSaveSubject} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                  Subject Code
                </label>
                <input
                  type="text"
                  placeholder="e.g. 19AI301"
                  value={subCode}
                  onChange={e => setSubCode(e.target.value)}
                  disabled={isLocked}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-semibold uppercase disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                  Subject Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Machine Learning"
                  value={subName}
                  onChange={e => setSubName(e.target.value)}
                  disabled={isLocked}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-semibold disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                  Faculty Name
                </label>
                <input
                  type="text"
                  placeholder="Faculty Instructor Name"
                  value={facultyName}
                  onChange={e => setFacultyName(e.target.value)}
                  disabled={isLocked}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-semibold disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400"
                />
              </div>

              {/* Step 1: Day Chips */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                    Select Days
                  </label>
                  <span className="text-[10px] font-semibold text-slate-400">
                    {orderedSelectedDays.length} selected
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {STUDENT_DAYS.map(day => {
                    const isSelected = selectedDays.includes(day);
                    const count = dayPeriods[day]?.length || 0;
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => handleDayToggle(day)}
                        disabled={isLocked}
                        aria-pressed={isSelected}
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1 ${
                          isSelected
                            ? 'bg-[#2563EB] text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <span>{day.slice(0, 3)}</span>
                        {isSelected && count > 0 && (
                          <span className="px-1 py-0.2 rounded bg-white/20 text-[10px] leading-tight">
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Independent Day-Wise Period Sections */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                    Periods Per Day
                  </label>
                  <span className="text-[10px] text-slate-400 font-medium">
                    Independent per day
                  </span>
                </div>

                {orderedSelectedDays.length === 0 ? (
                  <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-[11px] text-slate-500 text-center">
                    Select at least one day above to pick periods.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[360px] overflow-y-auto pr-0.5">
                    {orderedSelectedDays.map(day => {
                      const selectedForDay = dayPeriods[day] || [];
                      const isExpanded = expandedDays[day] ?? true;

                      return (
                        <div
                          key={day}
                          className="rounded-2xl border border-slate-200/90 bg-slate-50/70 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleDayExpand(day)}
                            className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-100/70 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-extrabold text-slate-900">{day}</span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  selectedForDay.length > 0
                                    ? 'bg-blue-100 text-blue-700'
                                    : 'bg-slate-200/80 text-slate-500'
                                }`}
                              >
                                {selectedForDay.length > 0
                                  ? `${selectedForDay.length} selected (${selectedForDay.join(', ')})`
                                  : 'Pick periods'}
                              </span>
                            </div>
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                          </button>

                          {isExpanded && (
                            <div className="px-2.5 pb-2.5 pt-1 space-y-1.5 border-t border-slate-200/60 bg-white">
                              {STUDENT_PERIODS.map(period => {
                                const isChecked = selectedForDay.includes(period.id);
                                const conflict = findAssignmentForSlot(
                                  classes,
                                  day,
                                  period.id,
                                  editingId || undefined
                                );

                                return (
                                  <button
                                    key={period.id}
                                    type="button"
                                    onClick={() => handleDayPeriodToggle(day, period.id)}
                                    disabled={isLocked}
                                    aria-pressed={isChecked}
                                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50 ${
                                      isChecked
                                        ? 'bg-blue-50 border border-blue-400 text-blue-900'
                                        : conflict
                                        ? 'bg-amber-50/70 border border-amber-200 text-amber-900 hover:bg-amber-50'
                                        : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span
                                        className={`w-4 h-4 rounded flex items-center justify-center text-[10px] shrink-0 ${
                                          isChecked
                                            ? 'bg-[#2563EB] text-white'
                                            : 'border border-slate-300 bg-white text-transparent'
                                        }`}
                                      >
                                        <Check className="w-3 h-3" />
                                      </span>
                                      <span>{period.name}</span>
                                    </div>
                                    <span className="text-[10px] font-medium truncate text-right">
                                      {conflict && !isChecked ? (
                                        <span className="text-amber-700 font-bold">
                                          Occupied · {conflict.subCode}
                                        </span>
                                      ) : (
                                        <span className="text-slate-400">{period.timeRange}</span>
                                      )}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isLocked}
                className="w-full py-3.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {editingId ? (
                  <>
                    <Check className="w-4 h-4" /> Save Subject Changes
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" /> Add Subject to Timetable
                  </>
                )}
              </button>
            </form>
          </div>

          {/* CENTER COLUMN — WEEKLY TIMETABLE MATRIX */}
          <div className="min-w-0 bg-white rounded-3xl p-4 sm:p-6 border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#2563EB] shrink-0" />
                <h3 className="font-extrabold text-slate-900 text-sm">
                  Weekly Academic Schedule Matrix
                </h3>
              </div>
              <span className="px-3 py-1 rounded-full bg-blue-50 text-[#2563EB] font-bold text-[11px]">
                Days (Rows) × Periods (Columns)
              </span>
            </div>

            {/* DESKTOP TABLE: Full-width fixed layout, zero horizontal scroll */}
            <div className="hidden md:block w-full min-w-0">
              <table className="w-full table-fixed border-collapse text-left">
                <colgroup>
                  <col className="w-[96px] xl:w-[104px]" />
                  <col />
                  <col />
                  <col />
                  <col />
                </colgroup>
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-2.5 font-extrabold uppercase tracking-wider text-[11px] rounded-tl-xl">
                      Day
                    </th>
                    {STUDENT_PERIODS.map((period, idx) => (
                      <th
                        key={period.id}
                        className={`py-3 px-2 text-center border-l border-slate-200/70 ${
                          idx === STUDENT_PERIODS.length - 1 ? 'rounded-tr-xl' : ''
                        }`}
                      >
                        <div className="text-xs font-extrabold text-slate-800">{period.name}</div>
                        <div className="text-[10px] font-medium text-slate-400 leading-tight mt-0.5 whitespace-nowrap">
                          {period.timeRange}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {STUDENT_DAYS.map(day => (
                    <tr key={day} className="hover:bg-slate-50/40">
                      <td className="py-2.5 px-2.5 font-extrabold text-xs text-slate-900 bg-slate-50/60 border-r border-slate-100 align-middle">
                        {day}
                      </td>
                      {STUDENT_PERIODS.map(period => {
                        const cellClass = findAssignmentForSlot(classes, day, period.id);
                        const isBeingEdited = Boolean(
                          cellClass && editingId && cellClass.id === editingId
                        );

                        return (
                          <td
                            key={period.id}
                            className="p-1.5 border-r border-slate-100 last:border-r-0 align-stretch"
                          >
                            {cellClass ? (
                              <div
                                onClick={() => !isLocked && handleStartEdit(cellClass)}
                                className={`group relative min-h-[68px] h-full p-2 rounded-xl border transition-all flex flex-col justify-between ${
                                  isBeingEdited
                                    ? 'bg-blue-100/80 border-blue-500 ring-2 ring-blue-500/20'
                                    : 'bg-blue-50/90 border-blue-200/90 hover:border-blue-300'
                                } ${!isLocked ? 'cursor-pointer' : ''}`}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <span className="text-[11px] font-black text-blue-700 leading-tight truncate">
                                    {cellClass.subCode}
                                  </span>
                                  {!isLocked && (
                                    <button
                                      type="button"
                                      onClick={e => {
                                        e.stopPropagation();
                                        handleRemoveSingleSlot(cellClass.id, day, period.id);
                                      }}
                                      aria-label={`Remove ${cellClass.subCode} from ${day} ${period.id}`}
                                      title={`Remove ${day} ${period.id}`}
                                      className="p-0.5 rounded-md text-blue-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                                <div className="text-[11px] font-bold text-slate-800 leading-snug line-clamp-2 mt-0.5">
                                  {cellClass.subName}
                                </div>
                                <div className="text-[9.5px] font-medium text-slate-500 truncate mt-0.5">
                                  {cellClass.facultyName}
                                </div>
                              </div>
                            ) : (
                              <div className="min-h-[68px] h-full rounded-xl border border-dashed border-slate-200 bg-slate-50/40 flex items-center justify-center">
                                <span className="text-[11px] text-slate-400 font-medium">Free</span>
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* MOBILE MATRIX: Dedicated compact 6-day x 4-period grid without horizontal scroll */}
            <div className="block md:hidden space-y-1.5">
              <div className="grid grid-cols-[44px_repeat(4,minmax(0,1fr))] gap-1 text-center bg-slate-50 rounded-xl p-1.5 border border-slate-200/80">
                <div className="flex items-center justify-center text-[10px] font-extrabold text-slate-600 uppercase">
                  Day
                </div>
                {STUDENT_PERIODS.map(period => (
                  <div key={period.id} className="min-w-0">
                    <div className="text-[10px] font-extrabold text-slate-800">{period.name}</div>
                    <div className="text-[8.5px] font-medium text-slate-400 leading-tight truncate">
                      {period.compactTime}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                {STUDENT_DAYS.map(day => (
                  <div
                    key={day}
                    className="grid grid-cols-[44px_repeat(4,minmax(0,1fr))] gap-1 items-stretch"
                  >
                    <div className="rounded-lg bg-slate-50 border border-slate-200/70 flex items-center justify-center text-[10px] font-extrabold text-slate-800">
                      {day.slice(0, 3)}
                    </div>
                    {STUDENT_PERIODS.map(period => {
                      const cellClass = findAssignmentForSlot(classes, day, period.id);
                      return cellClass ? (
                        <button
                          key={period.id}
                          type="button"
                          onClick={() => !isLocked && handleStartEdit(cellClass)}
                          className="min-w-0 min-h-[50px] p-1 rounded-lg bg-blue-50 border border-blue-200 text-left flex flex-col justify-center gap-0.5 cursor-pointer"
                        >
                          <span className="text-[9px] font-black text-blue-700 truncate block">
                            {cellClass.subCode}
                          </span>
                          <span className="text-[8.5px] font-semibold text-slate-700 leading-tight line-clamp-2 block">
                            {cellClass.subName}
                          </span>
                        </button>
                      ) : (
                        <div
                          key={period.id}
                          className="min-h-[50px] rounded-lg border border-dashed border-slate-200 bg-slate-50/40 flex items-center justify-center"
                        >
                          <span className="text-[9px] font-medium text-slate-400">Free</span>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* Stats Footer */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-center text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Subjects</span>
                <div className="text-xl font-black text-slate-900">{classes.length}</div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Scheduled</span>
                <div className="text-xl font-black text-slate-900">{totalScheduledSlots}</div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Status</span>
                <div
                  className={`text-sm font-black mt-1 ${
                    isLocked ? 'text-rose-600' : 'text-emerald-600'
                  }`}
                >
                  {isLocked ? 'Locked' : 'Draft'}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase">
                  Free Periods
                </span>
                <div className="text-xl font-black text-blue-600">{freePeriods}</div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN — ADDED SUBJECTS & INDIVIDUAL SLOT CONTROLS */}
          <div className="min-w-0 lg:col-span-2 xl:col-span-1 space-y-4">
            <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider">
                  Added Subjects ({classes.length})
                </h4>
                <span className="text-[10px] font-bold text-slate-400">
                  {totalScheduledSlots}/24 slots
                </span>
              </div>

              {classes.length === 0 ? (
                <div className="p-6 text-center text-slate-400 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200 space-y-1">
                  <p className="text-xs font-bold text-slate-600">No classes added yet</p>
                  <p className="text-[11px] text-slate-400">
                    Add your subjects using the day-wise selector on the left.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                  {classes.map(entry => {
                    const entryDays = getSelectedDaysFromMap(entry.dayPeriods);
                    const isEditingThis = editingId === entry.id;

                    return (
                      <div
                        key={entry.id}
                        className={`p-3 rounded-2xl border space-y-2 transition-colors ${
                          isEditingThis
                            ? 'bg-blue-50/70 border-blue-300'
                            : 'bg-slate-50 border-slate-200/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-black">
                                {entry.subCode}
                              </span>
                              <h5 className="font-extrabold text-slate-900 text-xs truncate">
                                {entry.subName}
                              </h5>
                            </div>
                            <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                              {entry.facultyName}
                            </p>
                          </div>

                          {!isLocked && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleStartEdit(entry)}
                                aria-label={`Edit ${entry.subCode}`}
                                title="Edit subject slots"
                                className="p-1.5 rounded-xl text-blue-600 hover:bg-blue-100/70 transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteClass(entry.id)}
                                aria-label={`Delete ${entry.subCode}`}
                                title="Remove entire subject"
                                className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Day-wise period slot pills with individual slot removal */}
                        <div className="flex flex-wrap gap-1">
                          {entryDays.map(day =>
                            (entry.dayPeriods[day] || []).map(periodId => (
                              <span
                                key={`${entry.id}-${day}-${periodId}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[10px] font-bold text-slate-700"
                              >
                                <span>
                                  {day.slice(0, 3)} · {periodId}
                                </span>
                                {!isLocked && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveSingleSlot(entry.id, day, periodId)
                                    }
                                    aria-label={`Remove ${day} ${periodId} from ${entry.subCode}`}
                                    className="text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                              </span>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="max-w-[1440px] w-full mx-auto text-center text-xs text-slate-500 py-6 mt-auto">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>

      {currentUser.onboardingCompleted && <BottomNav />}

      {/* Review & Finalize Modal */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 max-w-md w-full p-6 sm:p-8 space-y-6">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-black text-slate-900">Finalize &amp; Lock Timetable</h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Your timetable ({classes.length} subjects, {totalScheduledSlots} scheduled slots)
                will be permanently saved to Firestore. Changes will require admin approval.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                disabled={submitting}
                className="px-5 py-3 rounded-2xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Continue Editing
              </button>
              <button
                type="button"
                onClick={handleFinalizeSubmission}
                disabled={submitting}
                className="px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-lg cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
              >
                <Lock className="w-4 h-4" />
                <span>{submitting ? 'Saving...' : 'Confirm & Lock'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
