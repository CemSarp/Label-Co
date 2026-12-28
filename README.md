# Label & Co. — Industrial Engineering Supply Chain Simulation (v2)

**A publish-ready, student-friendly multiplayer Industrial Engineering strategy simulation with Concurrent S&OP, equally balanced executive roles, server-authoritative concurrency, and five direct-manipulation 3D Digital Twins.**

Take command of a Turkish corrugated-box and adhesive-label manufacturer from **₺100,000** starting working capital across **8, 12 (classroom standard), or 20 rounds**. Play **Solo** (with optional AI Co-Pilot assistance), in **1–4 player multiplayer rooms**, or in synchronized **classroom tournaments of up to 40 teams** sharing deterministic market shocks.

**Live Production (v1 `main`):** [https://label-and-co-sim.vercel.app](https://label-and-co-sim.vercel.app)

![Label & Co. v2 Landing & Interactive 3D Supply Chain Diorama](docs/screenshots/01-mode-select.png)

---

## Why Label & Co. Exists

In real supply chains, no department optimizes in isolation. Pricing promotions spark factory overtime, single-sourcing triggers stockout penalties, and batch ordering amplifies demand swings upstream — the classic **Bullwhip Effect**.

**Label & Co. v2** synthesizes the strongest classroom lessons from leading Industrial Engineering & Operations Management simulations (*The Fresh Connection*, *MIT Beer Game*, *Littlefield Technologies*, *SCM Globe*, and *MonsoonSIM*) while solving their biggest classroom pain points:

- **Zero Idle Waiting (Concurrent S&OP + Live Draft Sync):** Every round begins with an automatic **Opening Tick (`t = 0`)** that unloads arriving shipments and executes last round's locked MPS shift. All four desks then open **simultaneously**, streaming live teammate **S&OP Draft Signals** (`forecast`, `MPS`, `orders`, `deliveries`) and letting players lock or unlock until the whole team aligns.
- **Equal 4 × 4 Workload Distribution:** Every executive role owns **four equally deep, interconnected IE decisions** (~60–90 seconds per round each), eliminating both 1-click rubber stamps and single-role bottlenecks.
- **Direct-Manipulation PBR 3D Digital Twins (Textures, Particles, Physics & Lighting):** Every 3D scene runs on a zero-CDN procedural PBR toolkit (`src/components/three/`) with corrugated kraft cardboard, poured concrete, tarmac asphalt, wood Euro-pallets, ribbed steel cladding, hypsometric Turkey terrain, and animated ocean waves — lit by local PMREM studio reflections and real PCF shadows, with damped spring physics, parabolic scrap ejection, steam/exhaust plumes, and ballistic spark bursts. Click facilities on the **3D Supply Chain Campus**, configure **3D factory machines**, order directly from **3D supplier semi-trucks**, watch physical **red spillover stockout pallets** on the **3D Customer Fulfillment Dock**, and scrub a real **0h→40h dispatch replay clock** across a **topographic 3D Anatolian coastline** — all with WCAG 2.2.2 **Pause Motion** and automatic WebGL fallback.
- **Student-Friendly Onboarding Without Oversimplification:** Every screen starts with a collapsible 3-step plain-English **Mission Banner**, inline `?` **IE Concept Explainers** (covering Holt's Trend, MAPE/MAD/TS, Elasticity, SLA, TPM, SPC, MRP, EOQ/ROP, Dual-Sourcing, CVRP/2-Opt, 3PL, and Bullwhip with formulas & practical tips), live plain-English **Plan Impact** summaries right above every Lock button, and progressive disclosure for advanced tuning sliders.
- **Zero-Deadlock Teams (AI Co-Pilot & Instructor Rescue):** Unoccupied seats (in 1–3 player teams) or disconnected students are seamlessly handled by a deterministic **AI Co-Pilot**, backed by instructor **Force-Advance**, **Release Seat**, and **non-unmounting Pause** controls.
- **Causal Debriefs & Bullwhip Analytics:** Instead of leaving students guessing why profit dropped, every round delivers **Causal P&L Attribution**, explicit **Working Capital Cash vs. Inventory Equity** (with a `4%/round` overdraft credit line), and a live **Bullwhip Amplification Index** ($\sigma_{\text{orders}} / \sigma_{\text{demand}}$).
- **Guided vs. Challenge Exam Modes:** Toggle built-in advisors (*Holt's Trend*, *Net MPS*, *EOQ/ROP*, *Clarke-Wright + 2-Opt*) on for interactive lectures, or lock them completely off for graded classroom exams.

---

## Inside the Simulation (Live v2 Screenshots)

### Operations Command Board & Clickable 3D Supply Chain Campus
Navigate straight from the live **3D Supply Chain Campus** — click the **Warehouse**, **Factory**, **Fleet Yard**, or **Market Hub** directly in 3D to jump into that department's desk while watching material flow animate end-to-end and buildings flag bottlenecks in red. Monitor liquid cash, foreshadowed Market Bulletins, teammate drafts, and the Bullwhip ratio from one board.

![Operations Command Board & Clickable 3D Supply Chain Campus](docs/screenshots/02-operations-board.png)

---

### Desk 01 · VP Sales & Demand (Direct-Click 3D Fulfillment Dock + Interactive Price Curve)
Drag directly along the **2D Price Elasticity & Contribution Profit Equilibrium Curve** (`₺48–₺72`, $Q = Q_0 \cdot (P/59)^{-1.65}$) to see where profit peaks against plant capacity, while the **3D Customer Fulfillment Dock** physically stacks **green (Regular)**, **amber (Overtime)**, and **red spillover (Unfulfillable Stockout Risk)** shipping pallets in real time. Click the **3D Promo Billboard** to cycle marketing tiers, click the **3D SLA Contract Seal** to toggle `Standard 92% ↔ Priority 97% (+₺3.50/u)`, and compare backtested **MAPE / MAD / Bias** across MA, SES, and **Holt's Trend** (with collapsible `α / β` tuning).

![VP Sales & Demand with Direct-Click 3D Fulfillment Dock & Price Curve](docs/screenshots/03-sales-forecasting.png)

---

### Desk 02 · VP Production & Operations (Click-to-Configure 3D Packaging Factory)
Configure Round `T+1`'s **Master Production Schedule (MPS)** across **Regular Shift (`₺12/u`)** and **+25% Overtime (`₺18.50/u`)**, or click stations directly inside the **3D Packaging Factory** — click the **TPM Press Gantry** to cycle maintenance reliability (`22% → 9% → 3%`), click the **Overtime Bay** to fire up the orange parallel shift line, click the **Six Sigma Vision Scanner** (`2.8% → 0.8%` scrap), or click the **CapEx Pad** to preview permanent line expansions alongside the live **Time-Phased MRP Waterfall**.

![VP Production & Operations with Click-to-Configure 3D Packaging Factory](docs/screenshots/04-production-mrp.png)

---

### Desk 03 · VP Purchasing & Inventory (Click-to-Order 3D Warehouse & Supplier Docks)
Click **Alpha (`1R`)**, **Beta (`2R`)**, or **Delta (`3R`)** branded semi-trucks parked directly at the **3D Receiving Dock** to add matched box+label bundles (or expand Dual-Sourcing Hedge splits), click the **3D QA Laser Arch** to toggle Incoming QA Lot Audits, and click the **3D Expansion Yard** to preview rack upgrades. Watch translucent preview pallets fill racks, an animated forklift stock aisles, and red floor overflow stacks appear whenever projected peak stock breaches the 4,000-unit ceiling.

![VP Purchasing & Inventory with Click-to-Order 3D Warehouse](docs/screenshots/05-purchasing-eoq.png)

---

### Desk 04 · VP Logistics & Distribution (Sculpted 3D Turkey Map + 0h→40h Live Dispatch Replay)
Build multi-truck tours for your mixed fleet (**Regional Van `600u`**, **Box Truck `1,200u`**, **Articulated Semi `1,800u`**) across a sculpted **3D Anatolian peninsula**. **Left-click** city demand towers to add/remove stops, **Right-click / Shift+click** distant eastern cities to toggle **3PL Spot Carriers (`₺16/u`)**, compare **Clarke-Wright + 2-Opt**, and scrub the interactive **0h → 40h Live Dispatch Replay Clock** to watch detailed 3D trucks travel at exact km/h speeds, turn delivered cities emerald green, and catch any route stranded past the 40-hour driver clock.

![VP Logistics & Distribution with Sculpted 3D Turkey & 0h-40h Dispatch Replay](docs/screenshots/06-logistics-map.png)

---

### Executive Round Closing Ledger & Final Debrief
Every round closes with exact `₺1` accounting reconciliation, **Causal P&L Attribution**, and four department scorecards. At campaign end (with final-round ending inventory salvage credits to prevent horizon gaming), teams receive a 5-pillar **Executive Performance Report (`0–100`, `A–F`)** charting Net Worth trajectory and Bullwhip order-vs-demand oscillation.

![Executive Round Closing Ledger](docs/screenshots/07-round-summary.png)

![Final Executive Performance Report & Bullwhip Analytics](docs/screenshots/08-final-debrief.png)

---

## Industrial Engineering Curriculum Mapping

| Role | IE Topics & Models Practiced | 4 Balanced Decisions Every Round |
|---|---|---|
| **VP Sales & Demand** | Moving Average, SES, **Holt's Double Exp. Smoothing**, MAPE / MAD / Tracking Signal, Price Elasticity, Promotional Bullwhip, B2B SLAs | 1. Tune model & commit Round `T+1` forecast · 2. Continuous Unit Price (`₺48–₺72`) · 3. Promo spend (`₺0 / ₺4.5k / ₺10.5k`) · 4. Customer SLA tier (`92%` vs. `97%`) |
| **VP Production & Ops** | Aggregate Planning (Chase vs. Level), Regular vs. Overtime Cost Curves, **TPM Maintenance**, **Six Sigma SPC**, OEE, Time-Phased MRP, Capacity CapEx | 1. Commit MPS (`Regular + 25% OT`) · 2. Maintenance tier (`Reactive / Scheduled / Predictive`) · 3. Quality (`Standard` vs. `SPC`) · 4. Capacity Expansion (`+150 / +350 / +600u`, 1R lead) |
| **VP Purchasing & Stock** | **EOQ** with Quantity Tiers, **Safety Stock (`z·σ·√L`) & ROP**, Dual-Sourcing Risk Diversification, Bundling, Expediting, Warehouse Holding vs. Overflow | 1. Box Primary + Hedge Supplier · 2. Label Primary + Hedge Supplier · 3. Incoming QA Audit + Air-Freight Expedite · 4. Warehouse Rack Expansion (`+25% / +50%`) |
| **VP Logistics & Fleet** | **Capacitated VRP (CVRP)**, **Clarke-Wright Savings** + **2-Opt Local Search**, Speed–Fuel–Time-Window Trade-offs, Private Fleet vs. **3PL Spot Outsourcing** | 1. Multi-truck city routing & sequencing · 2. Per-truck cruise speed (`45–100 km/h`, `40h` cap) · 3. 3PL spot outsourcing (`₺16/u`) · 4. Fleet CapEx (`Van / Box / Semi`) |

---

## Architecture & Engineering Highlights

Label & Co. v2 is built on a modern, type-safe, server-authoritative stack designed for **classroom scale** (up to 40 simultaneous 4-player teams on Vercel Hobby + Firebase Spark free tiers):

- **Shared Pure TypeScript Engine (`src/engine/`):** Zero React or DOM dependencies. Compiled into the Vite frontend for Solo play and bundled via esbuild into `api/_engine.cjs` (`104 KB`, 2ms build) for Vercel Serverless Functions — ensuring Solo, Multiplayer, and Vitest execute the exact same math.
- **Two Clean Architectural Seams:**
  - `SessionPort` (`src/session/`): Decouples all UI screens from execution mode via `SoloSessionAdapter` and `MultiplayerSessionAdapter`.
  - `SessionStorePort` (`api/_store.js`): Decouples server handlers from persistence via `FirestoreRestStoreAdapter` (real Firestore REST `readWrite` OCC transactions) and `InMemoryStoreAdapter` (fast deterministic concurrency tests).
- **100% Server-Authoritative Multiplayer & Hardened Security:**
  - Students authenticate automatically via Firebase Anonymous Auth (`Authorization: Bearer <idToken>`, verified server-side against Google's x509 keys with zero external deps).
  - Authoritative state writes run strictly inside Vercel Serverless Functions (`api/session/*`, `api/admin/class.js`) with server-side validation — `sessions/{roomCode}` is read-only for clients (`allow write: if false;`), isolated per room (`request.auth.uid in resource.data.seatUids`), while hidden future market events & RNG seeds live in server-only `sessions/{roomCode}/_private/state`.
  - Lightweight live S&OP drafts sync over isolated per-role `sessions/{roomCode}/drafts/{role}` documents with zero contention, eliminating redundant polling loops and cutting classroom Firestore reads by **>95%**.
  - Seat reclaiming is protected by a salted personal 4-digit **Reconnect PIN** (defeating name-only seat hijacking), instructor PIN login uses a **persistent Firestore-backed rate limiter** + 4-hour HMAC tokens, and CSP strictly eliminates `'unsafe-eval'`.

See [ARCHITECTURE.md](ARCHITECTURE.md) and [CONTEXT.md](CONTEXT.md) for the complete technical reference and domain glossary.

---

## Quick Start (Local Development)

Requires **Node.js 20+** (tested on Node 22/24).

```bash
git clone https://github.com/CemSarp/Label-Co.git
cd Label-Co
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) to play Solo immediately (zero Firebase setup required for Solo mode).

### Automated Tests & Production Build

```bash
npm test        # Runs Vitest: engine accounting invariants, Monte Carlo balance, API concurrency & security, UI & CSP checks
npm run build   # Bundles api/_engine.cjs, verifies tsc --noEmit, and builds code-split Vite dist/
```

---

## Deploying Multiplayer & Classroom Tournaments (Vercel + Firebase)

Solo mode runs client-side. To enable **Multiplayer Rooms**, **Classroom Tournaments**, and the **Instructor Command Console**, configure these environment variables in Vercel (never commit secrets to Git):

```env
FIREBASE_API_KEY=
FIREBASE_AUTH_DOMAIN=
FIREBASE_PROJECT_ID=
FIREBASE_STORAGE_BUCKET=
FIREBASE_MESSAGING_SENDER_ID=
FIREBASE_APP_ID=
ADMIN_PIN=
ADMIN_SESSION_SECRET=                     # Dedicated HMAC signing secret (required in production)
FIREBASE_SERVICE_ACCOUNT_EMAIL=           # Firebase Admin service account email
FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY_B64= # Base64-encoded service account PEM private key
```

Deploy `firestore.rules` to your Firebase project (`firebase deploy --only firestore:rules`), enable Anonymous Auth (`firebase deploy --only auth`), and deploy the app on Vercel (`vercel --prod`).

---

## Project Layout

```text
├── api/
│   ├── _auth.js                    # HTTP helpers, HMAC admin auth, constant-time PIN check, Firebase ID Token verifier
│   ├── _store.js                   # SessionStorePort seam (FirestoreRestStoreAdapter + InMemoryStoreAdapter)
│   ├── _engine.cjs                 # Compiled Node CJS bundle of src/engine/ (generated by npm run build:engine)
│   ├── session/
│   │   ├── create.js               # POST server-authoritative room creation (+ _private hidden state)
│   │   ├── join.js                 # POST transactional seat claim & PIN-protected seat reclaim
│   │   ├── decision.js             # POST lock/unlock/start + atomic OCC round resolution & AI Co-Pilot fill
│   │   └── vote.js                 # POST transactional board vote + deterministic tie-break advance
│   ├── admin/class.js              # POST instructor createClass, startClassGames, pause/resume, forceAdvance, releaseSeat, deep cleanup
│   ├── class-roster.js             # GET edge-cached minimal class seat occupancy (no gameState/uid exposure)
│   ├── runtime-config.js           # GET Firebase public web config
│   ├── verify-instructor-pin.js    # POST persistent rate-limited PIN verifier -> HMAC + Firebase Custom Token
│   └── verify-admin-session.js     # GET/POST HMAC session check + Firebase Custom Token refresh
├── src/
│   ├── engine/                     # Deep pure-TS simulation engine (config, forecasting, production, purchasing, logistics, copilot, simulation)
│   ├── session/                    # SessionPort seam (SoloSessionAdapter, MultiplayerSessionAdapter, firebaseClient)
│   ├── components/
│   │   ├── three/                  # Zero-CDN procedural PBR textures (textures.ts) + lighting, particles, spring physics & trucks (SceneKit.tsx)
│   │   └── ui/                     # Native <dialog> ModalDialog, MissionBanner, ConceptHint, Scene3DShell, SopFlowStrip, TelemetryDrawer
│   └── features/
│       ├── landing/                # ModeSelectScreen + HeroMiniTwin3D
│       ├── board/                  # Operations Command Board (HomeScreen + clickable CampusTwin3D)
│       ├── sales/                  # SalesScreen (drag-on-curve elasticity chart) + direct-click DemandStage3D
│       ├── production/             # ProductionScreen + click-to-configure FactoryTwin3D
│       ├── purchasing/             # PurchasingScreen + click-to-order WarehouseTwin3D
│       ├── logistics/              # LogisticsScreen + sculpted 3D Turkey 0h-40h AnatoliaMap3D + AnatoliaMap2D
│       ├── debrief/                # RoundSummaryScreen + InvestmentVoteScreen + FinalSummary
│       └── multiplayer/            # LobbyScreen, ClassLobbyScreen, WaitingRoomScreen, AdminPanelScreen
├── tests/
│   ├── engine.test.ts              # 9 suites: forecasting, elasticity, MRP/TPM, dual-sourcing, 2-Opt/3PL, exact ₺1 conservation, Monte Carlo
│   ├── api.test.ts                 # 5 suites: OCC lock races, seat-hijack defense, cost-tamper rejection, deadlock rescue, deep cleanup
│   └── ui.test.tsx                 # 4 suites: Challenge-mode advisor hiding, student coaching/hints, Solo E2E flow, strict CSP headers
├── firestore.rules                 # Server-authoritative read-only sessions, seatUids isolation, validated drafts/{role}
├── vercel.json                     # Vite build config + strict CSP (no unsafe-eval) + security headers
├── ARCHITECTURE.md                 # Technical architecture & concurrency specification
└── CONTEXT.md                      # Domain ubiquitous language & seam glossary
```

---

## Credits

**Course:** ENS 491 — Industrial Engineering Graduation Project (Supply Chain Simulation)  
**Authors:** Ali Murat Gültekin, Başar Erses, and Cem Sarp Takım
