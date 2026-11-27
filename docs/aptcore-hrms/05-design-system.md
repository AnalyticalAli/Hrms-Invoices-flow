# 05 — Design System & UX Standards

**Sources:** Embedded CSS in `index.html` (`:root` L23–40; Aptcore/HeroUI/BoardUI layer ~L856+; Chrome overrides ~L1474+), `payroll.css`, `payroll-flow.css`.  
**Goal:** Document what exists; recommend consistency **without** replacing working components.

---

## 1. Color palette

### Primary semantic tokens (`:root` L23–36)

| Token | Role |
|-------|------|
| `--bg`, `--surface`, `--surface-2/3` | Page / card surfaces |
| `--border`, `--border-2`, `--divider`, `--row` | Structure |
| `--text`, `--text-2`, `--text-3`, `--muted`, `--faint` | Type hierarchy |
| `--brand` `#1E96FC`, `--primary` `#0377DA` (+ hover/dark/soft) | Actions / links |
| `--success*`, `--warning*`, `--pending*`, `--danger*`, `--info*` | Status |
| `--violet*`, `--teal*` | Extended status (e.g. finalized payroll) |

Comment at L24–25 documents brand/danger/success/warning/pending solids intentionally.

### Cascade layers (Potential Risk)

| Layer | Location | What it does |
|-------|----------|--------------|
| A — base hex | `:root` L23–40 | Original invoice palette |
| B — HeroUI/BoardUI remap | `#heroui-boardui-layer` ~L860–945 | Overwrites same token names with oklch/`--hu-*` + `--accent-50…950` |
| C — APT CORE chrome | ~L1279–1510 | Soft selected-nav with `!important` (contradicts BoardUI gradient) |
| D — payroll sheets | `payroll.css`, `payroll-flow.css` | Reintroduces hardcoded hex (`#fff`, final teal `#0f766e`, issue washes) |
| Side system | Kokonut `--z50…950` ~L558 | Island/cmd only — do not expand into product UI |

**Selected-nav — three competing recipes:** soft primary tint (L74) → BoardUI gradient + white (L1031) → accent-50 soft + `!important` (L1313). Pick one; align `.cursor/rules/boardui.mdc` to the choice.

**Recommendation:** Declare `#heroui-boardui-layer` (or APT CORE chrome) as single owner; map payroll hex → semantic tokens; treat L23–40 as legacy aliases to retire.

---

## 2. Typography

| Item | Value |
|------|-------|
| UI font | **DM Sans** (embedded `@font-face`) |
| Mono | Geist Mono (Google fonts link L9) + `.mono` / `.tnum` patterns |
| Base | `body` 14px / 1.45 (L43) |
| Titles | `.h1`, `.card-title`, `.section-t` utilities in page CSS |

**Recommendation:** Prefer existing title/body classes over ad-hoc `font-size` stacks. BoardUI composite type utilities are referenced in project rules but this prototype is largely vanilla CSS — don’t force a React BoardUI migration solely for consistency.

---

## 3. Spacing & radius

| Token | Value |
|-------|-------|
| `--r-sm` / `--r` / `--r-lg` | 6 / 8 / 12px |
| Layout | `--side-w: 260px` |
| Shadows | `--sh-card`, `--sh-pop` |

Utility patterns: `.row`, `.col`, `.gap4`, `.grow`, `.wrap`.

Avoid decorative multi-layer glows; existing shadows are restrained.

---

## 4. Navigation

| Mode | Trigger | Behavior |
|------|---------|----------|
| full | Desktop | Sticky sidebar |
| rail | User toggle / narrow | Icons only |
| overlay / drawer / hidden | Breakpoints | `sideMode()` L2308 |

Selected item: `aria-current="page"`; badges for attention counts.

**Payroll:** Nest children injected; badges `payAttention` / `payInbox`.

**Recommendation:** Keep floating/attached sidebar anatomy already in Chrome layer; resolve conflicting selected styles (gradient vs soft accent) to one standard.

---

## 5. Buttons

Helper: `btn()` L2174 — classes `btn`, `btn-primary`, `btn-sm`, `btn-xs`, `btn-ghost`, `btn-danger-solid`, etc.

**Dual recipes (UX Improvement):** base height **38px** bordered white (L216–229) vs HeroUI override height **36px** + accent gradient primary (L1128–1149). Normalize to one size/fill model.

**Patterns:** One primary CTA per page head; row actions reduced to next-action + kebab (`MAPPING` UX-08).

---

## 6. Forms

Helpers: `field`, `inp`, `sel`, `ta`, `formLegend` (L2196–2208).

| Pattern | Standard |
|---------|----------|
| Required | `*` + `aria-required` |
| Errors | `.invalid` + `.err` + `aria-invalid` / `aria-describedby` |
| Help | `.help` under field |
| Live updates | `data-model` + `data-live` |

**Dual field chrome:** bordered white + primary outline focus (L313–324) vs soft `--hu-default` fill + `--ring-soft` (L1155–1168). Prefer soft + ring as the shell standard going forward.

Payroll reuses the same JS helpers for LOP inputs and settings.

---

## 7. Tables

