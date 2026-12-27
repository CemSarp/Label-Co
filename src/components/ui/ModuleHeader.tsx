import { ArrowLeft, CheckCircle2, Lock, Unlock } from 'lucide-react';
import { ROLE_META, type RoleId } from '../../engine';

interface ModuleHeaderProps {
  role: RoleId;
  currentTurn: number;
  totalTurns: number;
  subtitle: string;
  isLocked: boolean;
  onUnlock?: () => void;
  onBack: () => void;
  rightMeta?: React.ReactNode;
}

export function ModuleHeader({
  role,
  currentTurn,
  totalTurns,
  subtitle,
  isLocked,
  onUnlock,
  onBack,
  rightMeta,
}: ModuleHeaderProps) {
  const meta = ROLE_META[role];

  return (
    <header className="surface-card rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-mono text-xs font-semibold shrink-0"
          style={{ backgroundColor: meta.accent }}
        >
          {meta.shortCode}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-lg sm:text-xl font-medium text-[#1C1B18] tracking-tight">
              {meta.title}
            </h1>
            <span className="stamp-badge text-xs px-2 py-0.5 rounded-md bg-[#EBE5D9] text-[#57524A]">
              Round {currentTurn} / {totalTurns}
            </span>
            {isLocked && (
              <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md bg-[#E6F4F1] text-[#1F7A6B] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Locked
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-[#57524A] mt-0.5">{subtitle}</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {rightMeta}
        {isLocked && onUnlock && (
          <button
            type="button"
            onClick={onUnlock}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#1C1B18]/15 bg-[#FDFBF7] text-xs font-medium text-[#1C1B18] hover:bg-[#EBE5D9] transition-colors"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>Unlock to edit</span>
          </button>
        )}
        {!isLocked && (
          <span className="hidden sm:inline-flex items-center gap-1 text-xs text-[#7A746A] px-2">
            <Lock className="w-3 h-3" />
            Concurrent S&amp;OP
          </span>
        )}
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EBE5D9] text-xs font-medium text-[#1C1B18] hover:bg-[#E0D8C8] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Operations board</span>
        </button>
      </div>
    </header>
  );
}
