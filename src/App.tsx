import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { ROLE_META, type CampaignSettings, type RoleId } from './engine';
import { firebaseClient } from './session/firebaseClient';
import { MultiplayerSessionAdapter } from './session/MultiplayerSessionAdapter';
import {
  readAdminSession,
  readStudentSession,
  saveAdminSession,
  saveStudentSession,
  type SessionPort,
  type SessionSnapshot,
  type StoredAdminSession,
} from './session/SessionPort';
import { SoloSessionAdapter } from './session/SoloSessionAdapter';
import { ModalDialog } from './components/ui/ModalDialog';
import { TelemetryDrawer } from './components/ui/TelemetryDrawer';
import { HomeScreen } from './features/board/HomeScreen';
import { FinalSummary } from './features/debrief/FinalSummary';
import { InvestmentVoteScreen } from './features/debrief/InvestmentVoteScreen';
import { RoundSummaryScreen } from './features/debrief/RoundSummaryScreen';
import { ModeSelectScreen } from './features/landing/ModeSelectScreen';
import { LogisticsScreen } from './features/logistics/LogisticsScreen';
import { AdminPanelScreen } from './features/multiplayer/AdminPanelScreen';
import { ClassLobbyScreen } from './features/multiplayer/ClassLobbyScreen';
import { LobbyScreen } from './features/multiplayer/LobbyScreen';
import { WaitingRoomScreen } from './features/multiplayer/WaitingRoomScreen';
import { ProductionScreen } from './features/production/ProductionScreen';
import { PurchasingScreen } from './features/purchasing/PurchasingScreen';
import { SalesScreen } from './features/sales/SalesScreen';

type ShellRoute = 'mode_select' | 'lobby' | 'class_lobby' | 'admin_panel' | 'active_session';

