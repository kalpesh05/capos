# CAP OS — Design Tokens (Extracted & Proposed)

**Date:** 2026-12-12  
**Sources Inspected:** `frontend/tailwind.config.cjs`, `frontend/src/index.css`, `frontend/src/App.jsx`, `frontend/src/Gstr2bImsView.jsx`  

---

## 1. Extracted Existing Tokens (Current Codebase)

### A. Declared in `frontend/tailwind.config.cjs` & `frontend/src/index.css`
- **Brand & Accent:**
  - `brand.DEFAULT`: `#0B4F44`, `brand.hover`: `#083B33`, `brand.soft`: `#E6F2EF`, `brand.border`: `#B2D8D0`
  - `primary`: `#0e554a`, `primary-container`: `#2e6e62`, `teal-600`: `#2E6E62`
  - `whatsapp.DEFAULT`: `#126E47`, `whatsapp.hover`: `#0D5436`, `whatsapp.soft`: `#E8F5EE`
- **Surfaces & Neutrals:**
  - `canvas` / `body`: `#F6F7F5` (also `surface`: `#f9faf8`, `paper-50`: `#F7F8F6`)
  - `card.DEFAULT`: `#FFFFFF`, `card.border`: `#D5DDD9`, `card.muted`: `#F1F3F1`
  - `ink.primary`: `#182226`, `ink.muted`: `#475559`, `ink.subtle`: `#64748B`, `ink-900`: `#1C2B33`
- **Semantic Status:**
  - `status-safe`: `#15693B` (bg `#EAF7EF`, border `#A6DFBE`)
  - `status-warn`: `#9A5B00` (bg `#FFF6E5`, border `#F5D08A`)
  - `status-fraud`: `#B42318` (bg `#FEF3F2`, border `#F9B4AE`)
  - `status-info`: `#1D4ED8` (bg `#EFF6FF`, border `#BFDBFE`)
- **Typography:**
  - Families: `Inter` (body/UI), `Fraunces` (display/headlines), `IBM Plex Mono` (`.font-mono-num` with `font-variant-numeric: tabular-nums`)
  - Scale: `ui-title` (`22px/1.25/700`), `ui-section` (`18px/1.3/600`), `ui-body` (`16px/1.5/400`), `ui-meta` (`14px/1.45/400`), `ui-badge` (`12px/1.3/600`), plus `body-sm` (`12px`), `label-caps` (`11px`).
- **Spacing, Radius, Touch:**
  - Spacing: `xs: 4px`, `sm: 8px`, `md: 16px`, `lg: 24px`, `xl: 32px`, `margin-mobile: 16px`, `margin-desktop: 40px`
  - Radius: `DEFAULT: 0.125rem`, `lg: 0.25rem`, `xl: 0.5rem`, `full: 0.75rem` *(overridden)*
  - Touch: `.touch-target` (`min-height: 44px; min-width: 44px`), `minHeight.touch: 44px`

### B. Actually Used in `App.jsx` & `Gstr2bImsView.jsx` (Token Drift)
- **Hardcoded Tailwind defaults instead of semantic tokens:** `bg-slate-950`, `bg-slate-900`, `bg-slate-50`, `bg-teal-600`, `text-teal-400`, `bg-emerald-50`, `bg-amber-50`, `bg-rose-50`, `bg-rose-100`.
- **Sub-floor sizing:** `text-xs` (`12px`) and `text-[11px]` / `text-[10px]` everywhere on buttons/table cells; `py-1` / `py-1.5` / `py-2` producing `24px–34px` button heights (ignoring `touch: 44px`).
- **Broken/confusing overrides:** `rounded-full` in `tailwind.config.cjs` resolves to `0.75rem` (`12px`), not `9999px`; Material Icons (`material-symbols-outlined`) are loaded alongside `lucide-react` in `package.json`.
- **Contrast gaps:** Disabled buttons on dark `bg-slate-900` toolbar (`disabled:opacity-40`) and `text-slate-400` labels on dark cards drop below WCAG contrast.

---

## 2. Proposed Improved Design Tokens (CAP OS v1)

