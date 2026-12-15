// Waiting Room Screen — Single-source-of-truth 4-seat roster with live sync recovery
function WaitingRoomScreen({
    roomCode,
    playerName,
    role,
    isInstructor,
    isIndependent,
    sessionData,
    onSyncNow,
    onGameStart,
    onBack
}) {
    const [copied, setCopied] = useState(false);
    const [starting, setStarting] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [actionError, setActionError] = useState('');

    // Trigger an immediate server sync on mount so the roster is always fresh
    useEffect(function () {
        if (typeof onSyncNow === 'function') {
            onSyncNow();
        }
    }, [roomCode]);

    useEffect(function () {
        if (sessionData && sessionData.status === 'playing' && typeof onGameStart === 'function') {
            onGameStart(sessionData.gameState);
        }
    }, [sessionData && sessionData.status]);

    const handleCopy = () => {
        navigator.clipboard.writeText(roomCode).then(function () {
            setCopied(true);
            setTimeout(function () { setCopied(false); }, 2000);
        });
    };

    const handleManualSync = () => {
        if (typeof onSyncNow !== 'function' || syncing) return;
        setSyncing(true);
        Promise.resolve(onSyncNow()).finally(function () {
            setTimeout(function () { setSyncing(false); }, 350);
        });
    };

    const handleStart = () => {
        if (starting) return;
        setStarting(true);
        setActionError('');
        FirebaseService.startGame(roomCode).catch(function (err) {
            setStarting(false);
            setActionError((err && err.message) || 'Failed to launch simulation.');
        });
    };

    const players = (sessionData && sessionData.players) || { sales: null, production: null, purchasing: null, logistics: null };
    const filledCount = MULTIPLAYER_ROLES.filter(function (r) { return players[r] !== null; }).length;
    const allRolesFilled = filledCount === MULTIPLAYER_ROLES.length;

    return (
        <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
            <div className="surface-card rounded-2xl p-8 max-w-lg w-full space-y-6 animate-enter">
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <BrandMark size={26} />
                        <div>
                            <span className="font-display font-medium text-sm text-[#1C1B18] block leading-tight">
                                {sessionData && sessionData.teamName ? sessionData.teamName : 'Waiting room'}
                            </span>
                            <span className="font-mono text-[11px] text-[#7A746A] tabular-nums">
                                {filledCount} / 4 roles seated
                            </span>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {onSyncNow && (
                            <button
                                type="button"
                                onClick={handleManualSync}
                                disabled={syncing}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4F1EA] border border-[#1C1B18]/10 text-[#57524A] hover:text-[#1C1B18] text-xs font-medium transition-colors"
                            >
                                <Icon name="refresh" size={13} />
                                <span>{syncing ? 'Syncing' : 'Refresh'}</span>
                            </button>
                        )}
                        {onBack && (
                            <button
                                type="button"
                                onClick={onBack}
                                className="px-3.5 py-1.5 rounded-lg bg-[#EBE5D9] text-[#57524A] text-xs font-medium hover:text-[#C23B32]"
                            >
                                Leave
                            </button>
                        )}
                    </div>
                </div>

                {/* Room Code */}
                <div className="p-5 rounded-xl bg-[#1C1B18] text-[#F4F1EA] flex items-center justify-between gap-4">
                    <div>
                        <p className="text-xs text-[#A69F93]">
                            {sessionData && sessionData.classCode ? `Class ${sessionData.classCode} · Room code` : 'Room code'}
                        </p>
                        <p className="font-mono text-3xl font-medium tracking-[0.18em] text-white mt-0.5">
                            {roomCode}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors"
                    >
                        <Icon name={copied ? 'check' : 'copy'} size={14} />
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                </div>

                {/* 4-Seat Grid */}
                <div className="grid grid-cols-2 gap-3">
                    {MULTIPLAYER_ROLES.map(function (r) {
                        var info = ROLE_LABELS[r];
                        var player = players[r];
                        var joined = player !== null;

                        return (
                            <div
                                key={r}
                                className={`p-4 rounded-xl border ${
                                    joined
                                        ? 'border-[#1E7E4E]/35 bg-[#E8F5EE]/70'
                                        : 'border-[#1C1B18]/10 bg-[#F4F1EA]'
                                }`}
                            >
                                <div className="flex items-center gap-2.5 mb-2">
                                    <span
                                        className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
                                        style={{ backgroundColor: joined ? info.accent : '#A69F93' }}
                                    >
                                        <Icon name={info.iconKey} size={14} />
                                    </span>
                                    <span className="font-display text-sm font-medium text-[#1C1B18]">{info.name}</span>
                                </div>
                                <p className={`text-xs truncate ${joined ? 'text-[#1E7E4E] font-medium' : 'text-[#7A746A]'}`}>
                                    {joined ? player.name : 'Open seat'}
                                </p>
                            </div>
                        );
                    })}
                </div>

                {actionError && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-[#FCEAE8] border border-[#C23B32]/25 text-xs text-[#8F241D]">
                        {actionError}
                    </div>
                )}

                {/* Launch Controls */}
                {(isInstructor || isIndependent) ? (
                    <button
                        type="button"
                        onClick={handleStart}
                        disabled={!allRolesFilled || starting}
                        className={`w-full py-3.5 rounded-xl font-medium text-sm transition-colors ${
                            allRolesFilled && !starting
                                ? 'bg-[#C84B24] hover:bg-[#A93D1B] text-white'
                                : 'bg-[#DFD7C8] text-[#7A746A] cursor-not-allowed'
                        }`}
                    >
                        {starting
                            ? 'Launching simulation...'
                            : allRolesFilled
                                ? 'Start simulation'
                                : `Waiting for all 4 roles to be filled (${filledCount}/4)`}
                    </button>
                ) : (
                    <div className="p-3.5 rounded-xl bg-[#F4F1EA] text-center text-xs text-[#57524A]">
                        Waiting for your instructor to start the class simulation
                    </div>
                )}

                <p className="text-center text-xs text-[#7A746A]">
                    Signed in as <span className="font-medium text-[#1C1B18]">{playerName}</span>
                    {!isInstructor && ROLE_LABELS[role] ? ` · ${ROLE_LABELS[role].name}` : ''}
                </p>
            </div>
        </div>
    );
}
