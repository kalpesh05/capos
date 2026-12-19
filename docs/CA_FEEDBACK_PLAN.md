# CAP OS — CA Community Feedback & Zero-Training Plan

**Source:** Real CA & Article feedback (`r/CharteredAccountants`, Dec 18, 2026)  
**Goal:** Make CAP OS adoptable with **zero training**, **100% accuracy trust**, and **local-first data safety**.

---

## 1. Key Feedback Collected

1. **Accuracy over Coverage (`Full_Stress7370`, ACA):**
   - *"You need automation that has 90% entries match with 100% accuracy, rather than 99% entries match with 95% accuracy."*
   - 5% silent errors force the firm to re-check 100% of entries, destroying time savings.
2. **Article Turnover & Zero Training (`simpleliving100`):**
   - Firms rely on articles/interns who leave after 1–2 years; Partners won't invest time learning or teaching a complex ERP.
3. **MSME Reality & Tally Default (`Full_Stress7370`):**
   - MSME clients barely manage Excel; CA staff default to TallyPrime because everyone already knows it.
4. **Target Segment (`ashishahuja77`):**
   - Large firms build internal ERPs. Sweet spot = **small-to-mid-sized CA firms** (20–200+ MSME GST clients) without in-house dev teams.

---

## 2. Planned Improvements (To Update After More Feedback)

- [ ] **P0 — "Simple Mode" Default Flow (Zero-Training UI):**
  - Default view focuses strictly on one obvious 3-step job: `1. Drop Client Excel/PDF` → `2. Review Flagged Rows` → `3. Download Tally XML / Sync`.
  - Hide the 13-item ERP sidebar behind a collapsible **All Tools / Partner Tools** toggle so new articles aren't overwhelmed on Day 1.
- [ ] **P0 — Strict "100% Exact vs. Fuzzy" Gate + Side-by-Side Proof (`Gstr2bImsView` / `Gstr2bReconcileView`):**
  - Separate **100% Exact Matches (`₹0` diff, exact GSTIN/date/invoice)** from **Fuzzy Matches (`±₹2` / `±7d`)**.
  - Allow 1-click bulk accept **only** on 100% exact matches; require explicit human review on anything fuzzy or AI-inferred.
  - Show **Original Client Row ↔ Matched 2B / Tally Voucher** side-by-side so CAs can verify calculations in 30 seconds.
- [ ] **P0 — Read-Only / Preview First (Zero Risk to Live Tally):**
  - Make **Preview / Export Tally XML + Excel Reconciliation Report** the default first action before any direct Port 9000 push to TallyPrime.
- [ ] **P0 — "1-Click Sample Messy Client" Sandbox:**
  - Add a **"Try with Sample Messy Client"** button on login/landing pre-loaded with realistic messy purchase Excel + GSTR-2B JSON so CAs can test in 30 seconds without uploading real client data.
- [ ] **P1 — One-Click Offline / Local-First Packaging:**
  - Replace manual MySQL setup + separate `tally-bridge/` PowerShell/batch scripts with a single local bundle (e.g., SQLite + local Express/React + Tally Port 9000 bridge) so client data stays on the firm's Windows PC/LAN.
- [ ] **P1 — Versioned Tax Rules Pack + Human-Verified Auto-Updater:**
  - Separate statutory rates, thresholds, Rule 37 / 43B(h) limits, and due dates from app code into dated JSON Rules Packs (`effectiveFrom` / `effectiveTo`, `sourceNotification`).
  - Use an AI watcher on CBIC/GSTN/Income Tax feeds to draft rule diffs, require **human/CA approval** before signing, and auto-sync signed Packs to local CAP OS installs with a visible changelog.
- [ ] **P2 — Sanitized "Report Edge Case" Button (`emotionallyinvested` insight):**
  - 1-click staff issue/edge-case report that automatically strips client GSTINs, names, and amounts before sending.
- [ ] **P2 — Additional Feedback Log:**
  - `emotionallyinvested` (CA): Built their own internal GSTR-9 -> GSTR-1 / 2B vs Books / 3B pipeline + billing/TDS; proved the **1-wedge-first** expansion model works, and highlighted that most CAs don't have time to build/maintain it themselves.
  - `Full_Stress7370` (ACA): Pointed out the fatal flaw of DIY Claude/GPT scripts — *"It doesn't know what it doesn't know"* on recent rate/law changes; requires an *"automated + manual approach for incorporation and verifying correctness of updates."*
  - `Fun-Meeting-7646`: Highlighted that many firms don't even pay minimum wages to accounts staff — meaning CAP OS pricing must be lean or clearly pay for itself (e.g. catching missed retainer billing).
  - `abhishban` (ACA): Runs Python + SQL + Tally TDL, still stuck on **OCR invoice booking + quick prompts like Opex vs. Capex** before auto-booking to Tally.
  - `Unhappy-Profit-1591`: Automation needs Repetition + Standardization + Connectivity. Audits fail (rotating clients); CA firms lack direct ERP connectivity because clients only send partial data over email or give restricted ERP logins. Focus strictly on **monthly recurring GST/invoice prep** and messy file/email intake.
