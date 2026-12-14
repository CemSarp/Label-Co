// Investment Vote Screen — Solo board decision OR synchronized 4-player team vote
function InvestmentVoteScreen({ gameState, gameMode, sessionInfo, sessionData, onVoteSubmit }) {
    const [selectedOption, setSelectedOption] = useState(null);
    const nextStartTurn = gameState.currentTurn + 1;
    const isMultiplayer = gameMode === 'multi' && sessionInfo && sessionData;
    const teamVotes = (isMultiplayer && sessionData.votes) || {};
    const myCastVote = isMultiplayer ? teamVotes[sessionInfo.role] : null;

    const handleSubmit = () => {
        if (selectedOption === null) return;
        if (selectedOption === 'skip') {
            onVoteSubmit(null);
        } else {
            const chosen = INVESTMENT_OPTIONS[selectedOption];
            onVoteSubmit({
                id: chosen.id,
                name: chosen.name,
                iconKey: chosen.iconKey,
                cost: chosen.cost,
                duration: chosen.duration,
                startTurn: nextStartTurn,
                endTurn: nextStartTurn + chosen.duration,
                effects: chosen.effects
            });
        }
    };

    const canAfford = (cost) => gameState.financials.netWorth >= cost;

    const getEffectLines = (effects) => {
        const lines = [];
        if (effects.demandVariabilityReduction) {
            lines.push(`Demand volatility reduced by ${(effects.demandVariabilityReduction * 100).toFixed(0)} percentage points`);
        }
        if (effects.capacityBonus) {
            lines.push(`+${effects.capacityBonus} units factory production capacity`);
        }
        if (effects.scrapReduction) {
            lines.push(`-${(effects.scrapReduction * 100).toFixed(0)}% production scrap rate`);
        }
        if (effects.materialCostReduction) {
            lines.push(`-${(effects.materialCostReduction * 100).toFixed(0)}% supplier material prices`);
        }
        if (effects.leadTimeReduction) {
            lines.push(`-${formatRoundDuration(effects.leadTimeReduction)} supplier lead time (min 1)`);
        }
        if (effects.transportCostReduction) {
            lines.push(`-${(effects.transportCostReduction * 100).toFixed(0)}% logistics route costs`);
        }
        return lines;
    };

    const getVotersForId = (choiceId) => {
        if (!isMultiplayer) return [];
        return MULTIPLAYER_ROLES.filter((r) => teamVotes[r] === choiceId);
    };

    return (
        <div className="min-h-screen board-grid-bg px-4 sm:px-6 py-10 flex items-center justify-center">
            <div className="max-w-5xl w-full space-y-6 animate-enter">
                <header className="surface-card rounded-2xl p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <span className="stamp-badge text-xs px-2.5 py-1 rounded-md bg-[#1C1B18] text-[#F4F1EA]">
                            Board checkpoint · After Round {gameState.currentTurn}
                        </span>
                        <h1 className="font-display text-2xl sm:text-3xl font-medium text-[#1C1B18] tracking-tight mt-3">
                            {isMultiplayer ? 'Team strategic investment vote' : 'Strategic investment vote'}
                        </h1>
                        <p className="text-sm text-[#57524A] mt-1">
                            {isMultiplayer
                                ? `Each seated department casts one ballot. Majority choice activates for Rounds ${nextStartTurn}–${nextStartTurn + 3}.`
                                : `Approve one company-wide upgrade active for Rounds ${nextStartTurn} through ${nextStartTurn + 3}, or conserve cash.`}
                        </p>
                    </div>
                    <div className="px-4 py-3 rounded-xl bg-[#EBE5D9] text-right">
                        <p className="text-xs text-[#7A746A]">Available net worth</p>
                        <p className={`font-mono text-2xl font-medium tabular-nums ${gameState.financials.netWorth >= 25000 ? 'text-[#1E7E4E]' : 'text-[#C23B32]'}`}>
                            ₺{gameState.financials.netWorth.toLocaleString()}
                        </p>
                    </div>
                </header>

                {isMultiplayer && (
                    <div className="surface-card rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <span className="font-medium text-[#1C1B18]">Live team ballot status</span>
                        <div className="flex flex-wrap items-center gap-2">
                            {MULTIPLAYER_ROLES.map((r) => {
                                const player = sessionData.players && sessionData.players[r];
                                if (!player) return null;
                                const voted = Boolean(teamVotes[r]);
                                return (
                                    <span
                                        key={r}
                                        className={`stamp-badge px-2.5 py-1 rounded-md ${voted ? 'bg-[#E8F5EE] text-[#1E7E4E]' : 'bg-[#EBE5D9] text-[#7A746A]'}`}
                                    >
                                        {ROLE_LABELS[r].shortCode} ({player.name}): {voted ? 'Voted' : 'Pending'}
                                    </span>
                                );
                            })}
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {INVESTMENT_OPTIONS.map((option, index) => {
                        const affordable = canAfford(option.cost);
                        const isSelected = myCastVote ? myCastVote === option.id : selectedOption === index;
                        const effectLines = getEffectLines(option.effects);
                        const voters = getVotersForId(option.id);

                        return (
                            <button
                                key={option.id}
                                type="button"
                                onClick={() => !myCastVote && affordable && setSelectedOption(index)}
                                disabled={!affordable || Boolean(myCastVote)}
                                className={`surface-card rounded-2xl p-6 text-left transition-[border-color,background-color,transform] duration-150 ${
                                    isSelected
                                        ? 'border-[#C84B24] ring-1 ring-[#C84B24] bg-[#FDF7F4]'
                                        : affordable && !myCastVote
                                            ? 'hover:border-[#1C1B18]/35 active:scale-[0.99]'
                                            : 'opacity-60 cursor-not-allowed bg-[#EBE5D9]/50'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-3 mb-3">
                                    <div className="flex items-center gap-3">
                                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isSelected ? 'bg-[#C84B24] text-white' : 'bg-[#EBE5D9] text-[#1C1B18]'}`}>
                                            <Icon name={option.iconKey || 'award'} size={18} />
                                        </div>
                                        <div>
                                            <h3 className="font-display text-base font-medium text-[#1C1B18]">{option.name}</h3>
                                            <p className="text-xs text-[#7A746A] font-mono tabular-nums">
                                                Rounds {nextStartTurn}–{nextStartTurn + option.duration - 1}
                                            </p>
                                        </div>
                                    </div>
                                    <span className="font-mono text-sm font-medium text-[#1C1B18] tabular-nums">
                                        ₺{option.cost.toLocaleString()}
                                    </span>
                                </div>

                                <p className="text-sm text-[#57524A] leading-relaxed mb-4">{option.description}</p>

                                <ul className="space-y-1.5">
                                    {effectLines.map((line, idx) => (
                                        <li key={idx} className="flex items-center gap-2 text-xs text-[#1E7E4E]">
                                            <Icon name="check" size={14} className="shrink-0" />
                                            <span>{line}</span>
                                        </li>
                                    ))}
                                </ul>

                                {voters.length > 0 && (
                                    <div className="mt-3 pt-2.5 border-t border-[#1C1B18]/10 flex items-center gap-1.5">
                                        <span className="text-[11px] text-[#7A746A]">Votes:</span>
                                        {voters.map((r) => (
                                            <span key={r} className="stamp-badge text-[10px] px-1.5 py-0.5 rounded bg-[#1C1B18] text-white">
                                                {ROLE_LABELS[r].shortCode}
                                            </span>
                                        ))}
                                    </div>
                                )}

                                {!affordable && (
                                    <p className="text-xs text-[#C23B32] font-medium mt-3">
                                        Insufficient net worth to fund this upgrade
                                    </p>
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* Skip Option */}
                <button
                    type="button"
                    onClick={() => !myCastVote && setSelectedOption('skip')}
                    disabled={Boolean(myCastVote)}
                    className={`w-full surface-card rounded-2xl p-5 text-left flex items-center justify-between gap-4 transition-[border-color,background-color] duration-150 ${
                        (myCastVote === 'skip' || selectedOption === 'skip')
                            ? 'border-[#1C1B18] ring-1 ring-[#1C1B18] bg-[#EBE5D9]/60'
                            : 'hover:border-[#1C1B18]/35'
                    }`}
                >
                    <div className="flex items-center gap-3.5">
                        <div className="w-10 h-10 rounded-xl bg-[#EBE5D9] text-[#57524A] flex items-center justify-center shrink-0">
                            <Icon name="skipForward" size={18} />
                        </div>
                        <div>
                            <h3 className="font-display text-base font-medium text-[#1C1B18]">Skip investment cycle</h3>
                            <p className="text-sm text-[#57524A]">Keep reserves untouched and continue straight to Round {nextStartTurn}</p>
                        </div>
                    </div>
                    <span className="font-mono text-sm font-medium text-[#57524A] tabular-nums">₺0</span>
                </button>

                <div className="flex justify-end">
                    {myCastVote ? (
                        <div className="px-5 py-3 rounded-xl bg-[#1C1B18] text-[#F4F1EA] text-sm font-medium">
                            Your vote is recorded — waiting for remaining teammates
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={handleSubmit}
                            disabled={selectedOption === null}
                            className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl font-medium text-base transition-[background-color,transform] duration-150 ${
                                selectedOption !== null
                                    ? 'bg-[#C84B24] hover:bg-[#A93D1B] text-white active:scale-[0.98]'
                                    : 'bg-[#DFD7C8] text-[#7A746A] cursor-not-allowed'
                            }`}
                        >
                            <span>
                                {selectedOption !== null
                                    ? (isMultiplayer ? 'Cast team ballot' : `Confirm and begin Round ${nextStartTurn}`)
                                    : 'Select an option above'}
                            </span>
                            <Icon name="arrowRight" size={18} />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
