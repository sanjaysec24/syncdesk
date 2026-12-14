import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { adminAccountService, AdminAccountRecord } from '../services/adminAccountService';
import { AdminLayout } from '../components/admin/AdminLayout';
import { DataResetModal } from '../components/admin/DataResetModal';
import { AdminTier } from '../types';
import {
  isValidSnapshotDisplayName,
  resolveUserDisplayName,
  sanitizeFullNameInput
} from '../utils/userDisplayName';

export const AdminAccountsPage: React.FC = () => {
  const { currentUser } = useApp();
  const [admins, setAdmins] = useState<AdminAccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [uidInput, setUidInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [deptInput, setDeptInput] = useState('Administration');
  const [tierInput, setTierInput] = useState<AdminTier>('admin');

  const [processing, setProcessing] = useState(false);
  const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    admin: AdminAccountRecord | null;
    actionType: 'deactivate' | 'activate' | 'tier_change';
    newTier?: AdminTier;
  }>({ open: false, admin: null, actionType: 'deactivate' });

  useEffect(() => {
    setLoading(true);
    setLoadError(null);

    const unsub = adminAccountService.subscribeToAdmins(
      list => {
        setAdmins(list);
        setLoading(false);
        setLoadError(null);
      },
      err => {
        setLoadError(err.message || 'Unable to load admin registry.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [nonce]);

  const activeSuperAdminsCount = useMemo(() => {
    return admins.filter(a => a.active !== false && a.tier === 'super_admin').length;
  }, [admins]);

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim() || !uidInput.trim() || !nameInput.trim() || processing) return;

    setProcessing(true);
    setActionBanner(null);

    try {
      const actorName = resolveUserDisplayName(currentUser, 'Administrator');
      await adminAccountService.provisionAdminAccount(
        {
          uid: uidInput.trim(),
          email: emailInput.trim(),
          name: nameInput.trim(),
          department: deptInput.trim(),
          tier: tierInput,
          active: true
        },
        actorName
      );

      setActionBanner({ type: 'success', text: `Successfully provisioned admin account for "${emailInput}".` });
      setModalOpen(false);
      setEmailInput('');
      setUidInput('');
      setNameInput('');
    } catch (err: any) {
      setActionBanner({ type: 'error', text: err?.message || 'Failed to provision admin account.' });
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmState.admin || processing) return;
    const target = confirmState.admin;
    setProcessing(true);
    setActionBanner(null);

    try {
      const actorName = resolveUserDisplayName(currentUser, 'Administrator');

      if (confirmState.actionType === 'deactivate') {
        if (target.uid === currentUser.id) {
          throw new Error('Safety protection: You cannot deactivate your own Super Admin access.');
        }
        if (target.tier === 'super_admin' && activeSuperAdminsCount <= 1) {
          throw new Error('Safety protection: Cannot disable the last remaining active Super Admin.');
        }

        await adminAccountService.updateAdminStatus(target.uid, false, target.email, actorName);
        setActionBanner({ type: 'success', text: `Deactivated admin account ${target.email}.` });
      } else if (confirmState.actionType === 'activate') {
        await adminAccountService.updateAdminStatus(target.uid, true, target.email, actorName);
        setActionBanner({ type: 'success', text: `Activated admin account ${target.email}.` });
      } else if (confirmState.actionType === 'tier_change' && confirmState.newTier) {
        if (target.uid === currentUser.id && confirmState.newTier !== 'super_admin') {
          throw new Error('Safety protection: You cannot demote your own Super Admin access.');
        }
        if (target.tier === 'super_admin' && confirmState.newTier !== 'super_admin' && activeSuperAdminsCount <= 1) {
          throw new Error('Safety protection: Cannot demote the last remaining active Super Admin.');
        }

        await adminAccountService.updateAdminTier(target.uid, confirmState.newTier, target.email, actorName);
        setActionBanner({ type: 'success', text: `Changed tier for ${target.email} to ${confirmState.newTier}.` });
      }

      setConfirmState({ open: false, admin: null, actionType: 'deactivate' });
    } catch (err: any) {
      setActionBanner({ type: 'error', text: err?.message || 'Operation failed.' });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <AdminLayout
      title="Admin Account Management"
      subtitle="Saveetha Engineering College • Super Admin Governance & Registry"
    >
      <div className="space-y-6">
        {/* Header */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600">
              <ShieldCheck className="w-4 h-4" />
              <span>Super Admin Exclusive Module</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#14264B] tracking-tight">
              Administrator Registry & Tier Governance
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Provision Regular Admin and Super Admin accounts, manage activation statuses, and audit security credentials.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setResetModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer shadow-2xs"
              title="Inspect test Student and Faculty accounts and dependencies before production reset"
            >
              <Trash2 className="w-4 h-4 text-rose-600" />
              <span>Student & Faculty Reset Preview</span>
            </button>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Provision New Admin</span>
            </button>
          </div>
        </section>

        {actionBanner && (
          <div
            className={`p-4 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-3 ${
              actionBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {actionBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{actionBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionBanner(null)}
              className="text-xs font-bold underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {loadError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-3">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => setNonce(n => n + 1)}
              className="px-3 py-1.5 rounded-lg bg-white border text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

        {/* Admins Table */}
        {loading ? (
          <div className="space-y-3">
            {[0, 1].map(i => (
              <div key={i} className="h-20 rounded-2xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : admins.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-10 text-center space-y-3">
            <ShieldCheck className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-extrabold text-[#14264B]">No admins registered</h3>
            <p className="text-xs text-slate-500">Provision the first administrator account.</p>
          </div>
        ) : (
          <>
            <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 px-5">Administrator</th>
                    <th className="py-3.5 px-4">Tier & Role</th>
                    <th className="py-3.5 px-4">Department</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {admins.map(admin => {
                    const isActive = admin.active !== false;
                    const isSuper = admin.tier === 'super_admin';
                    const isSelf = admin.uid === currentUser.id;

                    return (
                      <tr key={admin.uid} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-[#14264B]">
                              {isValidSnapshotDisplayName(admin.name)
                                ? sanitizeFullNameInput(admin.name)
                                : 'Administrator'}
                            </span>
                            {isSelf && (
                              <span className="px-2 py-0.5 rounded bg-blue-50 text-[#2563EB] text-[10px] font-bold uppercase">
                                You
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">{admin.email}</div>
                          <div className="font-mono text-[10px] text-slate-400 mt-0.5">UID: {admin.uid}</div>
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider ${
                              isSuper
                                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                : 'bg-blue-50 text-[#2563EB] border border-blue-200'
                            }`}
                          >
                            {isSuper ? 'Super Admin' : 'Regular Admin'}
                          </span>
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap text-xs font-semibold text-slate-700">
                          {admin.department || 'Administration'}
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold ${
                              isActive
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {isActive ? 'Active' : 'Deactivated'}
                          </span>
                        </td>

                        <td className="py-4 px-5 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            disabled={isSelf}
                            title={isSelf ? 'You cannot demote your own Super Admin session' : undefined}
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                admin,
                                actionType: 'tier_change',
                                newTier: isSuper ? 'admin' : 'super_admin'
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#14264B] text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            Make {isSuper ? 'Regular' : 'Super'}
                          </button>

                          <button
                            type="button"
                            disabled={isSelf && isActive}
                            title={isSelf && isActive ? 'You cannot deactivate your own Super Admin account' : undefined}
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                admin,
                                actionType: isActive ? 'deactivate' : 'activate'
                              })
                            }
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              isActive
                                ? 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="md:hidden space-y-3">
              {admins.map(admin => {
                const isActive = admin.active !== false;
                const isSuper = admin.tier === 'super_admin';
                const isSelf = admin.uid === currentUser.id;

                return (
                  <article key={admin.uid} className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-extrabold text-[#14264B] truncate">
                            {isValidSnapshotDisplayName(admin.name)
                              ? sanitizeFullNameInput(admin.name)
                              : 'Administrator'}
                          </h4>
                          {isSelf && (
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-[#2563EB] text-[10px] font-bold uppercase">
                              You
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 truncate">{admin.email}</p>
                        <p className="font-mono text-[10px] text-slate-400 truncate mt-0.5">UID: {admin.uid}</p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${
                          isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isActive ? 'Active' : 'Deactivated'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs py-2 border-y border-slate-100">
                      <span className="font-bold text-indigo-700">
                        {isSuper ? 'Super Admin' : 'Regular Admin'}
                      </span>
                      <span className="text-slate-600">{admin.department || 'Administration'}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            admin,
                            actionType: 'tier_change',
                            newTier: isSuper ? 'admin' : 'super_admin'
                          })
                        }
                        className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#14264B] text-xs font-bold cursor-pointer disabled:opacity-40"
                      >
                        Make {isSuper ? 'Regular' : 'Super'}
                      </button>
                      <button
                        type="button"
                        disabled={isSelf && isActive}
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            admin,
                            actionType: isActive ? 'deactivate' : 'activate'
                          })
                        }
                        className={`flex-1 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-40 ${
                          isActive
                            ? 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Provision Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setModalOpen(false)} />
          <div className="relative bg-white rounded-3xl shadow-xl border border-slate-100 max-w-lg w-full p-6 sm:p-7 space-y-5 z-10">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-[#14264B]">Provision New Administrator</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleProvision} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-700">Firebase Auth User UID</label>
                <input
                  type="text"
                  required
                  value={uidInput}
                  onChange={e => setUidInput(e.target.value)}
                  placeholder="e.g. j3K9xL2vP8mQ7..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono font-medium focus:outline-none focus:border-[#2563EB]"
                />
                <p className="text-[10px] text-slate-400">User must already be registered in Firebase Auth.</p>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700">Email Address</label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={e => setEmailInput(e.target.value)}
                  placeholder="admin@saveetha.ac.in"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-medium focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700">Administrator Name</label>
                <input
                  type="text"
                  required
                  value={nameInput}
                  onChange={e => setNameInput(e.target.value)}
                  placeholder="Dr. R. Kumar"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-medium focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Department</label>
                  <input
                    type="text"
                    required
                    value={deptInput}
                    onChange={e => setDeptInput(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-medium focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Admin Tier</label>
                  <select
                    value={tierInput}
                    onChange={e => setTierInput(e.target.value as AdminTier)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-semibold focus:outline-none cursor-pointer"
                  >
                    <option value="admin">Regular Admin</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processing}
                  className="px-5 py-2.5 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {processing ? 'Provisioning...' : 'Provision Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmState.open && confirmState.admin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setConfirmState({ open: false, admin: null, actionType: 'deactivate' })} />
          <div className="relative bg-white rounded-3xl shadow-xl border border-slate-100 max-w-md w-full p-6 text-center space-y-4 z-10">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-black text-[#14264B]">Confirm Admin Modification</h3>
            <p className="text-xs text-slate-600">
              Are you sure you want to {confirmState.actionType} <span className="font-bold text-[#14264B]">{confirmState.admin.email}</span>?
              {confirmState.actionType === 'tier_change' ? ` New Tier: ${confirmState.newTier}` : ''}
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmState({ open: false, admin: null, actionType: 'deactivate' })}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={handleConfirmAction}
                className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {processing ? 'Processing...' : 'Confirm Action'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Student & Faculty Safe Reset Modal */}
      <DataResetModal
        isOpen={resetModalOpen}
        currentUser={currentUser}
        onClose={() => setResetModalOpen(false)}
      />
    </AdminLayout>
  );
};
