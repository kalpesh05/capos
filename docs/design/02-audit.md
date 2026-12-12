# CAP OS — Live UX Audit (`AUDIT` Mode)

**Date:** 2026-12-12  
**URL Inspected:** `http://localhost:5173/` (`BillGuru AI — CA GST Compliance Copilot` / `CAP OS`)  
**Viewports Tested:** Desktop (`1280x800`) and Mobile (`390x844`)  
**Journey Walked:** Initial Entry / Login (`Sign Out` → `Sign In`) → First Value (`Multi-GSTIN Client Hub`) → Main Tasks (`GSTR-2B / IMS Recon`, `Bulk Upload & Auto-Sort`, `Messy Excel Auto-Mapper`, `Master Inward Register`)  
**Code Changes Made:** None (`AUDIT` mode only)  

---

## 1. Overall Verdict & 10-Point Scorecard

**Overall Score:** **29 / 50**  
**Verdict:** CAP OS nails Indian CA vocabulary (`GSTR-2B`, `IMS`, `Sec 17(5)`, `Rule 37`, `43B(h)`, `ASMT-10`, `194J`, `SA 230`) and has a cohesive dark-navy + emerald brand without retail clutter. However, **broken/no-op state mutations in `GSTR-2B / IMS` (`Marked 0 IMS record(s) as ACCEPTED`)**, **uncollapsed sidebar & table overflow at `390px` mobile**, **sub-`44px` tap targets**, and **missing validation/empty/loading states** will break CA trust during the 14th–20th monthly crunch.

| # | Criterion | Score (1–5) | One-Line Evidence |
|---:|---|---:|---|
| 1 | **Audience fit** | **4 / 5** | Authentic CA terms (`GSTIN`, `IMS`, `Sec 17(5)`, `SA 230`), keyboard shortcuts (`J/K`, `A/R/P`), zero retail noise. |
| 2 | **First impression (5-sec)** | **3 / 5** | Desktop `Multi-GSTIN Client Hub (6)` is clear immediately, but `390px` mobile shows only a stacked sidebar above the fold. |
| 3 | **Clarity & hierarchy** | **3 / 5** | Clean KPI cards and tables, but 13 flat sidebar items lack grouping and `072026` period input has no label. |
| 4 | **Flow efficiency** | **3 / 5** | `Cmd+K` search and `Load Sample Messy CSV` are fast, but `Accept (A)` / `Accept All Matched` mutated `0` rows and `Inspect Grid` did not open. |
| 5 | **Trust** | **3 / 5** | `AES-256 GSP Vault` and `Simulated Sandbox Mode` cues help, but silent sync on empty `MMYYYY` and `0` accepted IMS rows erode confidence. |
| 6 | **Consistency** | **3 / 5** | Unified dark/light palette, but `Active Client` `<select>` shows duplicate `▼` + native arrow and toasts persist across tab switches. |
| 7 | **States & edge cases** | **2 / 5** | Login errors and `2B`/`Inward` empty filters work, but Client Hub search has no empty state and no loading/skeleton states exist. |
| 8 | **Accessibility** | **2 / 5** | Good primary text contrast, but disabled dark-bar buttons (`Accept (A)`/`Keep Pending (P)`) are low-contrast and mobile tap targets are `24px–40px` (`<44px`). |
| 9 | **Responsive & perf** | **2 / 5** | `0` console/network errors and `Master Inward` switches to mobile cards at `390px`, but sidebar never collapses and Hub/`2B` tables overflow; `Inward` clips `ACTION` at `1280px`. |
| 10 | **Delight & brand** | **4 / 5** | Purposeful CA-native cues (`105/100 OVERAGE`, `-113d left` notice countdowns, `96%` mapping confidence) feel tailored, not generic. |

---

## 2. Top 10 Issues (Ranked by Impact & Effort)

