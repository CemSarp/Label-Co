// Waiting For Players Screen — Synchronized round submission tracker
function WaitingForPlayersScreen({ roomCode, role, currentTurn, onTurnAdvance }) {
    const [session, setSession] = useState(null);
    const [advancing, setAdvancing] = useState(false);

    useEffect(function () {
        var unsubscribe = FirebaseService.subscribeToSession(roomCode, function (data) {
            setSession(data);

            if (data.status === 'completed') {
                onTurnAdvance(data.gameState, data.currentTurn, true);
                return;
            }

            if (data.currentTurn > currentTurn) {
                onTurnAdvance(data.gameState, data.currentTurn, false);
                return;
            }
        });
        return function () {
            if (unsubscribe) unsubscribe();
        };
    }, [roomCode, currentTurn]);

    useEffect(function () {
        if (!session || advancing) return;
        var subs = session.submissions || {};
        var allSubmitted = MULTIPLAYER_ROLES.every(function (r) { return subs[r] === true; });

        if (allSubmitted && role === 'sales') {
            setAdvancing(true);
            onTurnAdvance(session.gameState, currentTurn, false, true);
        }
    }, [session, advancing, role, currentTurn]);

    var subs = session ? (session.submissions || {}) : {};

    return (
        <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
            <div className="surface-card rounded-2xl p-8 max-w-md w-full space-y-6 animate-enter">
                <div>
                    <span className="stamp-badge text-xs px-2.5 py-0.5 rounded-md bg-[#EBE5D9] text-[#57524A]">
                        Room {roomCode} · Round {currentTurn}
                    </span>
                    <h2 className="font-display text-2xl font-medium text-[#1C1B18] mt-2">
                        Submission recorded
                    </h2>
                    <p className="text-sm text-[#57524A] mt-1">
                        Waiting for the remaining departments to submit their plans.
                    </p>
                </div>

                <div className="space-y-2.5">
                    {MULTIPLAYER_ROLES.map(function (r) {
                        var info = ROLE_LABELS[r];
                        var submitted = subs[r] === true;

                        return (
                            <div
                                key={r}
                                className={`flex items-center justify-between p-3.5 rounded-xl border ${
                                    submitted
                                        ? 'border-[#1E7E4E]/30 bg-[#E8F5EE]/70'
                                        : 'border-[#1C1B18]/10 bg-[#F4F1EA]'
                                }`}
                            >
                                <div className="flex items-center gap-3">
                                    <span
                                        className="w-8 h-8 rounded-lg flex items-center justify-center text-white"
                                        style={{ backgroundColor: submitted ? info.accent : '#A69F93' }}
                                    >
                                        <Icon name={info.iconKey} size={15} />
                                    </span>
                                    <span className="text-sm font-medium text-[#1C1B18]">{info.name}</span>
                                </div>
                                <span className={`stamp-badge text-xs ${submitted ? 'text-[#1E7E4E]' : 'text-[#7A746A]'}`}>
                                    {submitted ? 'Done' : 'Pending'}
                                </span>
                            </div>
                        );
                    })}
                </div>

                {advancing && (
                    <div className="p-3 rounded-xl bg-[#1C1B18] text-[#F4F1EA] text-center text-xs font-medium">
                        Resolving Round {currentTurn} results...
                    </div>
                )}
            </div>
        </div>
    );
}
