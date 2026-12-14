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

    const currentTurnRef = React.useRef(gameState.currentTurn);
    const screenRef = React.useRef(screen);
    const finalizingVoteRef = React.useRef(false);

    useEffect(() => {
        currentTurnRef.current = gameState.currentTurn;
    }, [gameState.currentTurn]);

    useEffect(() => {
        screenRef.current = screen;
    }, [screen]);

    useEffect(() => {
        FirebaseService.init().then(function (ready) {
            setFirebaseReady(ready);
            if (!ready) {
                setFirebaseError('Multiplayer requires Firebase environment variables configured on the server.');
            }
        });
    }, []);

    // Single stable Firestore subscription per active multiplayer room
    const activeRoomCode = gameMode === 'multi' && sessionInfo ? sessionInfo.roomCode : null;
    useEffect(() => {
        if (!activeRoomCode) return;

        const unsubscribe = FirebaseService.subscribeToSession(activeRoomCode, (data) => {
            setSessionData(data);

            if (data && data.gameState) {
                if (data.status === 'completed') {
                    setGameState(data.gameState);
                    setRoundResults(data.lastRoundResults || null);
                    setScreen('final');
                } else if (data.status === 'voting') {
                    setGameState(data.gameState);
                    setRoundResults(data.lastRoundResults || null);
                    if (screenRef.current !== 'round_summary' && screenRef.current !== 'investment_vote') {
                        setScreen(data.lastRoundResults ? 'round_summary' : 'investment_vote');
                    }
                } else if (data.currentTurn > currentTurnRef.current) {
                    finalizingVoteRef.current = false;
                    setGameState(data.gameState);
                    setRoundResults(data.lastRoundResults || null);
                    setRoundDecisions({});
                    // If returning from a synchronized investment vote, land straight on the new round's Operations Board
                    if (screenRef.current === 'investment_vote') {
                        setScreen('home');
                    } else {
                        setScreen(data.lastRoundResults ? 'round_summary' : 'home');
                    }
                } else if (data.currentTurn === currentTurnRef.current) {
                    setGameState(data.gameState);
                }
            }
        });

        return () => {
            if (typeof unsubscribe === 'function') unsubscribe();
        };
    }, [activeRoomCode]);

    // Move from waiting room into home once the session enters playing state
    useEffect(() => {
        if (sessionData && sessionData.status === 'playing' && screen === 'waitingRoom') {
            setScreen('home');
        }
    }, [sessionData, screen]);

    // Auto-finalize synchronized 4-player investment vote once all seated roles have voted
    useEffect(() => {
        if (gameMode !== 'multi' || !sessionInfo || !sessionData) return;
        if (sessionData.status !== 'voting' || finalizingVoteRef.current) return;

        const players = sessionData.players || {};
        const activeRoles = MULTIPLAYER_ROLES.filter((r) => Boolean(players[r]));
        if (activeRoles.length === 0) return;

        const votes = sessionData.votes || {};
        const allVoted = activeRoles.every((r) => Boolean(votes[r]));
        if (!allVoted) return;

        // Designate the first seated role as tally coordinator to avoid duplicate transaction writes
        const coordinatorRole = activeRoles[0];
        if (sessionInfo.role !== coordinatorRole) return;

        finalizingVoteRef.current = true;
        const latestState = sessionData.gameState || gameState;
        const demandContext = sessionData.classCode
            ? {
                classCode: sessionData.classCode,
                demandScenarioSeed: sessionData.demandScenarioSeed || latestState.demandScenarioSeed || sessionData.classCode
            }
            : {};

        const winningInvestment = SimulationEngine.resolveTeamInvestmentVote(
            votes,
            latestState,
            sessionInfo.roomCode
        );
        const nextState = SimulationEngine.applyInvestmentVoteAndAdvance(
            latestState,
            winningInvestment,
            demandContext
        );

        FirebaseService.finalizeInvestmentVote(sessionInfo.roomCode, nextState, sessionData.currentTurn)
            .catch((err) => {
                console.warn('Vote finalization skipped or failed:', err.message);
                finalizingVoteRef.current = false;
            });
    }, [gameMode, sessionInfo, sessionData, gameState]);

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
    };

    const handleAdminSignOut = () => {
        saveStoredAdminSession(null);
        setAdminSession(null);
        setSessionInfo(null);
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

    const submitAndWait = (role, decisionData, newState) => {
        if (gameMode === 'multi' && sessionInfo) {
            FirebaseService.submitTurn(
                sessionInfo.roomCode,
                role,
                decisionData,
                gameState.currentTurn,
                newState
            )
                .then(function () {
                    setScreen('home');
                })
                .catch(function (err) {
                    console.error('Failed to submit turn:', err);
                    setUiNotice(err.message || 'Failed to submit turn decision.');
                });
        }
    };

    // ── Module decision handlers ──

    const handleSalesDecision = (decision) => {
        const { newState, decisionRecord } = SimulationEngine.applySalesDecision(gameState, decision);
        setRoundDecisions((prev) => ({ ...prev, sales: decisionRecord }));
        setGameState(newState);

        if (gameMode === 'multi' && sessionInfo) {
            submitAndWait('sales', decisionRecord, newState);
        } else {
            setScreen('home');
        }
    };

    const handleProductionDecision = (decision) => {
        const { newState, results } = SimulationEngine.applyProductionDecision(gameState, decision);
        setRoundDecisions((prev) => ({ ...prev, production: results }));
        setGameState(newState);

        if (gameMode === 'multi' && sessionInfo) {
            submitAndWait('production', results, newState);
        } else {
            setScreen('home');
        }
    };

    const handlePurchasingDecision = (decision) => {
        const { newState, results } = SimulationEngine.applyPurchasingDecision(gameState, decision);
        setRoundDecisions((prev) => ({ ...prev, purchasing: results }));
        setGameState(newState);

        if (gameMode === 'multi' && sessionInfo) {
            submitAndWait('purchasing', results, newState);
        } else {
            setScreen('home');
        }
    };

    const handleLogisticsDecision = (decision) => {
        const { newState, results } = SimulationEngine.applyLogisticsDecision(gameState, decision);
        setRoundDecisions((prev) => ({ ...prev, logistics: results }));
        setGameState(newState);

        if (gameMode === 'multi' && sessionInfo) {
            submitAndWait('logistics', results, newState);
        } else {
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

    const handleResolveRoundMultiplayer = () => {
        const roomCode = sessionInfo.roomCode;
        const turn = gameState.currentTurn;
        const sessionRef = FirebaseService.db.collection('sessions').doc(roomCode);
        const turnRef = sessionRef.collection('turns').doc(String(turn));

        Promise.all([sessionRef.get(), turnRef.get()])
            .then(function (docs) {
                var sessionDoc = docs[0];
                var turnDoc = docs[1];
                if (!sessionDoc.exists || !turnDoc.exists) {
                    console.error('Session or round document not found');
                    return;
                }
                var session = sessionDoc.data();
                if (session.currentTurn !== turn) {
                    console.warn('Skipping stale round resolution for turn', turn, 'current round is', session.currentTurn);
                    return;
                }
                var turnData = turnDoc.data();
                var latestGameState = session.gameState || gameState;
                var decisions = {
                    sales: turnData.salesDecision || roundDecisions.sales || {},
                    production: turnData.productionDecision || roundDecisions.production || {},
                    purchasing: turnData.purchasingDecision || roundDecisions.purchasing || {},
                    logistics: turnData.logisticsDecision || roundDecisions.logistics || {}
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

                FirebaseService.advanceTurn(roomCode, finalState, turn, resolved.results, needsVote)
                    .then(function () {
                        setRoundDecisions({});
                    })
                    .catch(function (err) {
                        console.error('Failed to advance turn:', err);
                        setUiNotice(err.message || 'Failed to advance round.');
                    });
            });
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
            FirebaseService.submitInvestmentVote(
                sessionInfo.roomCode,
                sessionInfo.role,
                optionId,
                gameState.currentTurn
            ).catch((err) => {
                setUiNotice(err.message || 'Failed to record vote.');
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
                    return FirebaseService.createClass(instructorName, numTeams, settings)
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
                        onAdvanceTurn={gameMode === 'multi' ? handleResolveRoundMultiplayer : handleResolveRound}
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
                        onSubmitDecision={handleSalesDecision}
                        onBackToHome={() => setScreen('home')}
                    />
                )}
                {screen === 'production' && (
                    <ProductionScreen
                        gameState={gameState}
                        onSubmitDecision={handleProductionDecision}
                        onBackToHome={() => setScreen('home')}
                    />
                )}
                {screen === 'purchasing' && (
                    <PurchasingScreen
                        gameState={gameState}
                        onSubmitDecision={handlePurchasingDecision}
                        onBackToHome={() => setScreen('home')}
                    />
                )}
                {screen === 'logistics' && (
                    <LogisticsScreen
                        gameState={gameState}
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
