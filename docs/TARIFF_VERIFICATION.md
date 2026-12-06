# TGSPDCL LT-I Domestic Tariff Verification & Methodology

**Audited Dataset Version:** `2026.27.1`  
**Applicable Period:** `2026-04-01` to `2027-03-31` (FY 2026–27)  
**Verified On:** `2026-12-06`

## Official Primary Sources Checked

1. **TGERC Tariff Schedule Index (`https://www.tgerc.telangana.gov.in/tariffschdule.php`)**  
   - Latest listed document: **Retail Supply Tariff Schedule for FY 2026-27** (`Tariff Schedule 2026-27.pdf`, Appendix A, Pages 289–297).
2. **TGERC Current Year Orders (`https://www.tgerc.telangana.gov.in/currentyearorders.php`)**  
   - Retail Supply Tariff Order for FY 2026–27 in **O.P. No. 79 of 2025 & O.P. No. 80 of 2025** (`RST Order FY 2026-27.pdf`).
   - True-Up Recovery Order dated `05.10.2026` in **O.P. Nos. 58 & 59 of 2025** (`Trueup order for FY 2022-23 and FY2023-24.pdf`), commencing Nov 2026 CC bills based on historical FY 2022–23 / FY 2023–24 consumption (`₹0.30/u` month 1, `₹0.50/u` thereafter).
   - Gruha Jyothi Order in **O.P. No. 6 of 2024** dated `16.03.2024` (`Order regarding Gruha Jyothi Scheme.pdf`).
3. **TGSPDCL Portal API & PDF (`https://tgsouthernpower.org/api/tariff/schedules`)**  
   - Note: The legacy static URL `https://tgsouthernpower.org/resources/PDF/Tariffs/69tarifffile.pdf` now returns `{"success":false,"code":"LOGIN_REQUIRED"}` following TGSPDCL's React portal migration.
   - TGSPDCL now serves schedule `#69` (`finYear: "2026-27"`, `description: "RST. CSS schedules for FY 2026-27"`) at `https://tgsouthernpower.org/api/tariff/schedules/69/document`. Both PDFs were inspected and confirmed identical for LT-I Domestic rates.

---

## Verified LT-I: Domestic Rates (FY 2026–27, INR)

Telangana uses a **tier-repricing telescopic schedule**: total billing-cycle consumption determines which sub-category tier applies to **all** units in that cycle.

### 1. Energy & Fixed Charges
- **LT-I (A): Total consumption ≤ 100 units/month**
  - `0 – 50` units: `₹1.95 / unit`, Fixed Charge `₹10 / kW / month`
  - `51 – 100` units: `₹3.10 / unit`, Fixed Charge `₹10 / kW / month`
- **LT-I (B) (i): Total consumption > 100 & ≤ 200 units/month** *(re-prices units 0–100)*
  - `0 – 100` units: `₹3.40 / unit`, Fixed Charge `₹10 / kW / month`
  - `101 – 200` units: `₹4.80 / unit`, Fixed Charge `₹10 / kW / month`
- **LT-I (B) (ii): Total consumption > 200 units/month** *(re-prices units 0–200)*
  - `0 – 200` units: `₹5.10 / unit`, Fixed Charge `₹10 / kW / month`
  - `201 – 300` units: `₹7.70 / unit`, Fixed Charge `₹10 / kW / month`
  - `301 – 400` units: `₹9.00 / unit`, Fixed Charge `₹10 / kW / month`
  - `401 – 800` units: `₹9.50 / unit`, Fixed Charge `₹10 / kW / month`
  - `Above 800` units: `₹10.00 / unit`, Fixed Charge `₹50 / kW / month`

### 2. Customer Charges (₹ / month, TGERC Page 294 Section 7 — unchanged in FY 2026–27)
- `0 – 50` units: `₹40`
- `51 – 100` units: `₹70`
- `101 – 200` units: `₹90`
- `201 – 300` units: `₹100`
- `301 – 400` units: `₹120`
- `401 – 800` units: `₹140`
- `Above 800` units: `₹160`

### 3. Duties, Surcharges, and Subsidies
- **Electricity Duty:** `₹0.06 / kWh` (6 paise per unit under Telangana State Electricity Duty Act, 1939 Section 3(1) as amended; Terms & Conditions Item 3).
- **Minimum Charges:** `₹0` (Nil for LT-I Domestic per Section 6).
- **Time-of-Day (ToD):** Not applicable to LT-I Domestic (applies only to specified HT categories).
- **Green Energy Tariff (Optional):** `₹0.66 / kWh` when opted in (Section 16).
- **FSA / FCA:** Variable per Regulation No. 2 of 2023 (defaults to `₹0.00 / kWh`, configurable in Settings).
- **Gruha Jyothi Zero-Bill Subsidy:** Disabled by default. Applies **only** when the user explicitly confirms eligibility (White Ration / Food Security Card + Aadhaar + Praja Palana approved single domestic connection) AND cycle usage is `<= 200` units.

---

## Automated Live Verification Safety Rules
- `/api/tariff-check` queries official TGSPDCL and TGERC schedule indices to detect whether upstream financial years match `2026-27`.
- **No blind PDF scraping:** If an upstream year changes, the app surfaces `update_detected` / `offline_cached` and retains the audited dataset until a human/engineer audits and updates `data/tgspdcl-lt1-fy2026-27.json`.
