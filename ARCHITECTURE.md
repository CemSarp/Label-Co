# Project Architecture — Label & Co. Supply Chain Simulation

## 1. Overview

**Label & Co.** is a configurable 8/12/20-round supply chain strategy game built with React 18, Tailwind CSS, and Firebase Firestore. It models an interconnected box-and-label manufacturer across four departments (**Sales**, **Production**, **Purchasing**, and **Logistics**) operating under a **one-round planning lag** with **parallel Purchasing & Logistics handoffs**:

- **Round T (Active):** Logistics delivers against pre-realized Round T city demand (closing the forecast-inflation exploit), Production executes the saved Round T goal, and Purchasing holds raw inventory and receives arriving shipments.
- **Round T + 1 (Planned):** Sales submits the next-round demand forecast and market strategy, Production locks the next-round MPS/MRP target, and Purchasing & Logistics execute in parallel once Production locks.

---

## 2. Deep Module Architecture

To maximize **locality** and **testability** within a zero-build browser script setup, all domain math sits behind pure, React-free modules:

| Module | File | Responsibility |
|---|---|---|
| **GameConfig** | `js/config/gameConfig.js` | Single source of truth for economic constants (`₺16,000` overhead, `1,400` cap, `600/1,200` trucks), campaign presets (`8/12/20`), 6 foreshadowed Market Events, suppliers, cities, crises, investments, and `createInitialGameState()`. |
| **Helpers** | `js/shared/helpers.js` | Moving average, exponential smoothing, linear regression demand trend, seeded FNV/Mulberry32 PRNG (`computeRoundDemandScenario`, `resolveDemandScenario`), `calculateForecastVarianceFee`, `evaluateTeamPerformance` (0–100 composite score & A–F grade), and `rollPlanningTargetsForward()`. |
| **PurchasingCalculator** | `js/purchasing/purchasingCalculator.js` | Effective supplier terms (combining *Supplier Partnership* and active Market Events), tiered bulk pricing, 10% same-supplier bundling, storage/overflow costs, target-round coverage, and EOQ advisor. |
| **LogisticsRouter** | `js/logistics/logisticsRouter.js` | Euclidean distance scaling (`10 km/unit`), depot-inclusive route evaluation, capacity/stop/40-hour constraint validation, Fleet Upgrade & Market Event cost multipliers, and the Clarke-Wright savings heuristic. |
| **SimulationEngine** | `js/engine/simulationEngine.js` | Pure state transitions for all four departments, pre-realized demand settlement, fixed overhead + forecast variance fee accounting, crisis rolls, `resolveTeamInvestmentVote()`, `applyInvestmentVoteAndAdvance()`, and `advanceToNextRound()`. |
| **FirebaseService** | `js/firebase/firebaseService.js` | Transactional Firestore session/class creation with campaign settings, parallel `Purchasing & Logistics` submission locking, stale-write-safe state merging, `submitInvestmentVote` / `finalizeInvestmentVote`, `setClassPaused`, and `verifyClassExists`. |
| **App Shell** | `app.js` | Thin UI router, signed admin session lifecycle (`sessionStorage`), synchronized `paused` and `voting` overlays, and stable Firestore subscription bridge. |

> **Script Load Order (`index.html`):** Because files share the global browser scope with in-browser Babel transpilation, `index.html` loads dependencies in strict topological order: `config` → `firebase` → `helpers` → pure domain modules (`purchasingCalculator`, `logisticsRouter`, `simulationEngine`) → shared UI (`Icons`, `ModuleHeader`, etc.) → screens → `app.js`.

---

## 3. Serverless Backend (`api/`) & Firestore Security (`firestore.rules`)

- **`api/_adminAuth.js`**: Shared helper for 4-hour HMAC-SHA256 admin session token signing/verification (`ADMIN_SESSION_SECRET` or key derived from `ADMIN_PIN`), constant-time `safeEqual`, and dual pre-parsed/streamed JSON body parsing.
- **`api/runtime-config.js` (`GET`)**: Reads Firebase web configuration from server environment variables and responds with `Cache-Control: no-store`.
- **`api/verify-instructor-pin.js` (`POST`)**: Rate-limited (`5` failures / `15 min` per IP → `429 Retry-After`) constant-time `ADMIN_PIN` verifier that issues `{ valid, adminToken, expiresAt }`.
- **`api/verify-admin-session.js` (`GET`/`POST`)**: Verifies `Authorization: Bearer <token>` (or JSON body `token`) server-side so `AdminPanelScreen` never unlocks on unverified client state.
- **`firestore.rules`**: Default-deny Firestore security rules validating 6-char room codes, monotonic turns, status state machine (`lobby` / `waiting_for_instructor` / `playing` / `paused` / `voting` / `completed`), seat-hijack protection, and append-only turn logs.

---

## 4. Classroom Demand & Event Fairness

Single-player and independent multiplayer rooms use a session seed or `Math.random`. Classroom tournaments seed `createInitialGameState`, `generateMarketEventSchedule`, `computeRoundDemandScenario`, and `rollPlanningTargetsForward` with `classCode` (`demandScenarioSeed`), ensuring every team in a class faces identical baseline demand shocks, city demand allocations, and Market Event calendars while their own decisions govern rankings.

---

## 5. Verification

Run the 12-suite behavioral test harness directly with Node.js (zero external dependencies):

```bash
node tests/workflow-planning.test.js
```

The test harness loads the exact browser modules into a Node `vm` context and exercises:
- Balanced opening defaults, campaign presets (`8/12/20`), and Challenge/Guided modes
- Pre-realized Sales–Logistics demand coupling and round roll-forward planning lag
- Deterministic classroom demand seeds, city allocations, and 1-round-foreshadowed Market Events
- `SimulationEngine` round resolution, `₺16,000` fixed overhead, `₺2/unit` forecast planning variance fee, P/L reconciliation, and 4-player majority investment voting
- Round-scaled multi-metric composite grading (`evaluateTeamPerformance`)
- `PurchasingCalculator` *Supplier Partnership* + Market Event pricing/lead-time interactions
- `LogisticsRouter` 40-hour time-limit enforcement, event multipliers, and Clarke-Wright routing
- `FirebaseService` parallel `Purchasing & Logistics` handoff guards, pause guards, and concurrent state merging
- `api/verify-instructor-pin.js` rate limiting (`429`), HMAC session token issuance, and `api/verify-admin-session.js` tamper rejection