| Rank | Issue | Where | Why It Hurts CAs | Severity | Effort | Fix |
|---:|---|---|---|---|---|---|
| 1 | **`Accept (A)` / `Accept All Matched (1)` reports `0` updated** | `GSTR-2B / IMS Recon` | Core monthly IMS triage fails silently (`Marked 0 IMS record(s) as ACCEPTED`, counter stays `0 / 3`). | **High** | **S** | Fix selection/filter state handler so `Accept (A)` and `Accept All Matched` mutate matching records and update `IMS Accepted / Pending`. |
| 2 | **Sidebar does not collapse on `390px` mobile** | App Shell (Mobile `390x844`) | Stacks `648.5px` (~77% of screen) above content; Partners on mobile must scroll past 13 links to see anything. | **High** | **M** | Convert sidebar to a slide-over drawer with a `44x44px` hamburger button below `md:` (`768px`). |
| 3 | **Tables overflow horizontally on `390px` & clip `ACTION` at `1280px`** | `Client Hub`, `GSTR-2B`, `Master Inward Register` | `Client Hub` (`707.7px`) hides `Retainer Usage`/`Actions` on mobile; `Master Inward` clips `Inspect Grid` on `1280px` desktop. | **High** | **M** | Use mobile card view for `Client Hub` & `GSTR-2B` (matching `Master Inward`), and fix `Master Inward` container width/nested `<main>` at `1280px`. |
| 4 | **Tap targets below `44px` minimum on mobile** | Sidebar (`34px`), `Sign Out` (`28px`), Hub row buttons (`24px`), `Login` (`40px`) | One-handed mobile triage for Partners leads to mis-taps on `2B Recon` vs `Tally XML` vs `Retainer`. | **High** | **S** | Enforce `min-h-[44px]` on all interactive buttons/links on `<768px` viewports. |
| 5 | **Missing validation on empty `MMYYYY` period** | `GSTR-2B / IMS Recon` | Clicking `Sync Client via GSP` with blank period silently succeeds (`0 new 2B/IMS`) instead of warning. | **Med** | **S** | Add visible `Period (MMYYYY)` label and inline validation error if format `^(0[1-9]|1[0-2])\d{4}$` fails. |
| 6 | **`Inspect Grid` button does nothing** | `Master Inward Register` | Articles/Seniors clicking `Inspect Grid` on an invoice (`INV-4521`) get no drawer, modal, or feedback. | **Med** | **M** | Wire `Inspect Grid` to open the invoice detail / line-item edit drawer, or show an explicit state if unavailable. |
| 7 | **No empty state on `Client Hub` search** | `Multi-GSTIN Client Hub` | Filtering `Quick find client / GSTIN` with no match shows `Multi-GSTIN Client Hub (0)` and bare headers. | **Med** | **S** | Render an empty-state row with `"No matching client or GSTIN"` and a `Clear search` button. |
| 8 | **Low contrast on disabled dark-bar buttons & unmapped labels** | `GSTR-2B` triage bar, `Excel Auto-Mapper` | Disabled `Accept (A)` / `Keep Pending (P)` on `#0F172A` background and muted `Unmapped` text are hard to read in bright offices. | **Med** | **S** | Raise disabled text/border contrast (`>= 3:1` for UI controls, `>= 4.5:1` for labels like `Unmapped`). |
| 9 | **13 flat sidebar items + duplicate `▼` in client switcher** | Sidebar & Top Bar | Flat list of 13 items increases scan time; `<select>` renders both custom `▼` and native browser arrow. | **Low** | **S** | Group nav into 3 sections (`Clients & Ingest`, `GST & Compliance`, `Practice & Tally`) and add `appearance-none` to `<select>`. |
| 10 | **Missing `Sign Up` / `Forgot Password` & persistent toasts** | Login & Global Toast | New CA firms have no onboarding/password-reset path; green toasts stay visible when switching tabs. | **Low** | **S** | Add `Request Firm Access` / `Forgot Password` links on Login; auto-dismiss or clear toasts on route change. |

---

## 3. Quick Wins (Under 1 Day Each)
1. **Fix `GSTR-2B / IMS` Accept state mutation** so `Accept (A)` and `Accept All Matched (1)` actually update `IMS Status` and KPI counts.
2. **Add `appearance-none`** to the `Active Client` `<select>` to remove the duplicate `▼` arrow.
3. **Add `Multi-GSTIN Client Hub` search empty state** (`No matching client / GSTIN` + `Clear filter`).
4. **Add `Period (MMYYYY)` label + inline validation** before `Sync Client via GSP`.
5. **Raise contrast** on disabled dark-toolbar buttons (`Accept (A)`, `Reject (R)`, `Keep Pending (P)`) and `Unmapped` labels.
6. **Enforce `min-h-[44px]`** on mobile buttons/sidebar items and auto-dismiss toasts on tab navigation.

---

## 4. Empty, Loading, Error States, Contrast & Console Check

