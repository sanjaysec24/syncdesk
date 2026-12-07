import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { timetableService } from '../services';
import { BackgroundWaves } from '../components/welcome/BackgroundWaves';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { BackButton } from '../components/common/BackButton';
import { DayOfWeek, DayTimetable } from '../types';
import {
  Plus,
  Trash2,
  Save,
  Lock,
  CheckCircle2,
  User,
  Calendar,
  ArrowRight,
  AlertTriangle
} from 'lucide-react';

interface ClassEntry {
  id: string;
  subCode: string;
  subName: string;
  facultyName: string;
  days: DayOfWeek[];
  slots: string[];
}

export const SubmitTimetablePage: React.FC = () => {
  const { currentUser, updateUserProfile } = useApp();
  const navigate = useNavigate();

  const isFaculty = currentUser.role === 'faculty';

  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [facultyName, setFacultyName] = useState(isFaculty ? currentUser.name : '');
  const [selectedDays, setSelectedDays] = useState<DayOfWeek[]>(['Monday']);
  const [selectedSlots, setSelectedSlots] = useState<string[]>(['P1']);

  const [classes, setClasses] = useState<ClassEntry[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [isLocked, setIsLocked] = useState(currentUser.timetableCompleted || false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const days: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const periods = [
    { id: 'P1', name: 'P1', time: '08:00 AM – 09:30 AM' },
    { id: 'P2', name: 'P2', time: '09:45 AM – 11:15 AM' },
    { id: 'P3', name: 'P3', time: '01:15 PM – 02:45 PM' },
    { id: 'P4', name: 'P4', time: '03:00 PM – 04:30 PM' }
  ];

  useEffect(() => {
    if (!currentUser.id) {
      setLoadingInitial(false);
      return;
    }
    timetableService.getTimetable(currentUser.id).then(t => {
      if (t) {
        const recoveredClasses: ClassEntry[] = [];
        days.forEach(d => {
          const slots = t[d] || [];
          slots.forEach(s => {
            if (s.type !== 'free' && s.title && s.title !== 'Free Slot') {
              const periodKey = `P${s.periodNumber}`;
              const existing = recoveredClasses.find(c => c.subCode === (s.code || s.title) && c.subName === s.title);
              if (existing) {
                if (!existing.days.includes(d)) existing.days.push(d);
                if (!existing.slots.includes(periodKey)) existing.slots.push(periodKey);
              } else {
                recoveredClasses.push({
                  id: `cls-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  subCode: s.code || s.title.slice(0, 7).toUpperCase(),
                  subName: s.title,
                  facultyName: s.facultyName || currentUser.name,
                  days: [d],
                  slots: [periodKey]
                });
              }
            }
          });
        });
        if (recoveredClasses.length > 0) {
          setClasses(recoveredClasses);
        }
      }
    }).catch(err => {
      console.warn('Error fetching initial timetable:', err);
    }).finally(() => {
      setLoadingInitial(false);
    });
  }, [currentUser.id]);

  const handleDayToggle = (day: DayOfWeek) => {
    if (selectedDays.includes(day)) {
      if (selectedDays.length > 1) {
        setSelectedDays(selectedDays.filter(d => d !== day));
      }
    } else {
      setSelectedDays([...selectedDays, day]);
    }
  };

  const handleSlotToggle = (slotId: string) => {
    if (selectedSlots.includes(slotId)) {
      if (selectedSlots.length > 1) {
        setSelectedSlots(selectedSlots.filter(s => s !== slotId));
      }
    } else {
      setSelectedSlots([...selectedSlots, slotId]);
    }
  };

  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;
    setError('');

    if (!subCode.trim() || !subName.trim()) {
      setError('Please provide Subject Code and Subject Name.');
      return;
    }

    const newClass: ClassEntry = {
      id: `cls-${Date.now()}`,
      subCode: subCode.trim().toUpperCase(),
      subName: subName.trim(),
      facultyName: facultyName.trim() || currentUser.name,
      days: selectedDays,
      slots: selectedSlots
    };

    setClasses([...classes, newClass]);
    setSubCode('');
    setSubName('');
  };

  const handleDeleteClass = (id: string) => {
    if (isLocked) return;
    setClasses(classes.filter(c => c.id !== id));
  };

  const buildDayTimetable = (): DayTimetable => {
    const schedule: DayTimetable = {
      Monday: [],
      Tuesday: [],
      Wednesday: [],
      Thursday: [],
      Friday: [],
      Saturday: []
    };

    const periodMeta = [
      { periodNumber: 1, id: 'P1', timeRange: '08:00 AM – 09:30 AM' },
      { periodNumber: 2, id: 'P2', timeRange: '09:45 AM – 11:15 AM' },
      { periodNumber: 3, id: 'P3', timeRange: '01:15 PM – 02:45 PM' },
      { periodNumber: 4, id: 'P4', timeRange: '03:00 PM – 04:30 PM' }
    ];

    days.forEach(d => {
      schedule[d] = periodMeta.map(p => {
        const cls = classes.find(c => c.days.includes(d) && c.slots.includes(p.id));
        if (cls) {
          return {
            periodNumber: p.periodNumber,
            timeRange: p.timeRange,
            title: cls.subName,
            code: cls.subCode,
            type: 'lecture',
            facultyName: cls.facultyName
          };
        }
        return {
          periodNumber: p.periodNumber,
          timeRange: p.timeRange,
          title: 'Free Slot',
          type: 'free'
        };
      });
    });

    return schedule;
  };

  const handleFinalizeSubmission = async () => {
    setIsLocked(true);
    setShowReviewModal(false);
    setSuccess(true);

    const schedule = buildDayTimetable();

    try {
      if (currentUser.id) {
        await timetableService.saveTimetable(currentUser.id, schedule, 'FINALIZED');
      }
      await updateUserProfile({
        timetableCompleted: true,
        timetableStatus: 'FINALIZED',
        timetableSubmitted: true
      });
    } catch (err) {
      console.warn('Error saving finalized timetable:', err);
    }

    setTimeout(() => {
      navigate('/student/dashboard#available-desks');
    }, 1200);
  };

  const getClassForCell = (day: DayOfWeek, slotId: string) => {
    return classes.find(c => c.days.includes(day) && c.slots.includes(slotId));
  };

  const totalScheduledClasses = classes.length * selectedDays.length;
  const freePeriods = Math.max(0, 24 - totalScheduledClasses);

  return (
    <div className="min-h-screen bg-[#F6F7FB] flex flex-col justify-between pb-24 md:pb-12 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      <BackgroundWaves />

      <Header />

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 relative z-10">
        <BackButton fallbackPath="/student/dashboard" />

        {/* Hero Section */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/80 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#2563EB] font-bold uppercase tracking-wider text-[10px]">
                Student Timetable Submission
              </span>
              <span className="text-xs text-slate-400">Saveetha Engineering College</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-[#14264B]">Submit Weekly Schedule</h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Configure your 4 fixed daily periods (P1 – P4) from Monday to Saturday to reflect live presence across desk workspaces.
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
                disabled={classes.length === 0}
                className="px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs shadow-lg shadow-blue-500/25 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Lock className="w-4 h-4" /> Finalize &amp; Lock Timetable
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Timetable finalized and synced! Redirecting to dashboard...</span>
          </div>
        )}

        {/* 3-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN — ADD CLASS FORM */}
          <div className="lg:col-span-3 bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider">Add Subject / Slot</h3>
              {isLocked && <span className="text-[10px] text-rose-600 font-bold">Locked</span>}
            </div>

            <form onSubmit={handleAddClass} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">Subject Code</label>
                <input
                  type="text"
                  placeholder="e.g. 19AI301"
                  value={subCode}
                  onChange={e => setSubCode(e.target.value)}
                  disabled={isLocked}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-semibold uppercase disabled:opacity-50"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">Subject Name</label>
                <input
                  type="text"
                  placeholder="e.g. Machine Learning"
                  value={subName}
                  onChange={e => setSubName(e.target.value)}
                  disabled={isLocked}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-semibold disabled:opacity-50"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">Faculty Name</label>
                <input
                  type="text"
                  placeholder="Faculty Instructor Name"
                  value={facultyName}
                  onChange={e => setFacultyName(e.target.value)}
                  disabled={isLocked}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-semibold disabled:opacity-50"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">Select Days (Row)</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {days.map(d => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleDayToggle(d)}
                      disabled={isLocked}
                      className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        selectedDays.includes(d) ? 'bg-[#2563EB] text-white shadow-xs' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {d.slice(0, 3)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">Select Periods (Columns)</label>
                <div className="space-y-1">
                  {periods.map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSlotToggle(p.id)}
                      disabled={isLocked}
                      className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        selectedSlots.includes(p.id) ? 'bg-blue-50 border border-blue-300 text-blue-900' : 'bg-slate-50 border border-slate-200 text-slate-700'
                      }`}
                    >
                      <span>Period {p.name}</span>
                      <span className="text-[10px] text-slate-400">{p.time}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={isLocked}
                className="w-full py-3.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-4 h-4" /> Add Subject to Timetable
              </button>
            </form>
          </div>

          {/* CENTER COLUMN — WEEKLY TIMETABLE MATRIX */}
          <div className="lg:col-span-6 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#2563EB]" />
                <h3 className="font-extrabold text-slate-900 text-sm">Weekly Academic Schedule Matrix</h3>
              </div>
              <span className="px-3 py-1 rounded-full bg-blue-50 text-[#2563EB] font-bold text-xs">
                Days (Rows) × Periods (Columns)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-center border-collapse text-xs min-w-[600px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-extrabold text-slate-500 uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-3 text-left w-28">Day \ Period</th>
                    {periods.map(p => (
                      <th key={p.id} className="py-3 px-2">
                        <div>{p.name}</div>
                        <div className="text-[9px] text-slate-400 font-normal">{p.time}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {days.map(d => (
                    <tr key={d} className="hover:bg-slate-50/50">
                      <td className="py-4 px-3 text-left font-extrabold text-slate-900 bg-slate-50/60 border-r border-slate-100">
                        {d}
                      </td>
                      {periods.map(p => {
                        const cellClass = getClassForCell(d, p.id);
                        return (
                          <td key={p.id} className="py-3 px-2 border-r border-slate-100 last:border-r-0">
                            {cellClass ? (
                              <div className="p-2.5 rounded-2xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-bold space-y-0.5 shadow-2xs">
                                <div className="text-blue-700 font-black">{cellClass.subCode}</div>
                                <div className="text-[11px] truncate">{cellClass.subName}</div>
                                <div className="text-[9px] text-slate-500 truncate">{cellClass.facultyName}</div>
                              </div>
                            ) : (
                              <div className="h-16 rounded-xl border border-dashed border-slate-200 flex items-center justify-center text-slate-300">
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

            <div className="grid grid-cols-3 gap-3 pt-2 text-center text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Subjects</span>
                <div className="text-xl font-black text-slate-900">{classes.length}</div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Status</span>
                <div className={`text-sm font-black ${isLocked ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {isLocked ? 'Locked' : 'Draft'}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Free Periods</span>
                <div className="text-xl font-black text-blue-600">{freePeriods}</div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN — SUBJECTS LIST */}
          <div className="lg:col-span-3 space-y-4">
            <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-3">
              <h4 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider">Added Subjects ({classes.length})</h4>
              {classes.length === 0 ? (
                <div className="p-6 text-center text-slate-400 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200 space-y-1">
                  <p className="text-xs font-bold text-slate-600">No classes added yet</p>
                  <p className="text-[11px] text-slate-400">Add your courses using the form on the left.</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {classes.map(c => (
                    <div key={c.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2">
                      <div className="overflow-hidden">
                        <div className="flex items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-black">{c.subCode}</span>
                          <h5 className="font-extrabold text-slate-900 text-xs truncate">{c.subName}</h5>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5 truncate">{c.days.map(d => d.slice(0,3)).join(', ')} • {c.slots.join(', ')}</p>
                      </div>

                      {!isLocked && (
                        <button
                          onClick={() => handleDeleteClass(c.id)}
                          className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

        </div>
      </main>

      <footer className="max-w-7xl w-full mx-auto text-center text-xs text-slate-500 py-6 mt-auto">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>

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
                Your timetable will be permanently saved to Firestore. Changes will require admin approval.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                className="px-5 py-3 rounded-2xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Continue Editing
              </button>
              <button
                type="button"
                onClick={handleFinalizeSubmission}
                className="px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-lg cursor-pointer flex items-center gap-1.5"
              >
                <Lock className="w-4 h-4" />
                <span>Confirm &amp; Lock</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
