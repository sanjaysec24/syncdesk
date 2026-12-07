import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { timetableService, facultyTimetableService } from '../services';
import { DayTimetable, DayOfWeek } from '../types';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { BackButton } from '../components/common/BackButton';
import { TimetableGrid } from '../components/common/TimetableGrid';
import { Calendar, AlertCircle, Plus } from 'lucide-react';

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const TimetableManagementPage: React.FC = () => {
  const { currentUser } = useApp();
  const navigate = useNavigate();
  const [userTimetable, setUserTimetable] = useState<DayTimetable | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentUser.id) return;
    setLoading(true);
    timetableService.getTimetable(currentUser.id).then(t => {
      setUserTimetable(t);
    }).catch(err => {
      console.warn('Error fetching timetable in TimetableManagementPage:', err);
    }).finally(() => {
      setLoading(false);
    });
  }, [currentUser.id]);

  const hasScheduledSlots = Boolean(
    userTimetable && DAYS.some(d => (userTimetable[d] || []).some(s => s.type !== 'free'))
  );

  return (
    <div className="min-h-screen bg-[#f8f7fc] pb-20 md:pb-12 font-['Plus_Jakarta_Sans',sans-serif]">
      <Header />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <BackButton fallbackPath={currentUser.role === 'faculty' ? '/faculty' : '/student/dashboard'} />

        {/* Header */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#2563EB] font-bold uppercase tracking-wider text-[10px]">
                Timetable Schedule
              </span>
              <span className="text-xs text-slate-400">Saveetha Engineering College</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900">Timetable Management</h2>
            <p className="text-xs sm:text-sm text-slate-500">
              View and manage your weekly academic schedule and presence status across desks.
            </p>
          </div>

          <button
            onClick={() => navigate(currentUser.role === 'faculty' ? '/faculty/timetable' : '/student/timetable')}
            className="px-5 py-3 rounded-2xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-lg shadow-blue-500/25 transition-all flex items-center gap-2 cursor-pointer"
          >
            <Calendar className="w-4 h-4" /> Edit &amp; Submit Schedule
          </button>
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200">
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-500 mt-3 font-bold">Loading your timetable from Firestore...</p>
          </div>
        ) : !hasScheduledSlots ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#2563EB] flex items-center justify-center mx-auto">
              <Calendar className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="text-base font-black text-slate-900">No Timetable Submitted Yet</h3>
              <p className="text-xs text-slate-500">
                You haven&apos;t submitted your weekly timetable. Submit your class schedule so peers and faculty can see your live availability.
              </p>
            </div>
            <button
              onClick={() => navigate(currentUser.role === 'faculty' ? '/faculty/timetable' : '/student/timetable')}
              className="px-6 py-3 rounded-2xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs shadow-md inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Submit Weekly Schedule
            </button>
          </div>
        ) : (
          <TimetableGrid timetable={userTimetable!} />
        )}
      </main>

      <BottomNav />
    </div>
  );
};
