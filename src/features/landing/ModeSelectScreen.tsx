import { lazy, useState } from 'react';
import { ArrowRight, BookOpen, Compass, User, Users } from 'lucide-react';
import { ROLE_META, ROLES, type CampaignSettings } from '../../engine';
import { BrandMark } from '../../components/ui/BrandMark';
import { CampaignSettingsPicker } from '../../components/ui/CampaignSettingsPicker';
import { Scene3DShell } from '../../components/ui/Scene3DShell';

const HeroMiniTwin3D = lazy(() => import('./HeroMiniTwin3D'));

interface ModeSelectScreenProps {
  firebaseReady: boolean;
  notice: string;
  onDismissNotice: () => void;
  onStartSolo: (settings: CampaignSettings) => void;
  onOpenMultiplayer: () => void;
}

export function ModeSelectScreen({
  firebaseReady,
  notice,
  onDismissNotice,
  onStartSolo,
  onOpenMultiplayer,
}: ModeSelectScreenProps) {
  const [settings, setSettings] = useState<CampaignSettings>({
    totalTurns: 12,
    advisorMode: 'guided',
    eventsEnabled: true,
    roundTimerSeconds: 0,
  });

  return (
    <div className="min-h-screen board-grid-bg text-[#1C1B18]">
      <header className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandMark size={36} />
          <div>
            <div className="font-display text-base font-medium leading-tight">Label &amp; Co.</div>
            <div className="text-xs text-[#7A746A]">Supply chain simulation · v2</div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <a
            href="#operations-briefing"
            className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#57524A] hover:text-[#1C1B18] transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>IE Curriculum Guide</span>
          </a>
          <span className="stamp-badge text-xs px-3 py-1.5 rounded-lg bg-[#EBE5D9] text-[#57524A]">
            {settings.totalTurns} rounds · ₺100,000 start
          </span>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 pt-4 pb-16 space-y-16">
        {notice && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#FCEAE8] border border-[#C23B32]/25 text-sm text-[#8F241D]"
          >
            <span>{notice}</span>
            <button type="button" onClick={onDismissNotice} className="text-xs font-medium underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Hero Split */}
        <section className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-3">
              <h1 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-[#1C1B18] leading-[1.08]">
                Run the whole chain from forecast to highway
              </h1>
              <p className="text-base text-[#57524A] leading-relaxed max-w-xl">
                Lead a Turkish corrugated-box and adhesive-label manufacturer through concurrent S&amp;OP cycles — balancing Holt&apos;s demand forecasting, price elasticity, overtime manufacturing, dual-sourcing EOQ, and 3D Anatolian fleet routing.
              </p>
            </div>

            <div className="surface-card rounded-2xl p-4 sm:p-5">
              <CampaignSettingsPicker value={settings} onChange={setSettings} />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => onStartSolo(settings)}
                className="group text-left surface-card rounded-2xl p-5 hover:border-[#C84B24]/50 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#C84B24] text-white flex items-center justify-center">
                    <User className="w-4 h-4" />
                  </div>
                  <div className="font-display text-lg font-medium text-[#1C1B18]">
                    Solo campaign
                  </div>
                  <p className="text-xs text-[#57524A] leading-relaxed">
                    Command all four departments yourself — or let the built-in AI Co-Pilot manage other desks while you specialize.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#C84B24]">
                  <span>Start {settings.totalTurns}-round run</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenMultiplayer}
                className="group text-left surface-card rounded-2xl p-5 hover:border-[#1C1B18]/40 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-[#1C1B18] text-white flex items-center justify-center">
                      <Users className="w-4 h-4" />
                    </div>
                    <span className="stamp-badge text-[11px] px-2 py-0.5 rounded bg-[#EBE5D9] text-[#57524A]">
                      {firebaseReady ? 'Server synced' : 'Requires Firebase'}
                    </span>
                  </div>
                  <div className="font-display text-lg font-medium text-[#1C1B18]">
                    Team &amp; classroom
                  </div>
                  <p className="text-xs text-[#57524A] leading-relaxed">
                    Compete in 1–4 player teams with live S&amp;OP drafts, deterministic class seeds, board votes, and instructor controls.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1C1B18]">
                  <span>Open multiplayer lobby</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            </div>
          </div>

          {/* Right Hero Showcase: Live 3D Supply Chain Diorama + 4 Equal Role Overview */}
          <div className="lg:col-span-6 space-y-4">
            <Scene3DShell
              title="Interactive supply chain digital twin"
              subtitle="Drag to orbit · Vendors → Raw Warehouse → Packaging Plant → Anatolian Market"
              heightClass="h-[250px] sm:h-[280px]"
              render3D={({ paused }) => <HeroMiniTwin3D paused={paused} />}
              render2DFallback={() => (
                <div className="w-full h-full flex items-center justify-center bg-[#1C1B18] text-[#F4F1EA] p-6">
                  <div className="grid grid-cols-4 gap-3 w-full max-w-lg text-center text-xs font-mono">
                    <div className="p-3 rounded-xl bg-white/8">
                      <div className="text-[#6FA7EC]">01</div>
                      <div className="mt-1">Warehouse</div>
                    </div>
                    <div className="p-3 rounded-xl bg-white/8">
                      <div className="text-[#E0A96D]">02</div>
                      <div className="mt-1">Factory</div>
                    </div>
                    <div className="p-3 rounded-xl bg-white/8">
                      <div className="text-[#4CC38A]">03</div>
                      <div className="mt-1">Demand</div>
                    </div>
                    <div className="p-3 rounded-xl bg-white/8">
                      <div className="text-[#E5734E]">04</div>
                      <div className="mt-1">Fleet VRP</div>
                    </div>
                  </div>
                </div>
              )}
            />

            <div className="rounded-2xl bg-[#1C1B18] text-[#F4F1EA] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-mono text-[11px] text-[#A8A196]">
                    Concurrent S&amp;OP · Zero-wait desks
                  </div>
                  <div className="font-display text-base font-medium">
                    Four equally balanced executive workbenches
                  </div>
                </div>
                <span className="stamp-badge text-xs px-2.5 py-1 rounded bg-[#C84B24] text-white">
                  4 × 4 Decisions
                </span>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {ROLES.map((roleId, idx) => {
                  const meta = ROLE_META[roleId];
                  return (
                    <div key={roleId} className="rounded-xl bg-white/6 border border-white/10 p-3">
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className="inline-flex items-center gap-1.5 text-xs font-medium"
                          style={{ color: '#FDFBF7' }}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: meta.accent }}
                          />
                          {meta.name}
                        </span>
                        <span className="font-mono text-[11px] text-[#A8A196]">0{idx + 1}</span>
                      </div>
                      <p className="text-[11px] text-[#B8B1A6] leading-relaxed">{meta.summary}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Pedagogical Briefing */}
        <section id="operations-briefing" className="surface-card rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1C1B18]/10 pb-4">
            <div className="flex items-center gap-2.5">
              <Compass className="w-5 h-5 text-[#C84B24]" />
              <h2 className="font-display text-xl font-medium">
                Industrial Engineering Operations Manual
              </h2>
            </div>
            <span className="stamp-badge text-xs text-[#7A746A]">
              Designed for IE &amp; Operations Management courses
            </span>
          </div>

          <div className="divide-y divide-[#1C1B18]/10">
            <details className="briefing-item py-3.5" open>
              <summary className="font-display text-sm font-medium text-[#1C1B18]">
                How Concurrent S&amp;OP works (Zero idle waiting)
              </summary>
              <div className="pt-2.5 pl-6 text-sm text-[#57524A] space-y-2 leading-relaxed">
                <p>
                  At the start of every round, arriving raw materials unload into the warehouse and the factory automatically runs last round&apos;s locked MPS shift so finished-goods stock is final at <strong>t = 0</strong>. All four departments then work simultaneously while sharing live <strong>S&amp;OP Draft Signals</strong>. Any teammate can lock or unlock their desk until all seated players are ready, after which the authoritative engine resolves the round and computes causal P&amp;L insights.
                </p>
              </div>
            </details>

            <details className="briefing-item py-3.5">
              <summary className="font-display text-sm font-medium text-[#1C1B18]">
                Core IE models built into the simulation
              </summary>
              <div className="pt-2.5 pl-6 grid sm:grid-cols-2 gap-3 text-sm text-[#57524A]">
                <div>
                  <strong className="text-[#1C1B18]">Sales &amp; Demand:</strong> Moving Average, Simple Exponential Smoothing, Holt&apos;s Double Exponential Smoothing (MAPE/MAD/Tracking Signal), nonlinear price elasticity, promotional bullwhip hangover, and B2B SLA contracts.
                </div>
                <div>
                  <strong className="text-[#1C1B18]">Production &amp; Operations:</strong> Aggregate planning with regular + 25% overtime shift band, TPM preventive maintenance risk reduction, Six Sigma SPC scrap control, OEE, and 1-round capacity CapEx.
                </div>
                <div>
                  <strong className="text-[#1C1B18]">Purchasing &amp; Inventory:</strong> Dual-sourcing supplier allocation, EOQ with quantity tiers, safety stock (z·σ·√L) and ROP, 10% same-supplier bundling, incoming QA audits, air-freight expediting, and warehouse overflow economics.
                </div>
                <div>
                  <strong className="text-[#1C1B18]">Logistics &amp; Distribution:</strong> Capacitated VRP across 20 Turkish cities, Clarke-Wright Savings + 2-Opt local search, 40-hour driver clock vs. cruise speed fuel curves, and flat-rate 3PL spot outsourcing.
                </div>
              </div>
            </details>

            <details className="briefing-item py-3.5">
              <summary className="font-display text-sm font-medium text-[#1C1B18]">
                Working capital, Bullwhip tracking &amp; classroom fairness
              </summary>
              <div className="pt-2.5 pl-6 text-sm text-[#57524A] leading-relaxed">
                Every team starts with ₺100,000 liquid cash and faces ₺16,000/round fixed overhead. Dipping into negative cash draws automatically from a 4%/round working-capital credit line. Every classroom tournament shares one deterministic seed for demand shocks and foreshadowed Market Events, ensuring leaderboard rankings reward analytical coordination rather than lucky rolls.
              </div>
            </details>
          </div>
        </section>
      </main>
    </div>
  );
}
