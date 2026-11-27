# 06 — Implementation Tracker

Central backlog for APTCORE HRMS prototype work.  
**Statuses used:** Not Audited · Audited · Design Pending · Design Completed · Development Pending · Implemented · Validation Pending · Completed  

**Type:** Defect = confirmed broken/missing vs stated behavior · Improvement = optional UX/product enhancement  

Legend for Audit column: use statuses above. Design / Development / Validation track delivery phases.

---

## A. Confirmed defects / gaps

| ID | Module | Issue | Type | Priority | Audit | Design | Development | Validation |
|----|--------|-------|------|----------|-------|--------|-------------|------------|
| I-01 | Invoice Templates | Template Builder does not drive `invoiceDoc` / batch | Defect | P1 | Audited | Design Completed | Implemented | Validation Pending |
| I-02 | Invoices | No Edit action / dedicated edit invoice screen | Defect | P1 | Audited | Design Completed | Implemented | Validation Pending |
| I-03 | Templates / Branding | No logo image upload | Defect | P1 | Audited | Design Completed | Implemented | Validation Pending |
| I-05 | Invoice RBAC | create/send/payments toggles do not gate flows | Defect | P1 | Audited | Design Completed | Implemented | Validation Pending |
| I-07 | Invoices | Real PDF generation missing (HTML preview only) | Defect | P2 | Audited | Design Pending | Development Pending | Validation Pending |
| I-08 | Templates | Prefix/currency in TB unused by live numbering/money | Defect | P2 | Audited | Design Completed | Implemented | Validation Pending |
| I-10 | Notifications / Seed | “Automatic reminder” copy contradicts manual-only rule | Defect | P3 | Audited | Design Completed | Implemented | Validation Pending |
| I-11 | Email | Attachment size limit displayed but not enforced | Defect | P3 | Audited | Design Completed | Implemented | Validation Pending |
| I-09 | Templates | Orphaned canvas/drag code vs “no canvas” UI | Defect | P3 | Audited | Design Pending | Development Pending | Validation Pending |
| SYS-01 | Shell | `vModule` copy says only Invoice Management (payroll exists) | Defect | P3 | Audited | Design Pending | Development Pending | Validation Pending |
| SYS-02 | Build | Root `payroll.js` unused duplicate of scripts version | Defect | P3 | Audited | Design Pending | Development Pending | Validation Pending |
| DS-01 | Design system | Competing selected-nav styles (`!important` overrides) | Defect | P2 | Audited | Design Pending | Development Pending | Validation Pending |
| DS-02 | Design system | Dual button (38 vs 36px) and field (bordered vs soft) recipes | Defect | P2 | Audited | Design Pending | Development Pending | Validation Pending |
| DS-03 | Design system | Payroll CSS hardcoded hex vs shell semantic tokens | Defect | P2 | Audited | Design Pending | Development Pending | Validation Pending |
| P-08 | Payroll | Post-finalize payslip reissue not defined | Defect | P2 | Audited | Design Pending | Development Pending | Validation Pending |
| P-10 | Payroll | No salary-structure admin CRUD (seed only) | Defect | P2 | Audited | Design Pending | Development Pending | Validation Pending |

---

## B. Proposed improvements

| ID | Module | Issue | Type | Priority | Audit | Design | Development | Validation |
|----|--------|-------|------|----------|-------|--------|-------------|------------|
| I-04 | Email | Keep always-visible invoice/reminder type; unify WIP vs committed UX | Improvement | P2 | Audited | Design Pending | Development Pending | Validation Pending |
| I-06 | Invoices | Multi-line items / discount / shipping (only if product requires) | Improvement | P2 | Audited | Not Audited* | Development Pending | Validation Pending |
| I-12 | Email | Resolve uncommitted vs committed reminder selectivity | Improvement | P2 | Audited | Design Pending | Development Pending | Validation Pending |
| UX-T1 | Invoices | Responsive strategy for wide tables | Improvement | P2 | Audited | Design Pending | Development Pending | Validation Pending |
| P-02 | IA | Clarify Attendance/Timesheets stubs vs payroll/invoice meanings | Improvement | P2 | Audited | Design Pending | Development Pending | Validation Pending |
| P-04 | Payroll | Further progressive disclosure on 6-step wizard | Improvement | P3 | Audited | Design Pending | Development Pending | Validation Pending |
| P-05 | Payroll | Align maker/checker copy with HR/Admin stakeholder language | Improvement | P2 | Audited | Design Pending | Development Pending | Validation Pending |
| IA-01 | Navigation | Hide or badge stub modules in demos | Improvement | P2 | Audited | Design Pending | Development Pending | Validation Pending |
| ID-01 | Platform | Unified People identity (Consultant ↔ Employee ↔ User) | Improvement | P1 | Audited | Design Pending | Development Pending | Validation Pending |
| ATT-01 | Attendance | Contract between future Attendance module and payroll LOP import | Improvement | P1 | Audited | Design Pending | Development Pending | Validation Pending |

