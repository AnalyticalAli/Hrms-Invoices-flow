/* Employee time only. No payroll or client-billing side effects. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TimeCore = api;
})(globalThis, function () {
  'use strict';

  const STATUSES = {
    empty: ['Not Started', 'neutral', 'file'], draft: ['Draft', 'neutral', 'edit'],
    pending: ['Pending Approval', 'pending', 'clock'], approved: ['Approved', 'success', 'check'],
    returned: ['Returned for Correction', 'warning', 'alert'], locked: ['Locked', 'violet', 'lock']
  };
  const projects = [
    { id: 'ops', name: 'Finance Operations', tasks: [{ id: 'recon', name: 'Reconciliation' }, { id: 'review', name: 'Monthly reporting' }] },
    { id: 'platform', name: 'APTCORE Platform', tasks: [{ id: 'build', name: 'Implementation' }, { id: 'qa', name: 'Quality assurance' }] },
    { id: 'people', name: 'People Operations', tasks: [{ id: 'support', name: 'Employee support' }, { id: 'onboard', name: 'Onboarding' }] },
    { id: 'internal', name: 'Internal Operations', tasks: [{ id: 'planning', name: 'Planning & meetings' }, { id: 'training', name: 'Training' }] }
  ];
  const ACTORS = [
    { id: 'employee', employee: 'E-1114', role: 'employee', label: 'Employee' },
    { id: 'manager', employee: 'E-1120', role: 'manager', label: 'Manager' },
    { id: 'hr', employee: 'E-1108', role: 'hr', label: 'HR administrator' },
    { id: 'unassigned', employee: 'E-1190', role: 'employee', label: 'Employee · no assignments' }
  ];
  const actor = id => ACTORS.find(a => a.id === id);
  const pad = x => String(x).padStart(2, '0');
  const today = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const utc = date => new Date(date + 'T00:00:00Z');
  const iso = date => date.toISOString().slice(0, 10);
  const validDate = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(+utc(date)) && iso(utc(date)) === date;
  const plus = (date, n) => iso(new Date(+utc(date) + n * 86400000));
  const weekday = date => (utc(date).getUTCDay() + 6) % 7;
  const week = date => plus(date, -weekday(date));
  const span = (start, end) => validDate(start) && validDate(end) ? Math.round((utc(end) - utc(start)) / 86400000) + 1 : 0;
  const dates = (start, end) => {
    const n = span(start, end);
    return n > 0 && n <= 366 ? Array.from({ length: n }, (_, i) => plus(start, i)) : [];
  };
  const monthStart = date => date.slice(0, 7) + '-01';
  const shiftMonth = (date, n) => {
    const d = utc(monthStart(date));
    d.setUTCMonth(d.getUTCMonth() + n);
    return iso(d);
  };
  const monthEnd = date => plus(shiftMonth(date, 1), -1);
  const keyOf = (employee, date) => `${employee}|${date}`;
  const entries = d => d?.entries || [];
  const total = es => es.reduce((n, e) => n + e.minutes, 0);
  const status = d => d?.status || 'empty';
  const editable = d => ['empty', 'draft', 'returned'].includes(status(d));
  const duration = m => m == null ? '—' : !m ? '0h' : `${m >= 60 ? `${Math.floor(m / 60)}h` : ''}${m % 60 ? `${m >= 60 ? ' ' : ''}${m % 60}m` : ''}`;
  const project = (db, id) => db.projects.find(p => p.id === id);
  const task = (db, p, id) => project(db, p)?.tasks.find(t => t.id === id);
  const options = (db, employee) => db.projects.filter(p => p.active !== false).map(p => ({
    ...p, tasks: p.tasks.filter(t => t.active !== false && db.people[employee]?.assignments[p.id]?.includes(t.id))
  })).filter(p => p.tasks.length);
  const assigned = (db, employee, p, t) => options(db, employee).some(x => x.id === p && x.tasks.some(y => y.id === t));
  const getDay = (db, employee, date) => db.days[keyOf(employee, date)];
  const isManager = (a, db, employee) => !!a && a.role === 'manager' && a.employee !== employee && db.people[employee]?.manager === a.employee;
  const canReport = a => a?.role === 'hr';
  const canOpenDay = (a, db, employee) => a?.employee === employee || isManager(a, db, employee) || canReport(a);

  function schedule(db, employee, date, profile) {
    const person = db.people[employee], weekend = weekday(date) >= 5;
    if (profile?.joinDate && date < profile.joinDate) return { expected: 0, label: 'Before start date' };
    if (db.holidays[date]) return { expected: 0, label: db.holidays[date], type: 'holiday' };
    if (person?.leave?.[date]) return { expected: 0, label: 'Approved leave', type: 'leave' };
    const expected = person?.schedule?.[weekday(date)] ?? null;
    return { expected, label: weekend ? 'Weekend' : '', type: weekend ? 'weekend' : '' };
  }

  function metrics(db, employee, date, asOf, profile) {
    const day = getDay(db, employee, date), { expected, label, type } = schedule(db, employee, date, profile);
    const logged = total(entries(day));
    const missing = expected === null || date > asOf ? null : Math.max(0, expected - logged);
    const overtime = expected === null ? null : Math.max(0, logged - expected);
    const exceptions = [
      ...(missing && (date < asOf || ['pending', 'approved', 'locked'].includes(status(day))) ? ['missing'] : []),
      ...(overtime ? ['overtime'] : []),
      ...(logged && ['holiday', 'leave'].includes(type) ? [type] : []),
      ...(status(day) === 'returned' ? ['returned'] : []),
      ...(expected === null ? ['noSchedule'] : [])
    ];
    return { day, date, expected, label, type, logged, missing, overtime, exceptions,
      approved: ['approved', 'locked'].includes(status(day)) ? logged : 0,
      pending: status(day) === 'pending' ? logged : 0 };
  }

  function aggregate(rows) {
    return Object.fromEntries(['expected', 'logged', 'approved', 'pending', 'missing', 'overtime'].map(k => [
      k, rows.some(r => r[k] == null) ? null : rows.reduce((n, r) => n + r[k], 0)
    ]));
  }

  function fail(message) { throw new Error(message); }
  function dateError(a, db, employee, date, asOf, profile) {
    if (!a || a.employee !== employee) return 'Switch to the employee who owns this timesheet.';
    if (!validDate(date)) return 'Choose a valid entry date.';
    if (date > asOf) return 'Choose today or an earlier date.';
    if (profile?.joinDate && date < profile.joinDate) return 'Choose a date on or after the employee’s start date.';
    if (!editable(getDay(db, employee, date))) return 'This day is read-only while pending approval or after approval.';
    return '';
  }
  const sameEntry = (a, b) => a.project === b.project && a.task === b.task && a.minutes === b.minutes &&
    (a.description || '').trim().toLowerCase() === (b.description || '').trim().toLowerCase();
  function validateEntry(a, db, employee, date, e, asOf, profile, id) {
    const errors = {};
    const problem = dateError(a, db, employee, date, asOf, profile);
    if (problem) errors.date = problem;
    if (!e.project) errors.project = 'Choose a project.';
    if (!assigned(db, employee, e.project, e.task)) errors.task = 'Choose an assigned task for this project.';
    const existing = entries(getDay(db, employee, date)).filter(x => x.id !== id);
    if (!Number.isInteger(e.minutes) || e.minutes <= 0) errors.duration = 'Enter a duration greater than zero.';
    else if (e.minutes + total(existing) > 1440) errors.duration = 'Total time cannot exceed 24 hours in one day.';
    if (typeof e.description !== 'string' || e.description.length > 1000) errors.description = 'Keep work notes within 1,000 characters.';
    else if (db.policy?.requireDescription && !e.description.trim()) errors.description = 'Describe the work before saving.';
    if (!Object.keys(errors).length && existing.some(x => sameEntry(e, x))) errors.duration = 'An identical entry already exists. Edit it or add a distinct work note.';
    return errors;
  }
  function saveEntry(a, db, { employee, date, entry, from = date, id }, asOf, profile) {
    const old = getDay(db, employee, from);
    if (id) {
      const problem = dateError(a, db, employee, from, asOf, profile);
      if (problem) fail(problem);
      if (!entries(old).some(e => e.id === id)) fail('That entry no longer exists.');
    }
    const errors = validateEntry(a, db, employee, date, entry, asOf, profile, id);
    if (Object.keys(errors).length) fail(Object.values(errors)[0]);
    const target = getDay(db, employee, date) || { employee, date, status: 'draft', entries: [], history: [] };
    const clean = { project: entry.project, task: entry.task, minutes: entry.minutes,
      description: entry.description.trim(), id: id || `time-${db.sequence++}` };
    if (id && from !== date) removeEntry(a, db, employee, from, id, asOf, profile);
    target.entries = [...entries(target).filter(e => e.id !== id), clean];
    db.days[keyOf(employee, date)] = target;
    return clean;
  }
  function removeEntry(a, db, employee, date, id, asOf, profile) {
    const problem = dateError(a, db, employee, date, asOf, profile);
    if (problem) fail(problem);
    const d = getDay(db, employee, date);
    if (!entries(d).some(e => e.id === id)) fail('That entry no longer exists.');
    d.entries = d.entries.filter(e => e.id !== id);
    if (!d.entries.length && d.status === 'draft') delete db.days[keyOf(employee, date)];
  }

  function copy(a, db, employee, targets, offset, asOf, profile) {
    if (a?.employee !== employee) fail('You can only copy your own entries.');
    const sources = [...new Set(targets)].map(date => [date, entries(getDay(db, employee, plus(date, offset)))]);
    let copied = 0, skipped = 0;
    for (const [date, es] of sources) {
      const current = getDay(db, employee, date);
      if (current?.status === 'returned' || dateError(a, db, employee, date, asOf, profile)) { skipped += es.length; continue; }
      // Fill only empty project/task slots. Copy all distinct entries from a source slot once.
      const group = e => `${e.project}|${e.task}`;
      const occupied = new Set(entries(current).map(group));
      for (const e of es) {
        if (occupied.has(group(e)) || Object.keys(validateEntry(a, db, employee, date, e, asOf, profile)).length) { skipped++; continue; }
        saveEntry(a, db, { employee, date, entry: e }, asOf, profile);
        copied++;
      }
    }
    return { copied, skipped };
  }
  function submissionError(a, db, employee, date, asOf, profile) {
    const d = getDay(db, employee, date);
    return dateError(a, db, employee, date, asOf, profile) ||
      (!entries(d).length ? 'Log some time before submitting.' :
        entries(d).map(e => Object.values(validateEntry(a, db, employee, date, e, asOf, profile, e.id))[0]).find(Boolean) || '');
  }
  function submit(a, db, employee, selected, asOf, profile, at = new Date().toISOString()) {
    const ds = [...new Set(selected)];
    if (!ds.length) fail('Select at least one day to submit.');
    for (const date of ds) {
      const error = submissionError(a, db, employee, date, asOf, profile);
      if (error) fail(`${date}: ${error}`);
    }
    for (const date of ds) {
      const d = getDay(db, employee, date);
      const action = d.status === 'returned' ? 'Resubmitted' : 'Submitted';
      d.status = 'pending';
      d.submitted = at;
      d.history.push({ action, at, by: a.employee, entries: d.entries.map(e => ({ ...e })) });
    }
    return ds.length;
  }
  function canBulk(a, db, d, asOf, profile) {
    return d?.status === 'pending' && isManager(a, db, d.employee) &&
      !metrics(db, d.employee, d.date, asOf, profile).exceptions.length &&
      !d.history.some(e => e.action === 'Returned');
  }
  function review(a, db, keys, decision, reason, asOf, employeeById, { bulk = false, at = new Date().toISOString() } = {}) {
    const selected = [...new Set(keys)].map(k => db.days[k]);
    if (!selected.length) fail('Select a submission.');
    if (!['approved', 'returned'].includes(decision) || (bulk && decision !== 'approved') || (!bulk && selected.length !== 1)) fail('Choose a valid review action.');
    reason = String(reason || '').trim();
    if (decision === 'returned' && (!reason || reason.length > 1000)) fail('Enter a correction reason within 1,000 characters.');
    for (const d of selected) {
      if (!d || !isManager(a, db, d.employee)) fail('You can only review your direct reports.');
      if (d.status !== 'pending') fail('A selected submission is no longer pending. Refresh your selection.');
      if (bulk && !canBulk(a, db, d, asOf, employeeById(d.employee))) fail('An exception or resubmission must be reviewed individually.');
    }
    for (const d of selected) {
      d.status = decision;
      d.history.push({ action: decision === 'approved' ? 'Approved' : 'Returned', at, by: a.employee,
        ...(decision === 'returned' ? { reason } : {}) });
    }
    return selected.length;
  }

  function seed(asOf) {
    const full = [480, 480, 480, 480, 480, 0, 0], part = [240, 240, 240, 240, 240, 0, 0];
    const prev = plus(week(asOf), -7), older = plus(prev, -7);
    const people = {
      'E-1042': { manager: 'E-1120', schedule: full, assignments: { platform: ['build', 'qa'], internal: ['planning'] } },
      'E-1048': { manager: 'E-1120', schedule: full, assignments: { platform: ['build', 'qa'] }, leave: { [plus(prev, 4)]: true } },
      'E-1102': { manager: 'E-1120', schedule: full, assignments: { platform: ['qa'] } },
      'E-1108': { schedule: full, assignments: { people: ['support', 'onboard'] } },
      'E-1114': { manager: 'E-1120', schedule: full, assignments: { ops: ['recon', 'review'], internal: ['planning', 'training'] } },
      'E-1120': { manager: 'E-1108', schedule: full, assignments: { platform: ['build', 'qa'], internal: ['planning'] } },
      'E-1190': { manager: 'E-1108', schedule: full, assignments: {} },
      'E-1195': { manager: 'E-1120', schedule: full, assignments: { ops: ['recon', 'review'] } },
      'E-1301': { manager: 'E-1120', schedule: part, assignments: { platform: ['qa'] } },
      'E-1302': { manager: 'E-1108', schedule: part, assignments: { people: ['onboard'] } }
    };
    const db = { v: 1, sequence: 1, policy: { requireDescription: false }, projects, people,
      holidays: { [plus(older, 4)]: 'Sample public holiday' }, days: {} };
    function sample(employee, date, state, items, reason) {
      const es = items.map(([project, task, minutes, description]) => ({
        id: `time-${db.sequence++}`, project, task, minutes, description
      }));
      const at = date + 'T08:30:00.000Z';
      const history = state === 'draft' ? [] : [{ action: 'Submitted', at, by: employee, entries: es.map(e => ({ ...e })) }];
      if (state === 'approved' || state === 'returned') history.push({
        action: state === 'returned' ? 'Returned' : 'Approved', at: date + 'T10:00:00.000Z',
        by: people[employee].manager, ...(reason ? { reason } : {})
      });
      db.days[keyOf(employee, date)] = { employee, date, status: state, entries: es, history,
        ...(history.length ? { submitted: at } : {}) };
    }
    const fin = [['ops', 'recon', 300, 'Matched ledger transactions.'], ['ops', 'review', 180, 'Prepared the monthly variance notes.']];
    for (let i = 0; i < 5; i++) sample('E-1114', plus(prev, i), ['approved', 'returned', 'pending', 'approved', 'approved'][i], fin,
      i === 1 ? 'Reconciliation: note which ledger batches were reviewed and confirm the duration.' : '');
    sample('E-1114', asOf, 'draft', [['ops', 'recon', 150, 'Reviewed payment exceptions.'], ['internal', 'planning', 60, 'Weekly planning.']]);
    for (let i = 0; i < 4; i++) {
      sample('E-1042', plus(prev, i), 'pending', [['platform', 'build', 480, 'Implemented the internal workflow.']]);
      sample('E-1048', plus(prev, i), 'pending', [['platform', 'qa', 480, 'Validated regression cases.']]);
    }
    sample('E-1102', plus(older, 1), 'pending', [['platform', 'qa', 570, 'Completed release verification and follow-up checks.']]);
    sample('E-1301', plus(prev, 2), 'pending', [['platform', 'qa', 240, 'Updated the test checklist.']]);
    sample('E-1042', plus(older, 3), 'pending', [['platform', 'build', 480, 'Reviewed technical requirements.']]);
    return db;
  }

  return { STATUSES, ACTORS, actor, today, utc, validDate, plus, weekday, week, dates, span, monthStart, shiftMonth,
    monthEnd, keyOf, entries, total, status, editable, duration, project, task, options, assigned, getDay, isManager,
    canReport, canOpenDay, schedule, metrics, aggregate, dateError, validateEntry, saveEntry, removeEntry, copy,
    submissionError, submit, canBulk, review, seed };
});
