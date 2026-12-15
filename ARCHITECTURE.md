# Project Architecture — Label & Co. Supply Chain Simulation

## 1. Overview

**Label & Co.** is a configurable 8/12/20-round supply chain strategy game built with React 18, Tailwind CSS, Firebase Authentication, and Cloud Firestore. It models an interconnected box-and-label manufacturer across four departments (**Sales**, **Production**, **Purchasing**, and **Logistics**) operating under a **one-round planning lag** with **Two-Track Parallelism**:

- **Round Start (Automatic Execution):** Raw material shipments arrive and the plant automatically runs the previous round's locked manufacturing goal (`executeScheduledProductionRun`), making finished-goods inventory final at `t = 0`.
- **Track A — Fulfillment (Round T):** **Logistics** starts immediately at `t = 0`, routing trucks across Turkey against pre-realized Round T city demand (closing the forecast-inflation exploit).
- **Track B — S&OP Planning (Round T + 1):** **Sales → Production → Purchasing** run simultaneously alongside Logistics. Waiting roles (**Production**, **Purchasing**) can open their desks in **Draft Mode** to inspect data and prepare inputs; submit unlocks automatically once upstream commits.
- **Final-Round Salvage Credit:** On the final round (`T = totalTurns`), remaining raw materials (`₺4.50`/box, `₺2.25`/label) and finished goods (`₺18`/unit) receive a salvage credit to prevent end-of-campaign horizon gaming.

---

## 2. Deep Module Architecture

To maximize **locality** and **testability** within a zero-build browser script setup, all domain math sits behind pure, React-free modules:

| Module | File | Responsibility |
|---|---|---|
| **GameConfig** | `js/config/gameConfig.js` | Single source of truth for economic constants (`₺16,000` overhead, `1,400` cap, `600/1,200` trucks, final salvage rates), campaign presets (`8/12/20`), 6 foreshadowed Market Events, suppliers, cities, crises, investments, and `createInitialGameState()`. |
| **Helpers** | `js/shared/helpers.js` | Moving average, exponential smoothing, linear regression demand trend, seeded FNV/Mulberry32 PRNG (`computeRoundDemandScenario`, `resolveDemandScenario`), `calculateForecastVarianceFee`, `evaluateTeamPerformance` (0–100 composite score & A–F grade), and `rollPlanningTargetsForward()`. |
| **PurchasingCalculator** | `js/purchasing/purchasingCalculator.js` | Effective supplier terms (combining *Supplier Partnership* and active Market Events), tiered bulk pricing, 10% same-supplier bundling, storage/overflow costs, target-round coverage, and EOQ advisor. |
| **LogisticsRouter** | `js/logistics/logisticsRouter.js` | Euclidean distance scaling (`10 km/unit`), depot-inclusive route evaluation, capacity/stop/40-hour constraint validation, Fleet Upgrade & Market Event cost multipliers, and the Clarke-Wright savings heuristic. |
| **SimulationEngine** | `js/engine/simulationEngine.js` | Pure state transitions for all four departments, automatic round-start factory shift execution (`executeScheduledProductionRun`), pre-realized demand settlement, fixed overhead + forecast variance fee + final salvage accounting, crisis rolls, `resolveTeamInvestmentVote()`, `applyInvestmentVoteAndAdvance()`, and `advanceToNextRound()`. |
| **FirebaseService** | `js/firebase/firebaseService.js` | Firebase Anonymous Auth + instructor Custom Auth Token sign-in, `experimentalAutoDetectLongPolling` transport reliability, transactional UID-bound `joinSession`, Two-Track `submitTurn`, atomic `resolveAndAdvanceTurn`, server-enforced Admin API client (`/api/admin/class`), and scoped roster loader (`/api/class-roster`). |
| **App Shell** | `app.js` | Thin UI router, signed admin session lifecycle (`sessionStorage`), synchronized `paused` and `voting` overlays, single authoritative Firestore subscription with tab-focus/server re-sync, and Draft Mode coordination. |

> **Script Load Order (`index.html`):** Because files share the global browser scope with in-browser Babel transpilation, `index.html` loads pinned production minified CDN bundles with **SHA-384 Subresource Integrity (SRI)** hashes in strict topological order: `config` → `firebase` (app, auth, firestore) → `helpers` → pure domain modules → shared UI → screens → `app.js`.

---

## 3. Serverless Backend (`api/`) & Defense-in-Depth Security

All privileged classroom actions and data access are enforced at the server and database layers (not only in the React UI):

