# APTCORE HRMS — Master Documentation Index

**Product:** APTCORE HRMS (staffing + finance + payroll prototype)  
**Audit type:** Read-only, evidence-based Product & UX documentation  
**Primary artifact:** `index.html` (monolithic SPA) + `scripts/payroll-core.js` + `scripts/payroll.js`  
**Runtime:** Fully simulated — no API, no database, no real email/PDF/bank transfer  
**Date:** 2026-11-27  

---

## How to use this pack

| Doc | Audience | Purpose |
|-----|----------|---------|
| [01 — Product Architecture](./01-product-architecture.md) | PMs, architects, stakeholders | Ecosystem map, entities, roles, dependencies |
| [02 — Invoice Management](./02-invoice-management.md) | Finance product + eng | Invoice lifecycle, gaps, phased plan |
| [03 — Payroll Management](./03-payroll-management.md) | HR/payroll product + eng | Pay run maker–checker, payslips, constraints |
| [04 — Other HRMS Modules](./04-other-hrms-modules.md) | Product | Per-module status (implemented vs stub) |
| [05 — Design System & UX](./05-design-system.md) | Design + frontend | Tokens, patterns, consistency rules |
| [06 — Implementation Tracker](./06-implementation-tracker.md) | Delivery | Central issue backlog with statuses |
| [07 — Invoice Implementation Report](./07-invoice-implementation-report.md) | Delivery | Phases 1–4 invoice improvement delivery notes |
| [08 — Employee Timesheets](./08-timesheet-management.md) | Product + eng | Employee time entry, approvals, reports and unresolved rules |
| [Table system — Audit](./table-system-audit.md) | Product + eng | Inventory of every listing/grid; feature matrix |
| [Table system — Architecture](./table-system-architecture.md) | Eng | `window.DT` API, prefs, views, permissions |
| [Table system — Implementation](./table-system-implementation.md) | Delivery | Screens modified, exclusions, verify steps |
| [Table system — Test report](./table-system-test-report.md) | QA | Smoke + regression checklist and limitations |

**Rule:** Prefer code evidence over nav labels. Many sidebar items route to `#/module?name=…` and render a placeholder (`vModule`).

---

## Product in one paragraph

APTCORE HRMS in this repository is a **connected workflow prototype**, not a production multi-app suite. **Invoicing + Billing setup** are fully built inside `index.html`. **Payroll** is a separate simulated domain (`scripts/payroll-*.js`) mounted into the same shell. Client billing timesheets, vendor payouts, and payroll attendance are **related conceptually** but use **separate seed models** — they do not share a live data pipeline today.

---

## Module maturity at a glance

| Area | Status | Source |
|------|--------|--------|
| Invoicing (overview → pay) | **Implemented (simulated)** | `index.html` `VIEWS` |
| Billing setup (clients/consultants/placements/calendars) | **Implemented (simulated)** | `index.html` |
| Invoice Template Builder | **Implemented** — branding snapshotted into live invoices | `TB` / `tbSnapForEntity` / `invoiceDoc` |
| Vendor payments & vendor docs | **Implemented (simulated)** | `vVendor`, `vVendorDocs` |
| Payroll (pay runs, approvals, payslips, reports) | **Implemented (simulated)** | `scripts/payroll.js` |
| Employee Timesheets | **Implemented (simulated)** | `#/employee-time`, `#/employee-time-approvals`, `#/employee-time-reports` |
| Attendance / Time Off (nav) | **Stub only** | `vModule` |
| Employees / Recruitment / Analytics / etc. | **Stub only** | `vModule` |

---

## Critical ecosystem flows

```mermaid
flowchart LR
  subgraph billing [Billing setup]
    CL[Clients]
    CO[Consultants]
    PL[Placements]
    CAL[Billing calendars]
  end
  subgraph inv [Invoicing]
    BAT[Create batch + TS upload]
    VER[Verification]
    SEND[Send email]
    PAY[Client payment]
    VP[Vendor payout]
  end
  subgraph pay [Payroll - separate seed]
    PR[Pay run]
    ATT[Attendance LOP import]
    APPR[Checker approve]
    FIN[Finalize + payslips]
  end
  CL --> CAL
  CL --> PL
  CO --> PL
  CAL --> BAT
  PL --> BAT
  BAT --> VER --> SEND --> PAY
  VER --> VP
  ATT --> PR --> APPR --> FIN
```

---

## Classification legend (all docs)

| Tag | Meaning |
|-----|---------|
| **Verified Existing** | Confirmed in source with citations |
| **Confirmed Missing** | Searched; not implemented |
| **UX Improvement** | Works, but UX can improve |
| **Potential Risk** | Ambiguous or dangerous if shipped as-is |
| **Needs Stakeholder Confirmation** | Assumption or conflicting wording |

---

## Prior audits reused

- **Invoice Management Audit Report** — prior chat audit of `index.html` invoicing (baseline for doc 02). Cite: [Invoice audit chat](a824e28f-864a-4db5-bb3f-c70daca9962e).
- **Payroll business constraints** — enforced in `scripts/payroll-core.js` header and finalize copy (no salary transfer). No prior Pay Run UX audit file in-repo; docs 03/05/06 enriched from [Payroll audit](3f52a950-bce2-4e3f-b66e-112ba04570cb) and [Design system audit](255906bd-b3a7-4996-8169-9ab7994ef732).

---

## Investigation constraints followed

- No application code modified  
- No redesign or routing changes  
- No invented APIs  
- Existing Prototype notes assumptions preserved (`ASSUMPTIONS` in `index.html` ~4054+)  

Continue with [01 — Product Architecture](./01-product-architecture.md).
