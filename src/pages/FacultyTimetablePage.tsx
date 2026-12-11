import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import { facultyTimetableService, FACULTY_PERIODS } from '../services/facultyTimetableService';
import { InstitutionalLogos } from '../components/branding/InstitutionalLogos';
import { BackgroundWaves } from '../components/welcome/BackgroundWaves';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { BackButton } from '../components/common/BackButton';
import { DayOfWeek, FacultyClassEntry, FacultyPeriodId } from '../types';
import {
  Plus,
  Trash2,
  Pencil,
  Save,
  Lock,
  CheckCircle2,
  Calendar,
  Users,
  Tag,
  Ban,
  AlertTriangle,
  X,
  RefreshCw
} from 'lucide-react';

const DAYS_OF_WEEK: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const createEmptyDaySlots = (): Partial<Record<DayOfWeek, FacultyPeriodId[]>> => ({
  Monday: ['P1']
});

const validateWholePositiveInteger = (rawValue: string): { valid: boolean; value?: number; error?: string } => {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { valid: false, error: 'Student Strength is required.' };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { valid: false, error: 'Student Strength must be a positive whole number (no decimals or negative values).' };
  }
  const num = Number(trimmed);
  if (!Number.isInteger(num) || num <= 0) {
    return { valid: false, error: 'Student Strength must be greater than zero.' };
  }
  return { valid: true, value: num };
};

