# APTCORE HRMS — Table System Audit

**Date:** 2026-11-27  
**Sources:** `index.html`, `scripts/payroll.js`, `scripts/payroll-core.js`, `payroll-flow.css`, prior product docs  
**Scope:** Every data table, editable grid, listing, transaction table, and multi-record interface in the live prototype  
**Rule:** Only modules that exist in code. Nav stubs are listed as Confirmed Missing.

---

## 1. Executive summary

| Metric | Count |
|--------|------:|
| Implemented listing / grid surfaces audited | **35** |
| Modules with real tables | **8** (Invoicing, Vendor, Reports, Clients, Consultants, Placements, Calendars, Payroll) |
| Stub modules (no tables) | Attendance, Time off, Timesheets, Leave, Analytics, Org Employees, etc. |
| Shared table helpers | `.tbl` / `.tbl-wrap`, `invoiceTable`, `pager`, `rowMenu`, `emptyState`, `seg`, `enhanceTables`, payroll `td` + `.pay-rt` |
| Column customization today | **None** |
| Saved views today | **None** (invoice Quick presets are filter shortcuts only) |
| Pagination today | **Invoices only** (10/page) |
| Persistence of column prefs | **None** (app state uses sessionStorage; no DT prefs key) |

**Verdict:** Tables are duplicated HTML strings per screen with a thin shared CSS/sticky layer. A single config-driven customization layer can sit on top of `.tbl` without a second architecture or React migration.

---

## 2. Shared infrastructure

| Helper | Location | Role |
|--------|----------|------|
| `.tbl` / `.tbl-wrap` | `index.html` CSS | Base table + horizontal scroll |
| `invoiceTable(list, o)` | ~L2729 | Shared invoice listing (Overview + Invoices) |
| `pager(total, page, size, model)` | ~L2206 | Prev/Next (Invoices only) |
| `rowMenu(id, items)` | ~L2202 | Kebab overflow |
| `seg()` | ~L2199 | Segmented filter chips |
| `emptyState()` | ~L2195 | Empty / filter-miss |
| `enhanceTables()` | ~L5635 | Sticky lead/action cols + `is-wide` |
| `td(label, html, cls)` | `scripts/payroll.js` | Cells with `data-label` for mobile stack |
| `.pay-rt` | `payroll-flow.css` | Card-stack rows at narrow widths |

**Persistence:** `sessionStorage` key `aptcore-invoice-prototype-v4` (business + UI filters). Template Builder: `…-templates`. **No** localStorage column prefs.

**Responsive:** Invoice/billing = horizontal scroll + sticky cols. Payroll = card-stack via `data-label`.

---

## 3. Inventory by module

### 3.1 Invoicing

#### T-INV-01 — Overview · Recent invoices
| Field | Detail |
|-------|--------|
| Route | `#/overview` · `invoiceTable(recent, {compact:true, noSel:true})` |
| Columns | Invoice number, Billing period, Client, Consultant, Entity, Invoice amount, Outstanding balance, Due date, Invoice status, Payment status, Client approval, Next action |
| Row actions | Next-action button; row → drawer |
| Sort / filter / page / sel | Latest 6 fixed; none |
| Edit | Drawer / menu (not on compact rows) |
| Responsive | Scroll + sticky |
| Permissions | Implicit operator |
| Shared | `invoiceTable` |

#### T-INV-02 — Invoices & payments *(primary transaction table)*
| Field | Detail |
|-------|--------|
| Route | `#/invoices` · `vInvoices` |
| Columns | ☐, Invoice number, Billing period, Client, Consultant, Entity, Invoice amount, Outstanding, Due date, Invoice status, Payment status, Client approval, Next action |
| Row actions | Next CTA + kebab (`invMenu`): View, Edit (status-gated), Preview, Verification, Send/Resend, Reminder, Record payment, Client approval, Override template |
| Sort | Fixed: overdue → invDate desc → client → seq |
| Filters | Search; status/pay/due/client/entity/period; Quick presets (`QUICK`); AND chips |
| Pagination | **10/page** |
| Multi-select | Page select-all + row checkboxes; bulk Send verified + Export selected |
| Edit | Modal `editinv` if draft/awaiting/correction (`invEditable`); drawer; payment/email/audit |
| Permissions | TB: send / payments / create |
| Shared | `invoiceTable`, `pager` |

