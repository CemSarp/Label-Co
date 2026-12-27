import { useState } from 'react';
import { ChevronDown, ChevronUp, Lightbulb } from 'lucide-react';

interface MissionBannerProps {
  title: string;
  goal: string;
  steps: string[];
  accentColor: string;
  defaultOpen?: boolean;
}

// Student-friendly plain-English orientation strip (no oversimplification, instant clarity)
export function MissionBanner({
  title,
  goal,
  steps,
  accentColor,
  defaultOpen = true,
}: MissionBannerProps) {
  const [expanded, setExpanded] = useState(defaultOpen);

  return (
    <div
      className="rounded-xl border px-4 py-3 bg-[#FDFBF7]"
      style={{ borderColor: `${accentColor}38` }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            className="w-6 h-6 rounded-lg flex items-center justify-center text-white shrink-0 mt-0.5"
            style={{ backgroundColor: accentColor }}
          >
            <Lightbulb className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#1C1B18]">{title}</div>
            <p className="text-xs text-[#57524A] leading-relaxed mt-0.5">{goal}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#57524A] hover:bg-[#EBE5D9]"
        >
          <span>{expanded ? 'Hide steps' : 'How to play'}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {expanded && (
        <ol className="mt-2.5 pt-2.5 border-t border-[#1C1B18]/8 grid sm:grid-cols-3 gap-2 text-[11px] text-[#57524A]">
          {steps.map((step, i) => (
            <li key={i} className="flex items-start gap-2 bg-[#F4F1EA]/70 rounded-lg px-2.5 py-2">
              <span
                className="w-4 h-4 rounded-full text-white font-mono text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5"
                style={{ backgroundColor: accentColor }}
              >
                {i + 1}
              </span>
              <span className="leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
