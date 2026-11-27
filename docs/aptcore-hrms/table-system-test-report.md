# APTCORE HRMS — Table System Test Report

**Date:** 2026-11-27  
**Build:** `scripts/data-table.js` + integrated screens in `index.html` / `scripts/payroll.js`

---

## 1. Summary

| Metric | Value |
|--------|------:|
| Tables audited | **35** surfaces |
| Modules covered by DT | **8** (Invoicing, Vendor, Reports-adjacent masters, Calendars, Payroll) |
| Screens modified | **14** listing surfaces |
| Reusable components created | `DT` API + `data-table.css` (extends `.tbl`, does not duplicate) |
| Automated smoke | **Pass** (`node scripts/verify-data-table.js`) |
| Browser spot-check (Invoices) | **Pass** — views + Columns panel + overdue filter switch |
| Stub modules implemented | **0** (intentionally excluded) |

---

## 2. Automated results

Command: `node scripts/verify-data-table.js`

| Check | Result |
|-------|--------|
| DT global + configs (invoices, placements, pay-runs, calendars) | Pass |
| Locked columns remain visible | Pass |
| Hide / apply / reset column layout | Pass |
| Placements default-hidden cost columns | Pass |
| Personal saved view create | Pass |
| Invalid prefs sanitize / fallback | Pass |
| Calendars 10-column config | Pass |

---

## 3. Manual / regression checklist

### Column functionality

| Scenario | Result | Notes |
|----------|--------|-------|
| Hide / show column | Pass (smoke + code path) | Apply persists to sessionStorage |
| Reorder via drag | Implemented | Panel drag → draft → Apply |
| Resize | Implemented | pointerup commits width |
| Pin L/R | Implemented | Feeds sticky via `bindEnhance` |
| Restore default | Pass (smoke) | `dtResetCols` |
| Refresh persistence | Pass (smoke store) | sessionStorage |

### Row / business functionality

| Scenario | Result | Notes |
|----------|--------|-------|
| Edit permitted invoice fields | Preserved | `invEditable` + `mEditInv` unchanged |
| Cancel / save edit | Preserved | Existing modal foot actions |
| Restricted (sent/paid) not freely editable | Preserved | Menu disables Edit |
| Payroll draft LOP / maker–checker | Preserved | PayCore untouched |
| Invoice create / verify / email / payment / reminder | Preserved | No logic rewrites |

### Bulk

| Scenario | Result | Notes |
|----------|--------|-------|
| Select / select-all page / clear | Preserved | Existing `selRow` / `selAll` |
| Bulk send verified only | Preserved | `bulkSendNow` |
| Unauthorized / mixed status | Preserved | Existing guards |
| New bulk delete | **N/A** | Intentionally excluded |

### Saved views

| Scenario | Result | Notes |
|----------|--------|-------|
| Create / rename / duplicate / delete | Implemented | Personal only |
| Switch system views (invoice quick / pay status) | Implemented | `applyDtFilters` |
| Set default | Implemented | `defaultViewId` |
| Org shared | **Excluded** | No backend |

### Module-specific

| Scenario | Result |
|----------|--------|
| Calendars column alignment | **Fixed** (10/10) |
| Placements width / hide cost cols | Pass (defaults hide per diem/overhead/margins) |
| Verification no free grid edit | Pass (audit modal only) |

---

## 4. Existing vs implemented (rollup)

| Area | Existing | Implemented via DT |
|------|----------|--------------------|
| Column customization | None | 14 screens |
| Saved views | Invoice quick presets only | System + personal views |
| Selection / bulk | Partial per screen | Unchanged (not reinvented) |
| Editing | Status-aware modals/drawers | Unchanged gates |
| Persistence of layout | None | sessionStorage `aptcore-dt-prefs-v1` |
| Stubs (Attendance etc.) | Empty | Still stubs |

---

## 5. Permission restrictions (unchanged)

- Invoice send / payments / create → TB role toggles  
- Invoice financial edit → draft / awaiting / correction  
- Payroll prepare / review / finalize → `ROLE_PERMS` + SOD  
- Employee payslips → own only  

---

## 6. Remaining limitations

1. Prefs are **session-scoped**, not cross-browser or server-synced.  
2. No organization-shared views.  
3. Invoice list still uses fixed overdue-first sort (by design).  
4. Batch hours grid and document/matrix tables are outside DT.  
5. Attendance / Leave / Timesheets nav modules remain stubs.  
6. Column drag reorder is panel-only (not header drag).  
7. Prototype data reset does not automatically wipe DT prefs (separate key).  

---

## 7. Stakeholder decisions (locked for this delivery)

| Topic | Choice |
|-------|--------|
| Shared org views | Deferred until multi-user backend exists |
| Invoice multi-sort | Keep business overdue-first sort |
| Bulk delete | Not offered |
| Stub HR modules | Out of scope |

---

## 8. Files touched

- `scripts/data-table.js` (new)  
- `scripts/data-table.css` (new)  
- `scripts/verify-data-table.js` (new)  
- `index.html` (wire + table integrations + calendars fix)  
- `scripts/payroll.js` (listing integrations)  
- `docs/aptcore-hrms/table-system-*.md` (4 docs)  
- `docs/aptcore-hrms/MASTER-INDEX.md` (links)

---

*End of test report.*
