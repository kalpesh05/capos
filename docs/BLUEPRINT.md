# Blueprint: Dedicated CA-Only Practice OS (Spin-Off from BillGuru AI)

## 1. Executive Decision & Positioning
- **Why Separate:** Marketing and winning CA trust requires a **zero-noise, CA-exclusive identity**. A CA Partner managing 50–500+ client GSTINs will not trust a tool that also shows *"Chutta Galla POS"*, *"Kirana Dukan Khata"*, and *"Salaried ITR"*.
- **Core Rule:** **Separate the Product, Brand & Frontend UX completely**; **reuse ~80% of the existing backend engine** (`backend/services/`, `backend/routes/`, `tally-bridge/`).
- **Wedge Positioning:** *"The AI Front-End to TallyPrime & CompuTax — turns messy client Excel, Bank PDFs, and WhatsApp/Email bills into Maker-Checker verified Tally vouchers, fuzzy 2B/IMS reconciliations, and zero-leakage practice billing."*

---

## 2. Asset Audit: What to Pick vs. Leave Behind

### A. PICK & REUSE (From Existing `BillGuru Ai` Codebase)

| Layer | Existing Asset to Reuse | What It Gives Day 1 |
| :--- | :--- | :--- |
| **Core Compliance & Tax Engines** | • `backend/services/itcEligibilityEngine.js`<br>• `backend/services/reconciliationEngine.js`<br>• `backend/services/practiceBillingEngine.js`<br>• `backend/services/jobQueue.js` | Sec 17(5) HSN/keyword blocking, `ITC_SAFE` / `HOLD_GST_PORTAL_RISK` / `BLOCKED_SEC_17_5` badges, `Taxable * Rate == Tax` & POS validation, fuzzy 2B matching (`±7d`, `±₹2`), batch vendor nudges, 194J TDS + pure-agent challan split, async job runner. |
| **Backend API Routers** | • `backend/routes/practiceBilling.js`<br>• `backend/routes/safepay.js`<br>• `backend/routes/tally.js`<br>• `backend/routes/compliance.js`<br>• `backend/routes/portalUpload.js`<br>• `backend/routes/notices.js` | Practice billing & 26AS verification, tenant-scoped Safe-Pay GST holds, Tally Port 9000 push + multi-voucher XML (`Purchase`, `Sales`, `Credit/Debit Note`, `Receipt`), GST Offline JSON export, Rule 37 & 43B(h) trackers, Notice Copilot, bulk upload triage. |
| **Ingestion & Tally Bridge** | • WhatsApp Webhook + Gemini/Groq OCR (`server.js`)<br>• Email Dropzone `POST /webhooks/email-ingest` (`server.js`)<br>• `tally-bridge/tally-bridge.js` | Multi-page bill stitching, `ocr_learning_memory`, inbound email alias ingestion, local Windows TallyPrime Port 9000 polling bridge. |
| **Core DB Tables** | `accountants`, `businesses`, `invoices`, `invoice_audit_logs`, `audit_logs`, `gstin_validations`, `gstr2b_uploads`, `gstr2b_invoices`, `safe_pay_vouchers`, `ocr_learning_memory`, `portal_upload_batches`, `portal_triage_items`, `ca_practice_billable_events`, `async_jobs`, `ca_firm_settings` | Full multi-tenant `CA Firm → N Client Entities` data model with ICAI SA 230 field-level audit logs. |
| **Frontend CA Views** | • `PracticeBillingView.jsx`<br>• `MasterBillRegisterView.jsx`<br>• `PortalUploadHubView.jsx`<br>• `BankStatementView.jsx`<br>• `Gstr2bReconcileView.jsx`<br>• `InwardBillsView.jsx`<br>• `NoticeCopilotView.jsx`<br>• `Rule37TrackerView.jsx` | Clean, standalone React views ready to be mounted inside a brand-new, fast CA-only shell (`ca-app/`) without the 18k-line `App.jsx` monolith. |

