// Collapsible Role Brief Panel
function RoleInfoPanel({ role, title, children }) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <div className="surface-card rounded-2xl overflow-hidden">
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                aria-expanded={isOpen}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#EBE5D9]/50 transition-colors duration-150"
            >
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#EBE5D9] text-[#57524A] flex items-center justify-center shrink-0">
                        <Icon name="info" size={16} />
                    </div>
                    <div className="min-w-0">
                        <p className="text-xs text-[#7A746A]">Role brief</p>
                        <h3 className="text-sm font-medium text-[#1C1B18] truncate">{title || role}</h3>
                    </div>
                </div>
                <Icon
                    name="chevronDown"
                    size={16}
                    className={`text-[#7A746A] transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                />
            </button>
            {isOpen && (
                <div className="px-5 pb-5 pt-3 text-sm text-[#57524A] leading-relaxed border-t border-[#1C1B18]/10">
                    {children}
                </div>
            )}
        </div>
    );
}
