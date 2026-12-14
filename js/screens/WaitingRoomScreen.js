// Waiting Room Screen — 4-seat roster before launching an independent or class game
function WaitingRoomScreen({ roomCode, playerName, role, isInstructor, isIndependent, onGameStart, onBack }) {
    const [session, setSession] = useState(null);
    const [copied, setCopied] = useState(false);

    useEffect(function () {
        var unsubscribe = FirebaseService.subscribeToSession(roomCode, function (data) {
            setSession(data);
            if (data.status === 'playing') {
                onGameStart(data.gameState);
            }
        });
        return function () {
            if (unsubscribe) unsubscribe();
        };
    }, [roomCode]);

    const handleCopy = () => {
        navigator.clipboard.writeText(roomCode).then(function () {
            setCopied(true);
            setTimeout(function () { setCopied(false); }, 2000);
        });
    };

    const handleStart = () => {
        FirebaseService.startGame(roomCode);
    };

    const players = (session && session.players) || { sales: null, production: null, purchasing: null, logistics: null };
    const allRolesFilled = MULTIPLAYER_ROLES.every(function (r) { return players[r] !== null; });

    return (
        <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
            <div className="surface-card rounded-2xl p-8 max-w-lg w-full space-y-6 animate-enter">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <BrandMark size={26} />
                        <span className="font-display font-medium text-sm text-[#1C1B18]">Waiting room</span>
                    </div>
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

                {/* Room Code */}
                <div className="p-5 rounded-xl bg-[#1C1B18] text-[#F4F1EA] flex items-center justify-between gap-4">
                    <div>
                        <p className="text-xs text-[#A69F93]">Room code</p>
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
                                <p className={`text-xs ${joined ? 'text-[#1E7E4E] font-medium' : 'text-[#7A746A]'}`}>
                                    {joined ? player.name : 'Open seat'}
                                </p>
                            </div>
                        );
                    })}
                </div>

                {/* Launch Controls */}
                {(isInstructor || isIndependent) ? (
                    <button
                        type="button"
                        onClick={handleStart}
                        disabled={!allRolesFilled}
                        className={`w-full py-3.5 rounded-xl font-medium text-sm transition-colors ${
                            allRolesFilled
                                ? 'bg-[#C84B24] hover:bg-[#A93D1B] text-white'
                                : 'bg-[#DFD7C8] text-[#7A746A] cursor-not-allowed'
                        }`}
                    >
                        {allRolesFilled ? 'Start simulation' : 'Waiting for all 4 roles to be filled'}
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