`.tbl` / `.tbl-wrap`; some invoice tables set very large `min-width` (e.g. ~1600px) — **UX Improvement** for responsive reflow.

Payroll uses `td(..., data-label)` for stacked mobile labels — good pattern to reuse on invoice tables.

---

## 8. Filters

- Segmented controls: `seg()` L2185 (`role="radiogroup"`)  
- Search inputs + select filters on invoices/payroll  
- Quick filter query params (e.g. `?quick=unpaid`)

---

## 9. Modals and drawers

| Surface | Role |
|---------|------|
| Drawer | Persistent context (invoice detail, client, placement) |
| Modal | Focused tasks (email, payment, audit, payslip) |
| Confirm | `role="alertdialog"` |
| Focus trap | `data-trap` attributes |

Sizes: `MODAL_SIZE` map (audit/email xl, etc.).

---

## 10. Steppers

| Component | Use | Visual language |
|-----------|-----|-----------------|
| `.flow` / `flowStrip()` | Invoice lifecycle | Horizontal process + health badges |
| `.wiz` / batch wizard | Create invoice (4 steps) | Numbered wizard |
| `.pr-steps` | Older payroll chrome | Numbered pills (`payroll.css`) |
| `.pay-stage` / `PAY_STEPS` | Live pay-run lifecycle | Top-border stage track (`payroll-flow.css`) |

Three “current step” treatments exist (filled brand circle vs primary fill vs inset ring).

**Recommendation:** `.flow` for lifecycle overview, `.wiz` for wizards; restyle `.pr-steps`/`.pay-stage` as thin wrappers — do not add a fourth stepper.

---

## 11. Status indicators

| Domain | Map |
|--------|-----|
| Invoice WF | `WF` draft→sent |
| Payment | Not Paid / Partial / Paid |
| Vendor docs | Uploaded → Returned |
| Payroll | `STATUS` draft→finalized (+ violet) |
| UI | `badge(label, tone)` helper |

Separate invoice status from payment status (MAPPING UX-04) — preserve.

---

## 12. Empty states

`emptyState(title, body, action, tone)` L2181 — used consistently for zero data and filter misses.

Stub modules also use emptyState via `vModule`.

---

## 13. Responsive behavior

- `sideMode` breakpoints ~720/700  
- `.hide-sm` breadcrumb bits  
- Payroll wizard mobile label  
- `@media` hover/active reductions ~L842+, motion preferences ~L1262+

**Gap:** Wide finance tables scroll horizontally more than adapt.

---

## 14. Accessibility

**Strengths (Verified Existing):**

- `:focus-visible` outline (L48)  
- `aria-current`, `aria-expanded`, `aria-modal`, `role="tab"` keyboard arrows (payroll L1180+)  
- `.sr-only`  
- Alert roles on danger toasts/boxes  

**Improvements:**

- Ensure all icon-only kebabs keep `aria-label` (pattern exists)  
- Reduce reliance on `title`/`data-tip` alone for critical errors  
- Table overflow: provide column priority or card rows for small viewports  

---

## 15. Invoice shell vs payroll CSS

| Topic | Guidance |
|-------|----------|
| Shared helpers | Already shared (`btn`, `pageHead`, `badge`, …) — keep |
| Payroll-specific | `.pay-*`, wizard, ledger composition in `payroll*.css` — OK |
| Currency | Invoice `$` helpers vs payroll `₹` `inr()` — domain-correct; don’t unify currency blindly |
| Sample tag | Shown on page heads — keep for honesty |

---

## 16. UX principles applied in this product

| Principle | Where it shows up |
|-----------|-------------------|
| Visibility of system status | Flow strip, badges, attention list, pay status |
| Error prevention | Placement readiness, verify gates, finalize checks, SOD |
| Recognition over recall | Prefill from client/placement; next-action column |
| Progressive disclosure | Drawer detail; overflow menus; wizard steps |
| Consistency | Shared shell; separate status dimensions |
| Cognitive load | One primary CTA; ranked attention |

**Avoid:** Extra gradients, heavy shadows, emoji ornamentation, purple-on-white clichés — current brand blue system is established; stay with it.

---

## 17. Consistency recommendations (no redesign)

1. Pick **one** selected-nav visual; drop `!important` and unused BoardUI gradient *or* soft recipe — align `boardui.mdc`.  
2. One cascade owner for colors; payroll hex → `--surface` / status tokens / `--danger-bg` / `--warning-bg`.  
3. Normalize buttons to 36px soft primary; fields to soft + `--ring-soft` invalid.  
4. Converge steppers (`.flow` + `.wiz` only as public patterns).  
5. One filter selected pattern — prefer `.seg` / `.pay-tabs` over divergent `.pr-tabs` underline.  
6. Extend `data-label` responsive tables to invoice listings.  
7. Align stub empty-state copy with invoice + payroll scope.  
8. A11y: restore visible `#view:focus-visible` (today `outline:none` ~L272).  
9. Freeze Kokonut `--z*` to island/cmd only.  

*Enriched from [Design system audit](255906bd-b3a7-4996-8169-9ab7994ef732).*

Next: [06 — Implementation Tracker](./06-implementation-tracker.md)
