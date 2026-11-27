# 01 — Product Architecture

**Classification baseline:** Verified against `index.html`, `scripts/payroll-core.js`, `scripts/payroll.js`, `payroll.css`, `payroll-flow.css`, `package.json`, `assets/`.  
**Not production software:** Header of `index.html` (L12–15) states all data/actions are simulated.

---

## 1. Project structure (application source only)

| Path | Role |
|------|------|
| `index.html` (~5,640 lines) | Shell, design tokens, invoice/billing SPA, seed data, hash router, shared UI helpers |
| `scripts/payroll-core.js` | Payroll domain rules, calc, maker–checker state machine |
| `scripts/payroll.js` | Payroll screens; registers routes into `VIEWS` / `META` / nav |
| `payroll.css`, `payroll-flow.css` | Payroll-specific styles |
| `payroll.js` (repo root) | **Orphan / unused** — shell loads `scripts/payroll.js` only (`index.html` L5637–5638) |
| `scripts/verify-payroll.js`, `verify-overview.js`, `patch-overview.js` | Dev/verify helpers — not runtime UI |
| `assets/` | Brand images (e.g. sidebar logo) |
| `package.json` | Only runtime dep declared: `reicon` (CDN also used) |
| `README.md` | Placeholder (`# Hrms-Invoices-flow`) |

**No React/Next app, no backend, no REST client.** Hash SPA only.

---

## 2. Routing architecture

| Mechanism | Location | Behavior |
|-----------|----------|----------|
| Hash router | `parseHash` / `go` / `onRoute` ~L4263–4302 | Paths like `#/invoices?quick=unpaid&inv=I1` |
| View map | `VIEWS` L3502 + payroll `Object.assign(VIEWS, …)` in `scripts/payroll.js` L1200–1203 | Dispatches path → view function |
| Stub modules | `navHref` L2314–2317 → `#/module?name=…` → `vModule` L3314 | Empty-state placeholder |

### Registered routes (Verified Existing)

**Invoicing / billing (`index.html`):**  
`overview`, `batch`, `verify`, `invoices`, `vendor`, `vendordocs`, `reports`, `templates`, `clients`, `consultants`, `placements`, `calendars`, `module`

**Payroll (`scripts/payroll.js`):**  
`payroll`, `payroll-new`, `payroll-run`, `payroll-approvals`, `payroll-payslips`, `payroll-reports`, `payroll-activity`, `payroll-settings`

---

## 3. Navigation hierarchy

Defined in `NAV_SECTIONS` / `NAV_UTILS` (`index.html` ~2255–2302). Payroll children injected at runtime by `wirePayrollNav()` (`scripts/payroll.js` L1093–1099).

```
HOME
  ├─ Dashboard*          → stub
  └─ Downloads*          → stub
ORGANIZATION
  ├─ User Management*    → stub
  ├─ Activity*           → stub
  ├─ Team overview*      → stub
  ├─ Employees*          → stub (nest)
  └─ HR Operations*      → stub
FINANCE
  ├─ Invoicing
  │    Overview | Create invoice batch | Verification queue
  │    Invoice & payments | Vendor payments | Vendor invoice documents
  │    Reports | Invoice Templates
  └─ Billing setup
       Clients | Consultants | Placements | Billing calendars
EMPLOYEE
  Attendance* | Time off* | Task and Project* | Timesheets* | Calendar*  → stubs
PERFORMANCE
  Analytics* | Talent bench* | Performance* | Recruitment* → stubs
  Payroll → Overview | Approvals | Payslips | Reports | Activity | Settings
UTILS
  Help* | Settings* → stubs

* = module/* stub via vModule
```

---

## 4. Complete module inventory

| # | Module | Screens (approx.) | Implementation |
|---|--------|-------------------|----------------|
| 1 | Invoicing — Overview | 1 | Full |
| 2 | Create invoice batch | 1 wizard (4 steps) | Full |
| 3 | Verification queue | 1 + audit modal | Full |
| 4 | Invoice & payments | 1 + drawers/modals | Full |
| 5 | Vendor payments | 1 + payout modal | Full |
| 6 | Vendor invoice documents | 1 | Full |
| 7 | Invoicing reports | 1 | Full |
| 8 | Invoice Templates / Builder | Library + designer + assign + versions + perms | Partial (preview-only pipeline) |
| 9 | Clients | List + drawer | Full |
| 10 | Consultants | List + onboard modal | Full |
| 11 | Placements | List + drawer | Full |
| 12 | Billing calendars | List + rule modal | Full |
| 13 | Payroll overview | 1 | Full |
| 14 | Create payroll | 1 | Full |
| 15 | Pay run workspace | 1 wizard/review (6 steps / 5 tabs) | Full |
| 16 | Payroll approvals | 1 | Full |
| 17 | Payslips | List + modal | Full |
| 18 | Payroll reports | 5 tabs | Full |
| 19 | Payroll activity | 1 | Full |
| 20 | Payroll settings | 1 | Full |
| 21–35 | Org / Employee / Performance stubs | 1 shared placeholder each | Stub |