export const FacultyTimetablePage: React.FC = () => {
  const { currentUser, updateUserProfile } = useApp();
  const navigate = useNavigate();

  const facultyUid = auth.currentUser?.uid || currentUser.id;

  // Timetable State (loaded from Firestore, never seeded with mock data)
  const [weeklyOffDays, setWeeklyOffDays] = useState<DayOfWeek[]>(currentUser.weeklyOffDays || []);
  const [classes, setClasses] = useState<FacultyClassEntry[]>(
    Array.isArray(currentUser.facultyTimetableClasses) ? currentUser.facultyTimetableClasses : []
  );
  const [isLocked, setIsLocked] = useState<boolean>(
    currentUser.timetableCompleted === true || currentUser.timetableStatus === 'FINALIZED'
  );
  const [loadingInitial, setLoadingInitial] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');
  const [autoSaveState, setAutoSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const hydratedRef = useRef<boolean>(false);
  const finalizedRef = useRef<boolean>(false);
  const lastSavedSnapshotRef = useRef<string>('');
  const latestStateRef = useRef<{ weeklyOffDays: DayOfWeek[]; classes: FacultyClassEntry[] }>({
    weeklyOffDays,
    classes
  });
  latestStateRef.current = { weeklyOffDays, classes };

  // Add New Class Form State
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [slotTag, setSlotTag] = useState('');
  const [selectedDays, setSelectedDays] = useState<DayOfWeek[]>(['Monday']);
  const [daySlots, setDaySlots] = useState<Partial<Record<DayOfWeek, FacultyPeriodId[]>>>(createEmptyDaySlots);
  const [studentStrength, setStudentStrength] = useState('');

  // Edit Single Entry Modal State
  const [editingEntry, setEditingEntry] = useState<FacultyClassEntry | null>(null);
  const [editSubCode, setEditSubCode] = useState('');
  const [editSubName, setEditSubName] = useState('');
  const [editSlotTag, setEditSlotTag] = useState('');
  const [editDay, setEditDay] = useState<DayOfWeek>('Monday');
  const [editPeriodId, setEditPeriodId] = useState<FacultyPeriodId>('P1');
  const [editStrength, setEditStrength] = useState('');
  const [editError, setEditError] = useState('');

  // Feedback & Review Modal State
  const [weeklyOffWarning, setWeeklyOffWarning] = useState('');
  const [formError, setFormError] = useState('');
  const [pageError, setPageError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [finalizing, setFinalizing] = useState(false);

  const serializeTimetableState = (offDays: DayOfWeek[], entries: FacultyClassEntry[]) =>
    JSON.stringify({
      weeklyOffDays: offDays,
      facultyClasses: entries.map(e => ({
        id: e.id,
        subCode: e.subCode,
        subName: e.subName,
        day: e.day,
        periodId: e.periodId || e.slotId,
        slotTag: e.slotTag,
        studentStrength: e.studentStrength
      }))
    });

  // Load saved Faculty timetable from Firestore
  const loadTimetable = useCallback(async () => {
    if (!facultyUid) {
      setLoadingInitial(false);
      return;
    }
    setLoadingInitial(true);
    setLoadError('');
    try {
      const record = await facultyTimetableService.getFacultyTimetableStrict(facultyUid);
      if (record) {
        setWeeklyOffDays(record.weeklyOffDays);
        setClasses(record.facultyClasses);
        setIsLocked(record.status === 'FINALIZED');
        lastSavedSnapshotRef.current = serializeTimetableState(record.weeklyOffDays, record.facultyClasses);
        const firstActiveDay = DAYS_OF_WEEK.find(d => !record.weeklyOffDays.includes(d));
        if (firstActiveDay) {
          setSelectedDays([firstActiveDay]);
          setDaySlots({ [firstActiveDay]: ['P1'] });
        } else {
          setSelectedDays([]);
          setDaySlots({});
        }
      } else {
        const offDays = currentUser.weeklyOffDays || [];
        const existingClasses = Array.isArray(currentUser.facultyTimetableClasses)
          ? currentUser.facultyTimetableClasses
          : [];
        lastSavedSnapshotRef.current = serializeTimetableState(offDays, existingClasses);
        const firstActiveDay = DAYS_OF_WEEK.find(d => !offDays.includes(d));
        if (firstActiveDay) {
          setSelectedDays([firstActiveDay]);
          setDaySlots({ [firstActiveDay]: ['P1'] });
        }
      }
      hydratedRef.current = true;
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load your saved timetable from Firestore. Please retry.');
    } finally {
      setLoadingInitial(false);
    }
  }, [facultyUid]);

  useEffect(() => {
    loadTimetable();
  }, [loadTimetable]);

  // Automatic debounced draft checkpoint to Firestore whenever draft classes or off days change
  useEffect(() => {
    if (!hydratedRef.current || loadingInitial || isLocked || finalizedRef.current) return;
    if (!facultyUid || auth.currentUser?.uid !== facultyUid) return;

    const currentSnapshot = serializeTimetableState(weeklyOffDays, classes);
    if (currentSnapshot === lastSavedSnapshotRef.current) return;

    const timer = window.setTimeout(async () => {
      if (finalizedRef.current) return;
      setAutoSaveState('saving');
      try {
        const saved = await facultyTimetableService.saveFacultyTimetable(
          facultyUid,
          weeklyOffDays,
          classes,
          'DRAFT'
        );
        await updateUserProfile({
          timetableStatus: 'DRAFT',
          weeklyOffDays: saved.weeklyOffDays,
          facultyTimetableClasses: saved.facultyClasses,
          currentOnboardingStep: 'TIMETABLE',
          onboardingStep: 'timetable_setup'
        });
        lastSavedSnapshotRef.current = serializeTimetableState(saved.weeklyOffDays, saved.facultyClasses);
        setAutoSaveState('saved');
      } catch (err) {
        console.warn('[FacultyTimetable] Auto-draft checkpoint failed:', err);
        setAutoSaveState('error');
      }
    }, 650);

    return () => window.clearTimeout(timer);
  }, [weeklyOffDays, classes, loadingInitial, isLocked, facultyUid, updateUserProfile]);

  // Flush pending draft on pagehide/unmount so exiting quickly preserves faculty timetable draft
  useEffect(() => {
    const flushPendingDraft = () => {
      if (!hydratedRef.current || isLocked || finalizedRef.current) return;
      if (!facultyUid || auth.currentUser?.uid !== facultyUid) return;
      const latest = latestStateRef.current;
      const snapshot = serializeTimetableState(latest.weeklyOffDays, latest.classes);
      if (snapshot === lastSavedSnapshotRef.current) return;
      lastSavedSnapshotRef.current = snapshot;
      facultyTimetableService
        .saveFacultyTimetable(facultyUid, latest.weeklyOffDays, latest.classes, 'DRAFT')
        .catch(() => {});
    };

    window.addEventListener('pagehide', flushPendingDraft);
    return () => {
      window.removeEventListener('pagehide', flushPendingDraft);
      flushPendingDraft();
    };
  }, [facultyUid, isLocked]);

  // Dynamic Summary Calculations
  const activeDaysCount = Math.max(0, DAYS_OF_WEEK.length - weeklyOffDays.length);
  const totalAvailablePeriods = activeDaysCount * FACULTY_PERIODS.length;
  const totalScheduledPeriods = classes.length;
  const totalFreePeriods = Math.max(0, totalAvailablePeriods - totalScheduledPeriods);
  const utilizationPercentage =
    totalAvailablePeriods > 0 ? Math.min(100, Math.round((totalScheduledPeriods / totalAvailablePeriods) * 100)) : 0;

  const getEntryPeriodId = (entry: FacultyClassEntry): FacultyPeriodId => {
    return (entry.periodId || entry.slotId || 'P1') as FacultyPeriodId;
  };

  const getClassForCell = (day: DayOfWeek, periodId: FacultyPeriodId) => {
    return classes.find(c => c.day === day && getEntryPeriodId(c) === periodId);
  };

  // Weekly Off Toggle Handler (never silently deletes scheduled classes)
  const handleWeeklyOffToggle = (day: DayOfWeek) => {
    if (isLocked) return;
    setWeeklyOffWarning('');
    setFormError('');
    setPageError('');

    if (weeklyOffDays.includes(day)) {
      setWeeklyOffDays(prev => prev.filter(d => d !== day));
      return;
    }

    const conflicting = classes.filter(c => c.day === day);
    if (conflicting.length > 0) {
      const conflictSummary = conflicting
        .map(c => `${c.subCode} (${getEntryPeriodId(c)})`)
        .join(', ');
      setWeeklyOffWarning(
        `Cannot mark ${day} as a Weekly Off day because ${conflicting.length} scheduled class(es) exist on ${day}: ${conflictSummary}. Please edit or delete those entries first.`
      );
      return;
    }

    setWeeklyOffDays(prev => [...prev, day]);

    // Remove from pending form selections
    if (selectedDays.includes(day)) {
      setSelectedDays(prev => prev.filter(d => d !== day));
      setDaySlots(prev => {
        const next = { ...prev };
        delete next[day];
        return next;
      });
    }
  };

  // Day Selection Toggle in Left Panel (independent per-day pending slots)
  const handleDayToggle = (day: DayOfWeek) => {
    if (isLocked) return;
    setFormError('');

    if (weeklyOffDays.includes(day)) {
      setFormError(`${day} is marked as a Weekly Off day and cannot be scheduled.`);
      return;
    }

    if (selectedDays.includes(day)) {
      // Remove pending period selections for deselected day without touching saved entries
      setSelectedDays(prev => prev.filter(d => d !== day));
      setDaySlots(prev => {
        const next = { ...prev };
        delete next[day];
        return next;
      });
    } else {
      setSelectedDays(prev => [...prev, day]);
      setDaySlots(prev => ({
        ...prev,
        [day]: prev[day] && prev[day]!.length > 0 ? prev[day] : ['P1']
      }));
    }
  };

  // Independent Period Toggle per Selected Day
  const handleSlotToggleForDay = (day: DayOfWeek, periodId: FacultyPeriodId) => {
    if (isLocked) return;
    setFormError('');

    const currentForDay = daySlots[day] || [];
    if (currentForDay.includes(periodId)) {
      if (currentForDay.length === 1) {
        setFormError(`Each selected day (${day}) must have at least one period selected.`);
        return;
      }
      setDaySlots(prev => ({
        ...prev,
        [day]: currentForDay.filter(p => p !== periodId)
      }));
    } else {
      setDaySlots(prev => ({
        ...prev,
        [day]: [...currentForDay, periodId]
      }));
    }
  };

  // Add Class Handler (atomic validation across all selected day-period pairs)
  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;
    setFormError('');
    setPageError('');
    setStatusMessage('');

    const cleanCode = subCode.trim().toUpperCase();
    const cleanName = subName.trim();
    const cleanSlotTag = slotTag.trim();

    if (!cleanCode || !cleanName || !cleanSlotTag) {
      setFormError('Please provide Subject Code, Subject Name, and Slot Name / Identifier.');
      return;
    }

    if (selectedDays.length === 0) {
      setFormError('Please select at least one active working day.');
      return;
    }

    const strengthResult = validateWholePositiveInteger(studentStrength);
    if (!strengthResult.valid || strengthResult.value === undefined) {
      setFormError(strengthResult.error || 'Invalid Student Strength.');
      return;
    }

    // Validate EVERY selected day-period combination before adding any entry
    const pendingEntries: FacultyClassEntry[] = [];
    const seenPairs = new Set<string>();
    const now = new Date().toISOString();
    const batchStamp = Date.now();
    let idx = 0;

    for (const day of selectedDays) {
      if (weeklyOffDays.includes(day)) {
        setFormError(`Cannot schedule classes on ${day} because it is marked as a Weekly Off day.`);
        return;
      }

      const periodsForDay = daySlots[day] || [];
      if (periodsForDay.length === 0) {
        setFormError(`Please select at least one time slot for ${day}.`);
        return;
      }

      for (const periodId of periodsForDay) {
        const pairKey = `${day}-${periodId}`;
        if (seenPairs.has(pairKey)) {
          setFormError(`Duplicate period selection detected for ${day} at ${periodId}.`);
          return;
        }
        seenPairs.add(pairKey);

        const existingConflict = classes.find(
          c => c.day === day && getEntryPeriodId(c) === periodId
        );
        if (existingConflict) {
          setFormError(
            `Schedule conflict: ${day} ${periodId} is already occupied by ${existingConflict.subCode} (${existingConflict.slotTag}).`
          );
          return;
        }

        const periodMeta = FACULTY_PERIODS.find(p => p.id === periodId) || FACULTY_PERIODS[0];
        pendingEntries.push({
          id: `fc-${batchStamp}-${idx++}`,
          facultyUid,
          subCode: cleanCode,
          subName: cleanName,
          day,
          periodId,
          slotId: periodId,
          startTime: periodMeta.startTime,
          endTime: periodMeta.endTime,
          slotTag: cleanSlotTag,
          studentStrength: strengthResult.value,
          createdAt: now,
          updatedAt: now
        });
      }
    }

    // All combinations validated — commit atomically
    setClasses(prev => [...prev, ...pendingEntries]);
    setSubCode('');
    setSubName('');
    setSlotTag('');
    setStudentStrength('');
    setStatusMessage(`Added ${pendingEntries.length} independent class ${pendingEntries.length === 1 ? 'entry' : 'entries'} to your schedule.`);
  };

  // Delete Individual Entry
  const handleDeleteClass = (id: string) => {
    if (isLocked) return;
    setWeeklyOffWarning('');
    setPageError('');
    setClasses(prev => prev.filter(c => c.id !== id));
  };

  // Open Single Entry Edit Modal
  const handleOpenEdit = (entry: FacultyClassEntry) => {
    if (isLocked) return;
    setEditError('');
    setEditingEntry(entry);
    setEditSubCode(entry.subCode);
    setEditSubName(entry.subName);
    setEditSlotTag(entry.slotTag);
    setEditDay(entry.day);
    setEditPeriodId(getEntryPeriodId(entry));
    setEditStrength(String(entry.studentStrength));
  };

  // Save Single Edited Entry (isolated to that entry only)
  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry || isLocked) return;
    setEditError('');

    const cleanCode = editSubCode.trim().toUpperCase();
    const cleanName = editSubName.trim();
    const cleanSlotTag = editSlotTag.trim();

    if (!cleanCode || !cleanName || !cleanSlotTag) {
      setEditError('Subject Code, Subject Name, and Slot Name / Identifier are required.');
      return;
    }

    if (weeklyOffDays.includes(editDay)) {
      setEditError(`${editDay} is marked as a Weekly Off day. Choose an active day or remove the Weekly Off first.`);
      return;
    }

    const strengthResult = validateWholePositiveInteger(editStrength);
    if (!strengthResult.valid || strengthResult.value === undefined) {
      setEditError(strengthResult.error || 'Invalid Student Strength.');
      return;
    }

    const conflict = classes.find(
      c => c.id !== editingEntry.id && c.day === editDay && getEntryPeriodId(c) === editPeriodId
    );
    if (conflict) {
      setEditError(`Conflict: ${editDay} ${editPeriodId} is already assigned to ${conflict.subCode} (${conflict.slotTag}).`);
      return;
    }

    const periodMeta = FACULTY_PERIODS.find(p => p.id === editPeriodId) || FACULTY_PERIODS[0];
    const now = new Date().toISOString();

    setClasses(prev =>
      prev.map(item =>
        item.id === editingEntry.id
          ? {
              ...item,
              subCode: cleanCode,
              subName: cleanName,
              slotTag: cleanSlotTag,
              day: editDay,
              periodId: editPeriodId,
              slotId: editPeriodId,
              startTime: periodMeta.startTime,
              endTime: periodMeta.endTime,
              studentStrength: strengthResult.value!,
              updatedAt: now
            }
          : item
      )
    );
    setEditingEntry(null);
    setWeeklyOffWarning('');
    setStatusMessage('Class entry updated.');
  };

  // Validate full timetable before opening Review modal
  const validateEntireTimetable = (): string | null => {
    if (classes.length === 0) {
      return 'Please add at least one class entry before saving or reviewing your timetable.';
    }

    const seenSlots = new Set<string>();
    for (const entry of classes) {
      if (!entry.subCode?.trim() || !entry.subName?.trim() || !entry.slotTag?.trim()) {
        return 'All timetable entries must have a Subject Code, Subject Name, and Slot Name / Identifier.';
      }
      if (!Number.isInteger(entry.studentStrength) || entry.studentStrength <= 0) {
        return `Entry ${entry.subCode} (${entry.day} ${getEntryPeriodId(entry)}) has an invalid Student Strength.`;
      }
      if (weeklyOffDays.includes(entry.day)) {
        return `Conflict detected: ${entry.subCode} is scheduled on ${entry.day}, which is marked as a Weekly Off day.`;
      }
      const key = `${entry.day}-${getEntryPeriodId(entry)}`;
      if (seenSlots.has(key)) {
        return `Duplicate timetable slot detected on ${entry.day} at ${getEntryPeriodId(entry)}.`;
      }
      seenSlots.add(key);
    }

    return null;
  };

  const handleOpenReview = () => {
    setPageError('');
    setStatusMessage('');
    const validationErr = validateEntireTimetable();
    if (validationErr) {
      setPageError(validationErr);
      return;
    }
    setShowReviewModal(true);
  };

  const handleSaveDraft = async () => {
    if (isLocked) return;
    setPageError('');
    const validationErr = validateEntireTimetable();
    if (validationErr) {
      setPageError(validationErr);
      return;
    }

    setSavingDraft(true);
    try {
      const saved = await facultyTimetableService.saveFacultyTimetable(
        facultyUid,
        weeklyOffDays,
        classes,
        'DRAFT'
      );
      await updateUserProfile({
        timetableStatus: 'DRAFT',
        weeklyOffDays: saved.weeklyOffDays,
        facultyTimetableClasses: saved.facultyClasses,
        currentOnboardingStep: 'TIMETABLE',
        onboardingStep: 'timetable_setup'
      });
      lastSavedSnapshotRef.current = serializeTimetableState(saved.weeklyOffDays, saved.facultyClasses);
      setAutoSaveState('saved');
      setShowReviewModal(false);
      setStatusMessage('Draft timetable saved successfully to your account.');
    } catch (err: any) {
      setPageError(err?.message || 'Failed to save draft timetable. Please try again.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleFinalizeSubmission = async () => {
    if (isLocked) return;
    setPageError('');
    const validationErr = validateEntireTimetable();
    if (validationErr) {
      setPageError(validationErr);
      return;
    }

    finalizedRef.current = true;
    setFinalizing(true);
    try {
      const saved = await facultyTimetableService.saveFacultyTimetable(
        facultyUid,
        weeklyOffDays,
        classes,
        'FINALIZED'
      );
      await updateUserProfile({
        timetableSubmitted: true,
        timetableCompleted: true,
        timetableStatus: 'FINALIZED',
        currentOnboardingStep: currentUser.onboardingCompleted ? 'DASHBOARD' : 'AVAILABLE_DESKS',
        onboardingStep: currentUser.onboardingCompleted ? 'completed' : 'desk_discovery',
        weeklyOffDays: saved.weeklyOffDays,
        facultyTimetableClasses: saved.facultyClasses
      });
      lastSavedSnapshotRef.current = serializeTimetableState(saved.weeklyOffDays, saved.facultyClasses);
      setIsLocked(true);
      setShowReviewModal(false);
      setStatusMessage('Faculty timetable finalized and saved! Proceeding to Available Desks...');
      navigate('/faculty/desks', { replace: true });
    } catch (err: any) {
      finalizedRef.current = false;
      setPageError(err?.message || 'Failed to finalize timetable. Your changes were not marked finalized.');
    } finally {
      setFinalizing(false);
    }
  };

  const isOnboarded = currentUser.onboardingCompleted === true;

  return (
    <div className="min-h-screen bg-[#F6F7FB] flex flex-col justify-between pb-24 md:pb-12 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      <BackgroundWaves />

      {isOnboarded ? (
        <Header />
      ) : (
        <header className="max-w-[1400px] w-full mx-auto mt-4 sm:mt-6 bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-slate-200/80 px-6 py-3.5 flex items-center justify-between">
          <InstitutionalLogos compact />

          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 font-bold text-xs">
              Timetable Generator (FACULTY)
            </span>
          </div>
        </header>
      )}

      {/* Main Container */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5 relative z-10">
        {(isOnboarded || isLocked) && (
          <BackButton
            fallbackPath="/faculty"
            onBeforeNavigate={() => {
              if (editingEntry) {
                setEditingEntry(null);
                return true;
              }
              if (showReviewModal) {
                setShowReviewModal(false);
                return true;
              }
            }}
          />
        )}

        {/* Page Title & Action Card */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-100">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-block px-3.5 py-1 rounded-full bg-blue-50 text-[#2563EB] font-extrabold text-[11px] uppercase tracking-wider border border-blue-100">
                FACULTY TIMETABLE GENERATOR
              </span>
              {!isLocked && autoSaveState === 'saving' && (
                <span className="text-[11px] font-bold text-slate-500">Saving draft...</span>
              )}
              {!isLocked && autoSaveState === 'saved' && (
                <span className="text-[11px] font-bold text-emerald-600">Draft saved</span>
              )}
              {!isLocked && autoSaveState === 'error' && (
                <span className="text-[11px] font-bold text-amber-600">Auto-save pending — use Save Draft to retry</span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#101B45] tracking-tight">
              Faculty Teaching Schedule Generator
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Configure weekly off days, select independent time slots for each day, and specify exact slot name and student strength for every class.
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenReview}
            disabled={loadingInitial || classes.length === 0 || isLocked}
            className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#2563EB] to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm shadow-lg shadow-blue-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>{isLocked ? 'Timetable Finalized' : 'Save Draft & Review Timetable'}</span>
          </button>
        </div>

        {loadError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 font-bold text-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={loadTimetable}
              className="px-3.5 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-700 text-xs font-extrabold hover:bg-rose-100 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {statusMessage && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-sm flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {pageError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 font-bold text-sm flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{pageError}</span>
          </div>
        )}

        {/* Full-Width Weekly Off Days Selector */}
        <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-slate-200/80 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-2">
              <Ban className="w-4 h-4 text-indigo-600" />
              <span>Weekly Off Days Selector ({weeklyOffDays.length} Selected)</span>
            </h3>
            <span className="text-[11px] text-slate-500 font-medium">
              Toggle days off. Classes cannot be scheduled on Off days.
            </span>
          </div>

          {weeklyOffWarning && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{weeklyOffWarning}</span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
            {DAYS_OF_WEEK.map(day => {
              const isOff = weeklyOffDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  disabled={isLocked}
                  onClick={() => handleWeeklyOffToggle(day)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between border disabled:opacity-60 ${
                    isOff
                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{day}</span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-md font-extrabold ${
                      isOff ? 'bg-rose-200/80 text-rose-900' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {isOff ? 'Off' : 'Active'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* =========================================
            THREE-COLUMN RESPONSIVE LAYOUT
           ========================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* -----------------------------------------
              LEFT COLUMN — ADD NEW CLASS (Col 3)
             ----------------------------------------- */}
          <div className="lg:col-span-3 bg-white rounded-[24px] p-6 border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Plus className="w-5 h-5 text-[#2563EB]" />
              <h3 className="font-extrabold text-slate-900 text-sm">Add New Class</h3>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                {formError}
              </div>
            )}

            <form onSubmit={handleAddClass} className="space-y-4">
              {/* Independently scrollable form body */}
              <div className="max-h-[58vh] overflow-y-auto pr-1.5 space-y-4">
                {/* Subject Code */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                    Subject Code
                  </label>
                  <input
                    type="text"
                    value={subCode}
                    onChange={e => setSubCode(e.target.value)}
                    placeholder="e.g. 19AI303"
                    disabled={isLocked}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 px-3.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                {/* Subject Name */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                    Subject Name
                  </label>
                  <input
                    type="text"
                    value={subName}
                    onChange={e => setSubName(e.target.value)}
                    placeholder="e.g. Artificial Intelligence and Neural Networks"
                    disabled={isLocked}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 px-3.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                {/* Slot Name / Identifier */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-blue-600" />
                    <span>Slot Name / Identifier</span>
                  </label>
                  <input
                    type="text"
                    value={slotTag}
                    onChange={e => setSlotTag(e.target.value)}
                    placeholder="e.g. Slot I – Section A"
                    disabled={isLocked}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 px-3.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                {/* Select Days */}
                <div className="space-y-2">
                  <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                    Select Days
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DAYS_OF_WEEK.map(day => {
                      const isOff = weeklyOffDays.includes(day);
                      const isSelected = selectedDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          disabled={isLocked || isOff}
                          onClick={() => handleDayToggle(day)}
                          className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all ${
                            isOff
                              ? 'bg-slate-200/60 text-slate-400 cursor-not-allowed line-through'
                              : isSelected
                              ? 'bg-blue-600 text-white shadow-xs cursor-pointer'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Dynamic Independent Time Slots for Each Selected Day */}
                {selectedDays.map(day => (
                  <div key={day} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                    <div className="text-[11px] font-black text-slate-900 uppercase tracking-wider">
                      Select Time Slots — {day}
                    </div>
                    <div className="space-y-1.5">
                      {FACULTY_PERIODS.map(period => {
                        const isPeriodSelected = (daySlots[day] || []).includes(period.id);
                        return (
                          <button
                            key={`${day}-${period.id}`}
                            type="button"
                            disabled={isLocked}
                            onClick={() => handleSlotToggleForDay(day, period.id)}
                            className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                              isPeriodSelected
                                ? 'bg-indigo-50 border border-indigo-300 text-indigo-900'
                                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span>{period.name}</span>
                            <span className="text-[10px] text-slate-500">{period.timeRange}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                {/* Student Strength */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-blue-600" />
                    <span>Student Strength</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={studentStrength}
                    onChange={e => setStudentStrength(e.target.value)}
                    placeholder="e.g. 28"
                    disabled={isLocked}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 px-3.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              {/* Pinned Bottom Add Class Action */}
              <button
                type="submit"
                disabled={isLocked}
                className="w-full py-3.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>Add Class to Timetable</span>
              </button>
            </form>
          </div>

          {/* -----------------------------------------
              CENTER COLUMN — MY WEEKLY TIMETABLE (Col 6)
              Days as Rows, Periods (P1-P4) as Columns
             ----------------------------------------- */}
          <div className="lg:col-span-6 bg-white rounded-[24px] p-6 border border-slate-200/80 shadow-xs space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#2563EB]" />
                <h3 className="font-extrabold text-slate-900 text-sm">My Weekly Timetable</h3>
              </div>
              <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 font-bold text-xs">
                {totalScheduledPeriods} Scheduled {totalScheduledPeriods === 1 ? 'Period' : 'Periods'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-center border-collapse text-xs min-w-[700px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-extrabold text-slate-500 uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-3 text-left w-32">Day</th>
                    {FACULTY_PERIODS.map(period => (
                      <th key={period.id} className="py-3 px-2">
                        <div>{period.name}</div>
                        <div className="text-[10px] text-slate-400 font-normal">{period.timeRange}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {DAYS_OF_WEEK.map(day => {
                    const isOff = weeklyOffDays.includes(day);
                    return (
                      <tr key={day} className={isOff ? 'bg-slate-100/70' : 'hover:bg-slate-50/40'}>
                        <td className="py-3.5 px-3 text-left font-bold text-slate-900 bg-slate-50/50 border-r border-slate-100">
                          <div>{day}</div>
                          {isOff && (
                            <span className="inline-block mt-1 px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-extrabold">
                              Weekly Off
                            </span>
                          )}
                        </td>

                        {FACULTY_PERIODS.map(period => {
                          const cellClass = getClassForCell(day, period.id);
                          return (
                            <td
                              key={`${day}-${period.id}`}
                              className={`py-3 px-2 border-r border-slate-100 last:border-r-0 align-top ${
                                isOff ? 'bg-slate-100/50' : ''
                              }`}
                            >
                              {isOff ? (
                                <div className="h-20 rounded-xl bg-slate-200/50 border border-slate-300/40 flex items-center justify-center text-slate-500 text-[11px] font-bold">
                                  Off
                                </div>
                              ) : cellClass ? (
                                <div className="p-2.5 rounded-xl bg-blue-50/80 border border-blue-200 text-blue-900 text-xs font-bold space-y-1 shadow-2xs text-left">
                                  <div className="text-blue-700 font-black text-[11px]">{cellClass.subCode}</div>
                                  <div className="text-[11px] text-slate-800 font-bold leading-snug line-clamp-2">
                                    {cellClass.subName}
                                  </div>
                                  <div className="text-[10px] text-indigo-700 font-extrabold truncate">
                                    {cellClass.slotTag}
                                  </div>
                                  <div className="text-[10px] text-blue-600 font-extrabold flex items-center gap-1">
                                    <Users className="w-3 h-3 shrink-0" />
                                    <span>{cellClass.studentStrength} Students</span>
                                  </div>
                                </div>
                              ) : (
                                <div className="h-20 rounded-xl border border-dashed border-slate-200 flex items-center justify-center text-slate-400 text-[11px] font-semibold">
                                  Free
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Dynamic Live Summary Cards Below Timetable */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-center">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Scheduled Periods</span>
                <h4 className="text-xl font-black text-blue-600 mt-0.5">{totalScheduledPeriods}</h4>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-center">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Free Periods</span>
                <h4 className="text-xl font-black text-emerald-600 mt-0.5">{totalFreePeriods}</h4>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-center">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Weekly Off Days</span>
                <h4 className="text-xl font-black text-rose-600 mt-0.5">{weeklyOffDays.length}</h4>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-center">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Utilization</span>
                <h4 className="text-xl font-black text-slate-900 mt-0.5">{utilizationPercentage}%</h4>
              </div>
            </div>
          </div>

          {/* -----------------------------------------
              RIGHT COLUMN — MY CLASSES & SUMMARY (Col 3)
             ----------------------------------------- */}
          <div className="lg:col-span-3 space-y-4">
            {/* 1. My Classes Card */}
            <div className="bg-white rounded-[24px] p-5 border border-slate-200/80 shadow-xs space-y-3">
              <h4 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider">
                My Classes ({classes.length})
              </h4>

              {loadingInitial ? (
                <div className="py-6 text-center text-xs text-slate-400 font-semibold">Loading saved schedule...</div>
              ) : classes.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500 font-medium">
                  No classes scheduled yet. Add classes using the left panel.
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {classes.map(entry => {
                    const pId = getEntryPeriodId(entry);
                    const periodMeta = FACULTY_PERIODS.find(p => p.id === pId);
                    return (
                      <div
                        key={entry.id}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-start justify-between gap-2"
                      >
                        <div className="overflow-hidden space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-black shrink-0">
                              {entry.subCode}
                            </span>
                            <h5 className="font-extrabold text-slate-900 text-xs truncate">{entry.subName}</h5>
                          </div>
                          <div className="text-[10px] text-slate-600 font-semibold">
                            {entry.day} • {pId} ({periodMeta?.timeRange || `${entry.startTime} – ${entry.endTime}`})
                          </div>
                          <div className="text-[10px] text-indigo-700 font-bold truncate">{entry.slotTag}</div>
                          <div className="text-[10px] text-blue-600 font-extrabold">
                            {entry.studentStrength} Students
                          </div>
                        </div>

                        {!isLocked && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(entry)}
                              aria-label={`Edit ${entry.subCode} on ${entry.day} ${pId}`}
                              className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteClass(entry.id)}
                              aria-label={`Delete ${entry.subCode} on ${entry.day} ${pId}`}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Timetable Summary Card */}
            <div className="bg-white rounded-[24px] p-5 border border-slate-200/80 shadow-xs space-y-3">
              <h4 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider">Timetable Summary</h4>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Scheduled Periods</span>
                  <span className="font-bold text-blue-600">{totalScheduledPeriods}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Free Periods</span>
                  <span className="font-bold text-emerald-600">{totalFreePeriods}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 gap-2">
                  <span className="text-slate-500 shrink-0">Weekly Off Days</span>
                  <span className="font-bold text-rose-600 text-right">
                    {weeklyOffDays.length} ({weeklyOffDays.join(', ') || 'None'})
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Utilization Rate</span>
                  <span className="font-bold text-slate-900">{utilizationPercentage}%</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Lock Status</span>
                  <span className={`font-bold ${isLocked ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {isLocked ? 'Locked (Finalized)' : 'Draft Mode'}
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Academic Details Card */}
            <div className="bg-white rounded-[24px] p-5 border border-slate-200/80 shadow-xs space-y-3">
              <h4 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider">Academic Details</h4>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100 gap-2">
                  <span className="text-slate-500 shrink-0">Department</span>
                  <span className="font-bold text-slate-900 text-right">{currentUser.department}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 gap-2">
                  <span className="text-slate-500 shrink-0">Designation</span>
                  <span className="font-bold text-slate-900 text-right">{currentUser.designation || 'Faculty'}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Semester</span>
                  <span className="font-bold text-slate-900">Odd Semester 2026</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-[1400px] w-full mx-auto text-center text-xs text-slate-500 py-4 mt-auto">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>

      {/* =========================================
          EDIT SINGLE ENTRY MODAL
         ========================================= */}
      {editingEntry && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 max-w-md w-full p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">Edit Class Entry</h3>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">Subject Code</label>
                <input
                  type="text"
                  value={editSubCode}
                  onChange={e => setEditSubCode(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">Subject Name</label>
                <input
                  type="text"
                  value={editSubName}
                  onChange={e => setEditSubName(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                  Slot Name / Identifier
                </label>
                <input
                  type="text"
                  value={editSlotTag}
                  onChange={e => setEditSlotTag(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">Day</label>
                  <select
                    value={editDay}
                    onChange={e => setEditDay(e.target.value as DayOfWeek)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-900"
                  >
                    {DAYS_OF_WEEK.map(d => (
                      <option key={d} value={d} disabled={weeklyOffDays.includes(d)}>
                        {d} {weeklyOffDays.includes(d) ? '(Off)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">Period</label>
                  <select
                    value={editPeriodId}
                    onChange={e => setEditPeriodId(e.target.value as FacultyPeriodId)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-900"
                  >
                    {FACULTY_PERIODS.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.timeRange})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                  Student Strength
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={editStrength}
                  onChange={e => setEditStrength(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================
          SAVE DRAFT & FINALIZE REVIEW MODAL
         ========================================= */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 max-w-lg w-full p-6 sm:p-8 space-y-6">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#2563EB] flex items-center justify-center font-bold">
              <Lock className="w-6 h-6" />
            </div>

            <div className="space-y-2">
              <h3 className="text-xl font-black text-slate-900">Review & Finalize Faculty Timetable</h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Save your timetable as a draft to continue editing later, or finalize and lock it to proceed to the next onboarding step.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-xs space-y-1.5">
              <div className="font-bold text-slate-900">Timetable Summary:</div>
              <div className="text-slate-600">• Scheduled Periods: {totalScheduledPeriods} / {totalAvailablePeriods}</div>
              <div className="text-slate-600">• Free Periods: {totalFreePeriods}</div>
              <div className="text-slate-600">• Weekly Off Days: {weeklyOffDays.join(', ') || 'None'}</div>
              <div className="text-slate-600">• Utilization Rate: {utilizationPercentage}%</div>
            </div>

            <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
              {classes.map(c => (
                <div key={c.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/60 text-[11px] flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 truncate">
                    {c.subCode} • {c.day} {getEntryPeriodId(c)} ({c.slotTag})
                  </span>
                  <span className="text-blue-700 font-extrabold shrink-0">{c.studentStrength} Stds</span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={savingDraft || finalizing}
                onClick={() => setShowReviewModal(false)}
                className="px-4 py-3 rounded-2xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Continue Editing
              </button>
              <button
                type="button"
                disabled={savingDraft || finalizing}
                onClick={handleSaveDraft}
                className="px-4 py-3 rounded-2xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs border border-blue-200 cursor-pointer flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span>{savingDraft ? 'Saving...' : 'Save Draft'}</span>
              </button>
              <button
                type="button"
                disabled={savingDraft || finalizing}
                onClick={handleFinalizeSubmission}
                className="px-5 py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs shadow-lg shadow-blue-600/25 cursor-pointer flex items-center gap-1.5"
              >
                <Lock className="w-4 h-4" />
                <span>{finalizing ? 'Finalizing...' : 'Confirm & Finalize'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {isOnboarded && <BottomNav />}
    </div>
  );
};
