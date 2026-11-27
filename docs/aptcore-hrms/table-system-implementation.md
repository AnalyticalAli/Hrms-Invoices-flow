# APTCORE HRMS — Table System Implementation

**Date:** 2026-11-27  
**Architecture:** [table-system-architecture.md](./table-system-architecture.md)

---

## 1. Delivered artifacts

| Artifact | Purpose |
|----------|---------|
| `scripts/data-table.js` | `window.DT` — configs, prefs, views, panel, enhance |
| `scripts/data-table.css` | Toolbar / panel / resize / view chips |
| `scripts/verify-data-table.js` | Node smoke tests for prefs + configs |
| `index.html` | Script/CSS wire; invoice + master + vendor + verify + calendars integration |
| `scripts/payroll.js` | Pay runs, approvals, payslips, activity, register |

---

## 2. Screens modified

| # | Screen | Table id | Features enabled |
|---|--------|----------|------------------|
| 1 | Invoices & payments | `invoices` | Columns, resize, pin, reorder, saved views, existing bulk/selection |
| 2 | Overview · recent invoices | `invoices` (shared prefs) | Column visibility/order via same config |
| 3 | Clients | `clients` | Columns + views + header sort (name/contact) |
| 4 | Consultants | `consultants` | Columns + views + header sort |
| 5 | Placements | `placements` | Columns (cost cols hidden by default) + views + sort |
| 6 | Vendor payments | `vendor-payouts` | Columns + views |
| 7 | Vendor documents | `vendor-docs` | Columns + views; inline status kept |
| 8 | Verification queue | `verify` | Columns only (no saved views) |
| 9 | Billing calendars | `calendars` | Columns + views; **thead/tbody alignment fixed** |
| 10 | Payroll · pay runs | `pay-runs` | Columns + system views (status filters) |
| 11 | Payroll · approvals | `pay-approvals` | Columns |
| 12 | Payroll · payslips | `pay-payslips` | Columns |
| 13 | Payroll · activity | `pay-activity` | Columns |
| 14 | Payroll · salary register | `pay-register` | Column visibility (other ded hidden by default) |

---

## 3. Existing vs implemented capabilities

| Capability | Before | After |
|------------|--------|-------|
| Column show/hide | No | Yes on listed tables |
| Column reorder | No | Yes (panel drag) |
| Column resize | No | Yes (header handle → persist) |
| Column pin | Sticky lead/action only | User pin L/R + sticky |
| Restore defaults | N/A | Reset in Columns panel |
| Saved views | Quick presets only (invoices) | System + personal views |
| Org-shared views | No | **Excluded** (no multi-user backend) |
| Multi-select / bulk | Invoices, attention, batch, pay employees | Preserved; not newly invented |
| Status-aware edit | Yes | Preserved; DT does not bypass |
| Pagination | Invoices 10/page | Unchanged |
| Header sort | No | Masters (clients/consultants/placements) |
| Stub Attendance/Leave/Timesheets | Stub | **Not built** |

---

## 4. Features intentionally excluded

- Org-level shared views  
- Bulk delete of invoices / payroll  
- Free inline edit of sent/paid invoices or finalized payroll  
- DT-driven editing of batch daily hours / audit matrix / payslip documents  
- Stub Employee nav modules (Attendance, Time off, Timesheets)  
- Multi-column sort on invoices (keeps overdue-first business sort)  
- Backend / multi-device persistence  

---

## 5. Business rules preserved

- `invEditable` / verification / email / payment / reminder flows untouched in logic  
- `PayCore` calculations and maker–checker SOD untouched  
- TB role permission toggles still gate send/payments/create  
- Vendor payout vs client AR separation unchanged  

---

## 6. Bug fix included

**Billing calendars** previously declared 10 header columns but rendered ~8 body cells (working days merged into expected hours; missing TS folded into received).  
Implementation now emits separate cells: Working days, Expected hours, Timesheets received, Timesheets missing, Invoices, Status, Action.

---

## 7. Persistence approach

- `sessionStorage` key `aptcore-dt-prefs-v1`  
- Scoped by prototype actor (`TB.role` / payroll actor)  
- Personal views only  
- Invalid configs sanitized to defaults  

---

## 8. How to verify manually

1. Open `#/invoices` → Columns → hide Entity → Apply → refresh → still hidden.  
2. Save view → switch All / Overdue → filters change.  
3. `#/placements` → cost columns hidden by default; enable via Columns.  
4. `#/calendars` → columns align (10 headers / 10 cells).  
5. `#/payroll` → switch Pending Approval view → status filter.  
6. Edit draft invoice / record payment / submit payroll — unchanged paths.

Automated: `node scripts/verify-data-table.js`

---

*Next: [table-system-test-report.md](./table-system-test-report.md)*