**Totals (approx.):** ~20 implemented primary screens + ~15 stub nav destinations + ~15 major modals/drawers (email, payment, audit, preview, payslip, etc.).

---

## 5. User roles and permissions

### 5.1 Invoice / Template Builder roles

| Role | Where | Gates |
|------|-------|-------|
| Super Admin / HR | `TB.role` L3319, permissions tab L3364 | Template customize gated; create/send/payments toggles are **mostly banner-only** (Confirmed Missing enforcement — see doc 02) |
| Implicit operator | Entire invoice app | No login; single shared session |

**Needs Stakeholder Confirmation:** Prototype notes assume “HR and Admin have the same access” (`ASSUMPTIONS` L4065).

### 5.2 Payroll roles (Verified Existing)

| Role | Perms (`ROLE_PERMS`, `payroll-core.js` L13–16) | Seed users L565–567 |
|------|-----------------------------------------------|---------------------|
| `maker` | view, prepare, submit, finalize, reports, payslips.all, settings | Ganesh; Arun |
| `checker` | view, review, reports, payslips.all | Priya; Arun |
| `employee` | payslips.own | (via empId on users) |

**Separation of duties:** Preparer cannot approve own version (`SOD` in `submit` / `reviewable`, L438–460).

**Stakeholder wording vs code:** Request says “Only HR/Admin approve.” Code names approvers **checkers** (titles include HR admin / Finance / Payroll approver). Map carefully — **Needs Stakeholder Confirmation** on naming.

Prototype role switcher: `actingAs()` (`scripts/payroll.js` L62–66).

---

## 6. Core business entities

### Billing / invoicing (`seed()` L1691+)

| Entity | Key fields | Notes |
|--------|------------|-------|
| Client | prefix, rule, terms, po, recipients, contact | Drives numbering & periods |
| Consultant | vendor, status | Person record |
| Vendor | direct flag, terms, contacts | V0 = direct payroll |
| Placement | client, consultant, bill/pay rates, entity, tsFormat | Commercial source of truth |
| Period | generated from client recurrence | Billing window |
| Timesheet receipt | placement\|period key | Sparse seed map |
| Invoice | hours, rate, tax, adj, status, payments, emails, approval | WF statuses in `WF` L1983 |
| Payment | amount, method, reason (partial) | Client → company |
| VendorDoc | file meta, review status | Sub-vendor invoices |
| Entity/template | `ENTITIES` TS/AP | Live PDF branding source |

### Payroll (`P.seed()`, `payroll-core.js`)

| Entity | Key fields |
|--------|------------|
| User | roles[], empId |
| Employee | group, pan, salaries[], onLeave, join/exit |
| Group | SAL / INT style payroll groups |
| Salary structure | monthly/basic, pf/esi/tds flags, effective `from` |
| Attendance import | month → records[emp].lop |
| Pay run | status draft→…→finalized, versions, draft inputs |
| Payslip | issued on finalize |
| Settings | approvalLeadDays, defaultWorkingDays, unusualPct |

---

## 7. Entity relationship diagram

```mermaid
erDiagram
  CLIENT ||--o{ PLACEMENT : engages
  CONSULTANT ||--o{ PLACEMENT : assigned
  VENDOR ||--o{ CONSULTANT : employs
  CLIENT ||--o{ PERIOD : billed_by_rule
  PLACEMENT ||--o{ INVOICE : generates
  PERIOD ||--o{ INVOICE : covers
  INVOICE ||--o{ PAYMENT : receives
  INVOICE ||--o{ EMAIL : sends
  PLACEMENT ||--o{ VENDOR_DOC : may_have
  EMPLOYEE ||--o{ SALARY : has
  GROUP ||--o{ EMPLOYEE : contains
  GROUP ||--o{ PAY_RUN : runs
  PAY_RUN ||--o{ PAYSLIP : issues
  ATTENDANCE_IMPORT ||--o{ PAY_RUN : informs_LOP
```

