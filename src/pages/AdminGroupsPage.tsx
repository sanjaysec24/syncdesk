import React, { useEffect, useState } from 'react';
import { AdminLayout } from '../components/admin/AdminLayout';
import { useApp } from '../context/AppContext';
import { groupService, deskService } from '../services';
import { GroupTeam } from '../types';
import { Users, CheckCircle2, XCircle, Clock, MapPin, Building2, X, Check } from 'lucide-react';

export const AdminGroupsPage: React.FC = () => {
  const { currentUser, users } = useApp();
  const [groups, setGroups] = useState<GroupTeam[]>([]);
  const [desks, setDesks] = useState<GroupTeam[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'pending' | 'approved' | 'rejected'>('pending');

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const allGroups = await groupService.getAllGroups();
      const allDesks = await new Promise<GroupTeam[]>(resolve => {
        const unsub = deskService.subscribeToOfficialDesks(
          data => {
            resolve(data);
            unsub();
          },
          () => resolve([])
        );
      });
      setGroups(allGroups);
      setDesks(allDesks);
    } catch (err) {
      console.error('Error loading admin groups data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleApprove = async (groupId: string) => {
    try {
      await groupService.approveGroup(groupId, currentUser.id);
      await loadData();
    } catch (err) {
      console.error('Error approving group:', err);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroupId || !rejectionReason.trim()) return;
    try {
      await groupService.rejectGroup(selectedGroupId, rejectionReason.trim(), currentUser.id);
      setRejectModalOpen(false);
      setSelectedGroupId(null);
      setRejectionReason('');
      await loadData();
    } catch (err) {
      console.error('Error rejecting group:', err);
    }
  };

  const pendingGroups = groups.filter(g => g.groupStatus === 'pending' || (g.status as string) === 'pending');
  const approvedGroups = groups.filter(g => g.groupStatus === 'approved' || (!g.groupStatus && (g.status as string) !== 'pending' && g.status !== 'archived'));
  const rejectedGroups = groups.filter(g => g.groupStatus === 'rejected');

  const currentList = activeTab === 'pending' ? pendingGroups : activeTab === 'approved' ? approvedGroups : rejectedGroups;

  return (
    <AdminLayout
      title="Groups & Teams Review Queue"
      subtitle="Review and approve student and faculty team creation requests for official desks."
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3 bg-white p-2 rounded-2xl border border-slate-200 shadow-2xs max-w-xl">
          <button
            onClick={() => setActiveTab('pending')}
            className={`flex-1 py-3 px-4 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'pending' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Pending Requests ({pendingGroups.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('approved')}
            className={`flex-1 py-3 px-4 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'approved' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Approved Groups ({approvedGroups.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('rejected')}
            className={`flex-1 py-3 px-4 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'rejected' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <XCircle className="w-4 h-4" />
            <span>Rejected ({rejectedGroups.length})</span>
          </button>
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200">
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-500 mt-3 font-bold">Loading groups queue...</p>
          </div>
        ) : currentList.length === 0 ? (
          <div className="bg-white rounded-[28px] p-12 text-center border border-slate-200 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black text-slate-900">No {activeTab} groups found</h3>
            <p className="text-xs text-slate-500">There are currently no groups in this review queue.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {currentList.map(group => {
              const creator = users.find(u => u.id === group.createdBy || u.id === group.leaderId) || users[0];
              const parentDesk = desks.find(d => d.id === group.deskId) || desks[0];

              return (
                <div key={group.id} className="bg-white rounded-[24px] p-6 sm:p-8 shadow-sm border border-slate-200/80 space-y-6 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-4">
                        <img src={group.avatar} alt={group.name} className="w-16 h-16 rounded-2xl object-cover border-2 border-white shadow-md" />
                        <div>
                          <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 font-extrabold text-[10px] uppercase border border-blue-100">
                            {group.category}
                          </span>
                          <h3 className="text-lg font-black text-slate-900 mt-1">{group.name}</h3>
                        </div>
                      </div>

                      <span className={`px-3 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                        group.groupStatus === 'approved' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                        group.groupStatus === 'rejected' ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                        'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {group.groupStatus || 'pending'}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{group.description}</p>

                    {group.purpose && (
                      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                        <span className="text-[10px] font-bold text-slate-400 uppercase">Purpose & Objective</span>
                        <p className="text-xs font-semibold text-slate-800">{group.purpose}</p>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
                        <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span className="truncate">{parentDesk?.name || 'IDEA Lab Desk'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
                        <MapPin className="w-4 h-4 text-purple-600 shrink-0" />
                        <span className="truncate">{group.room}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                      <img src={creator.avatar} alt={creator.name} className="w-9 h-9 rounded-xl object-cover" />
                      <div>
                        <div className="text-[10px] font-bold text-slate-400 uppercase">Proposed Leader / Creator</div>
                        <div className="text-xs font-extrabold text-slate-900">{creator.name} ({creator.role})</div>
                      </div>
                    </div>

                    {group.rejectionReason && (
                      <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-100 text-xs text-rose-900 space-y-1">
                        <span className="font-bold">Rejection Reason:</span>
                        <p>{group.rejectionReason}</p>
                      </div>
                    )}
                  </div>

                  {activeTab === 'pending' && (
                    <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                      <button
                        onClick={() => {
                          setSelectedGroupId(group.id);
                          setRejectModalOpen(true);
                        }}
                        className="px-5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                        <span>Reject</span>
                      </button>
                      <button
                        onClick={() => handleApprove(group.id)}
                        className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-lg shadow-emerald-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>Approve Group</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {rejectModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-[28px] shadow-2xl border border-slate-100 max-w-md w-full p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <h3 className="text-lg font-black text-slate-900">Reject Group Request</h3>
                <button
                  onClick={() => setRejectModalOpen(false)}
                  className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleRejectSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">Reason for Rejection</label>
                  <textarea
                    rows={3}
                    value={rejectionReason}
                    onChange={e => setRejectionReason(e.target.value)}
                    placeholder="Provide clear feedback or reasons for rejecting this group..."
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setRejectModalOpen(false)}
                    className="px-5 py-3 rounded-2xl bg-slate-100 text-slate-700 font-extrabold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-lg shadow-rose-500/25 cursor-pointer"
                  >
                    Confirm Rejection
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
};
