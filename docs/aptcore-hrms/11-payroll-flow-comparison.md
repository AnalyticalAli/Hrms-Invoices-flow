# APTCORE | Create Payroll comparative audit

24 December 2026 · Product, design and engineering review

**Recommendation — Keep the dashboard as the implementation baseline.** Borrow the standalone prototype’s shorter stage names, visible approval deadline and action-specific buttons. Test the combined Prepare screen before adopting it. Replacing the existing workflow with the standalone logic would change payroll results, weaken review controls and remove the employee payslip journey.

**The navigation change is small. The operational difference is major.** Five stages instead of six saves one stage transition when both attendance and salary changes need review. Opening the second tab can consume that saving. Neither task time nor error rates were measured.

## 1. Scope and evidence

I treated **AST_Pay_Run_UX_Audit.docx** in Downloads as the first report because it explicitly covers creation through locking. It assessed ten screenshot states. Its recommendations are a baseline for comparison, not evidence that each issue still exists or that every suggested rule was adopted.

I also checked the [flow specification](09-payroll-user-flows.html) and [persona report](10-payroll-persona-test-report.html). The latter records all 12 findings fixed and retested on 23 December across employee, maker and checker roles. That result applies to its tested dashboard cycle. It does not certify the standalone file.

The dashboard loads [payroll-core.js](../../scripts/payroll-core.js) and [payroll.js](../../scripts/payroll.js) from scripts, alongside [payroll-flow.css](../../payroll-flow.css). The similarly named root payroll.js is outside this comparison. The challenger is APTCORE_Payroll_Prototype.html in Downloads.

Method — Source walkthrough, 23 passing dashboard rule checks and isolated execution of standalone functions with synthetic inputs. No fresh browser persona run, accessibility certification, production data or policy verification. Ratings below are heuristic judgments of task support.

## 2. The two journeys

| Decision | Existing dashboard | Standalone HTML | Practical advantage |
|---|---|---|---|
| Start a run | Suggests an open month, defaults working days and pay date, checks overlapping groups | Defaults to December 2026 and a fixed approval deadline, checks exact month and group | Dashboard reduces repeat setup. HTML makes the review deadline visible. A deadline and a pay date serve different purposes. |
| Correct setup | Allows month or group changes before first submission | Saving assigns an ID that disables both fields, including after Continue | Dashboard lets a maker recover from a wrong period without starting over. |
| Choose employees | Roster distinguishes eligibility, attention and selection. Review includes exclusions. | Preselects eligible staff on first Continue. Search, department filtering and bulk selection operate on visible rows. | HTML makes bulk work convenient. Keep an explicit excluded list and count so an unchecked employee remains visible during review. |
| Prepare attendance | Separate step shows source, coverage, working days and later corrections | Prepare opens on Attendance. A drawer accepts whole unpaid days plus a reason. | Dashboard explains partial periods. HTML keeps edits near the employee but cannot enter a half-day through that drawer. |
| Edit salary | Separate Salary changes stage includes comparison context | Earnings and deductions share Prepare with attendance. Bonus and extra deduction require a reason. | HTML reduces navigation for simple runs. A maker can advance without opening the second tab. Surface pending changes on both tabs. |
| Validate | Separates critical errors and warnings, lists reconciliation checks and confirms warnings at submission | Offers issue-specific editing and requires warning acknowledgement before Review | Earlier acknowledgement can help focus review. The dashboard provides stronger evidence of which checks ran. |
| Submit | Selects an eligible reviewer and excludes draft editors | Names Priya Shah and uses maker/checker role switching | The named owner is easy to understand. Dashboard supports actual reviewer selection across available demo users. |
| Return and retry | Preserves versions, highlights changes since the earlier submission and flags maker changes to their own pay | Captures return feedback, increments the version and replaces the working record on resubmission | Dashboard gives the checker evidence of what changed. A version number alone cannot explain a revised total. |
| Finalize | Rechecks the approved version, requires lock confirmation and supports employee payslips | Maker can finalize an approved run. Payslips lists finalized runs and explicitly omits documents. | Dashboard completes the employee journey. Both explain that finalization does not transfer money. |

The dashboard already has a sticky summary panel and compact mobile progress styling. Treat these as existing capabilities. The standalone summary is useful continuity, not a new business feature.

## 3. Ranked findings and reproduction

Severity 4 means a release blocker for replacement, 3 a major task risk, 2 recoverable friction and 1 minor presentation friction.

### 4 · The same absence changes the payroll amount

Use November, gross ₹66,000, 22 working days and one unpaid day. Hold other deductions constant.

| Measure | Dashboard | Standalone |
|---|---:|---:|
| Divisor | 22 working days | 30 calendar days |
| Unpaid-day deduction | ₹3,000 | ₹2,200 |
| Net with ₹1,000 other deductions | ₹62,000 | ₹62,800 |

The ₹800 difference is per employee in this example. The dashboard includes loss of pay in deductions. HTML reduces reported gross before subtracting deductions. Even matching net amounts would not guarantee matching gross and deduction reports. Preserve the configured calculation basis and one breakdown across review, approval and payslips. Confirm any policy change explicitly.