export function App() {
  const [route, setRoute] = useState<ShellRoute>('mode_select');
  const [activeDesk, setActiveDesk] = useState<RoleId | null>(null);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [notice, setNotice] = useState('');
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [classCode, setClassCode] = useState('');
  const [adminSession, setAdminSession] = useState<StoredAdminSession | null>(() =>
    readAdminSession()
  );

  const [sessionPort, setSessionPort] = useState<SessionPort | null>(null);
  const [snapshot, setSnapshot] = useState<SessionSnapshot | null>(null);

  // Initialize Firebase and seamlessly restore stored student multiplayer session on page refresh
  useEffect(() => {
    let active = true;
    firebaseClient.init().then(async (ready) => {
      if (!active) return;
      setFirebaseReady(ready);
      if (!ready) return;

      const stored = readStudentSession();
      if (stored) {
        try {
          await firebaseClient.joinRoom({
            roomCode: stored.roomCode,
            playerName: stored.playerName,
            role: stored.role,
            reclaimPin: stored.reclaimPin,
            expectedClassCode: stored.classCode ?? null,
          });
          if (!active) return;
          const adapter = new MultiplayerSessionAdapter(stored);
          setSessionPort(adapter);
          setRoute('active_session');
        } catch {
          saveStudentSession(null);
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Subscribe to the active SessionPort seam (Solo or Multiplayer)
  useEffect(() => {
    if (!sessionPort) {
      setSnapshot(null);
      return;
    }
    const unsub = sessionPort.subscribe((snap) => setSnapshot(snap));
    return () => {
      unsub();
      sessionPort.destroy();
    };
  }, [sessionPort]);

  // Dynamic WCAG 2.4.2 SPA document title
  useEffect(() => {
    if (route === 'mode_select') document.title = 'Label & Co. — Supply Chain Simulation';
    else if (route === 'admin_panel') document.title = `Instructor Console (${classCode}) | Label & Co.`;
    else if (activeDesk) document.title = `${ROLE_META[activeDesk].title} | Label & Co.`;
    else if (snapshot) document.title = `Round ${snapshot.currentTurn} Board | Label & Co.`;
  }, [route, activeDesk, classCode, snapshot]);

  // Reset open desk when moving out of playing phase (e.g. into round summary / voting / completed)
  useEffect(() => {
    if (snapshot && snapshot.viewPhase !== 'playing') {
      setActiveDesk(null);
    }
  }, [snapshot?.viewPhase]);

  const startSolo = (settings: CampaignSettings) => {
    saveStudentSession(null);
    setNotice('');
    setActiveDesk(null);
    const adapter = new SoloSessionAdapter(settings);
    setSessionPort(adapter);
    setRoute('active_session');
  };

  const enterMultiplayerRoom = (info: {
    roomCode: string;
    classCode?: string | null;
    role: RoleId;
    playerName: string;
    reclaimPin: string;
  }) => {
    saveStudentSession(info);
    setNotice('');
    setActiveDesk(null);
    const adapter = new MultiplayerSessionAdapter(info);
    setSessionPort(adapter);
    setRoute('active_session');
  };

  const exitActiveSession = () => {
    saveStudentSession(null);
    setActiveDesk(null);
    setSessionPort(null);
    setRoute('mode_select');
  };

  if (route === 'mode_select') {
    return (
      <ModeSelectScreen
        firebaseReady={firebaseReady}
        notice={notice}
        onDismissNotice={() => setNotice('')}
        onStartSolo={startSolo}
        onOpenMultiplayer={() => {
          if (!firebaseReady) {
            setNotice('Multiplayer requires Firebase environment variables configured on the server.');
            return;
          }
          setRoute('lobby');
        }}
      />
    );
  }

  if (route === 'lobby') {
    return (
      <LobbyScreen
        adminSession={adminSession}
        onAdminAuthenticated={({ adminToken, expiresAt, firebaseCustomToken }) => {
          const next = { token: adminToken, expiresAt };
          saveAdminSession(next);
          setAdminSession(next);
          firebaseClient.signInAsAdmin(firebaseCustomToken);
        }}
        onRoomJoined={enterMultiplayerRoom}
        onOpenClassLobby={(code) => {
          setClassCode(code);
          setRoute('class_lobby');
        }}
        onOpenAdminPanel={(code) => {
          setClassCode(code);
          setRoute('admin_panel');
        }}
        onBack={() => setRoute('mode_select')}
      />
    );
  }

  if (route === 'class_lobby') {
    return (
      <ClassLobbyScreen
        classCode={classCode}
        onTeamJoined={enterMultiplayerRoom}
        onBack={() => setRoute('lobby')}
      />
    );
  }

  if (route === 'admin_panel') {
    return (
      <AdminPanelScreen
        classCode={classCode}
        adminSession={adminSession}
        onSessionInvalid={() => {
          saveAdminSession(null);
          setAdminSession(null);
          firebaseClient.signOutAdmin();
          setRoute('lobby');
        }}
        onSignOut={() => {
          saveAdminSession(null);
          setAdminSession(null);
          firebaseClient.signOutAdmin();
          setRoute('lobby');
        }}
        onBack={() => setRoute('lobby')}
      />
    );
  }

  if (!sessionPort || !snapshot) {
    return (
      <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
        <div className="surface-card rounded-2xl px-8 py-6 text-sm text-[#57524A]">
          Synchronizing operations session...
        </div>
      </div>
    );
  }

  if (snapshot.viewPhase === 'lobby') {
    return (
      <WaitingRoomScreen
        snapshot={snapshot}
        onStartRoom={sessionPort.startRoom ? () => sessionPort.startRoom?.() : undefined}
        onLeave={exitActiveSession}
      />
    );
  }

  const showSidebar = snapshot.viewPhase !== 'completed' && snapshot.viewPhase !== 'voting';
  const isPaused = snapshot.status === 'paused';

  const summaryActionLabel =
    snapshot.status === 'completed'
      ? 'View Final Executive Debrief'
      : snapshot.status === 'voting'
      ? 'Proceed to Board Strategy Vote'
      : `Continue to Round ${snapshot.gameState.currentTurn + (snapshot.mode === 'solo' ? 1 : 0)}`;

  return (
    <div className="min-h-screen bg-[#F4F1EA] text-[#1C1B18] flex">
      <a href="#main-workbench" className="skip-link visually-hidden">
        Skip to main content
      </a>

      {showSidebar && (
        <TelemetryDrawer
          gameState={snapshot.gameState}
          expanded={sidebarExpanded}
          onToggleExpanded={() => setSidebarExpanded((v) => !v)}
        />
      )}

      <main
        id="main-workbench"
        tabIndex={-1}
        className={`flex-1 min-w-0 transition-[margin] duration-200 ${
          showSidebar ? (sidebarExpanded ? 'md:ml-80' : 'md:ml-14') : ''
        }`}
      >
        {/* Multiplayer top status bar */}
        {snapshot.mode === 'multi' && snapshot.roomCode && (
          <div className="no-print sticky top-0 z-20 bg-[#1C1B18] text-[#F4F1EA] px-5 py-2 flex items-center justify-between text-xs border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-[#4CC38A]" />
              <span className="font-mono">Room {snapshot.roomCode}</span>
              <span className="text-white/30">/</span>
              <span className="text-[#D8D1C4]">
                {snapshot.myRole ? ROLE_META[snapshot.myRole].name : 'Spectator'}
              </span>
              {snapshot.playerName && (
                <>
                  <span className="text-white/30">/</span>
                  <span className="text-white/75">{snapshot.playerName}</span>
                </>
              )}
            </div>
            <span className="font-mono text-[#D8D1C4] tabular-nums">
              Round {snapshot.gameState.currentTurn} / {snapshot.gameState.totalTurns}
            </span>
          </div>
        )}

        {snapshot.error && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
            <div
              role="alert"
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#FCEAE8] border border-[#C23B32]/25 text-xs text-[#8F241D]"
            >
              <span>{snapshot.error}</span>
              <button
                type="button"
                onClick={() => sessionPort.clearError()}
                className="font-medium underline"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {snapshot.viewPhase === 'playing' && activeDesk === null && (
          <HomeScreen
            snapshot={snapshot}
            onOpenRole={(role) => setActiveDesk(role)}
            onUnlockRole={(role) => sessionPort.unlockDecision(role)}
            onAutoFillRemaining={
              sessionPort.autoFillRemainingWithCopilot
                ? () => sessionPort.autoFillRemainingWithCopilot?.()
                : undefined
            }
            onExit={exitActiveSession}
          />
        )}

        {snapshot.viewPhase === 'playing' && activeDesk === 'sales' && (
          <SalesScreen
            gameState={snapshot.gameState}
            drafts={snapshot.drafts}
            isLocked={snapshot.submissions.sales}
            busy={snapshot.busy}
            onDraftChange={(sig) => sessionPort.updateDraft('sales', sig)}
            onLockDecision={async (dec) => {
              await sessionPort.lockDecision('sales', dec);
              if (snapshot.mode === 'solo') setActiveDesk(null);
            }}
            onUnlock={() => sessionPort.unlockDecision('sales')}
            onBack={() => setActiveDesk(null)}
          />
        )}

        {snapshot.viewPhase === 'playing' && activeDesk === 'production' && (
          <ProductionScreen
            gameState={snapshot.gameState}
            drafts={snapshot.drafts}
            isLocked={snapshot.submissions.production}
            busy={snapshot.busy}
            onDraftChange={(sig) => sessionPort.updateDraft('production', sig)}
            onLockDecision={async (dec) => {
              await sessionPort.lockDecision('production', dec);
              if (snapshot.mode === 'solo') setActiveDesk(null);
            }}
            onUnlock={() => sessionPort.unlockDecision('production')}
            onBack={() => setActiveDesk(null)}
          />
        )}

        {snapshot.viewPhase === 'playing' && activeDesk === 'purchasing' && (
          <PurchasingScreen
            gameState={snapshot.gameState}
            drafts={snapshot.drafts}
            isLocked={snapshot.submissions.purchasing}
            busy={snapshot.busy}
            onDraftChange={(sig) => sessionPort.updateDraft('purchasing', sig)}
            onLockDecision={async (dec) => {
              await sessionPort.lockDecision('purchasing', dec);
              if (snapshot.mode === 'solo') setActiveDesk(null);
            }}
            onUnlock={() => sessionPort.unlockDecision('purchasing')}
            onBack={() => setActiveDesk(null)}
          />
        )}

        {snapshot.viewPhase === 'playing' && activeDesk === 'logistics' && (
          <LogisticsScreen
            gameState={snapshot.gameState}
            isLocked={snapshot.submissions.logistics}
            busy={snapshot.busy}
            onDraftChange={(sig) => sessionPort.updateDraft('logistics', sig)}
            onLockDecision={async (dec) => {
              await sessionPort.lockDecision('logistics', dec);
              if (snapshot.mode === 'solo') setActiveDesk(null);
            }}
            onUnlock={() => sessionPort.unlockDecision('logistics')}
            onBack={() => setActiveDesk(null)}
          />
        )}

        {snapshot.viewPhase === 'round_summary' && snapshot.lastRoundResults && (
          <RoundSummaryScreen
            results={snapshot.lastRoundResults}
            gameState={snapshot.gameState}
            nextActionLabel={summaryActionLabel}
            onContinue={() => sessionPort.continueFromSummary()}
          />
        )}

        {snapshot.viewPhase === 'voting' && (
          <InvestmentVoteScreen
            snapshot={snapshot}
            onCastVote={(choice) => sessionPort.castVote(choice)}
          />
        )}

        {snapshot.viewPhase === 'completed' && (
          <FinalSummary gameState={snapshot.gameState} onRestart={exitActiveSession} />
        )}
      </main>

      {/* Non-unmounting native <dialog> pause overlay — preserves all student in-progress inputs! */}
      <ModalDialog
        open={isPaused}
        dismissible={false}
        title="Simulation paused by instructor"
        description="Your draft routes, forecasts, and purchase orders stay safely mounted in memory and will resume automatically when the instructor continues."
      >
        <div className="p-3.5 rounded-xl bg-[#FDF3E3] border border-[#B4690E]/20 flex items-center gap-3 text-xs text-[#8A510B]">
          <Lock className="w-4 h-4 shrink-0" />
          <span className="font-mono">
            Room {snapshot.roomCode} · Round {snapshot.gameState.currentTurn} / {snapshot.gameState.totalTurns}
          </span>
        </div>
      </ModalDialog>
    </div>
  );
}
export default App;