### B. LEAVE BEHIND (Keep Only in `BillGuru Retail`)
- **POS & Retail:** `backend/routes/pos.js`, `PosStudioView.jsx`, `pos_items`, `pos_bill_templates`, `pos_sales_invoices`, `pos_customer_reminders`.
- **Kirana / Mall Inventory:** `backend/routes/inventory.js`, `backend/services/inventoryBrain.js`, `RetailShieldView.jsx`, `solo-business`, `inventory_skus`, `stock_batches`, `price_history`.
- **Consumer / Salaried ITR:** `backend/routes/salaried.js`, `SalariedPortalView.jsx`, `salaried_users`, `form16_records`, `tax_deductions_locker`, `itr_filings`.
- **Demo/Marketing Simulators (move to separate docs/demo site):** `ExplainerVideoStudioView.jsx`, `WhatsAppSimView.jsx`.

---

## 3. Pain-Point Coverage Matrix (All 10 CA Reality Check Pain Points + PRD)

| Pain Point / Requirement | Current Status (Reused) | What Must Be Built for the CA-Only Product | Priority |
| :--- | :---: | :--- | :---: |
| **1. Dirty Client Data Ingestion** *(Messy Excel + Bank PDFs + Bills)* | **75%** | Build **Messy Excel Auto-Mapper** (auto-detect Date, GSTIN, Inv No, Taxable, CGST/SGST/IGST from arbitrary `.xlsx`/`.csv` formats) + Bank PDF password-unlock modal. | **P0 (Wedge)** |
| **2. Fuzzy GSTR-2B & IMS Hell** | **65%** | Add **IMS (Invoice Management System)** bulk actions (*Accept all 450 matched*, *Reject*, *Keep Pending*) + keyboard-first shortcuts (`J/K` navigate, `A` approve, `R` reject). | **P0 (Wedge)** |
| **3. Multi-Client Portal Login & OTP Chaos** | **10%** | Integrate **GSP API (Sandbox.co.in / MastersIndia)** for overnight automated GSTR-2B & Notice pulls across 150+ GSTINs + encrypted firm credential vault (AES-256). | **P1** |
| **4. Tally Sync Friction** | **80%** | Add **Per-Client Tally Ledger Mapping UI** (`businesses.tally_ledger_mapping`) + package `tally-bridge` as a 1-click Windows tray installer (`.exe`). | **P0 (Wedge)** |
| **5. Chasing Clients & Vendors** | **85%** | Add 1-click **"Send All Batch Nudges"** modal (WhatsApp + Email) with editable supplier contacts from `Notify Vendors (Batch)`. | **P1** |
| **6. Notice Management Panic** | **50%** | Overnight GSP polling of GST *"Additional Notices"* tab across all clients + 30-day deadline countdown alerts to Partner + auto-drafted reply in Notice Copilot. | **P1** |
| **7. Maker-Checker & Article Attrition** | **75%** | Enforce **Maker-Checker State Machine** (`ARTICLE_DRAFT` → `SENIOR_REVIEWED` → `PARTNER_APPROVED_LOCKED`) blocking Tally/JSON export until approved + per-client staff timer. | **P0 (Wedge)** |
| **8. Multi-GSTIN & E-Commerce TCS** | **0%** | *Defer to v2* (only build if targeting D2C/Amazon-heavy CA firms after initial traction). | **P2 (Defer)** |
| **9. Practice Billing Leakage (194J TDS)** | **80%** | Auto-create `UNBILLED_DRAFT` when Notice Copilot reply is finalized or Portal batch exceeds retainer limit + Retainer Config UI in Client Hub. | **P1** |
| **10. GSTR-9 & 9C Annual Scramble** | **10%** | *Defer to v2* (12-month GSTR-1/3B/2B/Books annual tie-out report). | **P2 (Defer)** |

---

## 4. Target Architecture (Clean Monorepo Split)