- **`api/_adminAuth.js`**: 4-hour HMAC-SHA256 admin session token signing/verification (requires explicit `ADMIN_SESSION_SECRET` in production — no PIN-derived fallback), SHA-256 digest constant-time `safeEqual` (no length timing leak), and dual pre-parsed/streamed JSON body parsing.
- **`api/_firebaseAdmin.js`**: Zero-dependency Node 22 Firebase Admin helper using `node:crypto` + `fetch` to mint RS256 **Firebase Custom Auth Tokens** (`{ admin: true }`) and run authenticated Firestore REST queries/commits via the project Service Account.
- **`api/runtime-config.js` (`GET`)**: Serves public Firebase web configuration from server environment variables with `Cache-Control: no-store`.
- **`api/verify-instructor-pin.js` (`POST`)**: Rate-limited (`5` failures / `15 min` per IP → `429 Retry-After`) constant-time `ADMIN_PIN` verifier that issues `{ valid, adminToken, expiresAt, firebaseCustomToken }`.
- **`api/verify-admin-session.js` (`GET`/`POST`)**: Verifies `Authorization: Bearer <token>` (or JSON body `token`) server-side and refreshes `firebaseCustomToken` before `AdminPanelScreen` unlocks.
- **`api/admin/class.js` (`POST`)**: HMAC-authenticated server-enforced instructor endpoint handling `createClass` (with server-side 100-session cap), `startClassGames`, `setClassPaused`, and `cleanupOldSessions`.
- **`api/class-roster.js` (`GET`)**: Scoped classroom lobby lookup requiring an exact 6-character `classCode`; returns only minimal team/seat metadata (never `gameState` or other rooms), allowing Firestore collection listing to remain locked to `isAdmin()`.
- **`firestore.rules`**:
  - **Authentication required everywhere** (`request.auth != null` via Firebase Anonymous Auth or Instructor Custom Token).
  - **`allow list: if isAdmin();`** (prevents room-code enumeration) and **`allow delete: if false;`** (deletions occur strictly through the server Admin API).
  - **Admin RBAC**: `waiting_for_instructor` / `classCode` creation, `waiting_for_instructor -> playing`, and all `paused` transitions require `request.auth.token.admin == true`.
  - **UID seat & role binding**: Player seats bind to `request.auth.uid`; active gameplay updates require a seated player; `submissions`, `votes`, and `turns/{turnId}` role decisions are cryptographically bound to the seated role's `uid`.
  - **Schema & CEL budget**: Monotonic turns, status state machine, append-only turn logs, and split gameplay/seat update paths keeping multi-document transactions well within Firestore's 1,000-expression limit.
- **Browser & Export Hardening**:
  - `vercel.json` enforces `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`, `upgrade-insecure-requests`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.
  - `index.html` pins production React 18.3.1, ReactDOM 18.3.1, Babel Standalone 7.26.10, and Firebase 10.7.1 SDKs with SHA-384 SRI `integrity` attributes.
  - `AdminPanelScreen.js` neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR) during CSV leaderboard exports.

---

## 4. Classroom Demand & Event Fairness

Single-player and independent multiplayer rooms use a session seed or `Math.random`. Classroom tournaments seed `createInitialGameState`, `generateMarketEventSchedule`, `computeRoundDemandScenario`, `advanceToNextRound` (factory shift RNG), and `rollPlanningTargetsForward` with `classCode` (`demandScenarioSeed`), ensuring every team in a class faces identical baseline demand shocks, city demand allocations, and Market Event calendars while their own decisions govern rankings.

---

## 5. Verification

Run the 14-suite behavioral & security test harness directly with Node.js (zero external dependencies):

```bash
node tests/workflow-planning.test.js
```

The harness verifies:
- Balanced opening defaults, Round 1 demand alignment, campaign presets (`8/12/20`), and Challenge/Guided modes
- Two-Track round-start factory shift execution (no double-deduction) and final-round ending inventory salvage credit
- Pre-realized Sales–Logistics demand coupling and deterministic classroom seeds / Market Events
- `SimulationEngine` round resolution, `₺16,000` fixed overhead, `₺2/unit` forecast planning variance fee, P/L reconciliation, and 4-player majority investment voting
- Round-scaled multi-metric composite grading (`evaluateTeamPerformance`)
- `PurchasingCalculator` *Supplier Partnership* + Market Event pricing/lead-time interactions
- `LogisticsRouter` 40-hour time-limit enforcement, event multipliers, and Clarke-Wright routing
- `FirebaseService` Two-Track handoff guards, atomic `resolveAndAdvanceTurn`, and concurrent state merging
- Security hardening: CSP & `X-Frame-Options` headers, production React + SHA-384 SRI hashes, CSV formula neutralization, `api/verify-instructor-pin.js` rate limiting (`429`) & HMAC session issuance, `api/verify-admin-session.js` tamper rejection, `api/admin/class.js` `401` enforcement, `api/class-roster.js` input validation, and Firestore REST codec round-trips
