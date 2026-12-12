# CAP OS — 3 Design Directions (Phase 3 · Gate 1)

**Date:** 2026-12-12  
**Contrast Verification:** All core semantic pairs verified `PASS` (>= 4.5:1 Normal AA) via `scripts/contrast.py`; generated token pack in `docs/design/tokens/`.

---

## Direction A: "Sovereign Ledger" *(Recommended)*
- **Personality:** Authoritative, Calm, Verify-First *(not flashy or startup-playful)*
- **Density:** Balanced-to-dense (`36px` desktop table rows, `44px` mobile card actions)
- **Palette:**
  - Primary `#0B4F44` (`9.48:1` on white) — trustworthy institutional banking/CA teal
  - Sidebar/Toolbar `#0F172A` with `#2DD4BF` accent (`9.59:1`) — crisp separation between navigation and ledger canvas
  - Canvas `#F6F7F5` + White `#FFFFFF` cards — reduces glare during 10-hour audit days
  - Semantic: Safe `#15693B` (`6.11:1`), Warn `#9A5B00` (`5.06:1`), Danger `#B42318` (`6.05:1`), Info `#1D4ED8` (`6.16:1`)
- **Type Pairing:** `Inter` (UI) + `IBM Plex Mono` (`tabular-nums` for `₹`, GSTIN, dates, HSN)
- **Icon Style:** `lucide-react` 1.75px outline (single library, replacing mixed Material Symbols)
- **Signature Move:** **Source & Diff Ribbon** — every reconciled/AI-mapped number shows `Books vs. 2B` variance (`±₹2`, `±7d`) and Maker-Checker state (`ARTICLE_DRAFT → PARTNER_APPROVED_LOCKED`) before Tally/Portal push.
- **Sample Layout (GSTR-2B / IMS Recon):** Left `256px` dark rail (`Clients & Ingest`, `GST & Compliance`, `Practice & Tally`) → Top client switcher & timer → 5-card KPI strip → 30-day Notice countdown banner → Dark keyboard triage bar (`J/K/X/M/A/R/P`) → Dense tabular ledger on desktop / 1-thumb cards on `390px` mobile.
- **Risks:** Needs strict token discipline so views don't drift back to raw `slate-*` / `teal-*` classes.

---

## Direction B: "Chartered Chambers" *(Executive & Partner-First)*
- **Personality:** Prestigious, Editorial, Measured *(not utilitarian or terminal-like)*
- **Density:** Airy-to-balanced (generous card padding, summary-first, drill-down tables)
- **Palette:**
  - Primary `#1C2B33` (Deep Charcoal Ink) + Accent `#9A5B00` (Warm Brass) + Canvas `#F9F7F2` (Warm Ivory)
  - Muted Slate `#475559` + Soft Olive `#15693B` for filed/safe states
- **Type Pairing:** `Fraunces` (page & section headings) + `Inter` (body) + `IBM Plex Mono` (figures)
- **Icon Style:** Thin `1.5px` stroke icons (`lucide-react`), minimal badge clutter
- **Signature Move:** **Partner Morning Briefing** — opens with 3 high-stakes exceptions (`2 Notices < 7d`, `1 Retainer Overage`, `₹1.4L ITC at Risk`) before showing any full table.
- **Sample Layout:** Clean top-nav or light rail, large `Fraunces` client header, 3-column exception briefing cards, expandable register below.
- **Risks:** Too airy for Articled Assistants processing 500+ inward bills/day; `Fraunces` serif can feel slow in high-speed data entry.

---

## Direction C: "Tally Command" *(Ultra-Dense Keyboard Terminal)*
- **Personality:** Blazing-Fast, Utilitarian, Power-User *(not consumer-friendly or decorative)*
- **Density:** Ultra-dense (`28px–32px` rows, zero card margins, split-pane master/detail)
- **Palette:**
  - High-contrast `#FFFFFF` / `#0F172A` + Cobalt `#1D4ED8` primary + Emerald `#15693B` / Crimson `#B42318`
- **Type Pairing:** `IBM Plex Mono` (headers, numbers, codes) + `Inter` (labels)
- **Icon Style:** Compact `16px` monochrome icons + `[F1]–[F12]` / `[Cmd+K]` keycap badges everywhere
- **Signature Move:** **Tally-Native Command Strip** — bottom persistent hotkey bar (`F2 Period`, `Alt+G Go To`, `Ctrl+A Accept Matched`, `F9 Push to Tally`) mirroring TallyPrime muscle memory.
- **Sample Layout:** Narrow `200px` rail + full-bleed split-pane table (left: invoice list, right: live line-item & GSTIN inspector) with bottom hotkey footer.
- **Risks:** Intimidating for first-time Partners or mobile (`390px`) users; requires heavy responsive adaptation for phones.

---

## Recommendation
**Direction A ("Sovereign Ledger")** is recommended — optionally borrowing Direction C's **bottom/top hotkey strip** on desktop `GSTR-2B / IMS` & `Master Inward Register`. It preserves CAP OS's existing brand equity (`#0B4F44` + `#0F172A` + `#F6F7F5`), satisfies daily Articled Assistant speed on desktop, and scales cleanly to `390px` Partner mobile cards.