```text
billguru-platform/
├── packages/
│   └── core-compliance/          # Shared engines: itcEligibility, reconciliation, practiceBilling, tallyXml
├── apps/
│   ├── ca-practice-os/           # NEW Dedicated CA-Only Frontend (React + Vite, keyboard-first, zero retail)
│   │   ├── Client Hub (Multi-GSTIN Matrix: Filed / Pending / Error)
│   │   ├── Messy Excel + Bank PDF + OCR Ingestion Desk
│   │   ├── 2B / IMS Fuzzy Reconciler (Bulk Keyboard Actions)
│   │   ├── Maker-Checker Approval & Tally Port 9000 Sync
│   │   ├── Notice Copilot + Rule 37 + 43B(h)
│   │   └── Practice Billing & 194J TDS
│   ├── ca-api/                   # Clean Express API (only CA routes, strict ca_id RLS/middleware, BullMQ/async jobs)
│   ├── tally-desktop-agent/      # Packaged Windows tray app (from tally-bridge.js)
│   └── retail-pos-app/           # Existing BillGuru Retail (POS, Kirana, Inventory) — untouched
```

---

## 5. Phased Execution Roadmap (8-Week Launch Plan)

### Phase 1 (Weeks 1–2): Clean Spin-Up & CA-Only Shell
- Extract a clean `apps/ca-practice-os` Vite React app mounting only the CA views (`PracticeBillingView`, `MasterBillRegisterView`, `PortalUploadHubView`, `BankStatementView`, `Gstr2bReconcileView`, `InwardBillsView`, `NoticeCopilotView`, `Rule37TrackerView`).
- Strip all POS/Kirana/Salaried/Demo routes from `ca-api` so every endpoint is strictly `ca_id`-isolated.
- Build the **Multi-GSTIN Bird's-Eye Matrix** (50–500+ clients: GSTR-1, GSTR-2B, GSTR-3B, Notice Alert, Unbilled Fee status in one screen).

### Phase 2 (Weeks 3–4): The #1 Bleeding-Neck Wedge (Speed + Accuracy)
- **Messy Excel Auto-Mapper:** Upload arbitrary client `.xlsx`/`.csv` sales/purchase sheets → AI/heuristic column mapper → preview & normalize → save mapping per client.
- **Per-Client Tally Ledger Mapping UI + Maker-Checker Gate:** Enforce `ARTICLE_DRAFT → PARTNER_APPROVED` before Tally XML / Port 9000 push.
- **Keyboard-First Bulk Actions:** `Select All Matched`, `Approve Selected (A)`, `Flag Sec 17(5) (B)` across 500+ rows without mouse fatigue.

### Phase 3 (Weeks 5–6): GSP Automation & IMS Workflow
- Wire live `Sandbox.co.in` (or chosen GSP) for:
  - GSTR-1/3B last-filed timestamp in pre-payment GSTIN check,
  - Overnight GSTR-2B + "Additional Notices" polling across all client GSTINs,
  - **IMS Action Queue** (Accept / Reject / Keep Pending).

### Phase 4 (Weeks 7–8): Practice Revenue Lock & 5-Firm Pilot
- Auto-trigger `ca_practice_billable_events` from Notice Copilot completions & monthly retainer overages.
- Package `tally-bridge.js` for Windows one-click install.
- Run a **5-CA-Firm Design Partner Pilot** (10–25 clients per firm) through one full monthly cycle (1st–20th) to measure hours saved before public launch.

---

## 6. Hard Security & Trust Rules (Non-Negotiable for CAs)
1. **Zero Data Monetization / Cross-Sell:** Explicitly state in Terms & Onboarding that client GST/bank data is never used for loans, insurance, or third-party marketing.
2. **Strict Tenant Isolation:** Every SQL query must filter by `ca_id` + `business_id` via middleware (`assertBusinessAccess`).
3. **Immutable ICAI SA 230 Audit Trail:** Every edit to taxable value, tax, or ITC eligibility logs `user_id`, `role`, `old_value`, `new_value`, and `timestamp`.
