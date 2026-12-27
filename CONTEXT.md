# Domain Context & Ubiquitous Language — Label & Co. v2

This glossary defines the canonical domain terms and architectural seams for **Label & Co.** so code, docs, tests, and future architecture reviews share one vocabulary.

## Domain Terms

- **Campaign**: A complete multi-round run (`8`, `12`, or `20` rounds) with fixed economic rules, optional foreshadowed **Market Events**, and **Advisor Mode** (`guided` vs. `challenge`).
- **Round (`T`)**: One operational S&OP cycle. At `t = 0` (**Opening Tick**), inbound orders arrive, finished expansions come online, the locked **Factory Shift (`MPS[T]`)** executes, and **Regional Demand** materializes across Anatolia.
- **Concurrent S&OP**: All four roles (**Sales**, **Production**, **Purchasing**, **Logistics**) operate simultaneously during Round `T`, exchanging live **Draft Signals** and toggling **Lock / Unlock Ready** until all active roles commit (or **AI Co-Pilot** resolves empty/timed-out seats).
- **Draft Signal**: Lightweight, non-authoritative live intention published by each role (`sessions/{roomCode}/drafts/{role}`) so teammates align forecasts, MPS, orders, and deliveries in real time.
- **Demand Elasticity & SLA**: Sales controls continuous unit price (`₺48–₺72`) along a nonlinear elasticity curve, promotional spend (with post-promo dip), and **Customer SLA Tier** (`Standard 92%` vs. `Priority B2B 97%`).
- **MPS & Overtime Band**: Production commits next round's Master Production Schedule across **Regular Capacity** (`₺12/u`) and optional **Overtime Capacity** (`+25%` cap at `₺18.50/u`), paired with **TPM Maintenance** (breakdown risk mitigation), **Six Sigma SPC** (scrap reduction), and permanent **Capacity CapEx** (1-round install lead time).
- **Dual-Sourcing & Expedite**: Purchasing allocates box and label orders across primary + optional secondary suppliers (`Alpha 1R / Beta 2R / Delta 3R`), weighs 10% same-supplier bundling and quantity tiers, toggles **Incoming QA Audit**, optionally **Air-Freight Expedites** one in-transit shipment (`-1` round), and manages combined box+label **Warehouse Capacity**.
- **CVRP & 3PL Spot Outsourcing**: Logistics dispatches owned fleet trucks (`Small 600u`, `Big 1,200u`, `Semi 1,800u`) across 20 Anatolian cities grouped in 4 corridors within a 40-hour driver clock, compares **Clarke-Wright** vs. **2-Opt** savings, and optionally offloads distant cities to a flat-rate **3PL Spot Carrier** (`₺16/u`).
- **Working Capital & Net Worth**: Liquid **Cash** is tracked alongside total **Net Worth** (including inventory value & CapEx). Negative Cash automatically draws from a **Working Capital Credit Line** (`4%/round` interest).
- **Bullwhip Amplification Index**: Ratio of upstream order variance to downstream customer demand variance ($\text{Var}(\text{Orders}) / \text{Var}(\text{Demand})$), surfaced live on the Operations Board and Final Debrief.
- **Causal Debrief**: Structured per-round profit & cost root-cause attribution explaining exactly which department choices drove net worth changes.
- **AI Co-Pilot**: Deterministic rule-based planner covering unoccupied seats (1–3 player teams) or disconnected players via instructor **Force-Advance**.

## Architectural Seams & Modules

- **`SimulationEngine` (`src/engine/`)**: Single deep pure-TypeScript domain **module** shared by Solo browser play, Vercel serverless endpoints (`api/_engine.cjs`), and Vitest suites. Never trusts client-computed costs.
- **`SessionPort` (`src/session/SessionPort.ts`)**: Client-side **seam** decoupling UI screens from execution mode, satisfied by `SoloSessionAdapter` and `MultiplayerSessionAdapter`.
- **`SessionStorePort` (`api/_store.js`)**: Server-side persistence **seam** satisfied by `FirestoreRestStoreAdapter` (production OCC transactions + hidden `_private/state`) and `InMemoryStoreAdapter` (deterministic concurrency testing).
