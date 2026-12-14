// Shared Module Header — Quiet top workbench bar with department accent dot
function ModuleHeader({ title, iconKey, accentColor = '#1C1B18', currentTurn, totalTurns, subtitle, onBack }) {
    const maxTurns = totalTurns || (typeof GAME_CONFIG !== 'undefined' ? GAME_CONFIG.totalTurns : 20);
    const roundBadge = currentTurn ? `${formatRoundLabel(currentTurn)} / ${maxTurns}` : null;

    return (
        <header className="max-w-7xl mx-auto mb-6">
            <div className="surface-card rounded-2xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                    <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-[#FDFBF7]"
                        style={{ backgroundColor: accentColor }}
                    >
                        <Icon name={iconKey || 'box'} size={18} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <h1 className="text-xl sm:text-2xl font-medium text-[#1C1B18] tracking-tight leading-tight">
                                {title}
                            </h1>
                            {roundBadge && (
                                <span className="stamp-badge text-xs px-2.5 py-0.5 rounded-md bg-[#EBE5D9] text-[#57524A]">
                                    {roundBadge}
                                </span>
                            )}
                        </div>
                        {subtitle && (
                            <p className="text-sm text-[#57524A] mt-0.5">{subtitle}</p>
                        )}
                    </div>
                </div>

                <button
                    onClick={onBack}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#EBE5D9] text-[#1C1B18] text-sm font-medium hover:bg-[#DFD7C8] active:scale-[0.98] transition-[background-color,transform] duration-150"
                >
                    <Icon name="arrowLeft" size={16} />
                    <span>Operations board</span>
                </button>
            </div>
        </header>
    );
}
