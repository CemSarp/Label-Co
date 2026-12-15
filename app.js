// Main App Component - Thin UI Shell & Orchestrator
// All simulation math lives in SimulationEngine (js/engine/simulationEngine.js).

const ADMIN_SESSION_STORAGE_KEY = 'label_co_admin_session_v1';

function readStoredAdminSession() {
    try {
        const raw = window.sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.token || !parsed.expiresAt || Date.now() >= parsed.expiresAt) {
            window.sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
            return null;
        }
        return parsed;
    } catch (e) {
        return null;
    }
}

function saveStoredAdminSession(session) {
    try {
        if (!session) {
            window.sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
        } else {
            window.sessionStorage.setItem(ADMIN_SESSION_STORAGE_KEY, JSON.stringify(session));
        }
    } catch (e) {
        // Ignore storage restrictions
    }
}

function App() {
    const [screen, setScreen] = useState('mode_select');
    const [gameState, setGameState] = useState(() => createInitialGameState());
    const [roundResults, setRoundResults] = useState(null);
    const [roundDecisions, setRoundDecisions] = useState({});
    const [sidebarExpanded, setSidebarExpanded] = useState(false);
    const [firebaseReady, setFirebaseReady] = useState(false);
    const [firebaseError, setFirebaseError] = useState('');
    const [uiNotice, setUiNotice] = useState('');

    // Game mode & Firestore multiplayer state
    const [gameMode, setGameMode] = useState(null); // 'single' | 'multi'
    const [sessionInfo, setSessionInfo] = useState(null);
    const [sessionData, setSessionData] = useState(null);
    const [adminSession, setAdminSession] = useState(() => readStoredAdminSession());
    const [isSubmittingTurn, setIsSubmittingTurn] = useState(false);
    const [isResolvingRound, setIsResolvingRound] = useState(false);

    const currentTurnRef = React.useRef(gameState.currentTurn);
    const screenRef = React.useRef(screen);
    const sessionStatusRef = React.useRef(null);
    const hasHydratedRoomRef = React.useRef(false);
    const resolvingTurnRef = React.useRef(null);
    const finalizingVoteRef = React.useRef(false);

    useEffect(() => {
        currentTurnRef.current = gameState.currentTurn;
    }, [gameState.currentTurn]);

    useEffect(() => {
        screenRef.current = screen;
    }, [screen]);

    useEffect(() => {
        sessionStatusRef.current = sessionData ? sessionData.status : null;
    }, [sessionData]);

    useEffect(() => {
        FirebaseService.init().then(function (ready) {
            setFirebaseReady(ready);
            if (!ready) {
                setFirebaseError('Multiplayer requires Firebase environment variables configured on the server.');
            }
        });
    }, []);

    // Apply an authoritative Firestore session snapshot consistently across both live onSnapshot and server re-syncs
    const applySessionSnapshot = React.useCallback((data) => {
        if (!data) return;
        const prevStatus = sessionStatusRef.current;
        const isFirstHydration = !hasHydratedRoomRef.current;
        hasHydratedRoomRef.current = true;

        setSessionData(data);

        if (!data.gameState) return;

        if (data.status === 'completed') {
            resolvingTurnRef.current = null;
            setIsResolvingRound(false);
            setGameState(data.gameState);
            setRoundResults(data.lastRoundResults || null);
            // Let players inspect the final round summary before opening the campaign grade report
            if (isFirstHydration || screenRef.current === 'final') {
                setScreen('final');
            } else if (screenRef.current !== 'round_summary') {
                setScreen(data.lastRoundResults ? 'round_summary' : 'final');
            }
            return;
        }

        if (data.status === 'voting') {
            resolvingTurnRef.current = null;
            setIsResolvingRound(false);
            setGameState(data.gameState);
            setRoundResults(data.lastRoundResults || null);
            if (isFirstHydration) {
                setScreen('investment_vote');
            } else if (screenRef.current !== 'round_summary' && screenRef.current !== 'investment_vote') {
                setScreen(data.lastRoundResults ? 'round_summary' : 'investment_vote');
            }
            return;
        }

        if (data.status === 'playing') {
            // Rejoining an in-progress room (e.g. Round 3) lands straight on Operations Board
            if (isFirstHydration && (screenRef.current === 'waitingRoom' || screenRef.current === 'lobby' || screenRef.current === 'class_lobby')) {
                currentTurnRef.current = data.currentTurn;
                setGameState(data.gameState);
                setRoundResults(data.lastRoundResults || null);
                setRoundDecisions({});
                setScreen('home');
                return;
            }

            // Transitioning out of lobby / waiting room into Round 1
            if (screenRef.current === 'waitingRoom' && (prevStatus === 'lobby' || prevStatus === 'waiting_for_instructor' || isFirstHydration)) {
                currentTurnRef.current = data.currentTurn;
                setGameState(data.gameState);
                setRoundResults(data.lastRoundResults || null);
                setRoundDecisions({});
                setScreen('home');
                return;
            }

            // Round advanced (T -> T+1)
            if (data.currentTurn > currentTurnRef.current) {
                currentTurnRef.current = data.currentTurn;
                finalizingVoteRef.current = false;
                resolvingTurnRef.current = null;
                setIsResolvingRound(false);
                setGameState(data.gameState);
                setRoundResults(data.lastRoundResults || null);
                setRoundDecisions({});
                // If returning from a synchronized investment vote, land straight on the new round's Operations Board
                if (screenRef.current === 'investment_vote') {
                    setScreen('home');
                } else {
                    setScreen(data.lastRoundResults ? 'round_summary' : 'home');
                }
                return;
            }

            if (data.currentTurn === currentTurnRef.current) {
                setGameState(data.gameState);
            }
            return;
        }

        // Pre-game ('lobby' / 'waiting_for_instructor') or 'paused'
        setGameState(data.gameState);
    }, []);

    // Single stable Firestore subscription per active multiplayer room + tab-focus & waiting-room server re-sync
    const activeRoomCode = gameMode === 'multi' && sessionInfo ? sessionInfo.roomCode : null;

    const syncActiveSessionNow = React.useCallback(() => {
        if (!activeRoomCode || !FirebaseService.db) return Promise.resolve(null);
        return FirebaseService.fetchSessionFromServer(activeRoomCode)
            .then((fresh) => {
                if (fresh) applySessionSnapshot(fresh);
                return fresh;
            })
            .catch(() => null);
    }, [activeRoomCode, applySessionSnapshot]);

    useEffect(() => {
        if (!activeRoomCode) {
            hasHydratedRoomRef.current = false;
            return;
        }

        hasHydratedRoomRef.current = false;
        const unsubscribe = FirebaseService.subscribeToSession(activeRoomCode, applySessionSnapshot);

        // Recover immediately from backgrounded tabs or network handoffs
        const handleVisibilityOrFocus = () => {
            if (document.visibilityState === 'visible') {
                syncActiveSessionNow();
            }
        };
        window.addEventListener('focus', handleVisibilityOrFocus);
        document.addEventListener('visibilitychange', handleVisibilityOrFocus);

        return () => {
            window.removeEventListener('focus', handleVisibilityOrFocus);
            document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
            if (typeof unsubscribe === 'function') unsubscribe();
        };
    }, [activeRoomCode, applySessionSnapshot, syncActiveSessionNow]);

    // Lightweight server-sync heartbeat while seated in Waiting Room or waiting on teammates in a round
    useEffect(() => {
        if (!activeRoomCode) return;
        const shouldPollFallback =
            screen === 'waitingRoom' ||
            screen === 'home' ||
            screen === 'investment_vote' ||
            (sessionData && (sessionData.status === 'waiting_for_instructor' || sessionData.status === 'paused' || sessionData.status === 'voting'));
        if (!shouldPollFallback) return;

        const intervalMs = screen === 'waitingRoom' ? 4000 : 8000;
        const timer = window.setInterval(() => {
            if (document.visibilityState === 'visible') {
                syncActiveSessionNow();
            }
        }, intervalMs);

        return () => window.clearInterval(timer);
    }, [activeRoomCode, screen, sessionData && sessionData.status, syncActiveSessionNow]);

    // Move from waiting room into home once the session enters playing state
    useEffect(() => {
        if (sessionData && sessionData.status === 'playing' && screen === 'waitingRoom') {
            setScreen('home');
        }
    }, [sessionData, screen]);

    const finalizeMultiplayerInvestmentVote = React.useCallback((roomCode, targetSession) => {
        if (!targetSession || finalizingVoteRef.current) return;
        finalizingVoteRef.current = true;

        const latestState = targetSession.gameState || gameState;
        const demandContext = targetSession.classCode
            ? {
                classCode: targetSession.classCode,
                demandScenarioSeed: targetSession.demandScenarioSeed || latestState.demandScenarioSeed || targetSession.classCode
            }
            : {};

        const winningInvestment = SimulationEngine.resolveTeamInvestmentVote(
            targetSession.votes || {},
            latestState,
            roomCode
        );
        const nextState = SimulationEngine.applyInvestmentVoteAndAdvance(
            latestState,
            winningInvestment,
            demandContext
        );

        FirebaseService.finalizeInvestmentVote(roomCode, nextState, targetSession.currentTurn)
            .catch((err) => {
                console.warn('Vote finalization skipped or failed:', err.message);
                finalizingVoteRef.current = false;
            });
    }, [gameState]);

    // Auto-finalize synchronized 4-player investment vote once all seated roles have voted
    // Coordinator runs immediately; any other seated voter acts as a 2.5s safety fallback if coordinator disconnected.
    useEffect(() => {
        if (gameMode !== 'multi' || !sessionInfo || !sessionData) return;
        if (sessionData.status !== 'voting' || finalizingVoteRef.current) return;

        const players = sessionData.players || {};
        const activeRoles = MULTIPLAYER_ROLES.filter((r) => Boolean(players[r]));
        if (activeRoles.length === 0) return;

        const votes = sessionData.votes || {};
        const allVoted = activeRoles.every((r) => Boolean(votes[r]));
        if (!allVoted) return;

        const coordinatorRole = activeRoles[0];
        if (sessionInfo.role === coordinatorRole) {
            finalizeMultiplayerInvestmentVote(sessionInfo.roomCode, sessionData);
            return;
        }

        const fallbackTimer = window.setTimeout(() => {
            if (!finalizingVoteRef.current) {
                finalizeMultiplayerInvestmentVote(sessionInfo.roomCode, sessionData);
            }
        }, 2500);
        return () => window.clearTimeout(fallbackTimer);
    }, [gameMode, sessionInfo, sessionData, finalizeMultiplayerInvestmentVote]);

    const handleSelectSinglePlayer = (settings) => {
        setUiNotice('');
        setGameMode('single');
        setGameState(createInitialGameState(settings || {}));
        setRoundResults(null);
        setRoundDecisions({});
        setScreen('home');
    };

    const handleSelectMultiplayer = () => {
        if (!firebaseReady) {
            setUiNotice(firebaseError || 'Multiplayer is still initializing. Try again in a moment.');
            return;
        }
        setUiNotice('');
        setGameMode('multi');
        setScreen('lobby');
    };

    const handleAdminAuthenticated = (authPayload) => {
        const nextSession = {
            token: authPayload.adminToken,
            expiresAt: authPayload.expiresAt
        };
        saveStoredAdminSession(nextSession);
        setAdminSession(nextSession);
        FirebaseService.signInAsAdmin(authPayload.adminToken, authPayload.firebaseCustomToken);
    };

    const handleAdminSignOut = () => {
        saveStoredAdminSession(null);
        setAdminSession(null);
        setSessionInfo(null);
        FirebaseService.signOutAdmin();
        setScreen('lobby');
    };

    // ── Firestore multiplayer handlers ──

    const handleSessionReady = (info) => {
        setSessionInfo(info);
        setScreen('waitingRoom');
    };

    const handleGameStart = (initialState) => {
        setGameState(initialState);
        setScreen('home');
    };

    const handleLeaveWaitingRoom = () => {
        const classCode = sessionInfo && sessionInfo.classCode;
        setSessionData(null);
        if (classCode) {
            setSessionInfo({ classCode });
            setScreen('class_lobby');
        } else {
            setSessionInfo(null);
            setScreen('lobby');
        }
    };

    const handleResolveRoundMultiplayer = (turnOverride) => {
        if (!sessionInfo || !sessionInfo.roomCode) return;
        const roomCode = sessionInfo.roomCode;
        const turn = Number(turnOverride) || (sessionData && sessionData.currentTurn) || gameState.currentTurn;

        // Prevent duplicate in-flight resolution transactions on the same browser
        if (resolvingTurnRef.current === turn) return;
        resolvingTurnRef.current = turn;
        setIsResolvingRound(true);
        setUiNotice('');

        FirebaseService.resolveAndAdvanceTurn(roomCode, turn, function (session, turnData) {
            var latestGameState = session.gameState || gameState;
            var decisions = {
                sales: turnData.salesDecision || {},
                production: turnData.productionDecision || {},
                purchasing: turnData.purchasingDecision || {},
                logistics: turnData.logisticsDecision || {}
            };

            var demandContext = session.classCode
                ? {
                    classCode: session.classCode,
                    demandScenarioSeed: session.demandScenarioSeed || latestGameState.demandScenarioSeed || session.classCode
                }
                : {};

            var resolved = SimulationEngine.resolveRound(latestGameState, decisions, demandContext);
            var totalTurns = getGameTotalTurns(latestGameState);
            var needsVote = isInvestmentVoteTurn(turn, totalTurns) &&
                (!latestGameState.investment || latestGameState.investment.lastVoteTurn !== turn);

            var finalState = (turn < totalTurns && !needsVote)
                ? SimulationEngine.advanceToNextRound(resolved.newGameState, demandContext)
                : resolved.newGameState;

            return {
                finalState: finalState,
                results: resolved.results,
                needsVote: needsVote
            };
        })
            .then(function (outcome) {
                if (outcome && (outcome.resolved || outcome.alreadyResolved)) {
                    setRoundDecisions({});
                    // Ensure this client immediately sees the newly committed state even if onSnapshot lags
                    syncActiveSessionNow();
                } else {
                    resolvingTurnRef.current = null;
                    setIsResolvingRound(false);
                }
            })
            .catch(function (err) {
                console.error('Failed to resolve round:', err);
                resolvingTurnRef.current = null;
                setIsResolvingRound(false);
                setUiNotice((err && err.message) || 'Failed to resolve round. Click Resolve Round to retry.');
            });
    };

    const submitAndWait = (role, decisionData, newState) => {
        if (gameMode !== 'multi' || !sessionInfo || isSubmittingTurn) return;
        const activeTurn = (sessionData && sessionData.currentTurn) || gameState.currentTurn;
        setIsSubmittingTurn(true);
        setUiNotice('');

        FirebaseService.submitTurn(
            sessionInfo.roomCode,
            role,
            decisionData,
            activeTurn,
            newState
        )
            .then(function (submitResult) {
                setIsSubmittingTurn(false);
                if (submitResult && submitResult.gameState) {
                    setGameState(submitResult.gameState);
                } else {
                    setGameState(newState);
                }
                setRoundDecisions((prev) => ({ ...prev, [role]: decisionData }));

                // Never clobber screen if onSnapshot already moved us into round_summary, investment_vote, or final
                const liveScreen = screenRef.current;
                if (liveScreen !== 'round_summary' && liveScreen !== 'investment_vote' && liveScreen !== 'final') {
                    setScreen('home');
                }

                // Exactly one client (the 4th/final role submitter) sees allSubmitted === true and seamlessly resolves the round
                if (submitResult && submitResult.allSubmitted) {
                    handleResolveRoundMultiplayer(activeTurn);
                } else {
                    syncActiveSessionNow();
                }
            })
            .catch(function (err) {
                setIsSubmittingTurn(false);
                console.error('Failed to submit turn:', err);
                setUiNotice((err && err.message) || 'Failed to submit turn decision.');
                syncActiveSessionNow();
            });
    };

    // ── Module decision handlers ──

    const handleSalesDecision = (decision) => {
        const { newState, decisionRecord } = SimulationEngine.applySalesDecision(gameState, decision);
        if (gameMode === 'multi' && sessionInfo) {
            submitAndWait('sales', decisionRecord, newState);
        } else {
            setRoundDecisions((prev) => ({ ...prev, sales: decisionRecord }));
            setGameState(newState);
            setScreen('home');
        }
    };

    const handleProductionDecision = (decision) => {
        const { newState, results } = SimulationEngine.applyProductionDecision(gameState, decision);
        if (gameMode === 'multi' && sessionInfo) {
            submitAndWait('production', results, newState);
        } else {
            setRoundDecisions((prev) => ({ ...prev, production: results }));
            setGameState(newState);
            setScreen('home');
        }
    };

    const handlePurchasingDecision = (decision) => {
        const { newState, results } = SimulationEngine.applyPurchasingDecision(gameState, decision);
        if (gameMode === 'multi' && sessionInfo) {
            submitAndWait('purchasing', results, newState);
        } else {
            setRoundDecisions((prev) => ({ ...prev, purchasing: results }));
            setGameState(newState);
            setScreen('home');
        }
    };

    const handleLogisticsDecision = (decision) => {
        const { newState, results } = SimulationEngine.applyLogisticsDecision(gameState, decision);
        if (gameMode === 'multi' && sessionInfo) {
            submitAndWait('logistics', results, newState);
        } else {
            setRoundDecisions((prev) => ({ ...prev, logistics: results }));
            setGameState(newState);
            setScreen('home');
        }
    };

    // ── Round resolution & progression ──

    const handleResolveRound = () => {
        const resolved = SimulationEngine.resolveRound(gameState, roundDecisions);
        setGameState(resolved.newGameState);
        setRoundResults(resolved.results);
        setScreen('round_summary');
    };

    const handleTurnAdvance = (newGameState, newTurn, isCompleted, shouldResolve) => {
        if (isCompleted) {
            setGameState(newGameState);
            setScreen('final');
            return;
        }
        if (shouldResolve) {
            handleResolveRoundMultiplayer();
            return;
        }
        setGameState(newGameState);
        setRoundDecisions({});
        setScreen('home');
    };

    const handleAdvanceTurn = () => {
        const totalTurns = getGameTotalTurns(gameState);

        if (gameMode === 'multi') {
            if (sessionData && sessionData.status === 'voting') {
                setScreen('investment_vote');
            } else if (gameState.currentTurn > totalTurns || (sessionData && sessionData.status === 'completed')) {
                setScreen('final');
            } else {
                setScreen('home');
            }
            return;
        }

        if (gameState.currentTurn < totalTurns) {
            if (isInvestmentVoteTurn(gameState.currentTurn, totalTurns) && gameState.investment.lastVoteTurn !== gameState.currentTurn) {
                setScreen('investment_vote');
                return;
            }

            const nextState = SimulationEngine.advanceToNextRound(gameState);
            setGameState(nextState);
            setRoundDecisions({});
            setScreen('home');
        } else {
            setScreen('final');
        }
    };

    const handleInvestmentVote = (chosenInvestment) => {
        if (gameMode === 'multi' && sessionInfo) {
            const optionId = chosenInvestment ? chosenInvestment.id : 'skip';
            const voteTurn = (sessionData && sessionData.currentTurn) || gameState.currentTurn;
            FirebaseService.submitInvestmentVote(
                sessionInfo.roomCode,
                sessionInfo.role,
                optionId,
                voteTurn
            )
                .then((res) => {
                    if (res && res.allVoted && res.session) {
                        const updatedSession = Object.assign({}, res.session, { votes: res.votes });
                        finalizeMultiplayerInvestmentVote(sessionInfo.roomCode, updatedSession);
                    } else {
                        syncActiveSessionNow();
                    }
                })
                .catch((err) => {
                    setUiNotice((err && err.message) || 'Failed to record vote.');
                });
            return;
        }

        const nextState = SimulationEngine.applyInvestmentVoteAndAdvance(gameState, chosenInvestment);
        setGameState(nextState);
        setRoundDecisions({});
        setScreen('home');
    };

    const handleRestart = () => {
        setGameState(createInitialGameState());
        setRoundResults(null);
        setRoundDecisions({});
        setSessionInfo(null);
        setSessionData(null);
        setGameMode(null);
        setUiNotice('');
        setScreen('mode_select');
    };

    const handleExitGame = () => {
        setRoundResults(null);
        setRoundDecisions({});
        setSessionInfo(null);
        setSessionData(null);
        setGameMode(null);
        setUiNotice('');
        setScreen('mode_select');
    };

    // ── Pre-game & lobby routes ──

    if (screen === 'mode_select') {
        return (
            <ModeSelectScreen
                onSelectSinglePlayer={handleSelectSinglePlayer}
                onSelectMultiplayer={handleSelectMultiplayer}
                firebaseReady={firebaseReady}
                notice={uiNotice}
                onDismissNotice={() => setUiNotice('')}
            />
        );
    }

    if (screen === 'lobby') {
        return (
            <LobbyScreen
                adminSession={adminSession}
                onAdminAuthenticated={handleAdminAuthenticated}
                onSessionReady={handleSessionReady}
                onBack={() => setScreen('mode_select')}
                onJoinClass={(code) => {
                    setSessionInfo({ classCode: code });
                    setScreen('class_lobby');
                }}
                onOpenExistingClass={(code) => {
                    setSessionInfo({ classCode: code, isInstructor: true });
                    setScreen('admin_panel');
                }}
                onInstructorAccess={(instructorName, numTeams, settings) => {
                    return FirebaseService.createClass(
                        instructorName,
                        numTeams,
                        settings,
                        adminSession && adminSession.token
                    )
                        .then((classCode) => {
                            setSessionInfo({ classCode: classCode, isInstructor: true });
                            setScreen('admin_panel');
                        });
                }}
            />
        );
    }

    if (screen === 'class_lobby') {
        return (
            <ClassLobbyScreen
                classCode={sessionInfo.classCode}
                onTeamJoined={handleSessionReady}
                onBack={() => setScreen('lobby')}
            />
        );
    }

    if (screen === 'admin_panel') {
        return (
            <AdminPanelScreen
                classCode={sessionInfo && sessionInfo.classCode}
                adminSession={adminSession}
                onSessionInvalid={handleAdminSignOut}
                onSignOut={handleAdminSignOut}
                onBack={() => setScreen('lobby')}
            />
        );
    }

    if (screen === 'waitingRoom') {
        if (sessionInfo.classCode && !sessionData) {
            return (
                <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
                    <div className="surface-card rounded-2xl px-8 py-6 text-center">
                        <p className="text-base font-medium text-[#1C1B18]">Connecting to class room</p>
                        <p className="text-sm text-[#7A746A] mt-1">Syncing team roster</p>
                    </div>
                </div>
            );
        }
        return (
            <WaitingRoomScreen
                roomCode={sessionInfo.roomCode}
                playerName={sessionInfo.playerName}
                role={sessionInfo.role}
                isInstructor={sessionInfo.isInstructor}
                isIndependent={!sessionInfo.classCode}
                sessionData={sessionData}
                onSyncNow={syncActiveSessionNow}
                onGameStart={handleGameStart}
                onBack={handleLeaveWaitingRoom}
            />
        );
    }

    if (sessionData && sessionData.status === 'waiting_for_instructor' && screen !== 'admin_panel') {
        return (
            <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
                <div className="surface-card rounded-2xl p-10 max-w-md w-full text-center">
                    <div className="w-12 h-12 rounded-xl bg-[#EBE5D9] text-[#1C1B18] flex items-center justify-center mx-auto mb-5">
                        <Icon name="clock" size={20} />
                    </div>
                    <h2 className="font-display text-2xl font-medium text-[#1C1B18] tracking-tight mb-2">Waiting for instructor</h2>
                    <p className="text-sm text-[#57524A] leading-relaxed">
                        You are seated with your team. The simulation will begin automatically as soon as your instructor starts the class session.
                    </p>
                    <button
                        type="button"
                        onClick={handleLeaveWaitingRoom}
                        className="mt-6 px-4 py-2 rounded-lg bg-[#EBE5D9] text-[#1C1B18] text-sm font-medium hover:bg-[#E0D8C8] transition-colors"
                    >
                        Leave team
                    </button>
                </div>
            </div>
        );
    }

    if (sessionData && sessionData.status === 'paused' && screen !== 'admin_panel') {
        return (
            <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
                <div className="surface-card rounded-2xl p-10 max-w-md w-full text-center space-y-4">
                    <div className="w-12 h-12 rounded-xl bg-[#FDF3E3] text-[#B4690E] flex items-center justify-center mx-auto">
                        <Icon name="lock" size={20} />
                    </div>
                    <h2 className="font-display text-2xl font-medium text-[#1C1B18]">Simulation paused</h2>
                    <p className="text-sm text-[#57524A] leading-relaxed">
                        Your instructor has paused the class tournament for discussion. Your progress is safely saved and will resume automatically.
                    </p>
                    <p className="stamp-badge text-xs text-[#7A746A]">
                        Room {sessionInfo && sessionInfo.roomCode} · {formatRoundLabel(gameState.currentTurn)} / {getGameTotalTurns(gameState)}
                    </p>
                </div>
            </div>
        );
    }

    if (screen === 'waitingForPlayers') {
        return (
            <WaitingForPlayersScreen
                roomCode={sessionInfo.roomCode}
                role={sessionInfo.role}
                currentTurn={gameState.currentTurn}
                onTurnAdvance={handleTurnAdvance}
            />
        );
    }

    // ── Active gameplay layout ──

    const totalTurns = getGameTotalTurns(gameState);
    const showSidebar = screen !== 'final' && screen !== 'investment_vote';
    const contentMargin = showSidebar ? (sidebarExpanded ? 'md:ml-72' : 'md:ml-14') : '';

    return (
        <div className="min-h-screen bg-[#F4F1EA] text-[#1C1B18] flex">
            {showSidebar && (
                <InfoSidebar
                    gameState={gameState}
                    isExpanded={sidebarExpanded}
                    onToggle={() => setSidebarExpanded(!sidebarExpanded)}
                />
            )}
            <div className={`flex-1 min-w-0 transition-[margin] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${contentMargin}`}>
                {gameMode === 'multi' && sessionInfo && (
                    <div className="no-print sticky top-0 z-30 bg-[#1C1B18] text-[#F4F1EA] px-6 py-2 flex items-center justify-between text-xs border-b border-white/10">
                        <div className="flex items-center gap-3">
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-[#4CC38A]"></span>
                                <span className="font-mono tracking-wide">Room {sessionInfo.roomCode}</span>
                            </span>
                            <span className="text-white/30">/</span>
                            <span className="text-[#D8D1C4]">
                                {sessionInfo.isInstructor
                                    ? 'Instructor'
                                    : (ROLE_LABELS[sessionInfo.role] ? ROLE_LABELS[sessionInfo.role].name : sessionInfo.role)}
                            </span>
                            {sessionInfo.playerName && (
                                <>
                                    <span className="text-white/30">/</span>
                                    <span className="text-white/70">{sessionInfo.playerName}</span>
                                </>
                            )}
                        </div>
                        <span className="font-mono text-[#D8D1C4] tabular-nums">
                            {formatRoundLabel(gameState.currentTurn)} / {totalTurns}
                        </span>
                    </div>
                )}

                {uiNotice && (
                    <div className="max-w-7xl mx-auto px-6 pt-4">
                        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[#FCEAE8] border border-[#C23B32]/20 text-sm text-[#8F241D]">
                            <span>{uiNotice}</span>
                            <button type="button" onClick={() => setUiNotice('')} className="text-xs font-medium underline">Dismiss</button>
                        </div>
                    </div>
                )}

                {screen === 'home' && (
                    <HomeScreen
                        onStartTurn={() => setScreen('production')}
                        currentTurn={gameState.currentTurn}
                        totalTurns={totalTurns}
                        onGoToLogistics={() => setScreen('logistics')}
                        onGoToSales={() => setScreen('sales')}
                        onGoToPurchasing={() => setScreen('purchasing')}
                        completedModules={gameState.completedModules}
                        onAdvanceTurn={gameMode === 'multi' ? () => handleResolveRoundMultiplayer() : handleResolveRound}
                        isResolvingRound={isResolvingRound}
                        onSyncNow={gameMode === 'multi' ? syncActiveSessionNow : null}
                        gameState={gameState}
                        gameMode={gameMode}
                        sessionInfo={sessionInfo}
                        sessionData={sessionData}
                        onExit={handleExitGame}
                    />
                )}
                {screen === 'sales' && (
                    <SalesScreen
                        gameState={gameState}
                        isSubmitting={isSubmittingTurn}
                        onSubmitDecision={handleSalesDecision}
                        onBackToHome={() => setScreen('home')}
                    />
                )}
                {screen === 'production' && (
                    <ProductionScreen
                        gameState={gameState}
                        isSubmitting={isSubmittingTurn}
                        draftModeReason={
                            gameMode === 'multi' && sessionInfo && sessionInfo.role === 'production' &&
                            !(sessionData && sessionData.submissions && sessionData.submissions.sales)
                                ? `Waiting for Sales to lock Round ${gameState.currentTurn + 1} forecast`
                                : ''
                        }
                        onSubmitDecision={handleProductionDecision}
                        onBackToHome={() => setScreen('home')}
                    />
                )}
                {screen === 'purchasing' && (
                    <PurchasingScreen
                        gameState={gameState}
                        isSubmitting={isSubmittingTurn}
                        draftModeReason={
                            gameMode === 'multi' && sessionInfo && sessionInfo.role === 'purchasing' &&
                            !(sessionData && sessionData.submissions && sessionData.submissions.production)
                                ? `Waiting for Production to lock Round ${gameState.currentTurn + 1} MPS`
                                : ''
                        }
                        onSubmitDecision={handlePurchasingDecision}
                        onBackToHome={() => setScreen('home')}
                    />
                )}
                {screen === 'logistics' && (
                    <LogisticsScreen
                        gameState={gameState}
                        isSubmitting={isSubmittingTurn}
                        onSubmitDecision={handleLogisticsDecision}
                        onBackToHome={() => setScreen('home')}
                    />
                )}
                {screen === 'round_summary' && roundResults && (
                    <RoundSummaryScreen
                        roundResults={roundResults}
                        gameState={gameState}
                        sessionData={sessionData}
                        onContinue={handleAdvanceTurn}
                    />
                )}
                {screen === 'investment_vote' && (
                    <InvestmentVoteScreen
                        gameState={gameState}
                        gameMode={gameMode}
                        sessionInfo={sessionInfo}
                        sessionData={sessionData}
                        onVoteSubmit={handleInvestmentVote}
                    />
                )}
                {screen === 'final' && (
                    <FinalSummary
                        gameState={gameState}
                        onRestart={handleRestart}
                    />
                )}
            </div>
        </div>
    );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