### A. Colour (Semantic Roles, WCAG AA 4.5:1+ Text)
| Token | Hex | Role | Contrast Note |
|---|---|---|---|
| `--color-primary` | `#0B4F44` | Primary CTA, active nav | `#FFFFFF` on `#0B4F44` = **9.6:1** |
| `--color-primary-hover` | `#083B33` | Primary hover/active | `#FFFFFF` on `#083B33` = **12.5:1** |
| `--color-primary-subtle` | `#E6F2EF` | Active row tint, subtle pills | `#0B4F44` on `#E6F2EF` = **8.5:1** |
| `--color-accent-dark` | `#2DD4BF` | Overline/active text on dark sidebar/login | `#2DD4BF` on `#0F172A` = **9.9:1** |
| `--color-canvas` | `#F6F7F5` | App background | `#182226` on `#F6F7F5` = **14.8:1** |
| `--color-surface` | `#FFFFFF` | Cards, tables, modals | `#182226` on `#FFFFFF` = **15.9:1** |
| `--color-sidebar` | `#0F172A` | Navigation rail & dark triage bar | `#E2E8F0` on `#0F172A` = **14.6:1** |
| `--color-border` | `#D5DDD9` | Card & input borders | Subtle crisp separation |
| `--color-ink-primary` | `#182226` | Headings, table values, body | >= 14:1 on light surfaces |
| `--color-ink-muted` | `#475559` | Secondary labels, captions | `#475559` on `#FFFFFF` = **7.5:1** |
| `--color-ink-on-dark-muted` | `#94A3B8` | Secondary labels on `#0F172A` | `#94A3B8` on `#0F172A` = **6.8:1** |
| `--color-safe` / `bg` / `border` | `#15693B` / `#EAF7EF` / `#A6DFBE` | Matched 2B, Filed, ITC Safe | **6.4:1** text-on-bg |
| `--color-warn` / `bg` / `border` | `#9A5B00` / `#FFF6E5` / `#F5D08A` | Missing in 2B, Notice countdown, Pending | **5.1:1** text-on-bg |
| `--color-danger` / `bg` / `border` | `#B42318` / `#FEF3F2` / `#F9B4AE` | Overage, Sec 17(5) Blocked, Overdue | **5.9:1** text-on-bg |
| `--color-info` / `bg` / `border` | `#1D4ED8` / `#EFF6FF` / `#BFDBFE` | Missing in Books, Info alerts | **6.2:1** text-on-bg |
| `--color-disabled-on-dark` | `#334155` bg / `#CBD5E1` text | Disabled buttons in dark triage bar | Replaces `opacity-40` for **7.1:1** legibility |

### B. Typography (Max 2 UI Families + Tabular Mono)
- **Body & UI:** `Inter, system-ui, sans-serif` (supports Latin + numerals cleanly; fallback stack for Devanagari/Gujarati in client names).
- **Tabular Numbers / GSTIN / Dates:** `IBM Plex Mono, ui-monospace, monospace` with `font-variant-numeric: tabular-nums` (`.font-mono-num`) for `₹` lakh/crore amounts, `GSTIN` (`15` chars), `HSN`, and `DD-MM-YYYY`.
- **Scale:**
  - `12px / 1.4` (badges, table headers — never below `12px` for readable labels)
  - `14px / 1.45` (desktop dense table cells, sidebar nav, inputs)
  - `16px / 1.5` (mobile body floor, form inputs on `<768px` to prevent iOS zoom)
  - `18px / 1.35` (section headings)
  - `20px–24px / 1.25` (page titles)
  - `28px–32px / 1.2` (KPI figures, tabular)

### C. Spacing, Layout & Touch
- **Base unit:** `4px` (`4 / 8 / 12 / 16 / 24 / 32 / 48`).
- **Breakpoints:** Mobile `390px` (drawer nav + card lists), Tablet `768px`, Desktop `1280px+` (persistent `256px` sidebar + dense tables).
- **Touch Floor:** `min-height: 44px` on all interactive buttons/links below `768px`; `36px` comfortable minimum on desktop dense toolbars.

### D. Shape, Depth, Motion & Icons
- **Radius:** `sm: 6px`, `md: 8px`, `lg: 12px`, `xl: 16px`, `full: 9999px` (restore true pill radius).
- **Elevation:** Flat-first (`1px solid var(--color-border)`), `shadow-sm` for sticky bars, `shadow-xl` for modals/drawers only.
- **Motion:** `150ms cubic-bezier(0.16, 1, 0.3, 1)` for drawers/toasts; honor `@media (prefers-reduced-motion: reduce)`.
- **Icons:** Standardize on one icon set (`lucide-react` at `1.75px` stroke, or `Material Symbols Outlined` at `wght 400` — not both).

### E. Token-to-Code Mapping
Define semantic CSS custom properties on `:root` in `frontend/src/index.css` (`--color-primary`, `--color-surface`, `--color-sidebar`, etc.) and reference them in `tailwind.config.cjs` `theme.extend.colors` so all views (`App.jsx`, `Gstr2bImsView.jsx`, etc.) consume the same semantic tokens instead of raw `slate-*` / `teal-*` classes.
