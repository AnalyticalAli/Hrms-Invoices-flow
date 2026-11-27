# 03 — Payroll Management

**Sources:** `scripts/payroll-core.js`, `scripts/payroll.js`, `payroll.css`, `payroll-flow.css`, shell hooks in `index.html` (CSS links L1548–1549, script tags L5637–5638).  
**Prior formal “Pay Run UX audit” file:** not found in-repo or transcripts; reconstructed from code + stakeholder constraints, enriched by [Payroll audit](3f52a950-bce2-4e3f-b66e-112ba04570cb).  
**Scope statement (Verified Existing):** APTCORE prepares, checks, approves, finalizes, and issues payslips — **never** initiates/sends/confirms salary transfers (`payroll-core.js` L1–6; UI copy throughout). Pay date copy: *“date your bank transfer is planned. APTCORE doesn’t send it.”* (`scripts/payroll.js` ~L220).

---

## 1. Payroll dashboard

| Route | View | Purpose |
|-------|------|---------|
| `#/payroll` | `vPayroll` | Pay run list, filters, KPIs, Create payroll CTA |
| `#/payroll-approvals` | `vPayApprovals` | Checker inbox + maker’s submitted runs |
| `#/payroll-payslips` | `vPayPayslips` | Issued payslips |
| `#/payroll-reports` | `vPayReports` | Overview / register / statutory / departments / trends |
| `#/payroll-activity` | `vPayActivity` | Immutable activity log UI |
| `#/payroll-settings` | `vPaySettings` | Groups + tunable settings |

Nav children: `payNavChildren()` / `wirePayrollNav()` (`scripts/payroll.js` L1081–1099) — replaces stub `module/Payroll`.

Header promise: *“Salary transfers happen outside APTCORE.”* (`vPayroll` ~L167).

---

## 2. New Pay Run

| Route | View | Gate |
|-------|------|------|
| `#/payroll-new` | `vPayNew` | `can('prepare')` — makers only (~L203) |
| `#/payroll-run?id=&tab=` | `vPayRun` | Draft → 6-step wizard; else review |

**Uniqueness:** One run per month × group; duplicate blocked (`create` / UI dup alert ~L222; core ~L323).

### Wizard steps (`PAY_STEPS` L16)

1. Period  
2. Employees  
3. Attendance  
4. Salary changes  
5. Check errors  
6. Review and submit  

---

## 3. Salary calculation dependencies

| Input | Role in calc | Evidence |
|-------|--------------|----------|
| Salary structure on employee | Gross/basic/PF/ESI/TDS flags | `salaryFor`, `calcLine` L96–128 |
| Working days on run | Proration denominator | `calcLine` L109–115 |
| LOP days | Deduction = gross/working × lopDays | L115 |
| One-off adjustments | Earn/deduct on draft | `lineFor` L161–177 |
| Long leave flag | Eligibility warning; selectable | `eligibility` L136 |
| PAN | Required for clean finalize | eligibility + finalizeCheck |

**Not integrated:** Invoice/billing timesheets (explicitly unused in payroll calc). Nav Attendance / Time Off / Timesheets are stubs. Payroll uses **`db.attendance[month]` import seed** only (`attendanceSource` L145–151). Seed may label source `'Attendance module'` — that is a **simulated import**, not the stub Attendance screen.

```mermaid
flowchart LR
  Sal[Salary structure] --> Line[calcLine]
  WD[Working days] --> Line
  LOP[LOP days] --> Line
  Adj[Adjustments] --> Net[Net pay]
  Line --> Net
```

---

## 4. Attendance, timesheet, leave integration

| Integration | Status | Class |
|-------------|--------|-------|
| Attendance LOP import per month | Simulated import metadata + records | Verified Existing |
| Manual LOP override + reason | Required when changed | Verified Existing (`setLop` / UI step 3) |
| Leave module workflow | Stub nav only | Confirmed Missing |
| Client/staffing timesheets → payroll | No shared pipeline | Confirmed Missing |
| `onLeave` employee flag | Affects eligibility | Verified Existing |

---

## 5. Salary structures

- Stored on each employee as dated `salaries[]` (`from`, monthly/basic, pf/esi/tds, basis).  
- Effective structure chosen by month (`salaryFor`).  
- Statutory: PF 12% of min(basic, 15000); ESI employee 0.75% / employer 3.25% when base ≤ 21000; TDS from structure (`calcLine` L116–122).  
- Structures are **not** edited as a first-class admin screen beyond seed + pay-run adjustments — **Needs Stakeholder Confirmation** if a dedicated Salary Structure module is expected.

---

## 6. Maker–Checker workflow

```mermaid
stateDiagram-v2
  [*] --> draft: create / startRevision
  draft --> pending: submit to checker
  pending --> approved: approve
  pending --> returned: sendBack
  returned --> draft: startRevision
  approved --> finalized: finalize
```