#### T-INV-03 — Verification queue
| Field | Detail |
|-------|--------|
| Route | `#/verify` |
| Columns | Invoice, Consultant · client, Period, Timesheet hrs, Billable hrs, Rate, Amount, Result, Action |
| Tabs | Blocked / Ready / Returned / Verified · not sent |
| Edit | Audit modal only (no free grid edit) |
| Page / sel | None |

#### T-INV-04 — Batch · placement picker
| Columns | ☐, Consultant, placement, Bill rate, Payment terms, Invoice template, Timesheet, Readiness |
| Multi-select | Per-placement; disabled if invoiced/incomplete |
| Edit | Inline template `<select>` |
| Gate | `canPerm('create')` |

#### T-INV-05 — Batch · daily hours *(editable grid)*
| Columns | Date, Day, Hours, Source file, Check, Decision |
| Edit | Inline hours; Accept / Mark 0 / Include-Exclude |
| Note | Specialized workflow — keep out of generic DT editing |

#### T-INV-06 / 07 / 08 — Batch done, drawer payments, audit matrix
Summary / nested history / comparison — not primary listings.

#### T-ATTN-01 — Overview · Needs attention
Card listing (not `<table>`): severity filters, soft limit 8, bulk Remind / Start batch.

---

### 3.2 Vendor

#### T-VEN-01 — Vendor payments
| Columns | Sub-vendor, Consultant, Billing period, Invoice number, Invoice status, Payout due, Payable, Client payment status, Vendor payment status, Payment date, Confirmation status, Confirmation date, Action |
| Filters | Search; Open / Paid / All |
| Actions | Record payout / remaining, Send confirmation, View |
| Page / sel | None |

#### T-VEN-02 — Vendor invoice documents
| Columns | Consultant, Vendor, Placement, Billing period, File, Reference, Uploaded, Status, Action |
| Edit | **Inline** status select + return note |
| Filters | Status seg |

---

### 3.3 Reports

#### T-REP-01 — Missing invoices
Consultant, Client, Billing period, Ended, Reason, Entity, Action

#### T-REP-02 — By invoicing entity
Entity, Generated, Pending, Sent · unpaid, Paid, Outstanding

#### T-REP-03 — Progress summary history
When, Team, To, Period, Status, Snapshot, Action

---

### 3.4 Billing setup masters

#### T-CLI-01 — Clients
Client, Primary contact, Billing cycle, Payment terms, Invoice prefix, Invoice recipient, PO, Active placements, Billing readiness, Actions  
Search only · drawer edit · no page/sel

#### T-CON-01 — Consultants
Name, Email, Phone, Employer, Placements, Billing readiness, Status, Actions  
Search + Active/Inactive/All · drawer / onboard

#### T-PL-01 — Placements *(widest)*
Applicant, Placement ID, Client, Job title, Placement type, Bill rate, Pay rate, Per diem amount/freq, Overhead, Payment terms, City, Gross/Net margin, Start/End, Billing status, Actions  
`min-width:2060px` · search + All/Billable/Incomplete/Ended · drawer

#### T-CAL-01 — Billing periods
**Bug:** thead declares 10 columns; tbody maps ~8 (Working days merged into Expected hours; Timesheets missing folded into received). Column alignment broken.  
Actions: Start batch / View invoices

---

### 3.5 Template Builder

#### T-TB-01 — Version history
Version, Template, Status, Saved, Notes, Restore · gated by `TB.perms.customize`

---

### 3.6 Payroll (`scripts/payroll.js`)

Permissions via `P.can` (maker / checker / employee). Role switcher: `settings.payroll.actor`.

| ID | Screen | Columns (summary) | Notes |
|----|--------|-------------------|-------|
| T-PAY-01 | Pay runs list | Period, Run ID, Stage, Version, Employees, Net, Action | Search + group + stage |
| T-PAY-02 | Wizard · Employees | ☐, Employee, Dept, Salary basis, Status | Select all eligible; draft+prepare |
| T-PAY-03 | Wizard · Attendance LOP | Employee, Recorded, LOP, Reason, Deduction, Net | Inline when allowed |
| T-PAY-04 | Wizard · Salary changes | Employee, Basis, Statutory, One-offs, Net, Vs last | Modal add; kebab remove |
| T-PAY-05 | Review / evidence / compare | Version lines, diffs, overrides | Read-mostly |
| T-PAY-06 | Approvals inbox | Pay run, Submitted, Employees, Net, Warnings, Due, Action | `can('review')` |
| T-PAY-07 | Payslips | Employee, Net, Issued, Access, Actions | Run + search |
| T-PAY-08 | Reports (register etc.) | Register / Statutory / Depts / Trends | Register CSV export |
| T-PAY-09 | Activity | When, Who, Action, Pay run, Details | Filters |
| T-PAY-10 | Settings history | Setting, Change, Effective, Reason, By | |

