// Lobby Screen — Classroom Tournaments, Independent Rooms & Verified Instructor Hub
function LobbyScreen({
    adminSession,
    onAdminAuthenticated,
    onSessionReady,
    onJoinClass,
    onOpenExistingClass,
    onInstructorAccess,
    onBack
}) {
    const [view, setView] = useState('menu');
    const [name, setName] = useState('');
    const [roomCode, setRoomCode] = useState('');
    const [classCode, setClassCode] = useState('');
    const [existingClassCode, setExistingClassCode] = useState('');
    const [pin, setPin] = useState('');
    const [numTeams, setNumTeams] = useState(10);
    const [totalTurns, setTotalTurns] = useState(12);
    const [advisorMode, setAdvisorMode] = useState('guided');
    const [eventsEnabled, setEventsEnabled] = useState(true);
    const [selectedRole, setSelectedRole] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const hasValidAdminSession = Boolean(
        adminSession && adminSession.token && adminSession.expiresAt && Date.now() < adminSession.expiresAt
    );

    const handleCreateIndependent = () => {
        if (!name.trim()) { setError('Enter your name'); return; }
        if (!selectedRole) { setError('Select a department role'); return; }
        setLoading(true);
        setError('');

        FirebaseService.createSession(name.trim(), { totalTurns, advisorMode, eventsEnabled })
            .then(function (code) {
                return FirebaseService.joinSession(code, name.trim(), selectedRole, false).then(function (res) {
                    if (res.success) {
                        onSessionReady({
                            roomCode: code,
                            role: selectedRole,
                            playerName: name.trim(),
                            isInstructor: false
                        });
                    } else {
                        throw new Error(res.error);
                    }
                });
            })
            .catch(function (err) {
                setError('Failed to create room: ' + err.message);
                setLoading(false);
            });
    };

    const handleJoinIndependent = () => {
        if (!name.trim()) { setError('Enter your name'); return; }
        if (!roomCode.trim() || roomCode.trim().length !== 6) { setError('Enter a valid 6-character room code'); return; }
        if (!selectedRole) { setError('Select a department role'); return; }
        setLoading(true);
        setError('');

        const code = roomCode.trim().toUpperCase();
        FirebaseService.joinSession(code, name.trim(), selectedRole, false)
            .then(function (result) {
                if (result.success) {
                    onSessionReady({
                        roomCode: code,
                        role: selectedRole,
                        playerName: name.trim(),
                        isInstructor: false
                    });
                } else if (result.isTaken) {
                    const confirmForce = window.confirm(
                        `This role is currently held by ${result.currentName}. Rejoin using the same name to reclaim your seat?`
                    );
                    if (confirmForce) {
                        FirebaseService.joinSession(code, name.trim(), selectedRole, true)
                            .then((res) => {
                                if (res.success) {
                                    onSessionReady({
                                        roomCode: code,
                                        role: selectedRole,
                                        playerName: name.trim(),
                                        isInstructor: false
                                    });
                                } else {
                                    setError(res.error);
                                }
                                setLoading(false);
                            });
                    } else {
                        setLoading(false);
                    }
                } else {
                    setError(result.error);
                    setLoading(false);
                }
            })
            .catch(function (err) {
                setError('Failed to join: ' + err.message);
                setLoading(false);
            });
    };

    const handleVerifyPin = () => {
        if (!pin.trim()) { setError('Enter instructor PIN'); return; }
        setLoading(true);
        setError('');

        fetch('/api/verify-instructor-pin', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify({ pin })
        })
            .then(function (response) {
                return response.json().then(function (payload) {
                    if (!response.ok) {
                        throw new Error(payload.error || 'Unable to verify PIN');
                    }
                    return payload;
                });
            })
            .then(function (payload) {
                if (payload.valid && payload.adminToken) {
                    setError('');
                    setPin('');
                    if (typeof onAdminAuthenticated === 'function') {
                        onAdminAuthenticated(payload);
                    }
                    setView('create_class');
                } else {
                    setError('Invalid instructor PIN');
                }
            })
            .catch(function (err) {
                setError(err.message || 'Unable to verify PIN');
            })
            .finally(function () {
                setLoading(false);
            });
    };

    const handleCreateClass = () => {
        if (!name.trim()) { setError('Enter instructor name'); return; }
        const teams = parseInt(numTeams, 10);
        if (isNaN(teams) || teams < 1 || teams > 40) { setError('Teams must be between 1 and 40'); return; }

        setLoading(true);
        setError('');
        Promise.resolve(onInstructorAccess(name.trim(), teams, { totalTurns, advisorMode, eventsEnabled }))
            .catch(function (err) {
                setError('Failed to create class: ' + (err && err.message ? err.message : 'Unknown error'));
                setLoading(false);
            });
    };

    const handleReconnectClass = () => {
        const code = existingClassCode.trim().toUpperCase();
        if (code.length < 3) { setError('Enter an existing class code'); return; }
        setLoading(true);
        setError('');

        FirebaseService.verifyClassExists(code)
            .then(function (exists) {
                if (!exists) {
                    setError(`No active teams found for class ${code}`);
                    setLoading(false);
                } else if (typeof onOpenExistingClass === 'function') {
                    onOpenExistingClass(code);
                }
            })
            .catch(function (err) {
                setError('Failed to open class: ' + err.message);
                setLoading(false);
            });
    };

    const Shell = ({ title, subtitle, backTarget, children }) => (
        <div className="min-h-screen board-grid-bg flex items-center justify-center p-6">
            <div className="surface-card rounded-2xl p-8 max-w-md w-full space-y-6 animate-enter">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <BrandMark size={26} />
                        <span className="font-display font-medium text-sm text-[#1C1B18]">Label &amp; Co.</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            setError('');
                            setLoading(false);
                            if (backTarget === 'exit' && onBack) onBack();
                            else setView(backTarget || 'menu');
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57524A] hover:text-[#1C1B18]"
                    >
                        <Icon name="arrowLeft" size={14} />
                        <span>Back</span>
                    </button>
                </div>

                <div>
                    <h1 className="font-display text-2xl font-medium text-[#1C1B18] tracking-tight">{title}</h1>
                    {subtitle && <p className="text-sm text-[#57524A] mt-1">{subtitle}</p>}
                </div>

                {children}

                {error && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-[#FCEAE8] border border-[#C23B32]/25 text-xs text-[#8F241D]">
                        {error}
                    </div>
                )}
            </div>
        </div>
    );

    const CampaignRuleControls = () => (
        <div className="p-3.5 rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/10 space-y-3 text-xs">
            <div className="flex items-center justify-between">
                <span className="font-medium text-[#57524A]">Campaign length</span>
                <div className="flex items-center gap-1">
                    {[8, 12, 20].map((turns) => (
                        <button
                            key={turns}
                            type="button"
                            onClick={() => setTotalTurns(turns)}
                            className={`px-2.5 py-1 rounded-md font-mono transition-colors ${
                                totalTurns === turns
                                    ? 'bg-[#1C1B18] text-white'
                                    : 'bg-[#FDFBF7] text-[#57524A] border border-[#1C1B18]/10'
                            }`}
                        >
                            {turns}R
                        </button>
                    ))}
                </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-[#1C1B18]/10">
                <span className="font-medium text-[#57524A]">Advisors (EOQ / C-W)</span>
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={() => setAdvisorMode('guided')}
                        className={`px-2.5 py-1 rounded-md transition-colors ${
                            advisorMode === 'guided' ? 'bg-[#1F7A6B] text-white' : 'bg-[#FDFBF7] text-[#57524A] border border-[#1C1B18]/10'
                        }`}
                    >
                        Guided
                    </button>
                    <button
                        type="button"
                        onClick={() => setAdvisorMode('challenge')}
                        className={`px-2.5 py-1 rounded-md transition-colors ${
                            advisorMode === 'challenge' ? 'bg-[#B86B11] text-white' : 'bg-[#FDFBF7] text-[#57524A] border border-[#1C1B18]/10'
                        }`}
                    >
                        Challenge
                    </button>
                </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-[#1C1B18]/10">
                <span className="font-medium text-[#57524A]">Foreshadowed market events</span>
                <button
                    type="button"
                    onClick={() => setEventsEnabled(!eventsEnabled)}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                        eventsEnabled ? 'bg-[#FDF3E3] text-[#7A4406] border border-[#B4690E]/25' : 'bg-[#FDFBF7] text-[#7A746A] border border-[#1C1B18]/10'
                    }`}
                >
                    {eventsEnabled ? 'Enabled' : 'Disabled'}
                </button>
            </div>
        </div>
    );

    const RoleSelector = () => (
        <div>
            <p className="text-xs font-medium text-[#57524A] mb-2">Choose your department</p>
            <div className="grid grid-cols-2 gap-2.5">
                {MULTIPLAYER_ROLES.map((role) => {
                    const info = ROLE_LABELS[role];
                    const active = selectedRole === role;
                    return (
                        <button
                            key={role}
                            type="button"
                            onClick={() => setSelectedRole(role)}
                            className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-colors ${
                                active
                                    ? 'border-[#C84B24] bg-[#FDF7F4] ring-1 ring-[#C84B24]'
                                    : 'border-[#1C1B18]/10 bg-[#F4F1EA] hover:border-[#1C1B18]/30'
                            }`}
                        >
                            <span
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                                style={{ backgroundColor: info.accent }}
                            >
                                <Icon name={info.iconKey} size={15} />
                            </span>
                            <span className="text-sm font-medium text-[#1C1B18]">{info.name}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );

    if (view === 'menu') {
        return (
            <Shell
                title="Multiplayer lobby"
                subtitle="Join a classroom tournament, start an independent 4-player room, or open verified instructor controls"
                backTarget="exit"
            >
                <div className="space-y-2.5">
                    <button
                        type="button"
                        onClick={() => setView('join_class')}
                        className="w-full p-4 rounded-xl bg-[#C84B24] hover:bg-[#A93D1B] text-white text-left flex items-center justify-between active:scale-[0.98] transition-[background-color,transform] duration-150"
                    >
                        <div className="flex items-center gap-3">
                            <Icon name="graduationCap" size={18} />
                            <div>
                                <p className="text-sm font-medium">Join classroom tournament</p>
                                <p className="text-xs text-white/80">Enter your instructor's class code</p>
                            </div>
                        </div>
                        <Icon name="arrowRight" size={16} />
                    </button>

                    <button
                        type="button"
                        onClick={() => setView('independent')}
                        className="w-full p-4 rounded-xl bg-[#1C1B18] hover:bg-[#32302B] text-[#F4F1EA] text-left flex items-center justify-between active:scale-[0.98] transition-[background-color,transform] duration-150"
                    >
                        <div className="flex items-center gap-3">
                            <Icon name="users" size={18} />
                            <div>
                                <p className="text-sm font-medium">Independent room</p>
                                <p className="text-xs text-[#A69F93]">Create or join a private 4-player game</p>
                            </div>
                        </div>
                        <Icon name="arrowRight" size={16} />
                    </button>

                    <button
                        type="button"
                        onClick={() => setView(hasValidAdminSession ? 'create_class' : 'instructor_pin')}
                        className="w-full p-4 rounded-xl bg-[#EBE5D9] hover:bg-[#DFD7C8] text-[#1C1B18] text-left flex items-center justify-between transition-colors"
                    >
                        <div className="flex items-center gap-3">
                            <Icon name="shield" size={18} className="text-[#57524A]" />
                            <div>
                                <p className="text-sm font-medium flex items-center gap-2">
                                    <span>Instructor access</span>
                                    {hasValidAdminSession && (
                                        <span className="stamp-badge text-[10px] px-1.5 py-0.5 rounded bg-[#E8F5EE] text-[#1E7E4E]">
                                            Verified
                                        </span>
                                    )}
                                </p>
                                <p className="text-xs text-[#7A746A]">Generate class teams, pause rounds &amp; export leaderboard</p>
                            </div>
                        </div>
                        <Icon name="arrowRight" size={16} className="text-[#57524A]" />
                    </button>
                </div>
            </Shell>
        );
    }

    if (view === 'join_class') {
        return (
            <Shell
                title="Join class"
                subtitle="Enter the 6-character class code shared by your instructor"
                backTarget="menu"
            >
                <div className="space-y-4">
                    <input
                        type="text"
                        value={classCode}
                        onChange={(e) => setClassCode(e.target.value.toUpperCase())}
                        className="w-full rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/15 px-4 py-3.5 text-center font-mono text-2xl tracking-[0.2em] text-[#1C1B18]"
                        placeholder="CLASS1"
                        maxLength={6}
                    />
                    <button
                        type="button"
                        onClick={() => {
                            if (classCode.trim().length < 3) setError('Enter a valid class code');
                            else onJoinClass(classCode.trim());
                        }}
                        className="w-full py-3 rounded-xl bg-[#C84B24] hover:bg-[#A93D1B] text-white font-medium text-sm transition-colors"
                    >
                        Browse class teams
                    </button>
                </div>
            </Shell>
        );
    }

    if (view === 'independent') {
        return (
            <Shell
                title="Independent room"
                subtitle="Play with 4 teammates outside of an instructor tournament"
                backTarget="menu"
            >
                <div className="space-y-3">
                    <button
                        type="button"
                        onClick={() => setView('create_indep')}
                        className="w-full py-3.5 px-4 rounded-xl bg-[#C84B24] hover:bg-[#A93D1B] text-white font-medium text-sm transition-colors"
                    >
                        Create new room
                    </button>
                    <button
                        type="button"
                        onClick={() => setView('join_indep')}
                        className="w-full py-3.5 px-4 rounded-xl bg-[#1C1B18] hover:bg-[#32302B] text-[#F4F1EA] font-medium text-sm transition-colors"
                    >
                        Join existing room
                    </button>
                </div>
            </Shell>
        );
    }

    if (view === 'create_indep') {
        return (
            <Shell
                title="Create room"
                subtitle="Pick campaign rules and your starting department"
                backTarget="independent"
            >
                <div className="space-y-4">
                    <div>
                        <label className="block text-xs font-medium text-[#57524A] mb-1.5">Your name</label>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="w-full rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/15 px-3.5 py-2.5 text-sm text-[#1C1B18]"
                            placeholder="Enter your name"
                            maxLength={20}
                        />
                    </div>
                    <CampaignRuleControls />
                    <RoleSelector />
                    <button
                        type="button"
                        onClick={handleCreateIndependent}
                        disabled={loading}
                        className={`w-full py-3 rounded-xl font-medium text-sm transition-colors ${
                            loading ? 'bg-[#DFD7C8] text-[#7A746A] cursor-not-allowed' : 'bg-[#C84B24] hover:bg-[#A93D1B] text-white'
                        }`}
                    >
                        {loading ? 'Creating room...' : 'Create and enter waiting room'}
                    </button>
                </div>
            </Shell>
        );
    }

    if (view === 'join_indep') {
        return (
            <Shell
                title="Join room"
                subtitle="Enter the room code and choose an open department"
                backTarget="independent"
            >
                <div className="space-y-4">
                    <div>
                        <label className="block text-xs font-medium text-[#57524A] mb-1.5">Room code</label>
                        <input
                            type="text"
                            value={roomCode}
                            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                            className="w-full rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/15 px-4 py-2.5 text-center font-mono text-xl tracking-[0.2em] text-[#1C1B18]"
                            placeholder="ABCD12"
                            maxLength={6}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-[#57524A] mb-1.5">Your name</label>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="w-full rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/15 px-3.5 py-2.5 text-sm text-[#1C1B18]"
                            placeholder="Enter your name"
                            maxLength={20}
                        />
                    </div>
                    <RoleSelector />
                    <button
                        type="button"
                        onClick={handleJoinIndependent}
                        disabled={loading}
                        className={`w-full py-3 rounded-xl font-medium text-sm transition-colors ${
                            loading ? 'bg-[#DFD7C8] text-[#7A746A] cursor-not-allowed' : 'bg-[#C84B24] hover:bg-[#A93D1B] text-white'
                        }`}
                    >
                        {loading ? 'Joining...' : 'Join room'}
                    </button>
                </div>
            </Shell>
        );
    }

    if (view === 'instructor_pin') {
        return (
            <Shell
                title="Instructor verification"
                subtitle="Protected by rate-limited server verification and 4-hour signed session tokens"
                backTarget="menu"
            >
                <div className="space-y-4">
                    <input
                        type="password"
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleVerifyPin()}
                        className="w-full rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/15 px-4 py-3 text-center font-mono text-xl tracking-[0.2em] text-[#1C1B18]"
                        placeholder="PIN"
                    />
                    <button
                        type="button"
                        onClick={handleVerifyPin}
                        disabled={loading}
                        className={`w-full py-3 rounded-xl font-medium text-sm transition-colors ${
                            loading ? 'bg-[#DFD7C8] text-[#7A746A] cursor-not-allowed' : 'bg-[#1C1B18] hover:bg-[#32302B] text-white'
                        }`}
                    >
                        {loading ? 'Verifying...' : 'Verify and issue admin session'}
                    </button>
                </div>
            </Shell>
        );
    }

    if (view === 'create_class') {
        return (
            <Shell
                title="Instructor tournament hub"
                subtitle="Launch a new seeded classroom tournament or reconnect to an active class"
                backTarget="menu"
            >
                <div className="space-y-5">
                    <div className="space-y-3.5">
                        <div>
                            <label className="block text-xs font-medium text-[#57524A] mb-1.5">Instructor name</label>
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="w-full rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/15 px-3.5 py-2.5 text-sm text-[#1C1B18]"
                                placeholder="Prof. Yilmaz"
                                maxLength={20}
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-[#57524A] mb-1.5">Number of teams (1–40)</label>
                            <input
                                type="number"
                                min="1"
                                max="40"
                                value={numTeams}
                                onChange={(e) => setNumTeams(e.target.value)}
                                className="w-full rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/15 px-3.5 py-2.5 font-mono text-sm text-[#1C1B18]"
                            />
                        </div>
                        <CampaignRuleControls />
                        <button
                            type="button"
                            onClick={handleCreateClass}
                            disabled={loading}
                            className={`w-full py-3 rounded-xl font-medium text-sm transition-colors ${
                                loading ? 'bg-[#DFD7C8] text-[#7A746A] cursor-not-allowed' : 'bg-[#C84B24] hover:bg-[#A93D1B] text-white'
                            }`}
                        >
                            {loading ? 'Generating class...' : 'Create class tournament'}
                        </button>
                    </div>

                    <div className="pt-4 border-t border-[#1C1B18]/10 space-y-2.5">
                        <label className="block text-xs font-medium text-[#57524A]">
                            Reconnect to an existing class
                        </label>
                        <div className="flex gap-2">
                            <input
                                type="text"
                                value={existingClassCode}
                                onChange={(e) => setExistingClassCode(e.target.value.toUpperCase())}
                                className="flex-1 rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/15 px-3.5 py-2 font-mono text-sm tracking-widest text-[#1C1B18]"
                                placeholder="CLASS1"
                                maxLength={6}
                            />
                            <button
                                type="button"
                                onClick={handleReconnectClass}
                                disabled={loading}
                                className="px-4 py-2 rounded-xl bg-[#1C1B18] hover:bg-[#32302B] text-white text-xs font-medium shrink-0"
                            >
                                Open panel
                            </button>
                        </div>
                    </div>
                </div>
            </Shell>
        );
    }

    return null;
}
