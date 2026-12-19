# CAP OS — Detailed Implementation Plan (Trust, Zero-Training & Accuracy)

**Goal:** Address every real CA objection collected from `r/CharteredAccountants` (`Full_Stress7370`, `simpleliving100`, `abhishban`, `emotionallyinvested`, `Unhappy-Profit-1591`, `Fun-Meeting-7646`) before doing broader outreach.

---

## Phase 1 (P0) — Zero-Training UI & 100% Accuracy Trust (Frontend — Completed)

### 1.1 [x] Simple 3-Step Mode vs. All Tools (`frontend/src/App.jsx`)
- **Problem:** `NAV_GROUPS` currently exposes all 13 modules on Day 1, which looks like a complex ERP requiring partner/article training.
- **Change:**
  - Add a persistent `uiMode` toggle (`'simple'` default for new sessions/articles vs. `'full'` for Partners).
  - In **Simple Mode**, show only the core 4-step daily workflow:
    1. `Multi-GSTIN Client Hub` (or 1-Click Sample Client)
    2. `Messy Excel Auto-Mapper` / `Bulk Upload & Auto-Sort` (Ingest & OCR)
    3. `GSTR-2B / IMS Recon` (Exact vs. Flagged review)
    4. `TallyPrime Sync & Mapping` (Preview XML first)
  - Tuck the remaining 9 modules (`Rule 37 & 43B(h)`, `Notice Copilot`, `GSTR-9/9C`, `Client TDS`, `Practice Billing`, `Partner Governance`, `Bank Statement AI`, `Master Inward Register`) under a collapsible **"All Tools (Partner / Advanced)"** toggle in the sidebar.

### 1.2 [x] Strict "100% Exact vs. Fuzzy" Split + Side-by-Side Proof (`frontend/src/Gstr2bImsView.jsx`)
- **Problem:** `Accept All Matched` (lines 465–474) currently bulk-accepts all `recon_status === 'MATCHED'` rows without separating exact ₹0 matches from fuzzy `±₹2` / `±7d` matches.
- **Change:**
  - Split `MATCHED` visually and logically into:
    - **`EXACT_MATCH` (`₹0` tax/amount diff, exact GSTIN, exact date/invoice)** — eligible for **Accept All Exact (100%)**.
    - **`FUZZY_MATCH` (`±₹2` or `±7d` variance)** — excluded from 1-click bulk accept; requires explicit human click (`A`) with variance highlighted.
  - Add a **Side-by-Side Proof Drawer/Row** showing `Client Book Entry` ↔ `GSTR-2B / IMS Entry` ↔ `Exact Difference` so any CA can audit 10 rows in 30 seconds.

### 1.3 [x] Read-Only / Preview Tally XML First (`frontend/src/TallySyncAndMappingView.jsx`)
- **Problem:** CAs fear a new tool pushing bad vouchers straight into live TallyPrime books.
- **Change:**
  - Make **Preview & Download Tally XML** the primary CTA before **Push to TallyPrime (Port 9000)**.
  - Add a pre-push summary badge: `X Exact Verified Vouchers Ready · Y Flagged Held Back`.

### 1.4 [x] 1-Click "Try with Sample Messy Client" (`frontend/src/App.jsx`)
- **Problem:** CAs won't upload real client GST/bank files on Day 1.
- **Change:**
  - Add a **"Try Sample Messy Client"** button on the Login / Client Hub empty state that loads a realistic dummy Indian MSME GSTIN with messy purchase Excel rows, 2B JSON, and sample OCR bills so CAs can test end-to-end in 30 seconds with zero risk.

---

## Phase 2 (P1) — OCR Opex/Capex Triage, Offline Packaging & Versioned Rules

### 2.1 [x] OCR Invoice Booking + Quick Opex/Capex Prompt (`abhishban` insight)
- **Target:** `frontend/src/MasterBillRegisterView.jsx` / `PortalUploadHubView.jsx` + `backend/`
- **Change:** After OCR extracts vendor, GSTIN, invoice no., date, and line items, show a fast 1-click triage pill (**`Opex` / `Capex` / `Blocked 17(5)`** + Ledger suggestion) so bills can be approved and queued for Tally XML in seconds.

### 2.2 [x] One-Click Offline / Local-First Windows Bundle (`backend/` + `tally-bridge/`)
- **Problem:** Cloud storage scares CA partners, and `mysql2` + `install-windows.ps1` / `start-bridge.bat` is too technical for non-dev CA offices.
- **Change:**
  - Abstract DB queries in `backend/` so local mode runs on **SQLite** (zero DB setup) alongside existing MySQL support.
  - Package `frontend/dist` + `backend/` + `tally-bridge/` into a single local Windows launcher/installer so client data never leaves the firm's PC/LAN.

### 2.3 [x] Versioned Tax Rules Pack + Human-Verified Auto-Updater (`backend/`)
- **Problem (`Full_Stress7370`):** DIY AI scripts break when tax rates, thresholds, or circulars change.
- **Change:**
  - Move hardcoded rates/thresholds (TDS 194C/J/H/I, Rule 37 180-day limit, 43B(h) 45-day limit, due dates) into `backend/rules/in-tax-rules.json` with `effectiveFrom`, `effectiveTo`, and `sourceNotification`.
  - Build a lightweight `rules-manifest.json` checker that pulls **human-approved, signed** rule updates whenever online and displays a changelog banner.

---

## Phase 3 (P2) — Sanitized Staff Edge-Case Reporter (`emotionallyinvested` insight — Completed)
- [x] Added a 1-click **"Report Issue (No Client Data)"** button in the sidebar footer ([App.jsx](file:///Users/kalpeshbhad/Desktop/Prodict%20Ideas/CAP%20OS/frontend/src/App.jsx)) that copies technical diagnostics (`activeView`, `uiMode`, `rulesVersion`, `userRole`) while automatically stripping client GSTINs, names, invoices, and rupee amounts.