Evidence — core lines 118–131 and HTML lines 77–81, 112. The standalone loss was executed. Dashboard values above use the source formula with illustrative fixed other deductions.

### 4 · Zero net can pass with five checks shown as passed

With the same standalone example, add ₹62,800 extra deductions. At Review, acknowledge warnings. The executed validation returned zero errors, two warnings, five passed checks and permission to proceed. Dashboard validation blocks net less than or equal to zero. Match that rule at submission and recheck before finalization.

### 3 · Passed checks count employee errors instead of tests

HTML subtracts error count from five. One synthetic employee with both a discrepancy and negative net produced three passes. Duplicating the same two failures on a second employee produced one pass. Show distinct rules evaluated, failed rules and affected people separately. Provide the rule list behind the count.

Evidence — HTML lines 98–103 and core lines 310–355. The probes called validation and allowedNext directly. They did not submit a live run.

### 3 · Approval evidence and employee delivery are incomplete

Return a run, edit a bonus and resubmit. HTML updates the current record and logs events. Its detail view lacks the previous line-by-line snapshot and dedicated self-pay warning. Seed runs without employee data explicitly show a placeholder. Preserve the dashboard’s version comparison, independent reviewer check and locked snapshot. Show the approved figures to the employee after finalization. Verify that a second finalization cannot create duplicates.

Evidence — HTML lines 82–83 and 110–119, dashboard UI lines 430 and 673, core lines 545–549 and 614–637.

### 3 · Attendance coverage needs to survive simplification

For an unfinished month the dashboard explains which days are assumed present and when later absences will be deducted. The standalone drawer describes imported attendance but offers no equivalent coverage reconciliation. Keep the cutoff, source and carry-forward explanation beside totals. Test half-day and late attendance corrections before merging the screens.

### 2 · Draft recovery and date choice

Continue past Setup, go back and try changing group. HTML disables the field after save. Offer a change action before first submission with a preview of affected entries. Replace fixed demo dates with available periods and display both pay date and review deadline. Preserve a saved draft if a replacement period conflicts.

### 1 · Step labels and progress

Use the shorter labels where the action remains obvious. Keep explicit buttons such as “Run validation” and “Submit for approval”. On narrow screens show the current stage and count. Verify that keyboard focus returns to the edited employee after closing the drawer.

## 4. Recheck against the original audit

| Original concern | Current assessment |
|---|---|
| Eligibility and missing salary surfaced late | Dashboard has roster and salary structure checks. HTML relies on preset ineligibility flags. Test an eligible employee whose salary record disappears after selection. |
| Included, excluded and attention states | Dashboard offers stronger review context. Retain filtered bulk selection and show how many selected employees are outside the filter. |
| Ambiguous actions and processing feedback | Both offer staged review. HTML labels the next action clearly. Its passed count needs correction. Neither source exercise establishes performance or recovery from a server timeout. |
| Financial context before approval | Both expose totals. Dashboard retains stronger revision evidence. Require employee details for every actionable approval. |
| Approval ownership | HTML shows a named owner and due date. Dashboard excludes preparers. Combine these and define reassignment when no independent reviewer is available. |
| Generation, external payment and locking | The later flow spec places transfers outside APTCORE. Both distinguish finalization from payment. HTML stops before document generation. Separate external payment recording remains a product decision. Never infer Paid from Finalized. |

## 5. Proposed flow and acceptance criteria

1. **Setup** — Suggest an available month and group. Show working days, pay date, reviewer and approval deadline. Reject overlapping runs and permit safe pre-submission changes.
2. **Employees** — Show included, excluded and attention counts. Display why a blocked person cannot be selected and where to fix the source record.
3. **Prepare** — Trial one screen with Attendance and Salary changes tabs. Keep independent issue counts, source coverage, reasons and previous values. Preserve both sets of edits on save and resume.
4. **Validate** — Link every issue to the employee and field. Block critical errors. Invalidate acknowledgement when the underlying figures change.
5. **Review and submit** — Reconcile employees and amounts, show excluded people and changes, confirm warnings and route an immutable version to an independent reviewer.
6. **After submission** — Checker approves or returns with reasons. Maker finalizes only the approved version. Employee opens their own payslip. Keep transfer status separate.

**Release order** — First preserve calculations, nonpositive-net blocking, approval independence, immutable versions and payslip delivery. Then improve dates, draft recovery and validation evidence. Finally compare the five-stage design with the current six-stage design.

**Usability test** — Give makers the same clean run and an exception run in counterbalanced order. Include a hidden filtered employee, half-day absence, own-pay adjustment, wrong group and checker return. Measure completion time, missed changes, backtracking and independent completion. Adopt the shorter design only if it reduces effort without adding omissions or changing any reconciled figure.

**Heuristic scores** — Dashboard **8/10** for the tested scope, with remaining gaps around reviewer availability and post-finalization correction guidance. Standalone **4/10** as a replacement, driven by calculation and validation differences, review evidence and incomplete delivery. These scores summarize severity, not measured success rates. A 10/10 target requires closing those gaps and repeating the maker, checker and employee scenarios with matching totals, accessible recovery and no unresolved critical issues.