| Action | Who | Core fn |
|--------|-----|---------|
| Create / edit draft | maker | `create`, prepare setters |
| Submit | maker | `submit` L430+ |
| Approve | checker (assigned, not preparer) | `approve` L464 |
| Send back | checker | `sendBack` L471 — reason ≥ 10 chars |
| Correct | maker | `startRevision` L480 → new draft version |
| Finalize | maker | `finalize` L504 — locks + payslips |

**SOD:** Preparer cannot approve own version; submit rejects reviewer who prepared (`FORBIDDEN`/`SOD`).

---

## 7. Approval and rejection (stakeholder constraints)

| Constraint (request) | Code behavior | Class |
|----------------------|---------------|-------|
| Only HR/Admin approve | Only users with `checker` + `review` perm. **Ganesh (title “HR administrator”) is `maker` only — cannot approve.** Approvers in seed: Priya (`checker`), Arun (`maker`+`checker`, SOD if he prepared) | Verified Existing; **naming/title Needs Confirmation** |
| Rejection returns to Maker | UI “Send back” (not “reject”) → `returned` → maker `startRevision`; prior version frozen | Verified Existing |
| Generate finalizes records and payslips | `finalize` issues payslips; UI “Finalize” (not bank payout) | Verified Existing |
| No salary bank transfer | Explicitly out of scope; stage track shows external dashed “Salary transfer” | Verified Existing |

**Do not confuse with:** orphan root `payroll.js` (not loaded) which models a `paid` / “Marked paid after transfer” status — **not live**. Live `STATUS` ends at `finalized`.

---

## 8. Payslip generation

- Created only on `finalize` (`payroll-core.js` L516–523).  
- Visibility: `payslips.all` vs `payslips.own` (`canSeePayslip` L529–532).  
- UI: list, modal `mPayslip`, bulk download action (simulated file).  
- Events: viewed/downloaded logged (`recordPayslipEvent`).

---

## 9. Payroll reports

Tabs (`PAY_REPORT_TABS` L17–22): Executive overview, Salary register, Statutory, Department analysis, Monthly trends.

- Source run selectable; figures labeled locked vs still-changeable by status.  
- Export patterns via `payDownload` (client-side blob) — not a server report engine.

---

## 10. Roles / permissions matrix (payroll)

| Permission | maker | checker | employee |
|------------|:-----:|:-------:|:--------:|
| view | ✓ | ✓ | |
| prepare / submit / finalize | ✓ | | |
| review (approve/return) | | ✓ | |
| reports | ✓ | ✓ | |
| payslips.all | ✓ | ✓ | |
| payslips.own | | | ✓ |
| settings | ✓ | | |

Prototype actor switcher is **not** real auth.

---

## 11. UX issues and improvements (evidence-based)

| ID | Issue | Class | Notes |
|----|-------|-------|-------|
| P-01 | Dual payroll.js (root vs scripts); orphan has `paid` status | Potential Risk | Root unused — archive or delete to avoid confusion |
| P-02 | Nav Payroll nest vs Organization stubs | UX Improvement | Employee Attendance ≠ payroll import |
| P-03 | Fixed prototype clock `PAY_TODAY` | Potential Risk | Demo date 2026-11-16 (`scripts/payroll.js` L7) |
| P-04 | Dense 6-step wizard | UX Improvement | Mobile step label exists — keep progressive disclosure |
| P-05 | Role names maker/checker vs HR/Admin; Ganesh title vs perms | Needs Stakeholder Confirmation | Align copy/titles |
| P-06 | No bank payout UI (correct) | Verified Existing | Do not add transfer UX without product change |
| P-07 | Invoice consultants ≠ payroll employees | Potential Risk | Identity model unresolved |
| P-08 | Post-finalize payslip reissue undefined | Confirmed Missing | UI note ~L494 |
| P-09 | Statutory filing/deposit “Not recorded” | Verified Existing gap | Reports intentional blank |
| P-10 | No salary-structure CRUD screen | Confirmed Missing | Seed + one-offs only; settings say formulas can’t be edited yet ~L887 |

Strengths: clear SOD errors via toast; status badges; evidence tab for LOP overrides; finalize confirmation gate.

---

## 12. Simulated vs real

| Concern | Reality |
|---------|---------|
| Backend payroll service | In-browser `PayCore` stand-in (header says production must re-enforce) |
| Attendance import | Seeded object, not file/API ingest |
| Payslip PDF | Modal + download helpers — not statutory PDF engine |
| Email of payslips | Not a first-class workflow in audited screens |
| Bank file / NEFT | **Confirmed Missing by design** |

---

## 13. Recommended payroll sequence (docs / delivery)

1. Align stakeholder vocabulary (HR/Admin ↔ checker) in UI copy  
2. Document attendance import contract for future Attendance module  
3. UX polish on approvals inbox and returned-run correction path  
4. Only then consider salary-structure admin screens  
5. Never add payout/transfer without explicit product scope change  

Next: [04 — Other modules](./04-other-hrms-modules.md)