- **Console & Network:** `0` console errors and `0` failed network requests (`status: 200` on Vite assets; auth and sync currently run in-memory/mocked without live API calls).
- **Empty States:**
  - *Pass:* `GSTR-2B / IMS Recon` (`AMOUNT MISMATCH` filter) shows `"No GSTR-2B / IMS records for this period. Click 'Sync Client via GSP'."`; `Master Inward Register` shows `"No invoices found matching criteria / Snap a bill on WhatsApp to see it reflected live"`.
  - *Fail:* `Multi-GSTIN Client Hub` search renders bare table headers with no empty-state message.
- **Loading States:** No spinners, progress bars, or skeleton states observed (all actions resolve synchronously). Will need explicit loading/progress states once live GSP API & Excel/OCR uploads hit the backend.
- **Error States:**
  - *Pass:* Login validates empty (`Email and password are required`) and invalid credentials (`Invalid email or password`) inline.
  - *Fail:* `GSTR-2B` allows blank `MMYYYY` sync without error; `Accept (A)` / `Accept All Matched` reports `Marked 0 IMS record(s) as ACCEPTED`.
- **Contrast:**
  - *Pass:* Login card (`#FFF` & teal overline on dark `#0F172A`) and light dashboard cards (`#111827` on `#FFF`) are crisp.
  - *Fail:* Disabled buttons in the dark `GSTR-2B` triage bar (`Accept (A)`, `Reject (R)`, `Keep Pending (P)`) and muted `Unmapped` / placeholder text have low contrast.

---

## 5. Bigger Redesign Proposal (Worst Areas)

### A. `390px` Mobile Shell (Before → After)
- **Before:** Full-height dark sidebar (`648.5px`) stacks above `<main>`, pushing the `Active Client` bar and `Multi-GSTIN Client Hub` off-screen; table overflows to `707.7px`.
- **After:** Sticky `56px` mobile top bar (`[☰] CAP OS` + `Active Client` pill) opening a slide-over nav drawer, plus stacked client cards (matching `Master Inward Register`'s mobile card pattern) with `44px` `Retainer`, `2B Recon`, and `Tally XML` buttons.

### B. `Master Inward Register` & `GSTR-2B` Desktop Toolbar
- Remove the nested `<main>` inside `Master Inward Register` and ensure the table fits within `1280px` without clipping the rightmost `ACTION` (`Inspect Grid`) column.
- Label the `072026` input (`Period (MMYYYY)`) and separate primary (`Sync Client via GSP`) from secondary (`AES-256 GSP Vault`, `Run Overnight Poll`) actions so CAs see one primary action per panel.

---

## 6. Test Plan & Metrics to Track

### 3 Hypotheses to Test with 5 CA Firms
1. **Mobile Drawer + Card Hub:** Collapsing the sidebar into a drawer and using cards on `390px` reduces Partner time-to-first-approval on mobile from >20s scrolling to <5s.
2. **Working IMS Bulk Triage (`A/R/P`):** Fixing `Accept All Matched` + `J/K/A/R` keyboard flow cuts monthly 2B/IMS triage time by >50% vs. Excel VLOOKUP.
3. **Explicit Empty/Error Validation:** Adding `MMYYYY` validation and empty-search states eliminates silent confusion (`0` records updated) during the 14th–20th GST crunch.

### Metrics to Track
- Time to first value (login → first reconciled/approved item)
- Task completion rate on `GSTR-2B / IMS` bulk accept and `Excel Auto-Mapper`
- Mobile vs. Desktop drop-off / rage-click rate on `Inspect Grid` and table actions
- 7-day & 30-day retention across the 1st–20th monthly GST cycle

---

## 7. Evidence & Screenshots
- **Host-verified origin:** `http://localhost:5173` (`blocked_origins: none`)
- **Host-verified latest screenshot:** `/Users/kalpeshbhad/.gemini/antigravity/brain/a4939936-d08b-4a37-9aa1-fa5a3faa3788/browser_evidence/c1b600bc-ce73-4157-ac3d-ae52a56b5df2/final_step_26.png`
- **Additional session screenshots inspected:**
  - `step_2_shot_1.png` (Desktop `1280x800` `Multi-GSTIN Client Hub`)
  - `step_10_shot_1.png` (Desktop `1280x800` `GSTR-2B / IMS Recon`)
  - `step_22_shot_1.png` (Mobile `390x844` `Multi-GSTIN Client Hub` stacked sidebar & table overflow)
