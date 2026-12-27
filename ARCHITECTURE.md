# Project Architecture — Label & Co. v2

## 1. System Overview

**Label & Co. v2** is a Vite + React 18 + TypeScript + Tailwind CSS v4 + Three.js (`@react-three/fiber`) Industrial Engineering supply chain simulation backed by **Vercel Serverless Functions (`api/`)**, **Firebase Authentication**, and **Cloud Firestore**.

It models an end-to-end Turkish box-and-label manufacturer operating under **Concurrent S&OP**:

1. **Opening Tick (`t = 0`, deterministic):** Arriving raw material orders unload at the warehouse, completed expansions come online, last round's locked MPS shift executes automatically (`executeScheduledProductionRun`), and realized Round `T` city orders appear across Anatolia.
2. **Concurrent Operations Window:** All four executive desks (**Sales**, **Production**, **Purchasing**, **Logistics**) operate simultaneously while exchanging live, debounced **Draft Signals** (`sessions/{roomCode}/drafts/{role}`). Players can lock or unlock their plans until all seated human players are ready.
3. **Authoritative Closing & Debrief:** The final lock triggers atomic round resolution (filling any unoccupied seats in 1–3 player rooms via deterministic **AI Co-Pilot**), exact `₺1` P&L closing with working-capital overdraft interest (`4%/round`), **Bullwhip Amplitude Ratio** tracking ($\sigma_{\text{orders}} / \sigma_{\text{demand}}$), **Causal P&L Attribution**, and final-round salvage credits.

---

## 2. Deep Module & Seam Architecture

Following deep-module design principles (see `CONTEXT.md`), all domain rules sit behind narrow interfaces at clean seams:

### 2.1 Shared Pure Engine (`src/engine/`)
Zero React, DOM, or network dependencies. Imported directly by the Vite frontend (`SoloSessionAdapter`), bundled into `api/_engine.cjs` via esbuild for Vercel Node 22 functions, and tested directly in Vitest:

| Module | File | Responsibility |
|---|---|---|
| **Config & PRNG** | `src/engine/config.ts` | Single source of truth for economic constants, elasticity, TPM/SPC/Overtime/CapEx tiers, suppliers, 20 Anatolian cities + 4 corridors, 3 truck specs + 3PL tariff, 8 Market Events, 4 Board Investments, and seeded FNV/Mulberry32 PRNG. |
| **Forecasting** | `src/engine/forecasting.ts` | Moving Average, SES, Holt's Double Exponential Smoothing, live MAPE/MAD/Tracking Signal backtesting, nonlinear price elasticity, consecutive-promo dip, SLA contracts, and forecast variance fees. |
| **Production** | `src/engine/production.ts` | Regular + 25% Overtime band, TPM maintenance disruption probabilities, Six Sigma SPC scrap mitigation, OEE, time-phased MRP waterfall, 1-round capacity CapEx, and round-start shift execution. |
| **Purchasing** | `src/engine/purchasing.ts` | Dual-sourcing primary/hedge line evaluation, bulk discount tiers, 10% primary bundle rebate, QA lot audit, air-freight expedite, EOQ + Safety Stock (`z·σ·√L`) / ROP advisor, 3-round pipeline timeline, and combined warehouse overflow. |
| **Logistics** | `src/engine/logistics.ts` | Depot-inclusive Euclidean VRP distance, 40h driver clock & speed-fuel validation, Clarke-Wright Savings + 2-Opt local search, 3PL spot outsourcing, and fleet CapEx. |
| **AI Co-Pilot** | `src/engine/copilot.ts` | Deterministic rule-based planner covering unoccupied seats (1–3 player rooms), Solo assistant completion, and instructor deadlock rescue. |
| **Simulation** | `src/engine/simulation.ts` | `createCampaign` (clean public/private split), `resolveRound`, `advanceToNextRound`, `resolveTeamInvestmentVote`, `applyInvestmentVoteAndAdvance`, `calculateBullwhipRatio`, and `evaluateTeamPerformance`. |

