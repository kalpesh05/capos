# CAP OS — CA Practice Operating System

**Zero-noise, CA-exclusive operating system for Indian Chartered Accountancy firms** — turning messy client Excel sheets, bank PDFs, and WhatsApp/email bills into Maker-Checker verified TallyPrime vouchers, fuzzy GSTR-2B/IMS reconciliations, and zero-leakage practice billing.

---

## Core Modules

- **Clients & Ingest**
  - **Multi-GSTIN Client Hub:** Switch across client GSTINs, `@ingest.capos.in` email dropzone aliases, and monthly retainer usage (`OVERAGE` alerts).
  - **Messy Excel Auto-Mapper & Bulk Upload:** Heuristic/confidence-scored column mapping for arbitrary client `.xlsx`/`.csv` purchase registers into `ARTICLE_DRAFT` entries.
  - **Master Inward Bill Register:** Split-screen bill inspection drawer, line-item spreadsheet editor, and Maker-Checker state machine (`ARTICLE_DRAFT` → `SENIOR_REVIEWED` → `PARTNER_APPROVED_LOCKED`) with Sec 17(5) flagging.
  - **Bank Statement AI:** Automated bank statement ingestion and ledger categorization.
- **GST & Compliance**
  - **GSTR-2B / IMS Reconciler & GSP Automation:** Fuzzy `±₹2` / `±7d` matching, keyboard-first IMS triage (`J/K` move, `Space/X` select, `M` all matched, `A` accept, `R` reject, `P` pending), 30-day GST Additional Notice countdowns, and batch vendor nudges.
  - **Rule 37 & 43B(h) MSME:** 180-day ITC reversal and MSME payment compliance tracking.
  - **Notice Copilot (ASMT-10):** Notice tracking and draft reply workspace.
  - **GSTR-9/9C & E-Com TCS:** 12-month annual tie-out and GSTR-8 TCS reconciliation.
  - **Client TDS & Due Dates:** 194C/194J/194H/194I/192 register, Challan 281 status, and statutory calendar.
- **Practice & Tally**
  - **Practice Billing & 194J:** Retainer overages, ad-hoc filing fees, pure-agent challan splits, and 194J TDS tracking.
  - **TallyPrime Sync & Mapping:** Per-client ledger mapping, XML export, and local Port 9000 push via `tally-bridge/`.
  - **Partner Governance & SA 230:** Staff role controls, immutable ICAI SA 230 audit logs, and pilot readiness checks.

---

## Repository Structure

```text
CAP OS/
├── frontend/       # React 18 + Vite + Tailwind CSS ("Sovereign Ledger" UI)
├── backend/        # Express API, compliance & reconciliation engines
├── tally-bridge/   # Local Windows TallyPrime Port 9000 polling bridge
└── docs/
    ├── BLUEPRINT.md
    └── design/     # Audience brief, UX audit, tokens, directions, color/icons, QA report
```

---

## Local Development

### 1. Backend (`http://localhost:5001`)
```bash
cd backend
npm install
npm run dev   # or: npm start
```

### 2. Frontend (`http://localhost:5173`)
```bash
cd frontend
npm install
npm run dev
```

### Build & Lint Verification
```bash
cd frontend
npm run build
npm run lint
```

---

## Design System

CAP OS uses the **Sovereign Ledger** design system (`#0B4F44` primary, `#0F172A` dark rail, `#F6F7F5` paper canvas, `Inter` + `IBM Plex Mono` tabular numerals, `Material Symbols Outlined`, `44px` mobile touch floor). See [`docs/design/`](docs/design/09-qa-report.md) for the full brief, UX audit, WCAG AA contrast report, and QA scorecard.
