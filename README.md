# Smart Electricity Meter & Real-Time Billing System (TGSPDCL LT-I Domestic)

An interactive virtual smart electricity meter and real-time INR billing estimator built for households in **Hyderabad, Telangana (TGSPDCL — LT-I: Domestic)** using React, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons, and a Vercel-ready serverless tariff verification endpoint.

> **Important Disclaimers**
> - **Simulation & Estimates Only:** This prototype simulates virtual household appliances and calculates real-time electricity bill *estimates*, not official TGSPDCL invoices.
> - **No Physical Hardware Connected:** The simulator needs no hardware. A real ESP32 meter can send readings to the "Real meter" page, but this has not been tested with a physical meter yet. See [`docs/IOT_INTEGRATION.md`](docs/IOT_INTEGRATION.md) before connecting mains metering equipment.

---

## Core Architecture

- **Pay Bill by Meter Number (`src/components/pay/`, default `#pay` view):**
  - Every meter has its own number, such as `PWR-HYD-1002`. Typing it, or scanning the meter's QR code (`#pay/PWR-HYD-1002`), opens that home's bill only.
  - `GET /api/meter?number=...` returns the meter's units, billing dates and a masked owner name. It leaves out live watts and daily use, because they show when a home is empty. The page works out the bill with the same tariff engine as the rest of the site.
  - Without a database it serves the ten made-up homes in `src/data/sampleHomes.ts`. To store real meters, create a Postgres database, run `db/schema.sql` on it and set `DATABASE_URL`.
  - Payment is a demo: no money moves and no bill is marked as paid.
- **Visual Concept Demo View (`src/components/VisualDemoPage.tsx`, `#demo` view):**
  - Presentation-ready 3-stage wired schematic connecting all 10 home appliances on the left ➔ realistic digital Smart Energy Meter in the center (`kWh` units LCD, live `W` / `A` / `230V`, blinking `IMP` calibration LED, terminal block) ➔ connected Total Cost Display on the right (`₹` today cost, monthly estimate, active tariff slab) with animated power & data pulses flowing along the wires.
  - Switch smoothly between the Visual Concept Demo and Full Dashboard via the top header button (`#demo` / `#dashboard`).
- **Single-Screen Responsive Dashboard (`src/App.tsx`):**
  - **Display 1 (`MeterDisplays.tsx`):** Today's consumed units (`kWh`), instantaneous total load (`W` and `%` of sanctioned kW), and cumulative meter reading (`kWh`).
  - **Display 2 (`MeterDisplays.tsx`):** Today's estimated energy cost (`INR`), estimated billing-cycle total (`INR`), and applicable tariff tier + verification status.
  - **Header (`HeaderBar.tsx`):** Live `Asia/Kolkata` (IST) simulation clock, midnight reset countdown, `Real-Time` vs `Accelerated Demo` (`1× / 60× / 600× / 3,600×`), Pause/Resume, and confirmation-guarded Reset.
  - **Appliances (`ApplianceGrid.tsx`):** All 10 default household appliances with ON/OFF switches, editable wattage (`W`), live runtime (`HH:MM:SS`), today `kWh`, today cost (`₹`), plus custom appliance creation/removal.
  - **Billing Summary & In-Place Drawers (`BillingSummaryBar.tsx`, `ExpandableDrawer.tsx`):** Cycle totals, projected final bill, threshold progress, and expandable panels for Bill & Daily Archive, Recharts Analytics & Energy Tips, Tariff Verification & Manual Overrides, Budgets & Alerts, CSV/PDF Export, and IoT Hardware Readiness.
- **Timestamp-Based Energy Engine (`src/engines/energyEngine.ts` & `src/engines/timeEngine.ts`):**
  - Integrates `kWh = (watts / 1000) * (elapsedMs / 3_600_000)` retaining full IEEE-754 floating-point precision internally.
  - Splits elapsed intervals across hourly IST boundaries and `00:00:00 IST` midnight rollovers, archiving daily usage/costs while clearing only today's counters.
  - Handles billing-cycle end boundaries by archiving completed cycles and resetting cycle accumulators.
- **Official Telangana TGSPDCL LT-I Tariff Engine (`src/engines/tariffEngine.ts`, `data/tgspdcl-lt1-fy2026-27.json`):**
  - Implements TGERC Retail Supply Tariff Schedule for **FY 2026–27** (effective `2026-04-01` to `2027-03-31`), including non-telescopic full-tier repricing at `>100` and `>200` units, telescopic slab calculation inside each tier, fixed charges (`₹10/kW` up to `800 u`, `₹50/kW` above `800 u`), banded customer charges (`₹40` to `₹160/month`), statutory Electricity Duty (`₹0.06/kWh`), optional Green Tariff (`₹0.66/kWh`), configurable FSA/FCA, optional Gruha Jyothi eligibility (`₹0` when `<= 200` units), and proportional daily-to-cycle energy reconciliation.
- **Serverless Verification & Offline Fallback (`api/tariff-check.ts`, `src/engines/tariffVerification.ts`):**
  - Checks official `tgsouthernpower.org/api/tariff/schedules` and `tgerc.telangana.gov.in/tariffschdule.php` endpoints without blindly scraping unvalidated PDF rates.
  - Falls back to the cached audited FY 2026–27 dataset on network failure, plus supports manual overrides and an explicitly labeled illustrative fallback mode.
- **Isolated Stores & Multi-Tab Deduplication (`src/store/persistence.ts`):**
  - Keeps `Real-Time` (`sem_state_realtime_v1`) and `Accelerated Demo` (`sem_state_demo_v1`) persisted separately.
  - Uses a `localStorage` leader lease + `BroadcastChannel` + `storage` events so multiple open browser tabs stay synchronized without double-counting consumption.

---

## Setup & Running Locally

### Prerequisites
- **Node.js** `>= 22` (verified on Node.js `v24.23.0` and npm `11.21.3`)

### Commands
```bash
# 1. Install dependencies
npm install

# 2. Start local Vite dev server (includes /api/tariff-check middleware)
npm run dev

# 3. Run automated test suite (Vitest)
npm test

# 4. Typecheck and build production bundle
npm run build

# 5. Preview production build locally
npm run preview
```

### Deployment (Vercel)
The repository includes `vercel.json` and `api/tariff-check.ts`:
- Build Command: `npm run build`
- Output Directory: `dist`
- Serverless Function: `/api/tariff-check` executes `api/tariff-check.ts`.
- No environment variables are required. `DATABASE_URL` (Postgres, for example Neon) is optional and turns on stored meters.

---

## Documentation
- Tariff verification methodology & audited schedule: [`docs/TARIFF_VERIFICATION.md`](docs/TARIFF_VERIFICATION.md)
- Connecting a real ESP32 meter over Wi-Fi & electrical safety: [`docs/IOT_INTEGRATION.md`](docs/IOT_INTEGRATION.md)
- Automated tests & acceptance criteria verification notes: [`docs/TESTING_NOTES.md`](docs/TESTING_NOTES.md)
