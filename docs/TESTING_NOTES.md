# Testing Notes & Acceptance Criteria Verification

## Automated Test Suite (`npm test`)

Implemented in Vitest (`tests/`):

1. **`tests/energyEngine.test.ts`**
   - **1,000 W × 1 h = 1.000 kWh:** Verified with `electric-iron` (1,000 W) over 3,600,000 ms (`1.000000000 kWh`).
   - **Multi-appliance summation & switch-off stop:** Verified AC (`1,500 W`) + Ceiling fan (`75 W`) + Television (`100 W`) = `1,675 W` (`0.8375 kWh` in 30 min), then switching OFF Television reduces load to `1,575 W` and freezes Television accumulation at `0.05 kWh`.
   - **Timestamp precision invariance:** Verified irregular sub-second ticks summing to 1 hour produce identical `2.000 kWh` for `water-heater` (`2,000 W`).
   - **Midnight IST split:** Verified `23:30 IST` → `00:30 IST` (at `1,000 W`) archives `0.5 kWh` on `2026-12-06`, resets `todayKwh` to `0.5 kWh` on `2026-12-07`, and preserves `1.0 kWh` in `cycleKwh` and `lifetimeKwh`.

2. **`tests/tariffEngine.test.ts`**
   - Verified `LT-I(A)` exact amounts at `50 u` (`₹160.50` at 2 kW) and `100 u` (`₹348.50` at 2 kW).
   - Verified crossing `100 -> 101 u` triggers `LT-I(B)(i)` and re-prices units `0–100` to `₹3.40/u` (`₹344.80` energy + `₹20` fixed + `₹90` customer + `₹6.06` duty).
   - Verified crossing `200 -> 201 u` triggers `LT-I(B)(ii)` and re-prices units `0–200` to `₹5.10/u` (`₹1,027.70` energy + `₹20` fixed + `₹100` customer + `₹12.06` duty).
   - Verified `850 u` triggers `₹10.00/u` slab, `₹50/kW` fixed charge (`₹100` at 2 kW), and `₹160` customer charge.
   - Verified Gruha Jyothi (`₹0` when confirmed eligible & `<= 200 u`, full normal tariff at `201 u`).
   - Verified daily energy allocation reconciliation matches authoritative cycle variable charges after crossing `100 u`.

3. **`tests/simulationClock.test.ts`**
   - Verified `3,600×` accelerated demo mode advances 1 simulated hour per real second, crosses `2026-12-31 22:00 IST` → `2027-01-01 03:00 IST`, archives `2026-12-31` (`2.0 kWh`), archives closed Dec billing cycle into `cycleHistory`, resets `cycleKwh` for Jan, and retains `5.0 kWh` in `lifetimeKwh`.
   - Verified complete isolation between Demo and Real-Time storage keys and freeze behavior while paused.

4. **`tests/multiTabSync.test.ts`**
   - Verified two concurrent `MultiTabLeaderCoordinator` tabs ticking every second for 10 seconds produce exact `10/3600 kWh` (zero double-counting).
   - Verified lease expiration hands over leadership cleanly from `tab-A` to `tab-B` with zero gap or duplication.

5. **`tests/iotAndFallback.test.ts`**
   - Verified network timeout/rejection in `checkOfficialTariffUpdates` falls back to `offline_cached` verified dataset.
   - Verified `illustrative_fallback` mode explicitly labels rates as illustrative.
   - Verified `validateMeterReadingPacket` accepts valid ESP32 packets and rejects invalid ranges.
   - Verified real-state budget alerts (`80%`, `100%`, threshold proximity, projected monthly overrun, sanctioned load advisory).

---

## Known Limitations & Disclosures

- **Browser Background Tab Throttling:** While multi-tab lease handover and timestamp-based integration prevent double counting and lost energy on real-time reopen, a Real-Time simulator relies on `localStorage` in a single browser profile rather than a remote server cron job when all browser windows are closed.
- **No Cloud Auth/Database Configured:** Persistence uses browser `localStorage` (`sem_state_realtime_v1`, `sem_state_demo_v1`) so zero paid API keys or database credentials are required; Supabase cloud sync is optional for future deployment.
- **Live Upstream Check in Local Sandbox vs Deployment:** `/api/tariff-check` requires outbound HTTPS access to `tgsouthernpower.org` and `tgerc.telangana.gov.in`; in offline environments the app gracefully operates in `Last Verified Dataset (Offline Fallback)` mode.