---

### 3.7 Confirmed Missing (stubs — no grids)

| Nav | Route | Reality |
|-----|-------|---------|
| Attendance | `#/module?name=Attendance` | Stub `vModule` |
| Time off / Leave | `#/module?name=Time Off` | Stub |
| Timesheets | `#/module?name=Timesheets` | Stub (billing TS lives in batch) |
| Analytics / Employees / etc. | `vModule` | Stub |

Payroll LOP “attendance” is inside the pay-run wizard — not the Attendance nav item.

---

## 4. Existing vs required feature matrix

| Capability | Inv | Verify | Vendor | Cli/Con/Pl | Cal | Batch hrs | VDocs | Pay runs | Wizard | Payslips | Reports | Activity |
|------------|:---:|:------:|:------:|:----------:|:---:|:---------:|:-----:|:--------:|:------:|:--------:|:-------:|:--------:|
| Search | ✓ | — | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | — | — |
| Facet filters | ✓✓ | tabs | seg | seg | seg | flagged | seg | ✓ | — | run | tabs | ✓ |
| Header sort UI | — | — | — | — | — | — | — | — | — | — | — | — |
| Pagination | ✓10 | — | — | — | — | — | — | — | — | — | — | — |
| Multi-select | ✓ | — | — | — | — | — | — | — | ✓ | — | — | — |
| Bulk actions | send/CSV | — | — | — | — | — | — | — | select | DL all | — | — |
| Inline edit | — | audit | — | — | — | ✓ | status | — | LOP | — | — | — |
| Modal / drawer edit | ✓ | ✓ | payout | ✓ | rule | — | view | — | adj | ✓ | — | — |
| Sticky / scroll | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | stack | stack | stack | scroll | stack |
| Col prefs / views | — | — | — | — | — | — | — | — | — | — | — | — |
| Role gate | TB | — | — | — | — | create | — | P.can | prepare | slip | reports | view |

**Gaps to fill with DT (not every cell):** column visibility/reorder/resize/pin · personal saved views · consistent Columns toolbar · optional master-list header sort · calendars column fix · placements hide-able cost columns.

**Do not force:** generic inline edit on locked statuses · bulk delete · org-shared views · DT on batch hours / audit matrix / document tables · stub modules.

---

## 5. Inconsistencies & opportunities

1. **Pagination** only on invoices; long placement/vendor/activity lists unpaged.
2. **Responsive split:** payroll card-stack vs invoice horizontal scroll.
3. **Sort:** fixed predicates; no user header sort.
4. **Selection APIs differ:** `selRow` / `attSel` / `batchSel` / payroll `data-model`.
5. **Calendars thead/tbody column mismatch** (bug).
6. **Placements** extremely wide (2060px).
7. **Vendor docs** status inline; masters use drawers.
8. **Orphan** root `payroll.js` unused.
9. **No column prefs / saved views** anywhere.
10. **Dual permission systems:** TB role vs payroll maker/checker.

---

## 6. Recommended DT adoption IDs

| Priority | Table ID | Screen |
|----------|----------|--------|
| P0 | `invoices` | Invoices & payments (+ overview compact subset) |
| P1 | `clients`, `consultants`, `placements` | Billing masters |
| P1 | `vendor-payouts`, `vendor-docs` | Vendor |
| P1 | `verify`, `calendars` | Verify + calendars (fix) |
| P2 | `pay-runs`, `pay-approvals`, `pay-payslips`, `pay-activity`, `pay-register` | Payroll listings |
| Skip | Batch hours, audit matrix, payslip doc, stubs | Specialized / missing |

---

## 7. Stakeholder decisions (not invented)

| Topic | Safe default |
|-------|--------------|
| Org-shared views | **Personal only** (no multi-user backend) |
| Invoice header sort | Keep overdue-first business sort; no multi-sort UI on invoices |
| Bulk delete | Not implemented |
| Stub Attendance/Leave/Timesheets tables | Out of scope until modules exist |
| Persistence | sessionStorage `aptcore-dt-prefs-v1`; document browser-session limit |

---

*Next: [table-system-architecture.md](./table-system-architecture.md)*
