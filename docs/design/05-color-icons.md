# CAP OS — Color & Icon System (`05-color-icons.md`)

**Date:** 2026-12-12  
**Direction:** Direction A ("Sovereign Ledger") + Direction C Desktop Hotkey Strip  
**Contrast Tool:** `.agents/skills/niche-designer/scripts/contrast.py` (`11 / 11` semantic pairs `PASS` Normal AA >= 4.5:1)  

---

## 1. Color Decision Log

| Token | Hex | Role | Why (Tied to CA Audience) | Contrast | Source |
|---|---|---|---|---|---|
| `--color-primary` / `brand` | `#0B4F44` | Primary CTAs, active nav, active tabs | Institutional banking/ledger teal; calm under 10-hour audit sessions | **9.48:1** (`#FFF` on `#0B4F44`) | `tailwind.config.cjs` + `contrast.py` |
| `--color-primary-hover` | `#083B33` | Primary CTA hover/active | Deepens focus without bright neon glare | **12.5:1** (`#FFF` on `#083B33`) | `tailwind.config.cjs` |
| `--color-primary-subtle` | `#E6F2EF` | Active row tint, subtle pills | Soft highlight for selected invoices/clients | **8.26:1** (`#0B4F44` on `#E6F2EF`) | `tailwind.config.cjs` + `contrast.py` |
| `--color-accent-dark` | `#2DD4BF` | Overline, role tag, hotkey keycaps on `#0F172A` | High-legibility accent on dark rail & footer | **9.59:1** (`#2DD4BF` on `#0F172A`) | `App.jsx` + `contrast.py` |
| `--color-canvas` | `#F6F7F5` | App background | Warm paper neutral reduces eye fatigue vs harsh `#FFFFFF` | **15.08:1** (`#182226` on `#F6F7F5`) | `index.css` + `contrast.py` |
| `--color-ink-muted` | `#475559` | Secondary labels, captions | Crisp secondary hierarchy on white cards | **7.74:1** (`#475559` on `#FFFFFF`) | `tailwind.config.cjs` + `contrast.py` |
| `--color-ink-on-dark-muted` | `#94A3B8` | Subtitles on `#0F172A` rail/login | Readable muted copy on dark surfaces | **6.96:1** (`#94A3B8` on `#0F172A`) | `contrast.py` |
| `status-safe` | `#15693B` / `#EAF7EF` | Matched 2B, Accepted IMS, Filed, Safe ITC | Matches Indian accounting green = safe/credit | **6.11:1** | `tailwind.config.cjs` + `contrast.py` |
| `status-warn` | `#9A5B00` / `#FFF6E5` | Missing in 2B, Notice countdown, Pending | Amber caution without false error alarm | **5.06:1** | `tailwind.config.cjs` + `contrast.py` |
| `status-fraud` | `#B42318` / `#FEF3F2` | Sec 17(5) Blocked, Overage, Overdue | High-urgency compliance alert | **6.05:1** | `tailwind.config.cjs` + `contrast.py` |
| `status-info` | `#1D4ED8` / `#EFF6FF` | Missing in Books, Info alerts | Distinct from green/amber/red | **6.16:1** | `tailwind.config.cjs` + `contrast.py` |
| `disabled-on-dark` | `#CBD5E1` on `#334155` | Disabled triage buttons (`Accept (A)`, `Reject (R)`) | Replaces `opacity-40` for clear legibility | **6.97:1** | `contrast.py` |

---

## 2. Iconography Unification

### Stack Finding
- **Active Library:** `Material Symbols Outlined` (`material-symbols-outlined`, `wght 400`, `opsz 24`) is used across **100%** of `frontend/src/` views (`App.jsx`, `MasterBillRegisterView.jsx`, `Rule37TrackerView.jsx`, `Gstr2bReconcileView.jsx`, `ExcelAutoMapperView.jsx`, etc.).
- **Unused Dependency:** `lucide-react` is listed in `frontend/package.json` (`^1.72.0`), but **0 files** in `frontend/src/` import it. **Recommendation:** Keep `Material Symbols Outlined` as the single icon library and remove `lucide-react` in a future dependency cleanup.
- **Rules:**
  - Single style (`Outlined`, `FILL 0`, `wght 400`), sizes `16px` / `18px` / `20px` / `24px` only.
  - Icon-only buttons (mobile `menu`, `close`, `refresh`) carry explicit `aria-label` attributes.
  - Status badges pair icon + text + color (never color alone).
  - Avoid raw emojis (`⚡`, `📄`) in new UI; use `bolt`, `description`, `receipt_long` from `Material Symbols Outlined`.

### Core Concept-to-Icon Map
| Concept | Icon Name | Library | Size | Where Used | Label |
|---|---|---|---|---|---|
| Multi-GSTIN Client Hub | `domain` | Material Symbols | 18px | Sidebar nav | "Multi-GSTIN Client Hub" |
| Messy Excel Auto-Mapper | `table_view` | Material Symbols | 18px | Sidebar nav, dropzone | "Messy Excel Auto-Mapper" |
| Bulk Upload & Auto-Sort | `cloud_upload` | Material Symbols | 18px | Sidebar nav | "Bulk Upload & Auto-Sort" |
| Master Inward Register | `table_chart` | Material Symbols | 18px | Sidebar nav | "Master Inward Register" |
| Bank Statement AI | `account_balance` | Material Symbols | 18px | Sidebar nav | "Bank Statement AI" |
| GSTR-2B / IMS Recon | `compare_arrows` | Material Symbols | 18px | Sidebar nav | "GSTR-2B / IMS Recon" |
| Rule 37 & 43B(h) MSME | `schedule` | Material Symbols | 18px | Sidebar nav | "Rule 37 & 43B(h) MSME" |
| Notice Copilot (ASMT-10) | `gavel` | Material Symbols | 18px | Sidebar nav, alerts | "Notice Copilot (ASMT-10)" |
| GSTR-9/9C & E-Com TCS | `assessment` | Material Symbols | 18px | Sidebar nav | "GSTR-9/9C & E-Com TCS" |
| Client TDS & Due Dates | `event_note` | Material Symbols | 18px | Sidebar nav | "Client TDS & Due Dates" |
| Practice Billing & 194J | `payments` | Material Symbols | 18px | Sidebar nav | "Practice Billing & 194J" |
| TallyPrime Sync & Mapping | `sync` | Material Symbols | 18px | Sidebar nav | "TallyPrime Sync & Mapping" |
| Partner Governance & SA 230 | `verified_user` | Material Symbols | 18px | Sidebar nav | "Partner Governance & SA 230" |
| Inspect Grid | `grid_on` | Material Symbols | 14px | Master Register row | "Inspect Grid" |
| Mobile Drawer Open / Close | `menu` / `close` | Material Symbols | 22px | Mobile header / drawer | `aria-label` |
| **Do Not Use** | `attach_money` | Material Symbols | — | Anywhere (use `₹` + `IBM Plex Mono`) | Indian CA domain uses `₹` |
