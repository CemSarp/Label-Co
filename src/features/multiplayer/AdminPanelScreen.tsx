import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Download,
  LogOut,
  Pause,
  Play,
  Trash2,
  UserX,
} from 'lucide-react';
import {
  ROLE_META,
  ROLES,
  evaluateTeamPerformance,
  type RoleId,
  type SessionDocument,
} from '../../engine';
import { firebaseClient } from '../../session/firebaseClient';
import type { StoredAdminSession } from '../../session/SessionPort';
import { formatPct, formatTL } from '../../components/ui/BrandMark';
import { ModalDialog } from '../../components/ui/ModalDialog';

function sanitizeCsvCell(value: unknown): string {
  const text = String(value ?? '');
  const guarded = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${guarded.replace(/"/g, '""')}"`;
}

interface AdminPanelScreenProps {
  classCode: string;
  adminSession: StoredAdminSession | null;
  onSessionInvalid: () => void;
  onSignOut: () => void;
  onBack: () => void;
}

export function AdminPanelScreen({
  classCode,
  adminSession,
  onSessionInvalid,
  onSignOut,
  onBack,
}: AdminPanelScreenProps) {
  const [authStatus, setAuthStatus] = useState<'verifying' | 'ready' | 'error'>('verifying');
  const [authError, setAuthError] = useState('');
  const [teams, setTeams] = useState<SessionDocument[]>([]);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [sortBy, setSortBy] = useState<'netWorth' | 'score' | 'service' | 'turn'>('score');
  const [inspectedRoom, setInspectedRoom] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<null | 'start' | 'cleanup'>(null);

  useEffect(() => {
    if (!adminSession?.token) {
      onSessionInvalid();
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await firebaseClient.verifyAdminSession(adminSession.token);
        if (cancelled) return;
        if (!res.ok) {
          onSessionInvalid();
          return;
        }
        if (!res.firebaseCustomToken) {
          setAuthError('Server Service Account credentials are missing; live telemetry cannot connect.');
          setAuthStatus('error');
          return;
        }
        const ok = await firebaseClient.signInAsAdmin(res.firebaseCustomToken);
        if (cancelled) return;
        if (!ok) {
          setAuthError('Firebase Instructor Authentication failed. Sign out and verify PIN again.');
          setAuthStatus('error');
          return;
        }
        setAuthStatus('ready');
      } catch (err) {
        if (!cancelled) {
          setAuthError((err as Error).message || 'Unable to verify admin session.');
          setAuthStatus('error');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [adminSession, onSessionInvalid]);

  // Pure Firestore onSnapshot push (zero redundant 6s polling!)
  useEffect(() => {
    if (authStatus !== 'ready' || !classCode) return;
    const unsub = firebaseClient.subscribeClass(
      classCode,
      (list) => setTeams(list),
      (err) => setNotice(err.message || 'Live class telemetry interrupted.')
    );
    return () => unsub();
  }, [authStatus, classCode]);

  const enriched = useMemo(() => {
    return teams
      .map((t) => ({
        session: t,
        evalData: evaluateTeamPerformance(t.gameState),
      }))
      .sort((a, b) => {
        if (sortBy === 'netWorth') return b.session.gameState.financials.netWorth - a.session.gameState.financials.netWorth;
        if (sortBy === 'service') return b.evalData.serviceLevel - a.evalData.serviceLevel;
        if (sortBy === 'turn') return b.session.currentTurn - a.session.currentTurn;
        return b.evalData.compositeScore - a.evalData.compositeScore;
      });
  }, [teams, sortBy]);

  const isAnyPaused = teams.some((t) => t.status === 'paused');
  const hasWaiting = teams.some((t) => t.status === 'waiting_for_instructor');
  const inspected = enriched.find((e) => e.session.roomCode === inspectedRoom) ?? null;

  const runAdmin = async (payload: Record<string, unknown>, successMsg: string) => {
    if (!adminSession?.token) return;
    setBusy(true);
    setNotice('');
    try {
      await firebaseClient.callAdminClassApi(adminSession.token, payload);
      setNotice(successMsg);
    } catch (err) {
      setNotice((err as Error).message || 'Admin action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Rank',
      'Team',
      'RoomCode',
      'Status',
      'Round',
      'NetWorth_TL',
      'CompositeScore',
      'Grade',
      'ServiceLevel_%',
      'ForecastAccuracy_%',
      'BullwhipRatio',
    ];
    const rows = enriched.map((row, idx) => [
      idx + 1,
      row.session.teamName || row.session.roomCode,
      row.session.roomCode,
      row.session.status,
      row.session.currentTurn,
      Math.round(row.session.gameState.financials.netWorth),
      row.evalData.compositeScore,
      row.evalData.grade.letter,
      (row.evalData.serviceLevel * 100).toFixed(1),
      (row.evalData.avgForecastAccuracy * 100).toFixed(1),
      row.evalData.bullwhipRatio ?? '',
    ]);
    const csv = [header, ...rows].map((r) => r.map(sanitizeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `label-co-${classCode}-grades.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (authStatus === 'verifying') {
    return (
      <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
        <div className="surface-card rounded-2xl p-8 text-center">
          <p className="font-display text-base font-medium">Verifying instructor session...</p>
        </div>
      </div>
    );
  }

  if (authStatus === 'error') {
    return (
      <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
        <div className="surface-card rounded-2xl p-8 max-w-md w-full space-y-4 text-center">
          <h1 className="font-display text-xl font-medium text-[#C23B32]">Instructor telemetry unavailable</h1>
          <p className="text-sm text-[#57524A]">{authError}</p>
          <button type="button" onClick={onSignOut} className="px-4 py-2 rounded-lg bg-[#1C1B18] text-white text-xs font-medium">
            Return to lobby
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen board-grid-bg py-6 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto space-y-5 animate-enter">
        <header className="surface-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-lg bg-[#EBE5D9] text-[#1C1B18] hover:bg-[#E0D8C8]"
              aria-label="Back to lobby"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-xl font-medium text-[#1C1B18]">
                  Instructor Command Console
                </h1>
                <span className="stamp-badge text-xs px-2.5 py-0.5 rounded bg-[#1C1B18] text-[#FDFBF7]">
                  Class {classCode}
                </span>
              </div>
              <p className="text-xs text-[#7A746A]">
                {teams.length} active teams · Live push telemetry · Deadlock rescue enabled
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasWaiting && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmAction('start')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E7E4E] text-white text-xs font-medium hover:bg-[#17643D]"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Start seated teams</span>
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAdmin(
                  { action: 'setClassPaused', classCode, paused: !isAnyPaused },
                  isAnyPaused ? 'Class resumed.' : 'Class paused safely (student drafts preserved).'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FDF3E3] border border-[#B4690E]/30 text-[#B4690E] text-xs font-medium"
            >
              {isAnyPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{isAnyPaused ? 'Resume class' : 'Pause class'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EBE5D9] text-[#1C1B18] text-xs font-medium hover:bg-[#E0D8C8]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmAction('cleanup')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FCEAE8] text-[#C23B32] text-xs font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clean old DB</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#1C1B18]/15 text-xs text-[#57524A]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </header>

        {notice && (
          <div className="px-4 py-3 rounded-xl bg-[#FDFBF7] border border-[#1C1B18]/15 text-xs text-[#1C1B18]">
            {notice}
          </div>
        )}

        {/* Responsive Leaderboard Table */}
        <section className="surface-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#1C1B18]/10 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-medium">Live Classroom Leaderboard</h2>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[#7A746A]">Sort:</span>
              {(
                [
                  ['score', 'Composite'],
                  ['netWorth', 'Net worth'],
                  ['service', 'Service'],
                  ['turn', 'Round'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSortBy(k)}
                  className={`px-2.5 py-1 rounded-md ${
                    sortBy === k ? 'bg-[#1C1B18] text-white' : 'bg-[#EBE5D9] text-[#57524A]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="responsive-table-wrap" tabIndex={0} role="region" aria-label="Classroom leaderboard">
            <table className="text-left text-xs">
              <thead className="bg-[#F4F1EA] text-[#57524A] border-b border-[#1C1B18]/10">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">#</th>
                  <th scope="col" className="px-4 py-3 font-medium">Team</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                  <th scope="col" className="px-4 py-3 font-medium">Round</th>
                  <th scope="col" className="px-4 py-3 font-medium">Locks</th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">Net worth</th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">Fill rate</th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">Score</th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C1B18]/8">
                {enriched.map(({ session, evalData }, idx) => {
                  const locked = ROLES.filter((r) => session.submissions?.[r]).length;
                  const seated = ROLES.filter((r) => Boolean(session.players?.[r])).length;
                  return (
                    <tr key={session.roomCode} className="hover:bg-[#F4F1EA]/50">
                      <td className="px-4 py-3 font-mono text-[#7A746A]">{idx + 1}</td>
                      <th scope="row" className="px-4 py-3 font-medium text-[#1C1B18]">
                        {session.teamName || session.roomCode}{' '}
                        <span className="font-mono text-[11px] text-[#7A746A] ml-1">({session.roomCode})</span>
                      </th>
                      <td className="px-4 py-3 capitalize font-mono">{session.status.replace(/_/g, ' ')}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">
                        R{session.currentTurn}/{session.gameState.totalTurns}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums">
                        {locked}/{seated}
                      </td>
                      <td className="px-4 py-3 font-mono text-right tabular-nums">
                        {formatTL(session.gameState.financials.netWorth)}
                      </td>
                      <td className="px-4 py-3 font-mono text-right tabular-nums">
                        {formatPct(evalData.serviceLevel, 1)}
                      </td>
                      <td className="px-4 py-3 font-mono text-right tabular-nums font-semibold">
                        {evalData.compositeScore} ({evalData.grade.letter})
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setInspectedRoom(session.roomCode)}
                          className="px-2.5 py-1 rounded-md bg-[#EBE5D9] text-[#1C1B18] hover:bg-[#E0D8C8] font-medium"
                        >
                          Manage
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Per-team Inspect & Deadlock Rescue Modal */}
        <ModalDialog
          open={Boolean(inspected)}
          title={inspected ? `${inspected.session.teamName} (${inspected.session.roomCode})` : 'Team'}
          description="Rescue disconnected teams by force-advancing with AI Co-Pilot or releasing a stuck seat."
          onClose={() => setInspectedRoom(null)}
        >
          {inspected && (
            <div className="space-y-4">
              <div className="space-y-2">
                {ROLES.map((role: RoleId) => {
                  const seat = inspected.session.players[role];
                  const locked = inspected.session.submissions[role];
                  return (
                    <div
                      key={role}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-[#F4F1EA] text-xs"
                    >
                      <div>
                        <span className="font-medium text-[#1C1B18]">{ROLE_META[role].name}: </span>
                        <span className="text-[#57524A]">
                          {seat ? `${seat.name} (${locked ? 'Locked' : 'Drafting'})` : 'AI Co-Pilot'}
                        </span>
                      </div>
                      {seat && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAdmin(
                              { action: 'releaseSeat', roomCode: inspected.session.roomCode, role },
                              `Released ${ROLE_META[role].name} seat.`
                            )
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-[#1C1B18]/15 text-[11px] text-[#C23B32]"
                        >
                          <UserX className="w-3 h-3" />
                          <span>Release seat</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {(inspected.session.status === 'playing' || inspected.session.status === 'voting') && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAdmin(
                      { action: 'forceAdvanceRound', roomCode: inspected.session.roomCode },
                      `Advanced ${inspected.session.teamName} with AI Co-Pilot.`
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#C84B24] text-white text-xs font-medium hover:bg-[#A93D1B]"
                >
                  <Bot className="w-4 h-4" />
                  <span>Force-advance stuck round with AI Co-Pilot</span>
                </button>
              )}
            </div>
          )}
        </ModalDialog>

        <ModalDialog
          open={confirmAction !== null}
          title={confirmAction === 'start' ? 'Start classroom tournament?' : 'Clean up old sessions?'}
          description={
            confirmAction === 'start'
              ? 'All seated teams will enter Round 1 simultaneously and empty unjoined team slots will be deleted cleanly.'
              : 'Removes sessions outside this class code along with their subcollections.'
          }
          onClose={() => setConfirmAction(null)}
        >
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              className="px-4 py-2 rounded-lg bg-[#EBE5D9] text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const act = confirmAction;
                setConfirmAction(null);
                if (act === 'start') {
                  runAdmin({ action: 'startClassGames', classCode }, 'Classroom tournament launched.');
                } else if (act === 'cleanup') {
                  runAdmin({ action: 'cleanupOldSessions', currentClassCode: classCode }, 'Old sessions cleaned deeply.');
                }
              }}
              className="px-4 py-2 rounded-lg bg-[#C84B24] text-white text-sm font-medium"
            >
              Confirm
            </button>
          </div>
        </ModalDialog>
      </div>
    </div>
  );
}
