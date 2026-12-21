# 04 — Other HRMS Modules

Modules outside the deep Invoice (02) and Payroll (03) deep-dives.  
**Rule:** If nav points to `module/…` and `vModule`, it is a **stub**, not an implemented product module.

Stub template (`vModule` ~L3314):

> “{Name} is not included in this prototype — This file only covers Invoice Management…”

*(Copy is slightly stale: payroll is now included via scripts, but stubs remain.)*

---

## A. Implemented supporting modules (Billing / Finance adjacents)

### A1. Clients / Companies

| Item | Detail |
|------|--------|
| Purpose | Master data for invoicing: address, prefix, terms, PO policy, recipients, contact |
| Route | `#/clients` → `vClients` |
| Users | Finance / ops (no real RBAC) |
| Workflow | List → open drawer → create/edit client → recipients |
| Dependencies | Feeds periods, invoice numbers, email To/CC |
| Rules | Primary recipient required for verification readiness |
| UX | Strong forms; Prototype notes for open assumptions |
| Missing | Real CRM sync, multi-entity client hierarchies |
| Class | Verified Existing |

### A2. Consultants

| Item | Detail |
|------|--------|
| Purpose | Person records linked to vendors; gateway to placements |
| Route | `#/consultants` + onboard modal `openOnboard` |
| Workflow | List → onboard (employed by vendor / direct) → placements |
| Dependencies | Vendor, Placement |
| Rules | Rates live on placement, not duplicated as billing source of truth (SCREENS L4044) |
| Missing | Full HR employee profile; link to payroll Employee IDs |
| Class | Verified Existing |

### A3. Placements

| Item | Detail |
|------|--------|
| Purpose | Commercial assignment: bill/pay, entity template, timesheet format, dates |
| Route | `#/placements` |
| Workflow | Roster → drawer edit; readiness badges for incomplete |
| Dependencies | Client, Consultant, Entity; blocks batch selection when incomplete |
| Rules | ASSUMPTIONS: one active placement per consultant (needs confirmation on exceptions) L4067; margin formulas pending Finance L4066 |
| UX | Incomplete badge in nav (`plIncomplete`) |
| Class | Verified Existing |

### A4. Billing calendars

| Item | Detail |
|------|--------|
| Purpose | Recurrence → generated periods → coverage of TS/invoices |
| Route | `#/calendars` |
| Workflow | Rule modal → preview periods → manage |
| Dependencies | Client |
| Class | Verified Existing |

### A5. Vendor payments

| Item | Detail |
|------|--------|
| Purpose | Track outgoing payouts to sub-vendors (not client AR) |
| Route | `#/vendor` → `vVendor` |
| Rules | Client payment never completes vendor payout (comment ~L2067); terms from vendor; direct consultants = payroll path |
| Missing | Real remittance / bank file |
| Class | Verified Existing (simulated) |

### A6. Vendor invoice documents

| Item | Detail |
|------|--------|
| Purpose | Store/review vendor invoice files against placements/periods |
| Route | `#/vendordocs` |
| Workflow | Upload meta → status Uploaded/Under review/Accepted/Returned |
| Class | Verified Existing (file bytes simulated) |

### A7. Invoicing Reports

| Item | Detail |
|------|--------|
| Purpose | Finance rollups / missing invoice definition |
| Route | `#/reports` |
| Rules | Missing invoice = ended period × active placement with no invoice (ASSUMPTIONS L4068) |
| Class | Verified Existing (prototype metrics) |

---

## B. Stub modules (nav only)

For each: **Business purpose** = label intent only; **Existing screens** = shared `vModule` empty state; **Workflow** = none; **Dependencies** = none implemented; **Do not invent requirements.**

### Organization

| Nav label | Route | Status |
|-----------|-------|--------|
| Dashboard | `#/module?name=Dashboard` | Stub |
| Downloads | `#/module?name=Downloads` | Stub |
| User Management | `#/module?name=User Management` | Stub |
| Activity | `#/module?name=Activity` | Stub |
| Team overview | `#/module?name=Team overview` | Stub |
| Employees | `#/module?name=Employees` | Stub (nest closed by default) |
| HR Operations | `#/module?name=HR Operations` | Stub |

**UX problem:** Org “Employees” vs Finance “Consultants” vs Payroll “employees” — three concepts without a unified people model (**Potential Risk**).

**Improvement opportunity:** Hide stubs in production builds or route Employees → future master data; update `vModule` copy to mention Invoicing **and** Payroll.

### Employee

| Nav label | Status | Note |
|-----------|--------|------|
| Attendance | Stub | Payroll has separate attendance **import**, not this module |
| Time off | Stub | Payroll `onLeave` flag only |
| Task and Project | Stub | |
| Timesheets | Implemented | Employee time: `#/employee-time`. Invoice `#/timesheets` remains consultant billing proof |
| Calendar | Stub | Billing calendars are a different module under Finance |

**Critical dependency gap:** Staffing timesheets (invoice) and payroll LOP attendance are **not connected**.

### Performance

| Nav label | Status |
|-----------|--------|
| Analytics | Stub |
| Talent bench | Stub |
| Performance | Stub |
| Recruitment | Stub |
| Payroll | **Implemented** (see doc 03) — nav rewritten at runtime |

### Utils

| Nav label | Status |
|-----------|--------|
| Help & Support | Stub |
| Settings | Stub (invoice has Reminder settings / Prototype notes; payroll has `payroll-settings`) |

---

## C. Cross-cutting prototype utilities

| Utility | Purpose | Evidence |
|---------|---------|----------|
| Prototype notes | Screen index, assumptions, UX mapping, reset | `SCREENS`, `ASSUMPTIONS`, `MAPPING` ~4038+ |
| Notifications popover | Invoice attention items | seed `notifs` |
| Command palette | Jump actions (incl. payroll) | `cmdItems` + payroll patch |
| Sample data tag | Marks fictional figures | `sampleTag` L2172 |

---

## D. Module-by-module improvement opportunities (non-invented)

Only improvements implied by code contradictions or empty stubs:

1. **Rewrite `vModule` empty-state copy** — still says “only Invoice Management” though payroll ships.  
2. **Collapse or flag stub IA** — reduces false expectation that full HRMS is live.  
3. **Publish a People identity map** — Consultant ↔ Employee ↔ User before building Employees module.  
4. **Define Attendance ownership** — HR Attendance module vs payroll import contract.  
5. **Timesheets naming** — distinguish “Client timesheet evidence (billing)” vs “Employee time entry.”  

---

## E. Coverage matrix

| Module family | Implemented | Stub | Deep-doc |
|---------------|:-----------:|:----:|----------|
| Invoicing | ✓ | | 02 |
| Billing setup | ✓ | | 02 / 04 |
| Vendor finance | ✓ | | 04 |
| Payroll | ✓ | | 03 |
| Org / Employee / Perf (excl. payroll) | | ✓ | 04 |
| Help / global Settings | | ✓ | 04 |

Next: [05 — Design System](./05-design-system.md)
