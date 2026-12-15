// Mode Selection Screen — Tabletop Supply Chain Game Entry, Campaign Setup & Operations Manual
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

    const rolePlaybooks = [
        {
            code: '01',
            name: 'Sales & Forecasting',
            tag: 'Planning lead · Acts first',
            color: '#1F7A6B',
            icon: 'trendingUp',
            summary: 'Sets the demand signal for next round and chooses commercial positioning across volume, price, and service quality.',
            decisions: [
                'Forecast Round T+1 total demand using Moving Average (N=1–10) or Exponential Smoothing (α=0.1–1.0).',
                'Select next round market strategy: No Strategy (₺59), Discount (₺5,000, +8% demand, ₺53.10), or Premium (₺15,000, +15% demand, ₺67.85).'
            ],
            handoff: 'Passes the Round T+1 demand forecast directly to Production to anchor next round’s manufacturing plan.',
            tradeoff: 'Forecast errors beyond a 5% tolerance trigger a ₺2/unit planning variance fee, while under-forecasting causes downstream stockouts.'
        },
        {
            code: '02',
            name: 'Production & MRP',
            tag: 'Planning track · Drafts anytime, submits after Sales',
            color: '#B86B11',
            icon: 'factory',
            summary: 'Plans next round’s Master Production Schedule and factory capacity while Round T’s locked shift runs automatically at round start.',
            decisions: [
                'Review the completed Round T shift output (constrained by raw materials, plant capacity, 2% baseline scrap, and occasional floor disruptions).',
                'Lock Round T+1 Master Production Schedule (MPS) and optional permanent capacity expansions (+100 to +500 units).'
            ],
            handoff: 'Hands the exact Round T+1 MRP material target to Purchasing; finished goods from Round T’s shift are already live for Logistics.',
            tradeoff: 'Overproducing incurs ₺2.20/unit/round finished-goods holding cost; underproducing leaves customer orders unfulfilled.'
        },
        {
            code: '03',
            name: 'Purchasing & EOQ',
            tag: 'Planning track · Drafts anytime, submits after Production',
            color: '#265C9B',
            icon: 'shoppingCart',
            summary: 'Replenishes raw boxes and labels before lead times starve the factory, balancing setup fees against warehouse space.',
            decisions: [
                'Order boxes and labels from Alpha (1-round lead), Beta (2-round lead, volume tiers), or Delta (3-round lead, lowest unit cost), or skip.',
                'Combine both materials with one vendor for a 10% bundle discount, and schedule Normal (+20%) or Large (+40%) warehouse upgrades.'
            ],
            handoff: 'Shipments enter raw inventory automatically when their arrival round opens, feeding future Production runs.',
            tradeoff: 'Every order line costs a ₺1,000 setup fee, raw stock pays ₺1.00/box & ₺0.80/label holding, and exceeding 4,000 capacity adds a ₺5/unit overflow penalty.'
        },
        {
            code: '04',
            name: 'Logistics & Dispatch',
            tag: 'Fulfillment track · Active immediately at round start',
            color: '#C84B24',
            icon: 'truck',
            summary: 'Runs in parallel with the S&OP planning chain, dispatching your owned truck fleet from northwest Istanbul across Anatolia.',
            decisions: [
                'Assign cities on the Turkey map to Small (600 cap, 4 stops) and Big (1,200 cap, 8 stops) trucks within the 40-hour round-trip limit.',
                'Tune cruise speed (40–100 km/h), use Clarke-Wright route savings (Guided mode), or buy permanent trucks for your garage.'
            ],
            handoff: 'Units sold equal min(actual city demand, finished goods on hand, units delivered) — directly generating the round’s cash revenue.',
            tradeoff: 'Each undelivered unit incurs a ₺10 lost-sales penalty on top of lost revenue, while excessive speed increases fuel costs.'
        }
    ];

    const roundSteps = [
        {
            step: 'Round Start',
            title: 'Automatic factory shift & arrivals',
            detail: 'Supplier shipments arrive and the plant automatically runs last round’s locked MPS so finished stock is final at t=0.'
        },
        {
            step: 'Track A (Now)',
            title: 'Logistics dispatches Round T',
            detail: 'Starts immediately at round start with zero waiting — routing trucks across Turkey to deliver Round T’s realized city orders.'
        },
        {
            step: 'Track B (Next)',
            title: 'Sales → Production → Purchasing',
            detail: 'Runs simultaneously with Logistics to plan Round T+1. Waiting roles can open their desks in Draft Mode while upstream locks in.'
        },
        {
            step: 'Round Close',
            title: 'Ledger, board votes & final salvage',
            detail: 'Reconciles revenue, overhead (₺16k), and net worth. Every 4th round opens a ₺25k board vote; final round credits ending inventory salvage.'
        }
    ];

    const voteRoundsText = totalTurns === 8
        ? 'R4'
        : totalTurns === 12
            ? 'R4 · R8'
            : 'R4 · R8 · R12 · R16';

    return (
        <div className="min-h-screen board-grid-bg flex flex-col">
            <header className="w-full max-w-6xl mx-auto px-6 sm:px-8 pt-7 pb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <BrandMark size={30} />
                    <div>
                        <span className="font-display font-medium text-base text-[#1C1B18] tracking-tight block leading-none">
                            Label &amp; Co.
                        </span>
                        <span className="text-xs text-[#7A746A]">Supply chain simulation</span>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <a
                        href="#operations-briefing"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57524A] hover:text-[#C84B24] transition-colors"
                    >
                        <Icon name="info" size={14} />
                        <span>How to play &amp; roles</span>
                    </a>
                    <span className="stamp-badge text-xs px-2.5 py-1 rounded-md bg-[#EBE5D9] text-[#57524A]">
                        {totalTurns} rounds · ₺100,000 start
                    </span>
                </div>
            </header>

            <main className="flex-1 w-full max-w-6xl mx-auto px-6 sm:px-8 pt-6 pb-16 space-y-16">
                {/* Above-the-Fold Hero: Launch Controls + Tabletop Dispatch Board */}
                <section aria-label="Campaign launch" className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center animate-enter">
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
                </section>

                {/* Detailed Operations Manual & Scenario Briefing */}
                <section id="operations-briefing" aria-labelledby="briefing-heading" className="pt-10 border-t border-[#1C1B18]/12 space-y-10">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                        <div className="space-y-1.5 max-w-2xl">
                            <span className="stamp-badge inline-block text-[11px] px-2.5 py-0.5 rounded-md bg-[#EBE5D9] text-[#57524A]">
                                Operations manual · ENS 491 simulation
                            </span>
                            <h2 id="briefing-heading" className="font-display text-2xl sm:text-3xl font-medium text-[#1C1B18] tracking-tight">
                                How Label &amp; Co. works
                            </h2>
                            <p className="text-sm text-[#57524A] leading-relaxed">
                                Everything your team needs before round one: the company scenario, scoring objective, one-round planning lag, and each department’s exact decisions.
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-2 font-mono text-xs text-[#57524A] tabular-nums">
                            <span className="px-3 py-1.5 rounded-lg bg-[#FDFBF7] border border-[#1C1B18]/10">1 box + 1 label = 1 unit</span>
                            <span className="px-3 py-1.5 rounded-lg bg-[#FDFBF7] border border-[#1C1B18]/10">₺59 base price</span>
                            <span className="px-3 py-1.5 rounded-lg bg-[#FDFBF7] border border-[#1C1B18]/10">₺16,000/R overhead</span>
                        </div>
                    </div>

                    {/* 1. Scenario & Objective */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                        <article className="lg:col-span-7 surface-card rounded-2xl p-6 space-y-4">
                            <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-lg bg-[#1C1B18] text-[#F4F1EA] flex items-center justify-center shrink-0">
                                    <Icon name="building" size={16} />
                                </span>
                                <h3 className="font-display text-lg font-medium text-[#1C1B18]">The scenario</h3>
                            </div>
                            <p className="text-sm text-[#57524A] leading-relaxed">
                                You are the executive leadership team of <strong className="font-medium text-[#1C1B18]">Label &amp; Co.</strong>, a Turkish packaging manufacturer operating a single factory and dispatch depot in northwest Istanbul. Each round, retail and B2B orders materialize across up to 20 Anatolian cities while market demand grows gradually (+0.5% per round) with ±14% volatility and announced macro shocks.
                            </p>
                            <p className="text-sm text-[#57524A] leading-relaxed">
                                You open with <span className="font-mono font-medium text-[#1C1B18] tabular-nums">₺100,000</span> in capital, <span className="font-mono font-medium text-[#1C1B18] tabular-nums">1,200</span> raw boxes, <span className="font-mono font-medium text-[#1C1B18] tabular-nums">1,200</span> raw labels, <span className="font-mono font-medium text-[#1C1B18] tabular-nums">2,000</span> finished goods, <span className="font-mono font-medium text-[#1C1B18] tabular-nums">1,400</span> units of plant capacity, a <span className="font-mono font-medium text-[#1C1B18] tabular-nums">4,000</span>-unit raw warehouse, and two owned delivery trucks. No single department can win alone — a bad forecast, late supplier order, or under-loaded truck ripples across the whole balance sheet.
                            </p>
                        </article>

                        <article className="lg:col-span-5 surface-card rounded-2xl p-6 flex flex-col justify-between space-y-4">
                            <div className="space-y-3">
                                <div className="flex items-center gap-2.5">
                                    <span className="w-8 h-8 rounded-lg bg-[#C84B24] text-white flex items-center justify-center shrink-0">
                                        <Icon name="award" size={16} />
                                    </span>
                                    <h3 className="font-display text-lg font-medium text-[#1C1B18]">Objective &amp; scoring</h3>
                                </div>
                                <p className="text-sm text-[#57524A] leading-relaxed">
                                    Grow company net worth while keeping customers supplied and operations lean. Final campaign performance is graded <span className="font-mono font-medium text-[#1C1B18]">A–F</span> on a round-scaled 0–100 composite index:
                                </p>
                            </div>

                            <dl className="divide-y divide-[#1C1B18]/10 text-sm">
                                <div className="py-2.5 flex items-center justify-between gap-3">
                                    <dt className="text-[#57524A]">Net worth growth vs. ₺100k</dt>
                                    <dd className="font-mono font-medium text-[#1C1B18] tabular-nums">60%</dd>
                                </div>
                                <div className="py-2.5 flex items-center justify-between gap-3">
                                    <dt className="text-[#57524A]">Customer service level (fulfilled ÷ demand)</dt>
                                    <dd className="font-mono font-medium text-[#1C1B18] tabular-nums">20%</dd>
                                </div>
                                <div className="py-2.5 flex items-center justify-between gap-3">
                                    <dt className="text-[#57524A]">Forecast accuracy &amp; plant efficiency</dt>
                                    <dd className="font-mono font-medium text-[#1C1B18] tabular-nums">20%</dd>
                                </div>
                            </dl>
                        </article>
                    </div>

                    {/* 2. Round Architecture & One-Round Lag */}
                    <div className="bg-[#1C1B18] text-[#F4F1EA] rounded-2xl p-6 sm:p-7 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                            <div>
                                <p className="font-mono text-xs text-[#A69F93]">Core simulation logic</p>
                                <h3 className="font-display text-xl font-medium text-white mt-0.5">
                                    Inside every round: the one-round planning lag
                                </h3>
                            </div>
                            <span className="stamp-badge text-xs px-2.5 py-1 rounded-md bg-white/10 text-[#D8D1C4]">
                                Logistics ∥ (Sales → Production → Purchasing)
                            </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                            {roundSteps.map((item) => (
                                <div key={item.step} className="p-4 rounded-xl bg-white/[0.04] border border-white/10 space-y-2">
                                    <span className="font-mono text-[11px] text-[#E8A44C] block">{item.step}</span>
                                    <p className="font-display text-sm font-medium text-white leading-snug">{item.title}</p>
                                    <p className="text-xs text-[#BEB7AA] leading-relaxed">{item.detail}</p>
                                </div>
                            ))}
                        </div>

                        <div className="rounded-xl bg-[#262520] border border-white/10 px-4 py-3.5 text-xs text-[#D8D1C4] flex flex-wrap items-center justify-between gap-2">
                            <span>
                                <strong className="text-white">Why planning lags execution by one round:</strong> in Round T, your factory executes the schedule locked in Round T−1 and Logistics ships Round T’s actual city demand, while Sales, Production, and Purchasing prepare capacity and materials for Round T+1.
                            </span>
                        </div>
                    </div>

                    {/* 3. The Four Department Roles */}
                    <div className="space-y-4">
                        <div className="flex flex-wrap items-end justify-between gap-2">
                            <div>
                                <h3 className="font-display text-xl font-medium text-[#1C1B18]">The four department roles</h3>
                                <p className="text-sm text-[#57524A] mt-0.5">
                                    In Solo mode you command all four stations; in Team &amp; Classroom mode each player owns one station.
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {rolePlaybooks.map((role) => (
                                <article key={role.code} className="surface-card rounded-2xl p-6 flex flex-col justify-between space-y-4">
                                    <div className="space-y-3.5">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-center gap-3">
                                                <span
                                                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                                                    style={{ backgroundColor: role.color }}
                                                >
                                                    <Icon name={role.icon} size={18} />
                                                </span>
                                                <div>
                                                    <span className="font-mono text-[11px] text-[#7A746A]">Station {role.code}</span>
                                                    <h4 className="font-display text-lg font-medium text-[#1C1B18] leading-snug">
                                                        {role.name}
                                                    </h4>
                                                </div>
                                            </div>
                                            <span className="stamp-badge text-[11px] px-2 py-0.5 rounded-md bg-[#EBE5D9] text-[#57524A] shrink-0">
                                                {role.tag}
                                            </span>
                                        </div>

                                        <p className="text-sm text-[#57524A] leading-relaxed">{role.summary}</p>

                                        <ul className="space-y-1.5 text-xs text-[#1C1B18] leading-relaxed">
                                            {role.decisions.map((line, idx) => (
                                                <li key={idx} className="flex items-start gap-2">
                                                    <span
                                                        className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
                                                        style={{ backgroundColor: role.color }}
                                                    />
                                                    <span>{line}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>

                                    <div className="pt-3.5 border-t border-[#1C1B18]/10 space-y-2 text-xs">
                                        <p className="text-[#57524A]">
                                            <strong className="text-[#1C1B18] font-medium">Handoff:</strong> {role.handoff}
                                        </p>
                                        <p className="text-[#7A4406] bg-[#FDF3E3] border border-[#B4690E]/20 rounded-lg px-3 py-2">
                                            <strong className="font-medium">Key trade-off:</strong> {role.tradeoff}
                                        </p>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </div>

                    {/* 4. Expandable Reference Sheet (Native <details> Accordion) */}
                    <section aria-labelledby="reference-heading" className="space-y-3">
                        <h3 id="reference-heading" className="font-display text-xl font-medium text-[#1C1B18]">
                            Quick reference: economics, events &amp; classroom play
                        </h3>

                        <div className="space-y-2.5">
                            <details className="briefing-item surface-card rounded-2xl px-5 py-4">
                                <summary className="text-sm font-medium text-[#1C1B18]">
                                    Supplier directory, lead times &amp; warehouse economics
                                </summary>
                                <div className="pt-4 mt-3 border-t border-[#1C1B18]/10 space-y-3 text-xs text-[#57524A]">
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-collapse">
                                            <thead>
                                                <tr className="border-b border-[#1C1B18]/10 text-[#7A746A]">
                                                    <th className="py-2 pr-3 font-medium">Supplier</th>
                                                    <th className="py-2 px-3 font-medium text-right">Box price</th>
                                                    <th className="py-2 px-3 font-medium text-right">Label price</th>
                                                    <th className="py-2 px-3 font-medium text-right">Lead time</th>
                                                    <th className="py-2 pl-3 font-medium">Volume discounts</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[#1C1B18]/10 font-mono tabular-nums text-[#1C1B18]">
                                                <tr>
                                                    <td className="py-2 pr-3 font-sans font-medium">Alpha Supplies</td>
                                                    <td className="py-2 px-3 text-right">₺11.00</td>
                                                    <td className="py-2 px-3 text-right">₺5.50</td>
                                                    <td className="py-2 px-3 text-right text-[#1E7E4E]">1 round</td>
                                                    <td className="py-2 pl-3 font-sans text-[#57524A]">None (fast emergency supply)</td>
                                                </tr>
                                                <tr>
                                                    <td className="py-2 pr-3 font-sans font-medium">Beta Materials</td>
                                                    <td className="py-2 px-3 text-right">₺9.00</td>
                                                    <td className="py-2 px-3 text-right">₺4.50</td>
                                                    <td className="py-2 px-3 text-right text-[#B4690E]">2 rounds</td>
                                                    <td className="py-2 pl-3 font-sans text-[#57524A]">1,500+ (−5%), 3,000+ (−10%)</td>
                                                </tr>
                                                <tr>
                                                    <td className="py-2 pr-3 font-sans font-medium">Delta Traders</td>
                                                    <td className="py-2 px-3 text-right">₺7.00</td>
                                                    <td className="py-2 px-3 text-right">₺3.50</td>
                                                    <td className="py-2 px-3 text-right text-[#C23B32]">3 rounds</td>
                                                    <td className="py-2 pl-3 font-sans text-[#57524A]">4,000+ (−15%)</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                    <p className="leading-relaxed">
                                        Ordering both boxes and labels from the same supplier in the same round earns an extra <strong className="text-[#1C1B18]">10% bundle discount</strong>. Every material order line carries a <span className="font-mono">₺1,000</span> setup fee. Raw warehouse capacity starts at <span className="font-mono">4,000</span> total units (boxes + labels); excess units pay <span className="font-mono">₺5/unit</span> overflow penalty per round.
                                    </p>
                                </div>
                            </details>

                            <details className="briefing-item surface-card rounded-2xl px-5 py-4">
                                <summary className="text-sm font-medium text-[#1C1B18]">
                                    Fleet specs, routing formula &amp; 40-hour dispatch cap
                                </summary>
                                <div className="pt-4 mt-3 border-t border-[#1C1B18]/10 space-y-2.5 text-xs text-[#57524A] leading-relaxed">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="p-3.5 rounded-xl bg-[#F4F1EA]">
                                            <p className="font-medium text-[#1C1B18]">Small Truck</p>
                                            <p className="font-mono tabular-nums mt-1">600 cap · 4 stops · ₺1,000 base + ₺2.50/km · Buy ₺9,000</p>
                                        </div>
                                        <div className="p-3.5 rounded-xl bg-[#F4F1EA]">
                                            <p className="font-medium text-[#1C1B18]">Big Truck</p>
                                            <p className="font-mono tabular-nums mt-1">1,200 cap · 8 stops · ₺2,500 base + ₺5.00/km · Buy ₺19,000</p>
                                        </div>
                                    </div>
                                    <p>
                                        Every route leaves and returns to Company Base in northwest Istanbul and must finish within <strong className="text-[#1C1B18]">40 hours</strong> (<span className="font-mono">distance / speed ≤ 40h</span>). Route operating cost follows <span className="font-mono text-[#1C1B18]">Base + Distance × Rate × (1 + (Speed − 70) / 100)</span>, so slower speeds save fuel on short loops while faster speeds unlock distant Anatolian cities.
                                    </p>
                                </div>
                            </details>

                            <details className="briefing-item surface-card rounded-2xl px-5 py-4">
                                <summary className="text-sm font-medium text-[#1C1B18]">
                                    Foreshadowed market events &amp; 4-round board investment votes
                                </summary>
                                <div className="pt-4 mt-3 border-t border-[#1C1B18]/10 space-y-2.5 text-xs text-[#57524A] leading-relaxed">
                                    <p>
                                        <strong className="text-[#1C1B18]">Market bulletins:</strong> when Market Events are enabled, macro shifts — such as Seasonal Packaging Surges (+18% demand), Raw Pulp Tightness (+20% supplier rates), Diesel Surcharges (+25% route cost), Port Congestion (+1 lead time), or Export Contracts (+12% demand &amp; +₺4/unit price) — are announced <strong className="text-[#1C1B18]">one round in advance</strong> so observant teams can pre-order stock, adjust forecasts, or tighten routes.
                                    </p>
                                    <p>
                                        <strong className="text-[#1C1B18]">Board checkpoints:</strong> after every 4th round (R4, R8, R12, R16), teams vote on one <span className="font-mono">₺25,000</span> 4-round company upgrade — <strong className="text-[#1C1B18]">Market Research</strong> (−5pp volatility), <strong className="text-[#1C1B18]">Factory Modernization</strong> (+250 capacity, −1% scrap), <strong className="text-[#1C1B18]">Supplier Partnership</strong> (−15% prices, −1 lead time), or <strong className="text-[#1C1B18]">Fleet Upgrade</strong> (−20% route costs) — or conserve cash.
                                    </p>
                                </div>
                            </details>

                            <details className="briefing-item surface-card rounded-2xl px-5 py-4">
                                <summary className="text-sm font-medium text-[#1C1B18]">
                                    Multiplayer rooms, classroom tournaments &amp; instructor leaderboard
                                </summary>
                                <div className="pt-4 mt-3 border-t border-[#1C1B18]/10 space-y-2 text-xs text-[#57524A] leading-relaxed">
                                    <p>
                                        In <strong className="text-[#1C1B18]">Independent rooms</strong>, four players join with a 6-character code and take one department each. As soon as the fourth department submits its plan, the round resolves automatically and updates every teammate’s ledger in real time.
                                    </p>
                                    <p>
                                        In <strong className="text-[#1C1B18]">Classroom tournaments</strong>, an instructor creates up to 40 teams sharing one deterministic market seed so every team faces identical demand curves and market events. Instructors monitor live standings by net worth, composite score, or service level, pause/resume the entire class for discussion, and export final grades to CSV.
                                    </p>
                                </div>
                            </details>
                        </div>
                    </section>
                </section>
            </main>
        </div>
    );
}