### 2.2 Client Execution Seam (`SessionPort`)
`src/session/SessionPort.ts` defines one narrow client interface (`subscribe`, `updateDraft`, `lockDecision`, `unlockDecision`, `castVote`, `continueFromSummary`, `destroy`) satisfied by two real adapters:
- **`SoloSessionAdapter`**: Runs `src/engine/` in-process with zero network latency.
- **`MultiplayerSessionAdapter`**: Subscribes via push-only Firestore `onSnapshot` (`sessions/{roomCode}` + `drafts/*`), writes debounced per-role drafts, persists student reconnect credentials in `sessionStorage`, and sends all authoritative actions to `/api/session/*` with Firebase ID Tokens.

### 2.3 Server Persistence Seam (`SessionStorePort`)
`api/_store.js` defines one narrow persistence interface (`createSessionAtomic`, `createClassAtomic`, `runSessionTransaction`, `querySessionsByClassCode`, `listSessionsMeta`, `patchSessionsBatch`, `deleteSessionDeep`, `checkAndRecordRateLimit`) satisfied by two real adapters:
- **`FirestoreRestStoreAdapter`**: Production zero-dependency Node 22 adapter over the Firestore REST API using Service Account OAuth2, real `readWrite` OCC transactions (`:beginTransaction` → `:batchGet` → `:commit` with retry), `NaN`/`Infinity` codec guards, recursive subcollection deletion, and persistent `_rateLimits` tracking.
- **`InMemoryStoreAdapter`**: Deterministic in-memory transactional store powering fast behavioral API concurrency and security tests in Vitest.

---

## 3. Server-Authoritative Concurrency & Security Model

- **Zero Client Game-State Writes:** `firestore.rules` enforces `allow create, update, delete: if false;` on `sessions/{roomCode}`, `turns/{turnId}`, `_private/{docId}`, and `_rateLimits/{key}`. Clients cannot alter `netWorth`, skip turns, or forge costs.
- **Hidden State Separation:** Deterministic RNG seeds, unannounced future Market Events (`round > currentTurn + 1`), locked decisions, and salted personal Reconnect PIN hashes reside strictly inside `sessions/{roomCode}/_private/state` (`allow read, write: if false;` for all client SDKs).
- **Room Isolation:** `sessions/{roomCode}` allows `get` strictly to verified `{ admin: true }` instructors or seated players whose `request.auth.uid` is in `resource.data.seatUids`, blocking rival-team snooping.
- **Seat Hijack Defense:** Reclaiming an occupied seat via `POST /api/session/join` requires matching `uid`, a matching salted personal Reconnect PIN, or instructor admin claim (never just supplying a visible name from `/api/class-roster`).
- **Quota Efficiency:** Redundant client `setInterval` polling is completely eliminated. Gameplay and Instructor consoles rely purely on Firestore `onSnapshot` push, while `/api/class-roster` sets `Cache-Control: public, s-maxage=3, stale-while-revalidate=5` to cut classroom lobby reads by >95%.
- **Non-Unmounting Pause & Deadlock Rescue:** Instructor pause renders as a native `<dialog>` over mounted workbenches (preserving unsaved student drafts) and tracks `pausedFromStatus` (`playing` | `voting`). Instructors can rescue stuck teams via `forceAdvanceRound` (AI Co-Pilot) or `releaseSeat`.
- **Browser Hardening:** Vite precompiles TypeScript & Tailwind CSS cleanly, removing `'unsafe-eval'` from `vercel.json` CSP and lazy-loading Three.js chunks (`3–5 KB` per 3D twin + split `three-vendor` chunk).

---

## 4. Verification

```bash
npm run build   # esbuild api/_engine.cjs + tsc --noEmit + vite build
npm test        # 17 Vitest suites across tests/engine.test.ts, tests/api.test.ts, tests/ui.test.tsx
```
