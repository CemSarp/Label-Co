// Mode Selection Screen — Tabletop Supply Chain Game Entry with Campaign Setup
function ModeSelectScreen({ onSelectSinglePlayer, onSelectMultiplayer, firebaseReady, notice, onDismissNotice }) {
    const [totalTurns, setTotalTurns] = useState(12);
    const [advisorMode, setAdvisorMode] = useState('guided'); // 'guided' | 'challenge'
    const [eventsEnabled, setEventsEnabled] = useState(true);

    const stations = [
        { code: '01', name: 'Sales', role: 'Forecast Round T+1', metric: '1,800 units', color: '#1F7A6B', icon: 'trendingUp' },
        { code: '02', name: 'Production', role: 'MPS & Capacity', metric: '1,400 cap', color: '#B86B11', icon: 'factory' },
        { code: '03', name: 'Purchasing', role: 'EOQ & Suppliers', metric: '3 vendors', color: '#265C9B', icon: 'shoppingCart' },
        { code: '04', name: 'Logistics', role: 'Anatolian VRP', metric: '20 cities', color: '#C84B24', icon: 'truck' }
    ];

    const voteRoundsText = totalTurns === 8
        ? 'R4'
        : totalTurns === 12
            ? 'R4 · R8'
            : 'R4 · R8 · R12 · R16';

    return (
        <div className="min-h-screen board-grid-bg flex flex-col">
            <header className="w-full max-w-6xl mx-auto px-6 sm:px-8 pt-7 pb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <BrandMark size={30} />
                    <div>
                        <span className="font-display font-medium text-base text-[#1C1B18] tracking-tight block leading-none">
                            Label &amp; Co.
                        </span>
                        <span className="text-xs text-[#7A746A]">Supply chain simulation</span>
                    </div>
                </div>
                <span className="stamp-badge text-xs px-2.5 py-1 rounded-md bg-[#EBE5D9] text-[#57524A]">
                    {totalTurns} rounds · ₺100,000 start
                </span>
            </header>

            <main className="flex-1 w-full max-w-6xl mx-auto px-6 sm:px-8 py-6 flex items-center">
                <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center animate-enter">
                    {/* Left Column: Title, Campaign Settings & Mode Launchers */}
                    <div className="lg:col-span-6 space-y-6">
                        <div className="space-y-3.5">
                            <h1 className="font-display text-4xl sm:text-5xl font-medium text-[#1C1B18] tracking-[-0.025em] leading-[1.06]">
                                Run the whole chain from forecast to highway
                            </h1>
                            <p className="text-base text-[#57524A] leading-relaxed max-w-xl">
                                Lead a box-and-label manufacturer across demand swings, factory constraints, supplier lead times, and multi-truck routing across Turkey.
                            </p>
                        </div>

                        {notice && (
                            <div className="flex items-start justify-between gap-3 px-4 py-3 rounded-xl bg-[#FDF3E3] border border-[#B4690E]/25 text-sm text-[#7A4406]">
                                <div className="flex items-start gap-2.5">
                                    <Icon name="alert" size={16} className="mt-0.5 text-[#B4690E]" />
                                    <span>{notice}</span>
                                </div>
                                {onDismissNotice && (
                                    <button type="button" onClick={onDismissNotice} className="text-xs font-medium underline shrink-0">
                                        Dismiss
                                    </button>
                                )}
                            </div>
                        )}

                        {/* Compact Solo Campaign Controls */}
                        <div className="surface-card rounded-2xl p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-medium text-[#57524A]">Solo campaign rules</span>
                                <div className="flex items-center gap-1.5">
                                    {[8, 12, 20].map((turns) => (
                                        <button
                                            key={turns}
                                            type="button"
                                            onClick={() => setTotalTurns(turns)}
                                            className={`px-2.5 py-1 rounded-lg font-mono text-xs transition-colors ${
                                                totalTurns === turns
                                                    ? 'bg-[#1C1B18] text-[#F4F1EA]'
                                                    : 'bg-[#EBE5D9] text-[#57524A] hover:bg-[#DFD7C8]'
                                            }`}
                                        >
                                            {turns}R
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1C1B18]/10 text-xs">
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => setAdvisorMode('guided')}
                                        className={`px-2.5 py-1 rounded-lg transition-colors ${
                                            advisorMode === 'guided'
                                                ? 'bg-[#1F7A6B] text-white font-medium'
                                                : 'bg-[#EBE5D9] text-[#57524A]'
                                        }`}
                                    >
                                        Guided advisors
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setAdvisorMode('challenge')}
                                        className={`px-2.5 py-1 rounded-lg transition-colors ${
                                            advisorMode === 'challenge'
                                                ? 'bg-[#B86B11] text-white font-medium'
                                                : 'bg-[#EBE5D9] text-[#57524A]'
                                        }`}
                                    >
                                        Challenge (no EOQ/C-W)
                                    </button>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setEventsEnabled(!eventsEnabled)}
                                    className={`px-2.5 py-1 rounded-lg transition-colors ${
                                        eventsEnabled
                                            ? 'bg-[#FDF3E3] text-[#7A4406] border border-[#B4690E]/25 font-medium'
                                            : 'bg-[#EBE5D9] text-[#7A746A]'
                                    }`}
                                >
                                    Market events: {eventsEnabled ? 'On' : 'Off'}
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <button
                                type="button"
                                onClick={() => onSelectSinglePlayer({ totalTurns, advisorMode, eventsEnabled })}
                                className="group surface-card rounded-2xl p-6 text-left hover:border-[#C84B24] active:scale-[0.98] transition-[border-color,transform] duration-150 flex flex-col justify-between min-h-[196px]"
                            >
                                <div>
                                    <div className="w-10 h-10 rounded-xl bg-[#C84B24] text-white flex items-center justify-center mb-4">
                                        <Icon name="user" size={18} />
                                    </div>
                                    <h2 className="font-display text-lg font-medium text-[#1C1B18]">Solo campaign</h2>
                                    <p className="text-sm text-[#57524A] mt-1.5 leading-relaxed">
                                        Command all four departments yourself through a {totalTurns}-round supply chain campaign.
                                    </p>
                                </div>
                                <div className="mt-5 pt-3.5 border-t border-[#1C1B18]/10 flex items-center justify-between text-sm font-medium text-[#C84B24]">
                                    <span>Start {totalTurns}-round run</span>
                                    <Icon name="arrowRight" size={16} className="group-hover:translate-x-0.5 transition-transform duration-150" />
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={onSelectMultiplayer}
                                className="group surface-card rounded-2xl p-6 text-left hover:border-[#1C1B18]/40 active:scale-[0.98] transition-[border-color,transform] duration-150 flex flex-col justify-between min-h-[196px]"
                            >
                                <div>
                                    <div className="flex items-center justify-between mb-4">
                                        <div className="w-10 h-10 rounded-xl bg-[#1C1B18] text-[#F4F1EA] flex items-center justify-center">
                                            <Icon name="users" size={18} />
                                        </div>
                                        <span className={`stamp-badge text-[11px] px-2 py-0.5 rounded-md ${firebaseReady ? 'bg-[#E8F5EE] text-[#1E7E4E]' : 'bg-[#EBE5D9] text-[#7A746A]'}`}>
                                            {firebaseReady ? 'Live sync' : 'Requires server'}
                                        </span>
                                    </div>
                                    <h2 className="font-display text-lg font-medium text-[#1C1B18]">Team &amp; classroom</h2>
                                    <p className="text-sm text-[#57524A] mt-1.5 leading-relaxed">
                                        Compete in 4-player teams with shared market seeds, live board votes, and instructor leaderboards.
                                    </p>
                                </div>
                                <div className="mt-5 pt-3.5 border-t border-[#1C1B18]/10 flex items-center justify-between text-sm font-medium text-[#1C1B18]">
                                    <span>Open lobby</span>
                                    <Icon name="arrowRight" size={16} className="group-hover:translate-x-0.5 transition-transform duration-150" />
                                </div>
                            </button>
                        </div>
                    </div>

                    {/* Right Column: Tabletop Dispatch Board Moment */}
                    <div className="lg:col-span-6">
                        <div className="bg-[#1C1B18] text-[#F4F1EA] rounded-2xl p-6 sm:p-7 border border-[#1C1B18] shadow-sm">
                            <div className="flex items-center justify-between pb-4 border-b border-white/10">
                                <div>
                                    <p className="font-mono text-xs text-[#A69F93]">Dispatch manifest · One-round lag</p>
                                    <p className="font-display text-base font-medium text-white mt-0.5">
                                        Four-station operations loop
                                    </p>
                                </div>
                                <span className="stamp-badge text-xs px-2.5 py-1 rounded-md bg-[#C84B24] text-white">
                                    R01 / {String(totalTurns).padStart(2, '0')}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 gap-3 my-5">
                                {stations.map((s) => (
                                    <div key={s.code} className="p-4 rounded-xl bg-white/[0.04] border border-white/10">
                                        <div className="flex items-center justify-between mb-2.5">
                                            <span
                                                className="w-7 h-7 rounded-lg flex items-center justify-center text-white"
                                                style={{ backgroundColor: s.color }}
                                            >
                                                <Icon name={s.icon} size={15} />
                                            </span>
                                            <span className="font-mono text-[11px] text-[#A69F93]">{s.code}</span>
                                        </div>
                                        <p className="font-display text-sm font-medium text-white">{s.name}</p>
                                        <p className="text-xs text-[#A69F93] mt-0.5">{s.role}</p>
                                        <p className="font-mono text-xs text-[#E5DFD3] mt-2.5 pt-2 border-t border-white/10 tabular-nums">
                                            {s.metric}
                                        </p>
                                    </div>
                                ))}
                            </div>

                            <div className="rounded-xl bg-[#262520] border border-white/10 p-4">
                                <div className="flex items-center justify-between text-xs mb-2">
                                    <span className="text-[#A69F93] flex items-center gap-1.5">
                                        <Icon name="route" size={14} className="text-[#C84B24]" />
                                        Anatolian dispatch network
                                    </span>
                                    <span className="font-mono text-[#D8D1C4] tabular-nums">40h route cap</span>
                                </div>
                                <svg viewBox="0 0 360 96" className="w-full h-24" aria-hidden="true">
                                    <path
                                        d="M 24 38 L 48 24 L 96 24 L 146 18 L 210 22 L 268 18 L 320 26 L 336 44 L 328 66 L 288 76 L 222 72 L 166 78 L 108 76 L 54 72 L 28 58 Z"
                                        fill="#1C1B18"
                                        stroke="rgba(244,241,234,0.16)"
                                        strokeWidth="1.2"
                                    />
                                    <path
                                        d="M 52 34 L 74 40 L 148 44 L 198 56 L 140 66 L 52 34"
                                        fill="none"
                                        stroke="#C84B24"
                                        strokeWidth="2"
                                        strokeDasharray="4 3"
                                    />
                                    <path
                                        d="M 52 34 L 46 60 L 106 70 L 52 34"
                                        fill="none"
                                        stroke="#4CC38A"
                                        strokeWidth="1.75"
                                        opacity="0.85"
                                    />
                                    <rect x="46" y="28" width="12" height="12" rx="2.5" fill="#E8A44C" />
                                    {[
                                        [74, 40], [148, 44], [198, 56], [140, 66],
                                        [46, 60], [106, 70], [260, 42], [295, 58], [228, 30]
                                    ].map(([cx, cy], idx) => (
                                        <circle
                                            key={idx}
                                            cx={cx}
                                            cy={cy}
                                            r={idx < 6 ? 3.5 : 2.5}
                                            fill={idx < 4 ? '#C84B24' : idx < 6 ? '#4CC38A' : 'rgba(244,241,234,0.35)'}
                                        />
                                    ))}
                                </svg>
                                <div className="flex items-center justify-between text-[11px] font-mono text-[#A69F93] mt-1 tabular-nums">
                                    <span>Depot: NW Istanbul</span>
                                    <span>Board votes: {voteRoundsText}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
