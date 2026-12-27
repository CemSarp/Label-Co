import { useId, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';

export interface ConceptEntry {
  term: string;
  plainEnglish: string;
  whyItMatters: string;
  formula?: string;
}

export const IE_CONCEPTS: Record<string, ConceptEntry> = {
  sop: {
    term: 'Concurrent S&OP (Sales & Operations Planning)',
    plainEnglish: 'All four departments plan together in the same round while seeing each other’s live draft numbers.',
    whyItMatters: 'Prevents Sales from promising orders the Factory cannot build or Purchasing forgot to buy boxes for.',
  },
  holt: {
    term: 'Holt’s Double Exponential Smoothing',
    plainEnglish: 'A forecasting method that tracks BOTH the current demand level (α) and the upward/downward trend slope (β).',
    whyItMatters: 'Moving Average lags behind growing demand; Holt’s Trend follows growth so you avoid ₺2/u forecast miss fees.',
    formula: 'Lₜ = α·Dₜ + (1−α)(Lₜ₋₁ + Tₜ₋₁),  Fₜ₊₁ = Lₜ + Tₜ',
  },
  mape: {
    term: 'MAPE, MAD & Tracking Signal (Bias)',
    plainEnglish: 'MAPE is average % miss, MAD is average unit miss, and Tracking Signal shows if a model consistently under- (+) or over- (−) predicts.',
    whyItMatters: 'Pick the model with the lowest MAPE and Bias closest to 0 before locking your forecast.',
  },
  elasticity: {
    term: 'Nonlinear Price Elasticity',
    plainEnglish: 'Raising price increases profit per unit, but customers buy fewer units. Lowering price boosts volume to clear excess stock.',
    whyItMatters: 'No single price wins every round: raise price when factory capacity is tight; lower price if finished goods pile up.',
    formula: 'Demand Multiplier = (Price / ₺59)⁻¹·⁶⁵',
  },
  sla: {
    term: 'B2B Service Level Agreement (SLA)',
    plainEnglish: 'A contract promise to deliver at least 97% of customer orders in exchange for +₺3.50 extra per box sold.',
    whyItMatters: 'Great profit boost when your factory & fleet can fulfill demand — painful ₺16/u penalty if you stock out.',
  },
  overtime: {
    term: 'Aggregate Planning (Regular vs. Overtime)',
    plainEnglish: 'Your plant builds up to regular capacity at ₺12/box, plus up to 25% extra overtime at ₺18.50/box.',
    whyItMatters: 'Use overtime for temporary demand spikes; invest in permanent capacity only when demand stays high.',
  },
  tpm: {
    term: 'TPM (Total Productive Maintenance)',
    plainEnglish: 'Paying upfront for planned servicing lowers the chance of surprise machine breakdowns during your shift.',
    whyItMatters: 'A single mid-shift breakdown can wipe out 60% of production — scheduled PM usually pays for itself.',
  },
  spc: {
    term: 'Six Sigma SPC (Statistical Process Control)',
    plainEnglish: 'Automated quality inspection cuts baseline defective scrap from 2.8% down to 0.8% and halves crisis scrap.',
    whyItMatters: 'Saves both raw materials and lost sales when running large production batches.',
  },
  mrp: {
    term: 'Time-Phased MRP (Material Requirements Planning)',
    plainEnglish: 'Calculates exact boxes and labels needed for next round after subtracting what is on hand and arriving in transit.',
    whyItMatters: 'If Purchasing falls short of the MRP gap, the factory is forced to stop early even with spare machine capacity.',
    formula: 'Net Gap = max(0, Planned MPS − On-Hand − Arriving Stock)',
  },
  eoq_rop: {
    term: 'EOQ & Safety Stock Reorder Point (ROP)',
    plainEnglish: 'EOQ balances ₺1,000 order setup fees against storage fees; ROP tells you when to reorder so stock lasts through supplier lead time.',
    whyItMatters: 'Ordering too often wastes setup fees; ordering too much overflows the 4,000-unit warehouse (₺5/u penalty).',
    formula: 'EOQ = √(2DS / H),   ROP = D·L + z·σ·√L',
  },
  dual_sourcing: {
    term: 'Dual-Sourcing & Bundling Trade-off',
    plainEnglish: 'Ordering boxes and labels from the same primary supplier earns 10% off, while splitting with a fast 1R hedge supplier protects against stockouts.',
    whyItMatters: 'Use cheap 2R/3R suppliers (Beta/Delta) for steady base stock and fast 1R Alpha for emergency top-ups.',
  },
  vrp_2opt: {
    term: 'CVRP, Clarke-Wright & 2-Opt Routing',
    plainEnglish: 'Clarke-Wright groups nearby cities to save depot round-trips; 2-Opt untangles crossing route legs to trim extra kilometers.',
    whyItMatters: 'Shorter routes reduce fuel bills and help trucks finish inside the strict 40-hour driver clock.',
  },
  three_pl: {
    term: '3PL Spot Carrier Outsourcing',
    plainEnglish: 'Pay a third-party logistics partner a flat ₺16/unit to deliver to a distant city instead of sending your own truck across Anatolia.',
    whyItMatters: 'Driving 1,500 km to deliver 80 boxes to Van costs far more than 80 × ₺16 = ₺1,280 with 3PL!',
  },
  bullwhip: {
    term: 'Bullwhip Amplitude Ratio',
    plainEnglish: 'Compares how wildly your raw-material orders swing versus actual customer demand swings (σ_orders / σ_demand).',
    whyItMatters: 'Close to 1.0x means smooth, calm ordering. Above 3.0x means panic-ordering and stock swings are hurting margins.',
  },
};

export function ConceptHint({ conceptKey, label }: { conceptKey: keyof typeof IE_CONCEPTS; label?: string }) {
  const [open, setOpen] = useState(false);
  const popId = useId();
  const entry = IE_CONCEPTS[conceptKey];
  if (!entry) return null;

  return (
    <span className="relative inline-flex items-center align-middle">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-controls={popId}
        aria-label={`Explain ${entry.term}`}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium text-[#57524A] hover:text-[#1C1B18] hover:bg-[#EBE5D9] transition-colors"
      >
        <HelpCircle className="w-3.5 h-3.5 text-[#C84B24]" />
        {label && <span>{label}</span>}
      </button>

      {open && (
        <div
          id={popId}
          role="region"
          aria-label={entry.term}
          className="absolute left-0 top-full mt-1.5 z-50 w-72 sm:w-80 rounded-xl bg-[#1C1B18] text-[#F4F1EA] p-3.5 shadow-xl border border-white/15 text-left space-y-1.5"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="font-display text-xs font-semibold text-[#FDFBF7]">{entry.term}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close explanation"
              className="text-[#A8A196] hover:text-white p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-[#E6DFD1] leading-relaxed">{entry.plainEnglish}</p>
          <p className="text-[11px] text-[#4CC38A] leading-relaxed">
            <strong>Tip:</strong> {entry.whyItMatters}
          </p>
          {entry.formula && (
            <div className="font-mono text-[10px] px-2 py-1 rounded bg-white/10 text-[#F4F1EA]">
              {entry.formula}
            </div>
          )}
        </div>
      )}
    </span>
  );
}