**Important:** Invoice `Consultant`/`Placement` population is **not** the same store as payroll `Employee` records. Cross-module identity is conceptual only today.

---

## 8. Module dependency map

```mermaid
flowchart TB
  subgraph inputs [Prerequisites]
    Clients
    Consultants
    Vendors
    Placements
    Calendars
  end
  subgraph invoiceFlow [Invoice pipeline]
    Batch[Batch + timesheet upload]
    Verify
    Templates[ENTITIES live templates]
    TB[Template Builder - disconnected]
    Send
    ClientPay[Client payments]
    VendorPay[Vendor payouts]
  end
  subgraph payrollFlow [Payroll pipeline]
    SalStruct[Salary structures on employees]
    AttImport[Attendance LOP import]
    PayRun[Pay run wizard]
    Checker[Approve / send back]
    Finalize[Finalize + payslips]
  end
  Clients --> Calendars
  Clients --> Placements
  Consultants --> Placements
  Vendors --> Consultants
  Placements --> Batch
  Calendars --> Batch
  Templates --> Batch
  TB -.->|not wired| Batch
  Batch --> Verify --> Send --> ClientPay
  Verify --> VendorPay
  SalStruct --> PayRun
  AttImport --> PayRun
  PayRun --> Checker --> Finalize
```

---

## 9. End-to-end business ecosystem

1. **Staff client** → configure client recipients, PO, terms, recurrence.  
2. **Place consultant** → bill/pay rates, invoice entity (TS/AP), timesheet format.  
3. **Period closes** → upload/receive timesheet → create invoice batch → verify (3-way checks) → send → track client payment → optional reminders.  
4. **Sub-vendor path** → vendor invoice docs + payout tracking (independent of client payment; “pay when paid” undecided — ASSUMPTIONS L4064).  
5. **Internal payroll path** → attendance LOP + salary structures → maker prepares run → checker approves or returns → maker finalizes → payslips; **bank transfer out of scope**.

---

## 10. Data flow (runtime)

| Layer | Mechanism | Evidence |
|-------|-----------|----------|
| Seed | `seed()` / `P.seed()` | L1691+, payroll-core seed |
| Persistence | `sessionStorage` via `save()` | L1921–1942 |
| Reset | Prototype notes | Header L15 |
| Integrations | None | Explicit simulation L12–15; payroll header L1–6 |

Simulated: OCR, email send/fail (`simulateFailure`), PDF preview/print, payslip download (blob text/CSV patterns), attendance “import”.

---

## 11. Incomplete / dead / duplicate findings

| Finding | Class | Evidence |
|---------|-------|----------|
| Most nav modules are stubs | Confirmed Missing screens | `vModule` L3314 |
| Root `payroll.js` unused | Dead code risk | Shell loads `scripts/payroll.js` |
| Template Builder ≠ live invoices | Confirmed Missing wiring | `TB` vs `invoiceDoc` / `ENTITIES` |
| Invoice RBAC toggles weak | Potential Risk | Doc 02 |
| Invoice timesheets ≠ Employee Timesheets module | Potential Risk | Separate models |
| Payroll attendance ≠ Attendance module | Potential Risk | `db.attendance` inside payroll seed only |

---

## 12. Architecture diagram (system)

```mermaid
flowchart TB
  Browser[Browser SPA]
  HTML[index.html shell + invoice domain]
  PC[scripts/payroll-core.js]
  PU[scripts/payroll.js]
  CSS[payroll.css + payroll-flow.css]
  SS[(sessionStorage)]
  Browser --> HTML
  HTML --> PU
  PU --> PC
  HTML --> CSS
  HTML --> SS
  PU --> SS
```

---

## 13. Screen / workflow counts (investigation summary)

| Metric | Count | Notes |
|--------|-------|-------|
| Implemented primary routes | **21** | 13 invoice/billing + 8 payroll |
| Stub module destinations | **~15** | Org/Employee/Performance/Utils |
| Major workflows mapped | **6** | Batch create; verify/correct; send/remind/pay; vendor payout; pay run maker–checker; finalize/payslip |
| Shared UI helpers | **15+** | `btn`, `pageHead`, `emptyState`, `alertBox`, `seg`, `field`, `inp`, `sel`, `ta`, `kv`, `flowStrip`, `toast`, drawers/modals, badges, pager |

Next: [02 — Invoice Management](./02-invoice-management.md) · [03 — Payroll](./03-payroll-management.md)
