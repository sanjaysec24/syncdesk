import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  X
} from 'lucide-react';
import {
  dataResetService,
  ResetCandidate,
  ResetSummaryReport,
  validateResetSafeguards
} from '../../services/dataResetService';
import { resolveUserDisplayName } from '../../utils/userDisplayName';
import { User } from '../../types';

interface DataResetModalProps {
  isOpen: boolean;
  currentUser: User;
  onClose: () => void;
  onCompleted?: () => void;
}

export const DataResetModal: React.FC<DataResetModalProps> = ({
  isOpen,
  currentUser,
  onClose,
  onCompleted
}) => {
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<ResetSummaryReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [selectedUids, setSelectedUids] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'student' | 'faculty'>('all');

  const [dryRunDone, setDryRunDone] = useState(false);
  const [dryRunMessage, setDryRunMessage] = useState<string | null>(null);
  const [confirmPhrase, setConfirmPhrase] = useState('');

  const [executing, setExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    setDryRunDone(false);
    setDryRunMessage(null);
    setExecutionResult(null);

    try {
      const data = await dataResetService.loadResetPreview();
      setReport(data);
      setSelectedUids(new Set(data.candidates.map(c => c.uid)));
    } catch (err: any) {
      setError(err?.message || 'Failed to load reset preview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
      setConfirmPhrase('');
    }
  }, [isOpen]);

  const filteredCandidates = useMemo(() => {
    if (!report) return [];
    return report.candidates.filter(c => {
      if (roleFilter !== 'all' && c.role !== roleFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.uid.toLowerCase().includes(q) ||
        (c.department || '').toLowerCase().includes(q)
      );
    });
  }, [report, search, roleFilter]);

  const toggleSelectCandidate = (uid: string) => {
    const next = new Set(selectedUids);
    if (next.has(uid)) next.delete(uid);
    else next.add(uid);
    setSelectedUids(next);
    setDryRunDone(false);
    setDryRunMessage(null);
  };

  const selectAll = () => {
    if (!report) return;
    setSelectedUids(new Set(filteredCandidates.map(c => c.uid)));
    setDryRunDone(false);
  };

  const deselectAll = () => {
    setSelectedUids(new Set());
    setDryRunDone(false);
  };

  const runDryRunSimulation = () => {
    if (!report) return;
    try {
      const selectedList = report.candidates.filter(c => selectedUids.has(c.uid));
      validateResetSafeguards(selectedList, new Set(report.protectedAdminEmails));

      const studentCount = selectedList.filter(c => c.role === 'student').length;
      const facultyCount = selectedList.filter(c => c.role === 'faculty').length;
      const deskMembershipsCount = selectedList.reduce((acc, c) => acc + (c.deskMembershipCount || 0), 0);
      const groupReferencesCount = selectedList.reduce((acc, c) => acc + (c.groupMembershipCount || 0), 0);

      setDryRunDone(true);
      setDryRunMessage(
        `DRY-RUN VALIDATION PASSED: ${selectedList.length} candidate accounts (${studentCount} Students, ${facultyCount} Faculty) verified. 0 Admin accounts affected. 0 Official Desks deleted. ${deskMembershipsCount} desk memberships and ${groupReferencesCount} group references identified for safe cleanup.`
      );
    } catch (err: any) {
      setDryRunDone(false);
      setError(err?.message || 'Dry-run validation failed.');
    }
  };

  const handleExecuteReset = async () => {
    if (confirmPhrase.trim() !== 'CONFIRM RESET' || !dryRunDone || executing) return;
    setExecuting(true);
    setExecutionResult(null);

    try {
      const actorName = resolveUserDisplayName(currentUser, 'Super Administrator');
      const result = await dataResetService.executeFirestoreDataReset(
        Array.from(selectedUids),
        { uid: currentUser.id, name: actorName }
      );

      setExecutionResult({
        success: true,
        message: `Successfully cleaned up ${result.deletedProfiles} user profiles and timetables, removed ${result.cleanedDeskMemberships} desk memberships, and updated ${result.updatedGroups} shared groups.`
      });

      if (onCompleted) onCompleted();
      // Reload preview
      await loadData();
    } catch (err: any) {
      setExecutionResult({
        success: false,
        message: err?.message || 'Failed to execute reset.'
      });
    } finally {
      setExecuting(false);
    }
  };

  const handleCopyEmails = () => {
    if (!report) return;
    const emails = report.candidates
      .filter(c => selectedUids.has(c.uid))
      .map(c => c.email)
      .filter(Boolean)
      .join('\n');

    navigator.clipboard.writeText(emails);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-4xl my-auto overflow-hidden flex flex-col max-h-[90vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4 bg-gradient-to-r from-rose-50/70 to-amber-50/70">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
              <ShieldCheck className="w-3 h-3" />
              <span>Super Admin Safe Reset Utility</span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-[#101B43] tracking-tight">
              Student & Faculty Test Data Reset Preview
            </h2>
            <p className="text-xs text-slate-600 font-medium">
              Inspect test accounts, verify strict Admin & Desk protections, and perform dry-run validation before cleanup.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-slate-200/80 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Protection Banner */}
        <div className="bg-amber-50/90 border-b border-amber-200/80 px-6 py-3 flex items-center justify-between text-xs font-bold text-amber-900">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Guaranteed Protection: {report?.adminAccountsProtected || 0} Admin Accounts and {report?.officialDesksProtected || 0} Official Desks are locked and strictly preserved.
            </span>
          </div>
          <span className="text-[11px] font-black uppercase text-amber-800">Spark Plan Safe</span>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {loading ? (
            <div className="py-16 text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
              <p className="text-sm font-bold text-slate-700">Loading Firestore test candidate inventory...</p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between">
              <span>{error}</span>
              <button
                type="button"
                onClick={loadData}
                className="px-3 py-1.5 rounded-lg bg-white border text-xs font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : report && (
            <>
              {/* Summary Stats Table */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-100">
                  <div className="text-[10px] font-extrabold text-blue-700 uppercase">Students Found</div>
                  <div className="text-2xl font-black text-[#101B43] mt-0.5 tabular-nums">
                    {report.studentCount}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100">
                  <div className="text-[10px] font-extrabold text-indigo-700 uppercase">Faculty Found</div>
                  <div className="text-2xl font-black text-[#101B43] mt-0.5 tabular-nums">
                    {report.facultyCount}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-100">
                  <div className="text-[10px] font-extrabold text-emerald-700 uppercase">Admins (Protected)</div>
                  <div className="text-2xl font-black text-[#16803D] mt-0.5 tabular-nums flex items-center gap-1.5">
                    <span>{report.adminAccountsProtected}</span>
                    <Lock className="w-4 h-4 text-emerald-600" />
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-100">
                  <div className="text-[10px] font-extrabold text-emerald-700 uppercase">Desks (Protected)</div>
                  <div className="text-2xl font-black text-[#16803D] mt-0.5 tabular-nums flex items-center gap-1.5">
                    <span>{report.officialDesksProtected}</span>
                    <Lock className="w-4 h-4 text-emerald-600" />
                  </div>
                </div>
              </div>

              {/* Execution banner */}
              {executionResult && (
                <div
                  className={`p-4 rounded-2xl border text-xs sm:text-sm font-bold flex items-center gap-2 ${
                    executionResult.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {executionResult.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{executionResult.message}</span>
                </div>
              )}

              {/* Dry Run Banner */}
              {dryRunMessage && (
                <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-bold flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-extrabold text-blue-800">Dry-Run Simulation Complete (0 Deletions Performed)</div>
                    <p className="mt-0.5">{dryRunMessage}</p>
                  </div>
                </div>
              )}

              {/* Filter and Selection Header */}
              <div className="space-y-3 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-800">
                      Candidate Accounts ({selectedUids.size} of {report.candidates.length} selected)
                    </span>
                    <button
                      type="button"
                      onClick={selectAll}
                      className="text-[11px] font-extrabold text-blue-600 hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-300">•</span>
                    <button
                      type="button"
                      onClick={deselectAll}
                      className="text-[11px] font-extrabold text-slate-600 hover:underline cursor-pointer"
                    >
                      Deselect All
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={roleFilter}
                      onChange={e => setRoleFilter(e.target.value as any)}
                      className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700"
                    >
                      <option value="all">All Roles</option>
                      <option value="student">Students Only</option>
                      <option value="faculty">Faculty Only</option>
                    </select>

                    <input
                      type="text"
                      placeholder="Search email, name or UID..."
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 w-48 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                {/* Candidate List Table */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-60 overflow-y-auto">
                  {filteredCandidates.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500 font-semibold">
                      No candidate accounts found matching criteria.
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold text-slate-600 uppercase">
                        <tr>
                          <th className="py-2.5 px-3 w-8">#</th>
                          <th className="py-2.5 px-3">Name / Role</th>
                          <th className="py-2.5 px-3">Email</th>
                          <th className="py-2.5 px-3">UID</th>
                          <th className="py-2.5 px-3 text-center">Desk Memb.</th>
                          <th className="py-2.5 px-3 text-center">Group Memb.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredCandidates.map(c => {
                          const isChecked = selectedUids.has(c.uid);
                          return (
                            <tr
                              key={c.uid}
                              onClick={() => toggleSelectCandidate(c.uid)}
                              className={`cursor-pointer transition-colors ${
                                isChecked ? 'bg-blue-50/40 hover:bg-blue-50/70' : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className="py-2.5 px-3" onClick={e => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleSelectCandidate(c.uid)}
                                  className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                                />
                              </td>
                              <td className="py-2.5 px-3 font-bold text-slate-900">
                                <div>{c.name}</div>
                                <span
                                  className={`inline-block px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase ${
                                    c.role === 'faculty'
                                      ? 'bg-purple-100 text-purple-700'
                                      : 'bg-blue-100 text-blue-700'
                                  }`}
                                >
                                  {c.role}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 font-medium font-mono text-[11px]">
                                {c.email || '—'}
                              </td>
                              <td className="py-2.5 px-3 text-slate-400 font-mono text-[10px]">
                                {c.uid}
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold text-slate-700 tabular-nums">
                                {c.deskMembershipCount || 0}
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold text-slate-700 tabular-nums">
                                {c.groupMembershipCount || 0}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Step 1: Run Dry-Run Simulation */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                      Step 1 — Validate Dependencies (Dry-Run Simulation)
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Simulate deletion against security rules and ensure zero admins or desks are affected.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={runDryRunSimulation}
                    disabled={selectedUids.size === 0}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Run Dry-Run Check</span>
                  </button>
                </div>
              </div>

              {/* Step 2: Firestore Cleanup Execution */}
              <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200/80 space-y-3">
                <h3 className="text-xs font-black text-rose-900 uppercase tracking-wide">
                  Step 2 — Execute Firestore Data Cleanup
                </h3>
                <p className="text-[11px] text-rose-800 font-medium leading-relaxed">
                  To execute the deletion of the {selectedUids.size} selected user profiles, timetables, presence, and desk memberships from Firestore, type <span className="font-mono font-black">CONFIRM RESET</span> below.
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <input
                    type="text"
                    placeholder="Type CONFIRM RESET..."
                    value={confirmPhrase}
                    onChange={e => setConfirmPhrase(e.target.value)}
                    disabled={!dryRunDone || executing}
                    className="bg-white border border-rose-300 rounded-xl px-3 py-2 text-xs font-bold text-rose-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20 disabled:bg-slate-100 disabled:opacity-60 flex-1"
                  />
                  <button
                    type="button"
                    onClick={handleExecuteReset}
                    disabled={!dryRunDone || confirmPhrase.trim() !== 'CONFIRM RESET' || executing}
                    className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 shadow-sm"
                  >
                    {executing ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Deleting Records...</span>
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Execute Firestore Data Reset</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Step 3: Firebase Auth Cleanup Guidance */}
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-2.5 text-xs text-amber-900">
                <div className="flex items-center justify-between">
                  <div className="font-black text-amber-800 uppercase tracking-wide flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Step 3 — Firebase Authentication Account Cleanup</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyEmails}
                    className="px-3 py-1 rounded-lg bg-white border border-amber-300 text-amber-800 font-bold hover:bg-amber-100 text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copied ? 'Copied Emails!' : 'Copy Selected Emails'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed font-medium">
                  The client-side browser Web SDK cannot delete authentication accounts of other users. To allow these email addresses to be freshly re-registered:
                </p>
                <ol className="list-decimal pl-4 space-y-1 text-[11px] font-semibold text-amber-900">
                  <li>Copy the selected test email addresses using the button above.</li>
                  <li>
                    Open the{' '}
                    <a
                      href="https://console.firebase.google.com/project/sec-idealab/authentication/users"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold underline text-blue-700 hover:text-blue-900 inline-flex items-center gap-0.5"
                    >
                      <span>Firebase Console Users tab for sec-idealab</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>.
                  </li>
                  <li>Select the test student/faculty accounts and click <strong>Delete user</strong>.</li>
                </ol>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
