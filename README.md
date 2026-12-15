# Label & Co. — Supply Chain Simulation Game

**An interactive supply chain strategy game built for Industrial Engineering courses and live classroom tournaments.**

Players take charge of a cardboard-box and adhesive-label manufacturer, steering company net worth from a starting capital of **₺100,000** across four tightly coupled departments — **Sales**, **Production**, **Purchasing**, and **Logistics** — across selectable **8, 12 (default), or 20-round** campaigns, either solo or in synchronized 4-player classroom teams.

**Play Live:** [https://label-and-co-sim.vercel.app](https://label-and-co-sim.vercel.app) *(Solo, 4-Player Rooms, Classroom Tournaments & Live Leaderboard)*

![Label & Co. Mode Selection](docs/screenshots/01-mode-select.png)

---

## Why This Simulation Exists

In real supply chains, no department operates in isolation. A small forecasting error in Sales triggers overproduction on the factory floor, overflows the raw-material warehouse, or strands delivery trucks without finished stock — a dynamic known in Industrial Engineering as the **Bullwhip Effect**.

**Label & Co.** turns core Industrial Engineering coursework into a playable campaign where every decision ripples downstream:

- **Demand Forecasting & Planning Discipline**: Moving Average & Exponential Smoothing with tunable parameters (`N`, `α`) against a stochastic growth trend — plus a **5%-tolerance forecast planning variance fee (`₺2/unit`)** so accurate forecasting directly protects margins.
- **Master Production Scheduling & MRP**: Balancing capacity investments, conversion costs, scrap rates, finished-goods holding costs, and **₺16,000/round fixed plant & fleet overhead**.
- **Procurement & EOQ**: Weighing unit prices, quantity discount tiers, 10% same-supplier bundling, setup fees, warehouse capacity limits, and multi-round supplier lead times.
- **Vehicle Routing Problem (VRP)**: Deploying a mixed fleet across 20 Turkish cities matched to pre-realized market demand, with Clarke-Wright savings suggestions, cruise-speed fuel trade-offs, and a 40-hour route clock limit.
- **Guided vs. Challenge Modes**: Toggle between **Guided** (built-in EOQ & Clarke-Wright advisors for teaching) and **Challenge** (advisors hidden for graded exams and competitions).
- **Foreshadowed Market Events**: Deterministic Market Bulletins announce upcoming shocks one round in advance (*Peak Season Surge*, *Port Congestion*, *Kraft Paper Spike*, *Fuel Surcharge*, *Eco-Packaging Boom*, or *Freight Rebate*) so observant teams can hedge with safety stock or capacity.
- **Synchronized 4-Player Board Votes**: Every 4 rounds (after Rounds 4, 8, 12, and 16), teammates cast live majority ballots on ₺25,000 company-wide investments (*Market Research*, *Factory Modernization*, *Supplier Partnership*, or *Fleet Upgrade*).
- **Fair Classroom Tournaments & Secure Admin Dashboard**: Instructors launch up to 40 competing teams sharing a **deterministic demand & event seed**, monitor live round-by-round progress and sortable leaderboards (Net Worth, Composite Score, Service Level, Round), pause/resume the entire class, inspect individual teams, and export CSV grade sheets behind a rate-limited, HMAC-signed admin session.

---

## Inside the Game

### Operations Command Board
Track campaign progress across 8, 12, or 20 rounds, read 1-round-ahead **Market Bulletins**, monitor parallel Purchasing & Logistics handoffs, check company net worth, and open the collapsible telemetry sidebar at any time.

![Operations Command Board](docs/screenshots/02-operations-board.png)

### 01 · Sales & Forecasting
Analyze the last 5 realized rounds alongside the locked current forecast, tune Moving Average or Exponential Smoothing parameters, and pick a Market Strategy (*No Strategy*, *Discount*, or *Premium*) that takes effect next round.

![Sales & Forecasting Workbench](docs/screenshots/03-sales-forecasting.png)

### 02 · Production & MRP
Review the automatic execution of last round's saved production goal, lock the Master Production Schedule (MPS) for Round `T+1`, inspect net raw-material requirements (MRP), and optionally invest in permanent plant capacity.

![Production & MRP Floor](docs/screenshots/04-production-mrp.png)

### 03 · Purchasing & EOQ
Source boxes and labels from three suppliers with distinct prices, lead times (`1–3 rounds`), and volume discount tiers. Use the built-in EOQ advisor, monitor Round `T+1` material coverage, and expand warehouse capacity when needed.

![Purchasing & EOQ Desk](docs/screenshots/05-purchasing-eoq.png)

### 04 · Logistics & Anatolian Dispatch Map
Select trucks from your garage to generate a Clarke-Wright route across 20 Turkish cities, customize stops directly on the interactive Anatolian map, tune vehicle cruise speed against the 40-hour route limit, and purchase additional trucks permanently.

![Logistics & Anatolian Dispatch Map](docs/screenshots/06-logistics-map.png)

### End-of-Round Financial Closing
Once all four departments submit, the round resolves hidden market demand, realized sales, crisis events, and a fully reconciling profit-and-loss ledger.

![Round 1 Financial Summary](docs/screenshots/07-round-summary.png)

---

## How the One-Round Planning Lag Works

Every round follows a realistic **parallel-downstream handoff** (`Sales → Production → Purchasing & Logistics in parallel`) so downstream teams plan against committed upstream decisions without forcing Logistics to wait on Purchasing:

```text
Round T (Active)                         Round T + 1 (Planned)
────────────────────────────────────     ────────────────────────────────────
Sales      → Resolves locked forecast  → Submits Round T+1 forecast & strategy
Production → Executes saved Round T    → Locks Round T+1 MPS & MRP targets
             production goal
Purchasing → Holds raw stock &         → Orders boxes/labels against Round T+1
  (parallel) receives arriving orders    MPS (respecting 1–3 round lead times)
Logistics  → Dispatches fleet against  → Optional truck purchases join fleet
  (parallel) pre-realized Round T city   permanently
             demand
```

---

## Core Economic Parameters & Formulas

All simulation parameters live in [`js/config/gameConfig.js`](js/config/gameConfig.js) and are executed by the pure [`SimulationEngine`](js/engine/simulationEngine.js):

| Area | Rule / Formula | Default Value |
|---|---|---|
| **Campaign** | Starting net worth / Selectable length | `₺100,000` / `12 rounds` (`8` / `12` / `20` presets) |
| **Fixed Overhead** | Plant lease, crew salaries & fleet insurance | `₺16,000 / round` |
| **Opening Baseline** | Round 1 locked forecast & initial stock | `1,800` units / `2,000` finished (`1,200` boxes, `1,200` labels) |
| **Sales Demand** | Linear regression trend + `+0.5%` growth × `±14%` noise × strategy & event multipliers | Base price `₺59/unit`; pre-realized into city orders each round |
| **Forecast Discipline** | `max(0, 1 − \|Actual − Forecast\| / Actual)` + variance fee above `5%` error | `₺2/unit` above `5%` tolerance |
| **Production** | Base capacity `1,400` units, `2%` baseline scrap, `₺12/unit` conversion | Finished holding `₺2.20/unit/round` |
| **Purchasing** | `₺1,000` setup fee/order, `10%` same-supplier bundle discount | Raw holding `₺1.00` box / `₺0.80` label; warehouse `4,000` cap (`₺5/unit` overflow) |
| **Logistics** | `Cost = Base + Distance × Rate × (1 + (Speed − 70) / 100) × EventMultiplier` | Small (`600` cap, `4` stops, `₺1,000 + ₺2.5/km`), Big (`1,200` cap, `8` stops, `₺2,500 + ₺5.0/km`), `40h` max route, `₺10/unit` lost-sales penalty |
| **Strategic Votes** | Offered after Rounds `4`, `8`, `12`, `16` (`₺25,000`, lasts `4` rounds) | Market Research (`−5%` noise), Factory Modernization (`+200` cap, `−1%` scrap), Supplier Partnership (`−15%` price, `−1` lead time), Fleet Upgrade (`−20%` route cost) |
| **Executive Grading** | Round-scaled composite score (`0–100`, `A–F`) | 45% Net Worth growth + 25% Forecast Accuracy + 20% Service Level + 10% Fleet Efficiency |

### Random Disruptions (Crises)
- **Production (20% chance when producing)**: *Label Printing Failure* (`+50%` conversion cost), *Software Crash* (`10%` scrap), *Box Folding Failure* (`20%` scrap), *Double Machine Failure* (run cancelled).
- **Purchasing (10% chance when ordering)**: *Supplier Strike* (`+50%` order cost), *Logistics Delay* (`+₺500` expedited fee), *Quality Control Failure* (`20%` of ordered units rejected).

---

## Quick Start (Local)

The frontend uses a **zero-build architecture** (React 18, Tailwind CSS, and Babel Standalone loaded in the browser), so you can launch solo play immediately with any static HTTP server:

```bash
git clone https://github.com/CemSarp/Label-Co.git
cd Label-Co
python3 -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000) in your browser.

> **Note:** Opening `index.html` directly via `file://` blocks Babel's XHR script loading. Always serve over `http://localhost`.

### Running the Automated Test Suite

The simulation engine, purchasing calculator, logistics router, multiplayer merge guards, and instructor PIN serverless handler are covered by Node.js unit and integration tests with zero external test-runner dependencies:

```bash
node tests/workflow-planning.test.js
```

---

## Multiplayer & Vercel Deployment

The hosted production version is live at **[https://label-and-co-sim.vercel.app](https://label-and-co-sim.vercel.app)** with Cloud Firestore multiplayer and serverless instructor authentication enabled.

Solo mode runs completely client-side. To self-host **4-Player Rooms**, **Classroom Tournaments**, and the **Instructor Admin Panel**, deploy to Vercel (or run `vercel dev`) with Firebase Firestore and an instructor PIN.

### Serverless Endpoints & Security Architecture
All privileged classroom operations and multiplayer writes are enforced at the server and Firestore security-rule layers (never gated only by the React UI):
- `GET /api/runtime-config` — Serves public Firebase web configuration from environment variables (`Cache-Control: no-store`).
- `POST /api/verify-instructor-pin` — Rate-limited (`5` failed attempts per `15 min` per IP → `429 Retry-After`) constant-time SHA-256 `crypto.timingSafeEqual` PIN check that issues a **4-hour HMAC-SHA256 admin session token** plus an RS256 **Firebase Custom Auth Token** (`{ admin: true }`).
- `GET / POST /api/verify-admin-session` — Server-side session token verification called on mount by `AdminPanelScreen` before exposing instructor controls.
- `POST /api/admin/class` — HMAC-authenticated, server-enforced instructor endpoint (using the Firebase Service Account) for `createClass` (with server-side 100-session limit), `startClassGames`, `setClassPaused`, and `cleanupOldSessions`.
- `GET /api/class-roster?classCode=XXXXXX` — Scoped student lobby lookup returning only minimal team/seat metadata for an exact 6-character class code (never exposing `gameState` or other rooms).
- **Firebase Anonymous Auth + Hardened `firestore.rules`** — Every client authenticates automatically via Firebase Anonymous Auth (`request.auth != null`). Collection listing is restricted strictly to `isAdmin()`, client deletes are disabled (`allow delete: if false`), class creation/start/pause require `isAdmin()`, and player seats, round submissions, investment ballots, and `turns/{turnId}` decisions are cryptographically bound to `request.auth.uid`.
- **Browser & Export Hardening** — `vercel.json` enforces `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`, `upgrade-insecure-requests`) and `X-Frame-Options: DENY`; `index.html` pins production React 18.3.1, Babel Standalone, and Firebase SDKs with **SHA-384 Subresource Integrity (SRI)** hashes; `AdminPanelScreen.js` neutralizes CSV formula injection (`=`, `+`, `-`, `@`).

### Required Environment Variables
Copy `.env.example` or configure these variables in your Vercel project settings (never commit real secrets to Git):

```env
FIREBASE_API_KEY=
FIREBASE_AUTH_DOMAIN=
FIREBASE_PROJECT_ID=
FIREBASE_STORAGE_BUCKET=
FIREBASE_MESSAGING_SENDER_ID=
FIREBASE_APP_ID=
ADMIN_PIN=
ADMIN_SESSION_SECRET=                   # Dedicated HMAC signing secret (required in production)
FIREBASE_SERVICE_ACCOUNT_EMAIL=         # Firebase Admin service account email
FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY_B64= # Base64-encoded service account PEM private key
```

```bash
# Local full-stack testing with API routes
npm install -g vercel
vercel link
vercel env pull .env.local
vercel dev

# Production deploy
vercel --prod
```

---

## Project Architecture

Core domain logic is separated from React UI components into pure, unit-testable modules:

```text
graduating-project-simulation/
├── index.html                          # Entry point, fonts, design tokens & SRI-pinned script loader
├── app.js                              # Thin React shell, routing, Draft Mode, pause/vote overlays & Firestore sync
├── firestore.rules                     # Auth-gated, UID-bound & admin-RBAC Firestore security rules
├── vercel.json                         # CSP, X-Frame-Options, security & cache headers
├── api/
│   ├── _adminAuth.js                   # HMAC-SHA256 admin token signing/verification & SHA-256 constant-time check
│   ├── _firebaseAdmin.js               # Zero-dep Firebase Custom Token minter & Service Account Firestore REST helper
│   ├── admin/
│   │   └── class.js                    # POST server-enforced instructor actions (create/start/pause/cleanup)
│   ├── class-roster.js                 # GET scoped class-code lobby roster (no gameState exposure)
│   ├── runtime-config.js               # GET Firebase web config from env
│   ├── verify-instructor-pin.js        # POST rate-limited PIN check -> HMAC token + Firebase Custom Token
│   └── verify-admin-session.js         # GET/POST server-side admin token validation + Custom Token refresh
├── js/
│   ├── config/
│   │   ├── gameConfig.js               # Central economic rules, market events, suppliers, cities, state factory
│   │   └── firebaseConfig.js           # Runtime Firebase loader & role definitions
│   ├── engine/
│   │   └── simulationEngine.js         # Pure turn execution, events, P/L closing & majority vote resolver
│   ├── firebase/
│   │   └── firebaseService.js          # Transactional Firestore sync, parallel handoffs, pause & vote sync
│   ├── shared/
│   │   ├── helpers.js                  # Forecasting math, seeded PRNG, composite grading & roll-forward
│   │   ├── Icons.js                    # Unified Lucide-style SVG icon set & BrandMark
│   │   ├── ModeSelectScreen.js         # Game landing, solo campaign presets & mode launcher
│   │   ├── HomeScreen.js               # Operations Command Board, Market Bulletins & round track
│   │   ├── InfoSidebar.js              # Collapsible charcoal telemetry drawer (8 panels)
│   │   ├── ModuleHeader.js             # Shared workbench header
│   │   ├── RoleInfoPanel.js            # Collapsible role brief
│   │   ├── RoundSummaryScreen.js       # Unified end-of-round financial closing
│   │   └── InvestmentVoteScreen.js     # Solo & live 4-player synchronized board vote every 4 rounds
│   ├── screens/
│   │   ├── LobbyScreen.js              # Classroom creation/reconnect, room join & signed admin access
│   │   ├── ClassLobbyScreen.js         # Student team picker
│   │   ├── WaitingRoomScreen.js        # 4-seat pre-game roster
│   │   ├── WaitingForPlayersScreen.js  # Synchronized round submission view
│   │   └── AdminPanelScreen.js         # Server-verified leaderboard, inspector, pause/resume & CSV export
│   ├── sales/
│   │   └── SalesScreen.js              # Demand trajectory chart, advisor & strategy desk
│   ├── production/
│   │   ├── ProductionScreen.js         # MPS/MRP workbench & capacity expansion
│   │   └── FinalSummary.js             # Campaign executive debrief, composite score & stamped grade
│   ├── purchasing/
│   │   ├── purchasingCalculator.js     # Pure pricing, event/partnership terms, EOQ & coverage
│   │   └── PurchasingScreen.js         # Supplier ordering, shipments & warehouse upgrades
│   └── logistics/
│       ├── logisticsRouter.js          # Pure VRP distance, 40h validation, event multiplier & Clarke-Wright
│       ├── TurkeyMap.js                # Interactive Anatolian SVG route map
│       └── LogisticsScreen.js          # Fleet garage, dispatch builder & truck purchases
├── tests/
│   └── workflow-planning.test.js       # 14 comprehensive engine, two-track, sync & security test suites
└── docs/
    ├── screenshots/                    # Verified desktop UI screenshots
    ├── SALES_MODULE.md
    ├── PRODUCTION_MODULE.md
    ├── PURCHASING_MODULE.md
    ├── LOGISTICS_MODULE.md
    └── Game_Logic_Mechanics_Report.md
```

For deeper technical details, see [ARCHITECTURE.md](ARCHITECTURE.md) and the module specifications in [`docs/`](docs/).

---

## Credits

**Course:** ENS 491 — Industrial Engineering Graduation Project (Supply Chain Simulation)  
**Authors:** Ali Murat Gültekin, Başar Erses, and Cem Sarp Takım
