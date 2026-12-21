# Employee Timesheets — audit and implementation

## Application audit

This checkout is a static HTML/CSS/JavaScript prototype. `index.html` owns hash routing, navigation, shared UI and session persistence. Payroll is a modular domain (`scripts/payroll-core.js`, `scripts/payroll.js`). Employee Timesheets is a separate modular domain (`scripts/timesheet-core.js`, `scripts/timesheets.js`, `scripts/timesheet-review.js`, `scripts/timesheets.css`) mounted in the same shell.

Invoice `#/timesheets` remains consultant billing proof. Employee Timesheets uses `#/employee-time`, `#/employee-time-approvals` and `#/employee-time-reports`. `#/module?name=Timesheets` redirects to My Timesheets.

No React/Tailwind runtime is installed. Shared helpers reused by Timesheets include `pageHead`, `btn`, `field`, `inp`, `sel`, `ta`, `badge`, `emptyState`, `alertBox`, `toast`, `confirmBox`, `openModal`, `openDrawer` and `pager`.

### Implementation checklist

- **Already implemented:** shared shell, breadcrumbs, buttons, forms, badges, tables, drawers, dialogs, toasts, payroll employee identity/department/join date, invoice consultant timesheets as a separate model.
- **Implemented in this module:** weekly and daily employee entry, draft save, daily submission, manager queue, return/resubmit, HR workforce reports, calendar drill-down, CSV/Excel/print exports, role-scoped permissions, exception indicators, copy previous day/week, hours-and-minutes entry.
- **Requires business-rule verification:** description policy, delegated approvals, approved-entry amendments, payroll/billing lock sources, live Attendance/Time Off/Tasks authority.

### Integration findings

- Employee Management, Tasks & Projects, Attendance and Time Off remain stub routes. Timesheet assignments, schedules, leave and holidays are module seed data because those live sources are absent.
- Payroll employees are reused read-only for identity. Payroll LOP and invoice consultant hours are independent and are not changed by employee timesheet approval.
- Locked status exists in the lifecycle but is never set, because no payroll or billing lock source is connected.

## Current routes and personas

| Route | Intention | Access |
|-------|-----------|--------|
| `#/employee-time` | Record working hours | Own timesheet |
| `#/employee-time-approvals` | Review and approve working hours | Manager of direct reports |
| `#/employee-time-reports` | Monitor workforce time and exceptions | HR administrator |

Prototype personas: employee E-1114 Jabez, manager E-1120 Manikanta, HR E-1108 Ganesh, unassigned E-1190 Sweety.

## Business rules preserved

- Daily submission and daily approval. A weekly grid does not convert approval to weekly.
- Duration stored as integer minutes. UI accepts hours and minutes, and weekly cells accept `H:MM`.
- Descriptions are optional unless `policy.requireDescription` is true.
- Overtime is a warning, not a hard block. The hard daily cap is 24 hours.
- Bulk approval excludes exceptions and resubmissions. Domain logic enforces eligibility.
- Copied entries stay editable drafts and skip occupied project/task slots.

## Unresolved requirements

- Whether descriptions are mandatory by organizational policy.
- Delegated approvals.
- Amendments after approval.
- Payroll period locks and finalized billing periods.
- Attendance, leave, holiday and project assignment as live authorities.
- Any future use of approved employee hours in payroll or invoicing. No automatic salary or billing changes were introduced.
