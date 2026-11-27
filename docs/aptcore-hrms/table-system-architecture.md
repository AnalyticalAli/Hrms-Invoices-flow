# APTCORE HRMS — Table System Architecture

**Date:** 2026-11-27  
**Companion:** [table-system-audit.md](./table-system-audit.md)

---

## 1. Decision

Extend the existing vanilla `.tbl` / `enhanceTables` stack with a shared **`window.DT`** module.  
Do **not** introduce React, BoardUI `data-table`, TanStack, or a parallel table framework.

| Layer | Path | Role |
|-------|------|------|
| Core API | [`scripts/data-table.js`](../../scripts/data-table.js) | Config registry, prefs, views, column settings, ACT hooks |
| Styles | [`scripts/data-table.css`](../../scripts/data-table.css) | Toolbar, panel, resize, view chips |
| Host | [`index.html`](../../index.html) | Loads DT early; wires `ACT` + `kokonutAfter` → `DT.bindEnhance` |
| Consumers | `invoiceTable`, `vClients`…, [`scripts/payroll.js`](../../scripts/payroll.js) | Module configs + `data-col` cells |

```mermaid
flowchart TB
  subgraph config [Module configs]
    Inv[invoices]
    Masters[clients consultants placements]
    Ven[vendor-payouts vendor-docs]
    Pay[pay-runs pay-register]
  end
  subgraph dt [window.DT]
    Reg[register / resolve]
    Prefs[sessionStorage prefs]
    UI[toolbar / columnSettings]
    Enhance[bindEnhance pin resize]
  end
  subgraph host [Existing SPA]
    ACT[ACT dispatcher]
    Render[render / kokonutAfter]
    Biz[filteredInvoices invEditable PayCore]
  end
  config --> Reg
  Prefs --> Reg
  Reg --> UI
  UI --> Render
  Enhance --> Render
  ACT --> dt
  Biz -.->|unchanged rules| Render
```

---

## 2. Configuration model

Each table calls `DT.register({ id, columns, features, systemViews, minWidth })`.

**Column fields:** `id`, `label`, `visible`, `locked`, `pin` (`start`|`end`), `width`, `sortable`.

**Features (defaults):**

| Flag | Default | Meaning |
|------|---------|---------|
| `columnVisibility` | true | Show/hide in Columns panel |
| `columnReorder` | true | Drag reorder in panel |
| `columnResize` | true | Header drag handles |
| `columnPin` | true | Pin left/right |
| `savedViews` | true | Personal + system views |
| `rowSelection` | false | Declared only — selection stays module-owned |
| `headerSort` | false | Opt-in for masters |

Locked columns cannot be hidden. Invoice number / actions / applicant / pay run identity stay locked.

---

## 3. Resolve pipeline

`DT.resolve(tableId)` merges:

1. Registered column defaults  
2. Active view layout (if any)  
3. Live `prefs.layout` when `layoutDirty` or no view layout  
4. Sanitization: drop unknown ids, force locked visibility, clamp widths  

Invalid session payloads fall back safely to defaults.

---

## 4. Persistence

| Item | Value |
|------|-------|
| Key | `aptcore-dt-prefs-v1` |
| Storage | **sessionStorage** (same class as app prototype state) |
| Scope | `byActor[actorKey][tableId]` |
| Actor key | `tb:{TB.role}` or `pay:{payroll.actor}` or `anon` |
| Stored | layout (order/visible/widths/pins), views[], activeViewId, defaultViewId, sort |

**Limitations (documented, not claimed otherwise):**

- Not multi-device / not server-backed  
- Cleared with session / “Reset prototype data” does **not** auto-clear DT prefs (separate key) — intentional so layout survives sample reset; can clear manually  
- Personal views only — no org-shared views  

Table prefs never write into invoice/payroll business records.

---

## 5. Rendering contract

Screens keep owning row HTML and business filters. DT supplies:

- `DT.toolbar(tableId)` — views + Columns button  
- `DT.th(tableId, colId, label, cls)` — header with resize/sort/pin  
- `DT.wrapOpen` / `wrapClose` — `data-dt` wrappers  
- Cells marked `data-col="{id}"` so visibility/order/pin apply  

`DT.bindEnhance()` after each render: apply pins (sets `data-pr` to coordinate with `enhanceTables`), bind resize + column drag.

---

## 6. Actions (`ACT`)

| Action | Behavior |
|--------|----------|
| `dtOpenColumns` / `dtCloseColumns` | Panel + draft layout |
| `dtToggleCol` / `dtPinCol` / `dtResetCols` | Draft edits |
| `dtApplyCols` / `dtCancelCols` | Persist or discard draft |
| `dtSwitchView` / `dtCreateView` / `dtRenameView` / `dtDupView` / `dtDeleteView` / `dtSetDefaultView` | Views |
| `dtSort` | Header sort where enabled |
| `dtViewMenu` | Personal view overflow |

Filter application for system views goes through `window.applyDtFilters(tableId, filters)` (e.g. invoice `applyQuick`, payroll `ui.pay.status`).

---

## 7. Permissions & editing

DT does **not** gate row actions. Existing rules remain authoritative:

- Invoices: `invEditable` → draft / awaiting / correction only  
- Bulk send: verified only  
- TB `canPerm('send'|'payments'|'create')`  
- Payroll: `P.can` + maker–checker SOD in PayCore  

Inline editing stays where it already exists (batch hours, vendor doc status, payroll LOP). DT does not add free grid editing on locked statuses.

---

## 8. UX principles

- Progressive disclosure: Columns panel is a compact popover, not a permanent sidebar  
- Semantic tokens / existing components (`btn`, chips, badges)  
- Escape closes view menus; Apply/Cancel on column draft  
- Minimal chrome — no decorative gradients  

---

## 9. Extension guide

1. `DT.register({ id, columns, features, systemViews })` in `registerDefaults` (or call `register` from the module).  
2. Mark headers with `DT.th` and cells with `data-col`.  
3. Insert `DT.toolbar(id)` above the table.  
4. Keep filters/actions in the module; optionally add `filters` on system views.  

---

*Next: [table-system-implementation.md](./table-system-implementation.md)*