\*I-06 commercial invoice shape needs **stakeholder confirmation** before design — marked Not Audited for *requirements*, code gap already Audited.

---

## C. Potential risks (monitor; not scheduled defects)

| ID | Module | Issue | Priority | Audit | Notes |
|----|--------|-------|----------|-------|-------|
| R-01 | Email | Bulk send bypasses full compose validation | P2 | Audited | Confirm intentional |
| R-02 | Vendor | “Pay when paid” undecided | P2 | Audited | ASSUMPTIONS |
| R-03 | Placements | Margin formulas pending Finance | P2 | Audited | Do not invent calc |
| R-04 | Placements | Active placement uniqueness exceptions | P2 | Audited | ASSUMPTIONS |
| R-05 | Payroll | Demo clock `PAY_TODAY` can confuse UAT | P3 | Audited | Document in UAT guide |
| R-06 | Platform | sessionStorage-only persistence | P1 | Audited | Expected for prototype |
| R-07 | Payroll | Orphan root `payroll.js` models `paid` status — not live | P2 | Audited | Do not treat as product scope |
| R-08 | Payroll | “HR administrator” seed title cannot approve (maker-only) | P1 | Audited | Confirm intended SOD |

---

## D. Areas requiring stakeholder clarification

| Topic | Question | Blocks |
|-------|----------|--------|
| RBAC | Enforce TB permission toggles or remove them? Same HR=Admin for invoices? | I-05 |
| Template Builder | Wire to live invoices or label preview-only? | I-01, I-03 |
| Edit invoice | Which fields editable post-verify / post-send? | I-02 |
| Commercial lines | Need discount/shipping/multi-line? | I-06 |
| Vendor payout | Pay-when-paid vs independent? | R-02 |
| Payroll approver naming | HR/Admin vs checker role labels | P-05 |
| People model | Are consultants also payroll employees? | ID-01 |
| Attendance | Who owns LOP source of truth? | ATT-01 |
| Email type WIP | Disabled reminder vs selectable+blocked | I-04, I-12 |

---

## E. Recommended audit & implementation sequence

```mermaid
flowchart TD
  A[1. Freeze invoice email-type UX] --> B[2. RBAC honesty I-05]
  B --> C[3. TB wiring decision I-01]
  C --> D[4. Edit invoice I-02]
  D --> E[5. Logo upload I-03 if wired]
  E --> F[6. People + Attendance contracts]
  F --> G[7. Payroll copy + IA clarity]
  G --> H[8. Design system nav cleanup DS-01]
  H --> I[9. Responsive tables]
  I --> J[10. Stub IA hygiene]
```

### Phase order (delivery)

| Phase | Focus | IDs |
|-------|-------|-----|
| 0 | Documentation pack (this folder) | — **Completed** |
| 1 | Invoice trust (email, RBAC, TB decision) | I-04, I-05, I-01, I-12 |
| 2 | Invoice edit + branding | I-02, I-03, I-08 |
| 3 | Cross-module identity & attendance contract | ID-01, ATT-01, P-02 |
| 4 | Payroll UX language & polish | P-05, P-04 |
| 5 | Shell / DS / stubs | DS-01, SYS-01, SYS-02, IA-01, UX-T1 |
| 6 | Optional commercial invoice expansion | I-06 after confirmation |

---

## F. Already implemented (do not re-open without regression)

| Capability | Module | Status |
|------------|--------|--------|
| Batch create → verify → send → pay → remind (manual) | Invoice | Implemented |
| 3-way verification checks | Invoice | Implemented |
| Vendor payout tracking (simulated) | Vendor | Implemented |
| Maker–checker pay run + finalize payslips | Payroll | Implemented |
| Explicit no bank transfer | Payroll | Implemented |
| sessionStorage prototype persistence | Platform | Implemented |

---

## G. How to update this tracker

1. Change only the four status columns when work moves.  
2. Keep Defect vs Improvement separation.  
3. Link PRs/commits in Validation notes when work starts (not done in this audit).  
4. Never mark Completed without Validation Pending → Completed.

Back to [MASTER-INDEX](./MASTER-INDEX.md).
