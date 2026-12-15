// Class Lobby Screen — Students browse pre-created teams and claim a department seat
function ClassLobbyScreen({ classCode, onTeamJoined, onBack }) {
    const [teams, setTeams] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedTeam, setSelectedTeam] = useState(null);
    const [playerName, setPlayerName] = useState('');
    const [joinLoading, setJoinLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!classCode) return;
        let cancelled = false;
        const applyTeams = (updatedTeams) => {
            if (cancelled) return;
            const sorted = [...updatedTeams].sort((a, b) =>
                String(a.teamName || '').localeCompare(String(b.teamName || ''), undefined, { numeric: true })
            );
            setTeams(sorted);
            setSelectedTeam((prev) => (prev ? sorted.find((t) => t.roomCode === prev.roomCode) || null : null));
            setLoading(false);
        };

        const loadRoster = () => {
            FirebaseService.fetchClassRoster(classCode)
                .then(applyTeams)
                .catch((err) => {
                    if (!cancelled) {
                        setError((err && err.message) || 'Failed to load class roster');
                        setLoading(false);
                    }
                });
        };

        loadRoster();
        const timer = window.setInterval(() => {
            if (document.visibilityState === 'visible') loadRoster();
        }, 4000);
        const onVisible = () => {
            if (document.visibilityState === 'visible') loadRoster();
        };
        window.addEventListener('focus', onVisible);
        document.addEventListener('visibilitychange', onVisible);

        return () => {
            cancelled = true;
            window.clearInterval(timer);
            window.removeEventListener('focus', onVisible);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [classCode]);

    const handleJoinTeam = (role) => {
        if (!playerName.trim()) { setError('Enter your name first'); return; }
        setJoinLoading(true);
        setError('');

        FirebaseService.joinSession(selectedTeam.roomCode, playerName.trim(), role, false, classCode)
            .then((res) => {
                if (res.success) {
                    onTeamJoined({
                        roomCode: selectedTeam.roomCode,
                        role,
                        playerName: playerName.trim(),
                        isInstructor: false,
                        classCode
                    });
                } else if (res.isTaken) {
                    const confirmForce = window.confirm(
                        `This role is currently held by ${res.currentName}. Rejoin using the exact same name to reclaim your seat?`
                    );
                    if (confirmForce) {
                        FirebaseService.joinSession(selectedTeam.roomCode, playerName.trim(), role, true, classCode)
                            .then((forceRes) => {
                                if (forceRes.success) {
                                    onTeamJoined({
                                        roomCode: selectedTeam.roomCode,
                                        role,
                                        playerName: playerName.trim(),
                                        isInstructor: false,
                                        classCode
                                    });
                                } else {
                                    setError(forceRes.error);
                                }
                                setJoinLoading(false);
                            });
                    } else {
                        setJoinLoading(false);
                    }
                } else {
                    setError(res.error);
                    setJoinLoading(false);
                }
            })
            .catch((err) => {
                setError('Failed to join: ' + err.message);
                setJoinLoading(false);
            });
    };

    if (loading) {
        return (
            <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
                <div className="surface-card rounded-2xl px-8 py-6 text-center">
                    <p className="text-base font-medium text-[#1C1B18]">Loading class roster</p>
                    <p className="text-xs font-mono text-[#7A746A] mt-1">Code {classCode}</p>
                </div>
            </div>
        );
    }

    if (teams.length === 0) {
        return (
            <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
                <div className="surface-card rounded-2xl p-8 max-w-md w-full text-center space-y-4">
                    <h2 className="font-display text-2xl font-medium text-[#1C1B18]">Class not found</h2>
                    <p className="text-sm text-[#57524A]">
                        No active teams were found for code <span className="font-mono font-medium text-[#1C1B18]">{classCode}</span>.
                    </p>
                    <button
                        type="button"
                        onClick={onBack}
                        className="w-full py-2.5 rounded-xl bg-[#1C1B18] text-white text-sm font-medium hover:bg-[#32302B]"
                    >
                        Return to lobby
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen board-grid-bg px-4 sm:px-6 lg:px-8 py-6">
            <div className="max-w-6xl mx-auto space-y-6 animate-enter">
                <header className="surface-card rounded-2xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                        <BrandMark size={30} />
                        <div>
                            <h1 className="font-display text-xl font-medium text-[#1C1B18]">Class lobby</h1>
                            <p className="text-xs text-[#7A746A]">
                                Class code <span className="font-mono font-medium text-[#1C1B18]">{classCode}</span> · {teams.length} teams
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onBack}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#EBE5D9] text-[#1C1B18] text-sm font-medium hover:bg-[#DFD7C8]"
                    >
                        <Icon name="arrowLeft" size={15} />
                        <span>Leave class</span>
                    </button>
                </header>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4 content-start">
                        {teams.map((team) => {
                            const p = team.players || {};
                            const filledCount = MULTIPLAYER_ROLES.filter((r) => Boolean(p[r])).length;
                            const isSelected = selectedTeam && selectedTeam.roomCode === team.roomCode;

                            return (
                                <button
                                    key={team.roomCode}
                                    type="button"
                                    onClick={() => { setSelectedTeam(team); setError(''); }}
                                    className={`surface-card rounded-2xl p-5 text-left transition-[border-color,background-color] duration-150 ${
                                        isSelected
                                            ? 'border-[#C84B24] ring-1 ring-[#C84B24] bg-[#FDF7F4]'
                                            : 'hover:border-[#1C1B18]/35'
                                    }`}
                                >
                                    <div className="flex items-start justify-between gap-2 mb-4">
                                        <div>
                                            <h3 className="font-display text-base font-medium text-[#1C1B18]">{team.teamName}</h3>
                                            <p className="font-mono text-xs text-[#7A746A]">{team.roomCode}</p>
                                        </div>
                                        <span className={`stamp-badge text-[11px] px-2 py-0.5 rounded-md ${
                                            team.status === 'playing'
                                                ? 'bg-[#E8F5EE] text-[#1E7E4E]'
                                                : filledCount === 4
                                                    ? 'bg-[#EBE5D9] text-[#57524A]'
                                                    : 'bg-[#FDF3E3] text-[#B4690E]'
                                        }`}>
                                            {team.status === 'playing'
                                                ? 'In play'
                                                : filledCount === 4
                                                    ? 'Full'
                                                    : `${4 - filledCount} open`}
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        {MULTIPLAYER_ROLES.map((r) => {
                                            const info = ROLE_LABELS[r];
                                            const seated = Boolean(p[r]);
                                            return (
                                                <span
                                                    key={r}
                                                    title={seated ? `${info.name}: ${p[r].name}` : `${info.name}: Open`}
                                                    className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono text-[11px] font-medium ${
                                                        seated
                                                            ? 'text-white'
                                                            : 'bg-[#EBE5D9] text-[#7A746A]'
                                                    }`}
                                                    style={seated ? { backgroundColor: info.accent } : undefined}
                                                >
                                                    {info.shortCode}
                                                </span>
                                            );
                                        })}
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    <div className="lg:col-span-4">
                        <div className="surface-card rounded-2xl p-6 sticky top-6">
                            {!selectedTeam ? (
                                <div className="py-10 text-center space-y-2">
                                    <div className="w-10 h-10 rounded-xl bg-[#EBE5D9] text-[#57524A] flex items-center justify-center mx-auto">
                                        <Icon name="users" size={18} />
                                    </div>
                                    <p className="text-sm font-medium text-[#1C1B18]">Select a team</p>
                                    <p className="text-xs text-[#7A746A]">Choose any team card on the left to pick your department role.</p>
                                </div>
                            ) : (
                                <div className="space-y-5">
                                    <div>
                                        <h3 className="font-display text-lg font-medium text-[#1C1B18]">{selectedTeam.teamName}</h3>
                                        <p className="font-mono text-xs text-[#7A746A]">Room {selectedTeam.roomCode}</p>
                                    </div>

                                    {selectedTeam.status === 'playing' && (
                                        <div className="p-3 rounded-xl bg-[#FDF3E3] border border-[#B4690E]/25 text-xs text-[#7A4406]">
                                            This team is already playing. Reclaim your seat using your original name if you disconnected.
                                        </div>
                                    )}

                                    <div>
                                        <label className="block text-xs font-medium text-[#57524A] mb-1.5">Your name</label>
                                        <input
                                            type="text"
                                            value={playerName}
                                            onChange={(e) => setPlayerName(e.target.value)}
                                            className="w-full rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/15 px-3.5 py-2.5 text-sm text-[#1C1B18]"
                                            placeholder="Enter your name"
                                            maxLength={20}
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <p className="text-xs font-medium text-[#57524A]">Select department</p>
                                        {MULTIPLAYER_ROLES.map((role) => {
                                            const info = ROLE_LABELS[role];
                                            const holder = selectedTeam.players && selectedTeam.players[role];
                                            return (
                                                <button
                                                    key={role}
                                                    type="button"
                                                    onClick={() => handleJoinTeam(role)}
                                                    disabled={joinLoading}
                                                    className="w-full p-3 rounded-xl border border-[#1C1B18]/10 bg-[#F4F1EA] hover:border-[#1C1B18]/35 flex items-center gap-3 text-left transition-colors"
                                                >
                                                    <span
                                                        className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                                                        style={{ backgroundColor: info.accent }}
                                                    >
                                                        <Icon name={info.iconKey} size={15} />
                                                    </span>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-medium text-[#1C1B18]">{info.name}</p>
                                                        <p className={`text-xs truncate ${holder ? 'text-[#B4690E]' : 'text-[#1E7E4E]'}`}>
                                                            {holder ? `Held by ${holder.name} (click to reclaim)` : 'Available'}
                                                        </p>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {error && (
                                        <p className="text-xs text-[#C23B32] font-medium">{error}</p>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
