import { GAME_CONFIG, type CampaignSettings, type CampaignTurns } from '../../engine';

interface CampaignSettingsPickerProps {
  value: CampaignSettings;
  onChange: (next: CampaignSettings) => void;
  showTimer?: boolean;
}

const TIMER_OPTIONS = [
  { label: 'Untimed', seconds: 0 },
  { label: '2 min', seconds: 120 },
  { label: '3 min', seconds: 180 },
  { label: '5 min', seconds: 300 },
];

export function CampaignSettingsPicker({
  value,
  onChange,
  showTimer = false,
}: CampaignSettingsPickerProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#57524A]">Campaign length</span>
        <div className="inline-flex rounded-lg bg-[#EBE5D9] p-0.5">
          {GAME_CONFIG.core.campaignPresets.map((preset) => {
            const active = value.totalTurns === preset.turns;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChange({ ...value, totalTurns: preset.turns as CampaignTurns })}
                className={`px-3 py-1 rounded-md text-xs font-mono transition-colors ${
                  active
                    ? 'bg-[#1C1B18] text-[#FDFBF7]'
                    : 'text-[#57524A] hover:text-[#1C1B18]'
                }`}
              >
                {preset.turns}R · {preset.durationHint}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#57524A]">Analytics &amp; shocks</span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onChange({
                ...value,
                advisorMode: value.advisorMode === 'guided' ? 'challenge' : 'guided',
              })
            }
            className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
              value.advisorMode === 'guided'
                ? 'bg-[#E6F4F1] border-[#1F7A6B]/30 text-[#1F7A6B]'
                : 'bg-[#FDF3E3] border-[#B4690E]/30 text-[#B4690E]'
            }`}
          >
            {value.advisorMode === 'guided' ? 'Guided advisors on' : 'Challenge exam (advisors off)'}
          </button>

          <button
            type="button"
            onClick={() => onChange({ ...value, eventsEnabled: !value.eventsEnabled })}
            className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
              value.eventsEnabled
                ? 'bg-[#F4F1EA] border-[#1C1B18]/15 text-[#1C1B18]'
                : 'bg-transparent border-[#1C1B18]/12 text-[#7A746A]'
            }`}
          >
            Market events: {value.eventsEnabled ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {showTimer && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#57524A]">Round clock</span>
          <div className="inline-flex rounded-lg bg-[#EBE5D9] p-0.5">
            {TIMER_OPTIONS.map((opt) => (
              <button
                key={opt.seconds}
                type="button"
                onClick={() => onChange({ ...value, roundTimerSeconds: opt.seconds })}
                className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors ${
                  value.roundTimerSeconds === opt.seconds
                    ? 'bg-[#1C1B18] text-[#FDFBF7]'
                    : 'text-[#57524A] hover:text-[#1C1B18]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
