// Admin Panel Screen — Secure Instructor Command Center & Live Competition Leaderboard
function AdminPanelScreen({ classCode, adminSession, onSessionInvalid, onSignOut, onBack }) {
    const [authState, setAuthState] = useState('verifying'); // 'verifying' | 'verified' | 'denied'
    const [teams, setTeams] = useState([]);
    const [loading, setLoading] = useState(true);
    const [sortBy, setSortBy] = useState('netWorth'); // 'netWorth' | 'score' | 'service' | 'progress'
    const [expandedRoom, setExpandedRoom] = useState(null);
    const [statusMessage, setStatusMessage] = useState('');
    const [copiedCode, setCopiedCode] = useState(false);

    // Server-side HMAC token verification gate
    useEffect(() => {
        if (!adminSession || !adminSession.token) {
            setAuthState('denied');
            return;
        }

        let cancelled = false;
        fetch('/api/verify-admin-session', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'Authorization': `Bearer ${adminSession.token}`
            },
            body: JSON.stringify({ token: adminSession.token })
        })
            .then((res) => res.json().then((payload) => ({ ok: res.ok, payload })))
            .then(({ ok, payload }) => {
                if (cancelled) return;
                if (ok && payload && payload.valid) {
                    return FirebaseService.signInAsAdmin(adminSession.token, payload.firebaseCustomToken)
                        .then(() => {
                            if (!cancelled) setAuthState('verified');
                        });
                } else {
                    setAuthState('denied');
                }
            })
            .catch(() => {
                if (!cancelled) setAuthState('denied');
            });

        return () => {
            cancelled = true;
        };
    }, [adminSession]);

    // Subscribe to live Firestore class roster only after session verification passes
    useEffect(() => {
        if (authState !== 'verified' || !classCode) return;

        const applyTeams = (updatedTeams) => {
            setTeams(updatedTeams);
            setLoading(false);
        };

        const unsubscribe = FirebaseService.subscribeToClass(classCode, applyTeams);
        const refreshFromServer = () => {
            if (document.visibilityState === 'visible' && typeof FirebaseService.fetchClassFromServer === 'function') {
                FirebaseService.fetchClassFromServer(classCode).then(applyTeams).catch(() => {});
            }
        };
        const timer = window.setInterval(refreshFromServer, 6000);
        window.addEventListener('focus', refreshFromServer);
        document.addEventListener('visibilitychange', refreshFromServer);

        return () => {
            window.clearInterval(timer);
            window.removeEventListener('focus', refreshFromServer);
            document.removeEventListener('visibilitychange', refreshFromServer);
            if (typeof unsubscribe === 'function') unsubscribe();
        };
    }, [authState, classCode]);

    if (authState === 'verifying') {
        return (
            <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
                <div className="surface-card rounded-2xl px-8 py-6 text-center">
                    <p className="text-base font-medium text-[#1C1B18]">Verifying instructor session</p>
                    <p className="font-mono text-xs text-[#7A746A] mt-1">Checking signed admin token</p>
                </div>
            </div>
        );
    }

    if (authState === 'denied') {
        return (
            <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
                <div className="surface-card rounded-2xl p-8 max-w-md w-full text-center space-y-4">
                    <div className="w-11 h-11 rounded-xl bg-[#FCEAE8] text-[#C23B32] flex items-center justify-center mx-auto">
                        <Icon name="lock" size={20} />
                    </div>
                    <h1 className="font-display text-2xl font-medium text-[#1C1B18]">Admin session required</h1>
                    <p className="text-sm text-[#57524A]">
                        Your instructor session token is missing or expired. Re-verify your instructor PIN to manage this class.
                    </p>
                    <button
                        type="button"
                        onClick={onSessionInvalid || onBack}
                        className="w-full py-2.5 rounded-xl bg-[#1C1B18] hover:bg-[#32302B] text-white text-sm font-medium"
                    >
                        Return to instructor verification
                    </button>
                </div>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
                <div className="surface-card rounded-2xl px-8 py-6 text-center">
                    <p className="text-base font-medium text-[#1C1B18]">Loading classroom telemetry</p>
                    <p className="font-mono text-xs text-[#7A746A] mt-1">Class {classCode}</p>
                </div>
            </div>
        );
    }

    // Enrich teams with composite evaluation metrics
    const enrichedTeams = teams.map((team) => {
        const gs = team.gameState || createInitialGameState();
        const perf = evaluateTeamPerformance(gs);
        const nw = (gs.financials && gs.financials.netWorth) || 100000;
        return {
            ...team,
            metrics: {
                netWorth: nw,
                delta: nw - 100000,
                compositeScore: perf.compositeScore,
                grade: perf.grade,
                serviceLevel: perf.serviceLevel,
                avgAccuracy: perf.avgAccuracy,
                totalTurns: getGameTotalTurns(gs),
                advisorMode: (gs.settings && gs.settings.advisorMode) || 'guided'
            }
        };
    });

    const sortedTeams = [...enrichedTeams].sort((a, b) => {
        if (sortBy === 'score') return b.metrics.compositeScore - a.metrics.compositeScore || b.metrics.netWorth - a.metrics.netWorth;
        if (sortBy === 'service') return b.metrics.serviceLevel - a.metrics.serviceLevel || b.metrics.netWorth - a.metrics.netWorth;
        if (sortBy === 'progress') return (b.currentTurn || 0) - (a.currentTurn || 0) || b.metrics.netWorth - a.metrics.netWorth;
        return b.metrics.netWorth - a.metrics.netWorth;
    });

    const allStarted = teams.length > 0 && teams.every((t) => t.status !== 'waiting_for_instructor');
    const anyPaused = teams.some((t) => t.status === 'paused');
    const anyPlaying = teams.some((t) => t.status === 'playing');
    const completedCount = teams.filter((t) => t.status === 'completed').length;
    const avgNetWorth = enrichedTeams.length > 0
        ? Math.round(enrichedTeams.reduce((s, t) => s + t.metrics.netWorth, 0) / enrichedTeams.length)
        : 100000;
    const leader = sortedTeams[0] || null;
    const sampleSettings = enrichedTeams[0] && enrichedTeams[0].gameState && enrichedTeams[0].gameState.settings;
    const expiresMins = adminSession && adminSession.expiresAt
        ? Math.max(1, Math.round((adminSession.expiresAt - Date.now()) / 60000))
        : 0;

    const handleCopyCode = () => {
        navigator.clipboard.writeText(classCode).then(() => {
            setCopiedCode(true);
            setTimeout(() => setCopiedCode(false), 1800);
        });
    };

    const handleStartAll = () => {
        if (!window.confirm('Start the simulation for all seated teams? Empty teams will be deleted.')) return;
        FirebaseService.startClassGames(classCode, adminSession && adminSession.token)
            .then(() => setStatusMessage('All seated teams started simultaneously.'))
            .catch((err) => setStatusMessage('Failed to start teams: ' + err.message));
    };

    const handleTogglePause = () => {
        const shouldPause = !anyPaused;
        FirebaseService.setClassPaused(classCode, shouldPause, adminSession && adminSession.token)
            .then((count) =>
                setStatusMessage(
                    shouldPause
                        ? `Paused ${count} active team${count === 1 ? '' : 's'} for class discussion.`
                        : `Resumed ${count} paused team${count === 1 ? '' : 's'}.`
                )
            )
            .catch((err) => setStatusMessage('Failed to update pause state: ' + err.message));
    };

    const handleCleanup = () => {
        if (!window.confirm('Permanently delete all other multiplayer sessions in Firestore except this class?')) return;
        FirebaseService.cleanupOldSessions(classCode, adminSession && adminSession.token)
            .then((count) => setStatusMessage(`Removed ${count} inactive session${count === 1 ? '' : 's'}.`))
            .catch((err) => setStatusMessage('Cleanup failed: ' + err.message));
    };

    const handleExportCsv = () => {
        const headers = [
            'Rank', 'Team', 'RoomCode', 'Status', 'Round', 'TotalRounds',
            'NetWorth', 'CompositeScore', 'Grade', 'ServiceLevelPct', 'ForecastAccuracyPct',
            'SalesPlayer', 'ProductionPlayer', 'PurchasingPlayer', 'LogisticsPlayer'
        ];
        const escapeCsv = (val) => {
            const raw = String(val === undefined || val === null ? '' : val);
            // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) on non-numeric strings
            const isPlainNumber = typeof val === 'number' || /^-?\d+(\.\d+)?$/.test(raw.trim());
            const safe = (!isPlainNumber && /^[=+\-@\t\r]/.test(raw)) ? `'${raw}` : raw;
            return `"${safe.replace(/"/g, '""')}"`;
        };
        const rows = sortedTeams.map((t, idx) => {
            const p = t.players || {};
            return [
                idx + 1,
                t.teamName,
                t.roomCode,
                t.status,
                t.currentTurn || 0,
                t.metrics.totalTurns,
                t.metrics.netWorth,
                t.metrics.compositeScore,
                t.metrics.grade.letter,
                (t.metrics.serviceLevel * 100).toFixed(1),
                (t.metrics.avgAccuracy * 100).toFixed(1),
                p.sales ? p.sales.name : '',
                p.production ? p.production.name : '',
                p.purchasing ? p.purchasing.name : '',
                p.logistics ? p.logistics.name : ''
            ].map(escapeCsv).join(',');
        });

        const csv = [headers.join(','), ...rows].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `label-co-class-${classCode}-leaderboard.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setStatusMessage(`Exported ${sortedTeams.length} teams to CSV.`);
    };

    return (
        <div className="min-h-screen board-grid-bg px-4 sm:px-6 lg:px-8 py-6">
            <div className="max-w-7xl mx-auto space-y-5 animate-enter">
                {/* Secure Instructor Command Header */}
                <header className="bg-[#1C1B18] text-[#F4F1EA] rounded-2xl p-6 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-5">
                    <div>
                        <div className="flex items-center gap-3 flex-wrap">
                            <BrandMark size={28} />
                            <h1 className="font-display text-2xl font-medium text-white">Instructor command &amp; leaderboard</h1>
                            <button
                                type="button"
                                onClick={handleCopyCode}
                                title="Copy class code"
                                className="stamp-badge inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-md bg-[#C84B24] hover:bg-[#A93D1B] text-white transition-colors"
                            >
                                <span>Class {classCode}</span>
                                <Icon name={copiedCode ? 'check' : 'copy'} size={13} />
                            </button>
                            <span className="stamp-badge text-xs px-2.5 py-1 rounded-md bg-white/10 text-[#4CC38A]">
                                Verified · {Math.floor(expiresMins / 60)}h {expiresMins % 60}m left
                            </span>
                        </div>
                        <p className="text-sm text-[#A69F93] mt-1.5">
                            Shared seed <span className="font-mono text-white">{classCode}</span>
                            {sampleSettings ? ` · ${sampleSettings.totalTurns} rounds · ${sampleSettings.advisorMode === 'challenge' ? 'Challenge mode' : 'Guided advisors'} · Events ${sampleSettings.eventsEnabled ? 'On' : 'Off'}` : ''}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {!allStarted && (
                            <button
                                type="button"
                                onClick={handleStartAll}
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E7E4E] hover:bg-[#17653E] text-white text-xs font-medium transition-colors"
                            >
                                <Icon name="play" size={14} />
                                <span>Start all teams</span>
                            </button>
                        )}
                        {(anyPlaying || anyPaused) && (
                            <button
                                type="button"
                                onClick={handleTogglePause}
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B86B11] hover:bg-[#99580D] text-white text-xs font-medium transition-colors"
                            >
                                <Icon name={anyPaused ? 'play' : 'lock'} size={14} />
                                <span>{anyPaused ? 'Resume class' : 'Pause class'}</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handleExportCsv}
                            disabled={teams.length === 0}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#F4F1EA] text-xs font-medium transition-colors"
                        >
                            <Icon name="printer" size={14} />
                            <span>Export CSV</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleCleanup}
                            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-[#C23B32] text-[#F4F1EA] text-xs font-medium transition-colors"
                        >
                            <Icon name="trash" size={14} />
                            <span>Clean DB</span>
                        </button>
                        <button
                            type="button"
                            onClick={onSignOut || onBack}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#D8D1C4] text-xs font-medium transition-colors"
                        >
                            <Icon name="lock" size={13} />
                            <span>Lock</span>
                        </button>
                    </div>
                </header>

                {statusMessage && (
                    <div className="px-4 py-3 rounded-xl bg-[#E8F5EE] border border-[#1E7E4E]/25 flex items-center justify-between text-sm text-[#145836]">
                        <span>{statusMessage}</span>
                        <button type="button" onClick={() => setStatusMessage('')} className="text-xs font-medium underline">Dismiss</button>
                    </div>
                )}

                {/* Class Overview KPI Strip */}
                <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="surface-card rounded-xl px-4 py-3.5">
                        <p className="text-xs text-[#7A746A]">Active teams</p>
                        <p className="font-mono text-2xl font-medium text-[#1C1B18] tabular-nums mt-0.5">{teams.length}</p>
                    </div>
                    <div className="surface-card rounded-xl px-4 py-3.5">
                        <p className="text-xs text-[#7A746A]">Leading team</p>
                        <p className="font-display text-base font-medium text-[#1C1B18] truncate mt-0.5">
                            {leader ? `${leader.teamName} (₺${leader.metrics.netWorth.toLocaleString()})` : '—'}
                        </p>
                    </div>
                    <div className="surface-card rounded-xl px-4 py-3.5">
                        <p className="text-xs text-[#7A746A]">Class average net worth</p>
                        <p className={`font-mono text-2xl font-medium tabular-nums mt-0.5 ${avgNetWorth >= 100000 ? 'text-[#1E7E4E]' : 'text-[#C23B32]'}`}>
                            ₺{avgNetWorth.toLocaleString()}
                        </p>
                    </div>
                    <div className="surface-card rounded-xl px-4 py-3.5">
                        <p className="text-xs text-[#7A746A]">Finished campaigns</p>
                        <p className="font-mono text-2xl font-medium text-[#1C1B18] tabular-nums mt-0.5">
                            {completedCount} <span className="text-sm text-[#7A746A]">/ {teams.length}</span>
                        </p>
                    </div>
                </section>

                {/* Sort Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-base font-medium text-[#1C1B18]">
                        Live team standings
                    </h2>
                    <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-[#7A746A] mr-1">Rank by:</span>
                        {[
                            { id: 'netWorth', label: 'Net worth' },
                            { id: 'score', label: 'Composite score' },
                            { id: 'service', label: 'Service level' },
                            { id: 'progress', label: 'Round' }
                        ].map((opt) => (
                            <button
                                key={opt.id}
                                type="button"
                                onClick={() => setSortBy(opt.id)}
                                className={`px-3 py-1.5 rounded-lg transition-colors ${
                                    sortBy === opt.id
                                        ? 'bg-[#1C1B18] text-[#F4F1EA] font-medium'
                                        : 'bg-[#EBE5D9] text-[#57524A] hover:bg-[#DFD7C8]'
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Leaderboard Table */}
                {sortedTeams.length === 0 ? (
                    <div className="surface-card rounded-2xl p-12 text-center">
                        <p className="font-display text-lg font-medium text-[#1C1B18]">No active teams</p>
                        <p className="text-sm text-[#7A746A] mt-1">Teams will appear here once generated for this class.</p>
                    </div>
                ) : (
                    <div className="surface-card rounded-2xl overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-sm">
                                <thead>
                                    <tr className="border-b border-[#1C1B18]/10 bg-[#F4F1EA] text-xs text-[#57524A]">
                                        <th className="py-3.5 px-4 font-medium">Rank</th>
                                        <th className="py-3.5 px-4 font-medium">Team</th>
                                        <th className="py-3.5 px-4 font-medium">Status &amp; turn sync</th>
                                        <th className="py-3.5 px-4 font-medium text-right">Net worth</th>
                                        <th className="py-3.5 px-4 font-medium text-right">Score / Grade</th>
                                        <th className="py-3.5 px-4 font-medium text-right">Service / Acc</th>
                                        <th className="py-3.5 px-4 font-medium">Roster</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#1C1B18]/10">
                                    {sortedTeams.map((team, index) => {
                                        const p = team.players || {};
                                        const subs = team.submissions || {};
                                        const m = team.metrics;
                                        const isExpanded = expandedRoom === team.roomCode;
                                        const gs = team.gameState || {};

                                        return (
                                            <React.Fragment key={team.roomCode}>
                                                <tr
                                                    onClick={() => setExpandedRoom(isExpanded ? null : team.roomCode)}
                                                    className={`cursor-pointer transition-colors ${isExpanded ? 'bg-[#FDF7F4]' : 'hover:bg-[#F4F1EA]/70'}`}
                                                >
                                                    <td className="py-3.5 px-4 font-mono tabular-nums">
                                                        <span className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-medium ${
                                                            index === 0
                                                                ? 'bg-[#C84B24] text-white'
                                                                : index === 1
                                                                    ? 'bg-[#1C1B18] text-white'
                                                                    : index === 2
                                                                        ? 'bg-[#B86B11] text-white'
                                                                        : 'bg-[#EBE5D9] text-[#57524A]'
                                                        }`}>
                                                            {index + 1}
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 px-4">
                                                        <p className="font-medium text-[#1C1B18]">{team.teamName}</p>
                                                        <p className="font-mono text-xs text-[#7A746A]">{team.roomCode}</p>
                                                    </td>
                                                    <td className="py-3.5 px-4">
                                                        <div className="flex flex-col gap-1.5">
                                                            <span className={`stamp-badge inline-block w-fit text-xs px-2 py-0.5 rounded-md ${
                                                                team.status === 'waiting_for_instructor'
                                                                    ? 'bg-[#FDF3E3] text-[#B4690E]'
                                                                    : team.status === 'paused'
                                                                        ? 'bg-[#FCEAE8] text-[#C23B32]'
                                                                        : team.status === 'voting'
                                                                            ? 'bg-[#EAF1FA] text-[#265C9B]'
                                                                            : team.status === 'completed'
                                                                                ? 'bg-[#1C1B18] text-white'
                                                                                : 'bg-[#E8F5EE] text-[#1E7E4E]'
                                                            }`}>
                                                                {team.status === 'waiting_for_instructor'
                                                                    ? 'Waiting'
                                                                    : team.status === 'paused'
                                                                        ? `Paused · R${team.currentTurn}`
                                                                        : team.status === 'voting'
                                                                            ? `Voting · R${team.currentTurn}`
                                                                            : team.status === 'completed'
                                                                                ? 'Finished'
                                                                                : `R${team.currentTurn} / ${m.totalTurns}`}
                                                            </span>
                                                            {team.status === 'playing' && (
                                                                <div className="flex items-center gap-1 text-[10px] font-mono">
                                                                    {MULTIPLAYER_ROLES.map((r) => (
                                                                        <span
                                                                            key={r}
                                                                            title={`${ROLE_LABELS[r].name}: ${subs[r] ? 'Submitted' : 'Working'}`}
                                                                            className={`px-1 rounded ${subs[r] ? 'bg-[#1E7E4E] text-white' : 'bg-[#EBE5D9] text-[#7A746A]'}`}
                                                                        >
                                                                            {ROLE_LABELS[r].shortCode}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                                                        <p className={`font-medium ${m.netWorth >= 100000 ? 'text-[#1E7E4E]' : 'text-[#C23B32]'}`}>
                                                            ₺{m.netWorth.toLocaleString()}
                                                        </p>
                                                        <p className="text-[11px] text-[#7A746A]">
                                                            {m.delta >= 0 ? '+' : ''}₺{m.delta.toLocaleString()}
                                                        </p>
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                                                        <span className="text-xs text-[#57524A] mr-2">{m.compositeScore}/100</span>
                                                        <span
                                                            className="inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-semibold text-white"
                                                            style={{ backgroundColor: m.grade.color }}
                                                        >
                                                            {m.grade.letter}
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right font-mono text-xs text-[#57524A] tabular-nums">
                                                        <p>{(m.serviceLevel * 100).toFixed(0)}% svc</p>
                                                        <p className="text-[#7A746A]">{(m.avgAccuracy * 100).toFixed(0)}% acc</p>
                                                    </td>
                                                    <td className="py-3.5 px-4">
                                                        <div className="flex items-center gap-1.5">
                                                            {MULTIPLAYER_ROLES.map((r) => {
                                                                const info = ROLE_LABELS[r];
                                                                const player = p[r];
                                                                return (
                                                                    <span
                                                                        key={r}
                                                                        title={player ? `${info.name}: ${player.name}` : `${info.name}: Empty`}
                                                                        className={`w-7 h-7 rounded-md flex items-center justify-center font-mono text-[11px] font-medium ${
                                                                            player ? 'text-white' : 'bg-[#EBE5D9] text-[#7A746A]'
                                                                        }`}
                                                                        style={player ? { backgroundColor: info.accent } : undefined}
                                                                    >
                                                                        {info.shortCode}
                                                                    </span>
                                                                );
                                                            })}
                                                        </div>
                                                    </td>
                                                </tr>

                                                {isExpanded && (
                                                    <tr className="bg-[#F4F1EA]/80">
                                                        <td colSpan={7} className="px-6 py-4">
                                                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                                                                <div className="p-3 rounded-xl bg-[#FDFBF7] border border-[#1C1B18]/10">
                                                                    <p className="text-[#7A746A]">Inventory (Box / Lbl / FG)</p>
                                                                    <p className="font-mono font-medium text-[#1C1B18] mt-1 tabular-nums">
                                                                        {(gs.inventory && gs.inventory.boxes) || 0} / {(gs.inventory && gs.inventory.labels) || 0} / {(gs.inventory && gs.inventory.finishedProducts) || 0}
                                                                    </p>
                                                                </div>
                                                                <div className="p-3 rounded-xl bg-[#FDFBF7] border border-[#1C1B18]/10">
                                                                    <p className="text-[#7A746A]">Capacity &amp; Fleet</p>
                                                                    <p className="font-mono font-medium text-[#1C1B18] mt-1 tabular-nums">
                                                                        {(gs.capacity || 0).toLocaleString()}u · {((gs.logistics && gs.logistics.ownedFleet) || []).length} trucks
                                                                    </p>
                                                                </div>
                                                                <div className="p-3 rounded-xl bg-[#FDFBF7] border border-[#1C1B18]/10">
                                                                    <p className="text-[#7A746A]">Active investment</p>
                                                                    <p className="font-medium text-[#1C1B18] mt-1 truncate">
                                                                        {(gs.investment && gs.investment.activeInvestment && gs.investment.activeInvestment.name) || 'None'}
                                                                    </p>
                                                                </div>
                                                                <div className="p-3 rounded-xl bg-[#FDFBF7] border border-[#1C1B18]/10">
                                                                    <p className="text-[#7A746A]">Crises suffered</p>
                                                                    <p className="font-mono font-medium text-[#1C1B18] mt-1 tabular-nums">
                                                                        {(gs.crisisLog || []).length} events
                                                                    </p>
                                                                </div>
                                                                <div className="p-3 rounded-xl bg-[#FDFBF7] border border-[#1C1B18]/10">
                                                                    <p className="text-[#7A746A]">Seated students</p>
                                                                    <p className="text-[#1C1B18] mt-1 truncate">
                                                                        {MULTIPLAYER_ROLES.map((r) => p[r] && p[r].name).filter(Boolean).join(', ') || 'None'}
                                                                    </p>
                                                                </div>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </React.Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
