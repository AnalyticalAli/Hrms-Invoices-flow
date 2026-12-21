/* Employee Timesheets — weekly/daily workspace and shared timesheet UI. */
const TimeUI = (() => {
  'use strict';
  const T = window.TimeCore;
  const paths = ['employee-time', 'employee-time-approvals', 'employee-time-reports'];
  const titles = ['My Timesheets', 'Employee Approvals', 'Employee Reports'];
  const asOf = () => T.today();
  const employee = id => S.data.payroll?.employees.find(p => p.id === id);
  const db = () => S.data.employeeTimesheets;
  const available = () => db()?.v === 1 && db().days && db().people && Array.isArray(db().projects) && db().holidays;
  const state = () => (S.ui.employeeTime ||= { actor: 'employee', date: asOf(), view: '', pins: {} });
  const actor = () => T.actor(state().actor) || T.actor('employee');
  const own = () => actor().employee;
  const entries = d => T.entries(d);
  const selectedDate = () => T.validDate(state().date) ? state().date : asOf();
  const format = T.duration;
  const signed = n => n == null ? '—' : n === 0 ? '0h' : (n < 0 ? '−' : '+') + format(Math.abs(n));
  const period = (start, end) => `${fmtDs(start)} – ${fmtD(end)}`;
  const shortDay = date => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][T.weekday(date)];
  const displayName = id => employee(id)?.name || id;
  const projectName = id => T.project(db(), id)?.name || id;
  const taskName = (p, t) => T.task(db(), p, t)?.name || t;
  const measure = (id, date) => T.metrics(db(), id, date, asOf(), employee(id));
  const canEdit = date => !T.dateError(actor(), db(), own(), date, asOf(), employee(own()));
  const activeOptions = () => T.options(db(), own());
  const exceptions = {
    missing: ['Missing hours', 'warning'], overtime: ['Overtime', 'info'],
    holiday: ['Holiday work', 'info'], leave: ['Work on leave', 'warning'],
    returned: ['Returned', 'warning'], noSchedule: ['Schedule unavailable', 'neutral']
  };
  const statusLabel = s => (T.STATUSES[s] || T.STATUSES.empty)[0];
  const statusBadge = s => {
    const [label, tone, icon] = T.STATUSES[s] || T.STATUSES.empty;
    return `<span class="badge b-${tone} ts-badge">${ic(icon, 14, 2)}${esc(label)}</span>`;
  };
  const exceptionBadges = xs => xs.map(k => badge(...exceptions[k])).join('');
  const metricStrip = (items, label) => `<dl class="ts-metrics" aria-label="${esc(label)}">${items.map(([name, value, note]) =>
    `<div><dt>${esc(name)}</dt><dd>${value}</dd>${note ? `<small>${esc(note)}</small>` : ''}</div>`).join('')}</dl>`;
  const eye = (action, key, label) => btn('View details', { act: action, a: key, aria: label, cls: 'btn-sm', iconR: 'chevR' });
  const lastReturn = d => d?.history.filter(x => x.action === 'Returned').at(-1);
  const mode = () => state().view || (window.innerWidth < 720 ? 'daily' : 'weekly');
  const submitButton = () => btn('Review & Submit', { act: 'openTimeSubmit', cls: 'btn-primary', icon: 'check' });
  const addButton = (date, cls = '') => btn('Add time entry', { act: 'openTimeEntry', a: date, icon: 'plus', cls });
  const inputPath = 'ui.modal.f.';
  const inline = new Map();
  let writeProblem = '';

  function banner() {
    return writeProblem ? alertBox('danger', 'alert', `<span>${esc(writeProblem)}</span>${btn('Retry storage', { act: 'timeRetry', cls: 'btn-sm' })}`) : '';
  }
  function assignDb() {
    if (S.data.employeeTimesheets == null) S.data.employeeTimesheets = T.seed(asOf());
  }
  function mutate(operation) {
    if (!available()) throw new Error('Timesheet data is unavailable.');
    const previous = db(), next = structuredClone(previous);
    const result = operation(next);
    S.data.employeeTimesheets = next;
    try { saveSession(); }
    catch {
      S.data.employeeTimesheets = previous;
      writeProblem = 'Changes could not be saved in this browser session. Keep this tab open and retry.';
      throw new Error(writeProblem);
    }
    writeProblem = '';
    return result;
  }
  function perform(operation, success, after) {
    try {
      const result = mutate(operation);
      if (after) after(result);
      if (success) toast(typeof success === 'function' ? success(result) : success);
      render();
      return true;
    } catch (e) {
      toast(e.message, 'danger');
      render();
      return false;
    }
  }
  function demoRole() {
    return `<div class="ts-role">${field('Prototype role', sel('ts-actor', 'ui.employeeTime.actor', actor().id,
      T.ACTORS.map(a => [a.id, `${a.label} · ${displayName(a.employee)}`])), { for: 'ts-actor' })}</div>`;
  }
  function screen(title, subtitle, actions, content) {
    assignDb();
    return `<div class="page ts-page">${pageHead(title, esc(subtitle), `${actions || ''}${demoRole()}`).replace('<h1 ', '<h1 tabindex="-1" ')}
      ${banner()}${available() ? content() : `<section class="card">${emptyState('Timesheet data unavailable',
        'The saved timesheet data could not be read. Retry, or contact your administrator if this continues.',
        btn('Retry', { act: 'timeRetry' }), 'neutral')}</section>`}</div>`;
  }
  function denied() {
    return `<section class="card">${emptyState('You don’t have access to this workspace',
      'Use My Timesheets to manage your own time. To review or report on other employees, ask your administrator for access. Use the prototype role control to test other roles.',
      `<a class="btn" href="#/${paths[0]}">Go to My Timesheets</a>`, 'neutral')}</section>`;
  }

  const pairKey = (p, t) => `${p}|${t}`;
  const cellKey = (date, p, t) => `${own()}|${date}|${p}|${t}`;
  const pendingInputs = ds => [...inline].filter(([key]) => {
    const [id, date] = key.split('|');
    return id === own() && (!ds || ds.includes(date));
  });
  const cellId = (date, p, t) => `ts-cell-${date}-${p}-${t}`;
  function normalizedInput(minutes) {
    return minutes ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}` : '';
  }
  function parseInline(value) {
    const m = /^(\d{1,2})(?::([0-5]\d))?$/.exec(value.trim());
    if (!m || (+m[1] * 60 + +(m[2] || 0)) <= 0) throw new Error('Use hours and minutes, such as 2:30.');
    return +m[1] * 60 + +(m[2] || 0);
  }
  function flushPairs(next, pairs) {
    for (const [key, draft] of pairs) {
      const [, date, p, t] = key.split('|');
      const found = entries(T.getDay(next, own(), date)).filter(x => x.project === p && x.task === t);
      if (found.length > 1) throw new Error('Open the cell details to edit individual entries.');
      const minutes = parseInline(draft.value);
      T.saveEntry(actor(), next, { employee: own(), date, id: found[0]?.id,
        entry: { project: p, task: t, minutes, description: found[0]?.description || '' } }, asOf(), employee(own()));
    }
  }
  function retainPending(dates, callback) {
    const edits = pendingInputs(dates);
    if (!edits.length) { callback?.(); return true; }
    try {
      mutate(next => flushPairs(next, edits));
      for (const [k] of edits) inline.delete(k);
      callback?.();
      return true;
    } catch (e) {
      toast(e.message + ' Fix the highlighted entry or press Escape in its cell to discard the edit.', 'danger');
      return false;
    }
  }

  function weekNav(date, start, end) {
    return `<section class="ts-weekbar" aria-label="Timesheet period">
      <div class="row wrap ts-tools">
        <div class="ts-weekstep row">
          ${btn('', { act: 'timeShift', a: -7, aria: 'Previous week', icon: 'chevL', cls: 'btn-ghost' })}
          <strong>${esc(period(start, end))}</strong>
          ${btn('', { act: 'timeShift', a: 7, aria: 'Next week', icon: 'chevR', cls: 'btn-ghost' })}
        </div>
        ${btn('This week', { act: 'timeToday', cls: 'btn-sm', icon: 'calendar' })}
        <label class="sr-only" for="ts-jump">Jump to date</label>${inp('ts-jump', 'ui.employeeTime.date', date, { type: 'date', live: 'change' })}
      </div>
      <div class="ts-toggle" role="group" aria-label="Timesheet layout">
        ${['weekly', 'daily'].map(v => `<button type="button" class="btn btn-ghost" data-act="timeView" data-a="${v}" aria-pressed="${v === mode()}">
          ${ic(v === 'weekly' ? 'grid' : 'list', 16, 2)}${v === 'weekly' ? 'Weekly' : 'Daily'}</button>`).join('')}
      </div>
    </section>`;
  }
  function weekSummary(rows) {
    const sums = T.aggregate(rows);
    const remaining = rows.some(x => x.expected == null) ? null : rows.reduce((n, d) => n + Math.max(0, d.expected - d.logged), 0);
    const active = [...new Set(rows.filter(r => r.logged || r.day?.status === 'returned').map(r => T.status(r.day)))];
    const pct = sums.expected ? Math.min(100, Math.round((sums.logged / sums.expected) * 100)) : null;
    return `${metricStrip([
      ['Expected', format(sums.expected), sums.expected == null ? 'Schedule unavailable' : 'Scheduled this week'],
      ['Logged', format(sums.logged)], ['Remaining', format(remaining), 'Unlogged scheduled hours this week'],
      ['Pending approval', format(sums.pending)], ['Approved', format(sums.approved)],
      ['Week status', active.length < 2 ? statusBadge(active[0]) : badge('Mixed statuses', 'neutral'), 'Approval is per day']
    ], 'Weekly summary')}${pct == null ? '' : `<div class="ts-progress-wrap">
      <div class="ts-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${sums.expected}" aria-valuenow="${Math.min(sums.logged, sums.expected)}"
        aria-label="Logged ${esc(format(sums.logged))} of ${esc(format(sums.expected))} expected hours">
        <span style="width:${pct}%"></span></div>
      <p>${pct}% of expected hours logged</p></div>`}`;
  }
  const layout = (title, text, controls, content, footer) => `<section class="card ts-workspace" aria-label="${esc(title)}">
    <header class="ts-panelhead"><div><h2 class="section-t">${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}</div>
    <div class="row wrap ts-tools">${controls || ''}</div></header>${content}${footer || ''}</section>`;
  function dayButton(date, text, focused = false) {
    return `<button type="button" class="btn btn-ghost ts-daylink" data-act="timeDay" data-a="${date}"
      ${focused ? 'aria-pressed="true"' : ''} aria-label="${esc(`${text}, ${fmtD(date)}`)}">${esc(text)}</button>`;
  }
  function dayHint(row) {
    const { date, label, logged, expected, missing, overtime, day } = row;
    if (day?.status === 'returned') return '<span class="ts-flag warning">Returned</span>';
    if (overtime) return `<span class="ts-flag info">+${format(overtime)} over</span>`;
    if (missing && date < asOf()) return `<span class="ts-flag warning">${format(missing)} missing</span>`;
    if (label) return `<span class="small muted">${esc(label)}</span>`;
    if (logged) return `<span class="small muted">${esc(statusLabel(T.status(day)))}</span>`;
    return `<span class="small muted">${expected == null ? 'No schedule' : date > asOf() ? 'Upcoming' : 'Not started'}</span>`;
  }
  function timeCell(row, p, t, ri, ci) {
    const { date, day } = row;
    const es = entries(day).filter(e => e.project === p && e.task === t);
    const editing = canEdit(date) && T.assigned(db(), own(), p, t) && es.length < 2;
    const label = `${projectName(p)}, ${taskName(p, t)}, ${shortDay(date)} ${fmtD(date)}`;
    const pending = inline.get(cellKey(date, p, t));
    const id = cellId(date, p, t);
    const detail = es.length || editing ? btn(editing ? '' : `${format(T.total(es))}${es.length > 1 ? ` · ${es.length}` : ''}`,
      { act: 'openTimeCell', a: date, b: pairKey(p, t), cls: 'btn-ghost ts-cell-detail', icon: editing ? (es.length ? 'file' : 'plus') : '',
        aria: `${es.length ? `View ${es.length} ${es.length === 1 ? 'entry' : 'entries'}` : 'Add entry'} for ${label}` }) : '<span aria-label="No entries">—</span>';
    const input = editing ? `<input class="input ts-cell-entry${pending?.error ? ' invalid' : ''}" id="${id}"
      data-ts-cell="${esc(cellKey(date, p, t))}" data-r="${ri}" data-c="${ci}" value="${esc(pending?.value ?? normalizedInput(T.total(es)))}"
      type="text" inputmode="text" maxlength="5" autocomplete="off" placeholder="–" aria-label="${esc(`Duration, ${label}`)}"
      aria-describedby="ts-grid-help${pending?.error ? ` ${id}-error` : ''}" ${pending?.error ? 'aria-invalid="true"' : ''}>` : '';
    return `<td class="${date === asOf() ? 'ts-current' : row.type === 'weekend' ? 'ts-weekend' : ''}">
      <div class="ts-cell-control">${input}${detail}</div>
      ${pending?.error ? `<span class="ts-cell-error" id="${id}-error">${esc(pending.error)}</span>` : ''}</td>`;
  }
  function grid(rows) {
    const found = new Map((state().pins[own()] || []).map(x => [x, []]));
    for (const r of rows) for (const e of entries(r.day)) {
      const key = pairKey(e.project, e.task);
      if (!found.has(key)) found.set(key, []);
      found.get(key).push(e);
    }
    const groups = new Map();
    for (const [key, es] of found) {
      const [p, task] = key.split('|');
      if (!groups.has(p)) groups.set(p, []);
      groups.get(p).push({ task, es });
    }
    let ri = 0;
    const body = [...groups].sort(([a], [b]) => projectName(a).localeCompare(projectName(b))).map(([p, tasks]) => `<tr class="ts-group"><th scope="row" colspan="8"><span class="row">${ic('folder', 16)}${esc(projectName(p))}</span></th>
      <td class="tnum">${format(T.total(tasks.flatMap(x => x.es)))}</td></tr>${tasks.map(({ task, es }) => {
      const i = ri++;
      return `<tr><th scope="row" class="ts-task">${esc(taskName(p, task))}
        ${!es.length ? btn('', { act: 'timeUnpin', a: pairKey(p, task), icon: 'x', cls: 'btn-ghost',
          aria: `Remove ${taskName(p, task)} row` }) : ''}</th>
        ${rows.map((r, c) => timeCell(r, p, task, i, c)).join('')}<td class="tnum">${format(T.total(es))}</td></tr>`;
    }).join('')}`).join('');
    return `${!found.size ? emptyState('No entries this week', 'Add a project and task row to record time, or move to another week.',
      btn('Add project / task', { act: 'openTimeRow', icon: 'plus', disabled: !activeOptions().length }), 'neutral') : ''}
      <div class="tbl-wrap ts-grid-scroll" id="ts-grid-scroll" data-keep-scroll-x role="region" aria-label="Weekly time entry grid, scrollable">
      <table class="tbl ts-grid"><caption class="sr-only">Weekly durations by project, task and day</caption>
      <thead><tr><th scope="col">Project / Task</th>${rows.map(r => `<th scope="col" ${r.date === asOf() ? 'class="ts-current"' : ''}>
        ${dayButton(r.date, `${shortDay(r.date)} ${Number(r.date.slice(-2))}`)}<span class="small muted">${esc(r.date === asOf() ? 'Today' : r.label || '')}</span></th>`).join('')}
      <th scope="col">Total</th></tr></thead><tbody>${body}</tbody><tfoot><tr><th scope="row">Daily total</th>
        ${rows.map(r => `<td class="tnum ${r.date === asOf() ? 'ts-current' : ''}"><strong>${format(r.logged)}</strong>${dayHint(r)}</td>`).join('')}
        <td class="tnum"><strong>${format(rows.reduce((n, r) => n + r.logged, 0))}</strong></td></tr></tfoot></table></div>`;
  }
  function entryList(es, date, { edit = false, details = true } = {}) {
    if (!es.length) return '<p class="ts-muted-line">No time entries recorded.</p>';
    return `<ul class="ts-entry-list">${es.map(e => `<li><div class="ts-entry-icon" aria-hidden="true">${ic('folder', 18)}</div>
      <div class="ts-entry-name"><strong>${esc(taskName(e.project, e.task))}</strong><span>${esc(projectName(e.project))}</span>
      ${details && e.description ? `<p>${esc(e.description)}</p>` : ''}</div><strong class="tnum">${format(e.minutes)}</strong>
      ${edit ? `<div class="row">${btn('Edit', { act: 'openTimeEntry', a: date, b: e.id, cls: 'btn-sm', aria: `Edit ${taskName(e.project, e.task)}` })}
      ${btn('', { act: 'timeDelete', a: date, b: e.id, cls: 'btn-ghost', icon: 'trash', aria: `Delete ${taskName(e.project, e.task)} entry` })}</div>` : ''}</li>`).join('')}</ul>`;
  }
  function history(d) {
    return d?.history.length ? `<ol class="ts-history">${d.history.slice().reverse().map(e => `<li><strong>${esc(e.action)}</strong>
      <span>${esc(displayName(e.by))} · ${esc(fmtDT(e.at))}</span>${e.reason ? `<p>${esc(e.reason)}</p>` : ''}
      ${e.entries ? `<details><summary>Entries as submitted</summary>${entryList(e.entries, d.date)}</details>` : ''}</li>`).join('')}</ol>`
      : '<p class="ts-muted-line">No submission activity yet.</p>';
  }
  function daily(date, rows) {
    const m = rows.find(r => r.date === date), d = m.day;
    const returned = d?.status === 'returned' && lastReturn(d);
    return `<div class="ts-dates" aria-label="Days in the selected week">${rows.map(r =>
      `<button type="button" class="btn ts-date" data-act="timeDay" data-a="${r.date}" aria-pressed="${r.date === date}"
        aria-label="${esc(`${shortDay(r.date)} ${fmtD(r.date)}, ${format(r.logged)}, ${statusLabel(T.status(r.day))}${r.date === asOf() ? ', today' : ''}`)}">
        <span>${shortDay(r.date)} ${Number(r.date.slice(-2))}</span><strong>${format(r.logged)}</strong>
        <small>${r.date === asOf() ? 'Today' : r.day?.status === 'returned' ? 'Returned' : esc(r.label || '')}</small></button>`).join('')}</div>
    <div class="ts-daybody"><div class="ts-dayheading"><div><h3 class="section-t">${esc(fmtD(date))}</h3>
      <p class="muted small">${format(m.logged)} logged · ${m.expected == null ? 'Schedule unavailable' : `${format(m.expected)} expected`}${m.label ? ` · ${esc(m.label)}` : ''}</p></div>
      <div class="row wrap">${statusBadge(T.status(d))}${exceptionBadges(m.exceptions.filter(k => k !== 'returned'))}</div></div>
      ${returned ? alertBox('warning', 'alert', `<strong>Correction requested</strong><span>${esc(returned.reason)}</span>`) : ''}
      ${entries(d).length ? entryList(entries(d), date, { edit: canEdit(date) }) : emptyState('No time recorded for this day',
        date > asOf() ? 'Choose today or an earlier date to log time.' : activeOptions().length ? 'Log time against one of your assigned tasks.' : 'Contact your administrator to get a project and task assignment.', '', 'neutral')}
      ${d?.history.length ? `<details class="ts-log"><summary>Submission history</summary>${history(d)}</details>` : ''}</div>`;
  }
  function myTimesheets() {
    const date = selectedDate(), start = T.week(date), end = T.plus(start, 6);
    return screen(titles[0], 'Log working time and submit your days for approval.', submitButton(), () => {
      const rows = T.dates(start, end).map(dt => measure(own(), dt));
      const weekly = mode() === 'weekly';
      const returned = rows.filter(r => r.day?.status === 'returned');
      const missingDays = rows.filter(r => r.exceptions.includes('missing'));
      const body = weekly ? grid(rows) : daily(date, rows);
      const controls = `${btn('Copy previous day', { act: 'timeCopy', a: 'day', icon: 'layers', disabled: !activeOptions().length || !canEdit(date) })}
        ${weekly ? btn('Copy previous week', { act: 'timeCopy', a: 'week', icon: 'layers', disabled: !activeOptions().length }) : ''}
        ${weekly ? btn('Add project / task', { act: 'openTimeRow', icon: 'folder', disabled: !activeOptions().length }) : ''}
        ${btn('Add time entry', { act: 'openTimeEntry', a: date <= asOf() ? date : '', icon: 'plus', cls: 'ts-add',
          disabled: !activeOptions().length || (weekly ? !rows.some(r => canEdit(r.date)) : !canEdit(date)) })}`;
      const footer = `<div class="ts-panelfoot"><p id="ts-grid-help">${weekly ? 'Enter H:MM, such as 2:30. Tab moves between controls; Alt + arrow keys move between duration cells.' : 'Saved entries stay in draft until you submit the day.'}</p>
        ${btn('Save draft', { act: 'timeDraft', icon: 'check' })}</div>`;
      return `${weekNav(date, start, end)}${weekSummary(rows)}
        ${!activeOptions().length ? alertBox('warning', 'info', '<strong>No assigned tasks</strong><span>Contact your administrator to request an active project and task assignment. You can still review existing time.</span>') : ''}
        ${returned.length ? alertBox('warning', 'alert', `<strong>${plural(returned.length, 'day')} returned for correction</strong>
          <div class="row wrap">${returned.map(r => btn(fmtDs(r.date), { act: 'timeDay', a: r.date, cls: 'btn-sm', aria: `Review correction for ${fmtD(r.date)}` })).join('')}</div>`) : ''}
        ${missingDays.length ? alertBox('warning', 'alert', `<strong>${plural(missingDays.length, 'past day')} below scheduled hours</strong>
          <div class="row wrap">${missingDays.map(r => btn(`${fmtDs(r.date)} · ${format(r.missing)} missing`, { act: 'timeDay', a: r.date, cls: 'btn-sm', aria: `Review missing hours for ${fmtD(r.date)}` })).join('')}</div>`) : ''}
        ${layout(weekly ? 'Weekly timesheet' : 'Daily timesheet',
          weekly ? 'Entries are saved as drafts as you go. Daily approval stays in place.' : 'Review and edit individual entries.',
          controls, body, footer)}`;
    });
  }

  function picks() {
    const opts = activeOptions();
    const seen = new Map();
    Object.values(db().days).filter(d => d.employee === own()).sort((a, b) => b.date.localeCompare(a.date)).forEach(d => {
      for (const e of entries(d)) if (T.assigned(db(), own(), e.project, e.task)) {
        const key = pairKey(e.project, e.task);
        seen.set(key, (seen.get(key) || 0) + 1);
      }
    });
    return { opts, recent: [...seen].slice(0, 3).map(([k]) => k), frequent: [...seen].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k) };
  }
  function entryPayload(f) {
    const h = String(f.hours ?? ''), m = String(f.minutes ?? '');
    const valid = /^\d{0,2}$/.test(h) && /^\d{0,2}$/.test(m) && +m < 60;
    return { project: f.project, task: f.task, minutes: valid ? +h * 60 + +m : NaN, description: f.description || '' };
  }
  function checkEntry(m) {
    const f = m.f, e = entryPayload(f);
    const errors = T.validateEntry(actor(), db(), own(), f.date, e, asOf(), employee(own()), m.id);
    if (!Number.isFinite(e.minutes)) errors.duration = 'Use whole hours and minutes between 0 and 59.';
    return errors;
  }
  function entryHint(m) {
    const f = m.f;
    if (!T.validDate(f.date)) return 'Choose a date to see its schedule.';
    const { expected, label } = T.schedule(db(), own(), f.date, employee(own()));
    if (expected == null) return 'Expected hours unavailable for this date.';
    const current = T.total(entries(T.getDay(db(), own(), f.date)).filter(e => e.id !== m.id));
    const proposed = entryPayload(f).minutes;
    const now = current + (Number.isFinite(proposed) ? proposed : 0);
    return `${format(Math.max(0, expected - now))} remaining after this entry · ${format(expected)} expected${label ? ` · ${label}` : ''}${now > expected ? ` · ${format(now - expected)} over target (allowed)` : ''}`;
  }
  function mEntry(m) {
    const row = m.type === 'timeRow', f = m.f, err = m.errors || {};
    const { opts, recent, frequent } = picks();
    const q = (f.search || '').trim().toLowerCase();
    const byProject = opts.filter(p => p.name.toLowerCase().includes(q) || p.id === f.project);
    const taskOpts = opts.find(p => p.id === f.project)?.tasks || [];
    const reqDescription = !!db().policy?.requireDescription;
    const suggestions = (keys, title) => keys.length ? `<div class="ts-suggestions"><span>${esc(title)}</span><div class="row wrap">${keys.map(key => {
      const [p, t] = key.split('|');
      return btn(`${projectName(p)} · ${taskName(p, t)}`, { act: 'timePair', a: p, b: t, cls: 'btn-sm' });
    }).join('')}</div></div>` : '';
    return `${head(row ? 'Add project / task row' : m.id ? 'Edit time entry' : 'Add time entry', row ? 'The row is ready for inline time entry.' : '')}
    <form class="ts-entry-form" data-act-submit="${row ? 'timeSaveRow' : 'timeSaveEntry'}" novalidate>
      <div class="modal-body" id="ts-entry-body" data-keep-scroll>${m.problem ? alertBox('danger', 'alert', esc(m.problem)) : ''}
      ${!row ? field('Entry date', inp('ts-entry-date', inputPath + 'date', f.date, { type: 'date', req: true, min: employee(own())?.joinDate, max: asOf(), live: 'change', err: err.date }),
        { for: 'ts-entry-date', req: true, err: err.date }) : ''}
      <div class="ts-form-columns">
      ${field('Project', sel('ts-entry-project', inputPath + 'project', f.project, [['', byProject.length ? 'Choose a project' : 'No matching projects'], ...byProject.map(p => [p.id, p.name])],
        { err: err.project }).replace('<select ', '<select aria-required="true" '), { for: 'ts-entry-project', req: true, err: err.project })}
      ${field('Task', sel('ts-entry-task', inputPath + 'task', f.task, [['', f.project ? 'Choose an assigned task' : 'Choose a project first'], ...taskOpts.map(t => [t.id, t.name])],
        { err: err.task, disabled: !f.project }).replace('<select ', '<select aria-required="true" '), { for: 'ts-entry-task', req: true, err: err.task })}</div>
      <div class="ts-picks">${suggestions(recent, 'Recent combinations')}${suggestions(frequent.filter(k => !recent.includes(k)).slice(0, 2), 'Frequently used')}</div>
      ${field('Search projects', inp('ts-entry-search', inputPath + 'search', f.search, { type: 'search', live: 'input', ph: 'Filter assigned projects' }), { for: 'ts-entry-search' })}
      ${row ? '' : `<fieldset class="ts-duration"><legend>Duration <span class="req" aria-hidden="true">*</span></legend>
        <div class="ts-form-columns">
        ${field('Hours', inp('ts-entry-hours', inputPath + 'hours', f.hours, { attrs: `inputmode="numeric" maxlength="2" ${err.duration ? 'aria-invalid="true" aria-describedby="ts-duration-error"' : 'aria-describedby="ts-entry-hint"'}` }), { for: 'ts-entry-hours' })}
        ${field('Minutes', inp('ts-entry-minutes', inputPath + 'minutes', f.minutes, { attrs: `inputmode="numeric" maxlength="2" ${err.duration ? 'aria-invalid="true" aria-describedby="ts-duration-error"' : 'aria-describedby="ts-entry-hint"'}` }), { for: 'ts-entry-minutes' })}</div>
        ${err.duration ? `<p class="err" id="ts-duration-error">${esc(err.duration)}</p>` : ''}
        <div class="row wrap">${[1, 2, 4, 8].map(n => btn(n + 'h', { act: 'timePreset', a: n, cls: 'btn-sm', aria: `Set duration to ${n} ${n === 1 ? 'hour' : 'hours'}` })).join('')}</div>
        <p class="help" id="ts-entry-hint" aria-live="polite">${esc(entryHint(m))}</p></fieldset>
      ${field('Work done', ta('ts-entry-description', inputPath + 'description', f.description, { rows: 2, err: err.description, ph: 'Add a short work note' })
        .replace('<textarea ', `<textarea maxlength="1000" ${reqDescription ? 'aria-required="true"' : ''} `),
      { for: 'ts-entry-description', opt: !reqDescription, req: reqDescription, err: err.description })}`}
      </div><div class="modal-foot">${btn('Cancel', { act: 'closeModal' })}<span class="grow"></span>
      ${!row && !m.id ? btn('Save & Add Another', { act: 'timeSaveAnother' }) : ''}
      <button type="submit" class="btn btn-primary">${ic(row ? 'plus' : 'check', 16, 2)}${row ? 'Add row' : 'Save Entry'}</button></div></form>`;
  }
  function openEntry(date, id, pair) {
    if (!available()) return;
    if (!id && (!date || (!pair && !canEdit(date)))) date = T.dates(T.week(selectedDate()), T.plus(T.week(selectedDate()), 6)).filter(canEdit).at(-1);
    if (!date || (id && !canEdit(date)) || !activeOptions().length) { toast('There is no editable entry here. Choose an eligible day and assigned task.', 'warning'); return; }
    const old = id && entries(T.getDay(db(), own(), date)).find(x => x.id === id);
    if (id && !old) return;
    const [p, t] = pair?.split('|') || [];
    const f = { date, project: old?.project || p || '', task: old?.task || t || '', search: '',
      hours: old ? Math.floor(old.minutes / 60) : '', minutes: old ? old.minutes % 60 : '', description: old?.description || '' };
    openModal({ type: 'timeEntry', id, from: date, f, initial: JSON.stringify(f) }, S.ui.modal?.type === 'timeCell');
  }
  function markErrors(m, errors) {
    m.errors = errors;
    render();
    const first = Object.keys(errors)[0];
    document.getElementById(`ts-entry-${first === 'duration' ? 'hours' : first}`)?.focus();
  }
  function saveEntry(another = false) {
    const m = S.ui.modal;
    if (m?.type !== 'timeEntry') return;
    const errors = checkEntry(m);
    if (Object.keys(errors).length) { markErrors(m, errors); return; }
    const { f } = m;
    try {
      mutate(next => T.saveEntry(actor(), next, { employee: own(), date: f.date, from: m.from, id: m.id,
        entry: entryPayload(f) }, asOf(), employee(own())));
      if (another) {
        Object.assign(f, { hours: '', minutes: '', description: '' });
        m.initial = JSON.stringify(f);
        m.errors = {}; m.problem = '';
        render();
        document.getElementById('ts-entry-hours')?.focus();
      } else {
        if (!m.prev) state().date = f.date;
        m.initial = JSON.stringify(f);
        ACT.closeModal();
      }
      toast(m.id ? 'Time entry updated.' : another ? 'Entry saved. Ready for another.' : 'Time entry saved as a draft.');
    } catch (e) {
      m.problem = e.message;
      render();
    }
  }
  function mCell(m) {
    const [p, t] = m.pair.split('|'), d = T.getDay(db(), own(), m.date);
    const es = entries(d).filter(e => e.project === p && e.task === t);
    const editable = canEdit(m.date), assigned = T.assigned(db(), own(), p, t);
    return `${head(esc(taskName(p, t)), `${esc(projectName(p))} · ${esc(fmtD(m.date))}`)}
      <div class="modal-body">${statusBadge(T.status(d))}
      ${d?.status === 'returned' ? alertBox('warning', 'alert', esc(lastReturn(d)?.reason || 'Review the affected entries.')) : ''}
      ${entryList(es, m.date, { edit: editable })}${!editable && es.length ? '<p class="small muted">This day is read-only.</p>' : ''}
      </div><div class="modal-foot">${btn('Close', { act: 'closeModal' })}<span class="grow"></span>
      ${editable && assigned ? btn('Add another entry', { act: 'timeCellAdd', a: m.date, b: m.pair, cls: 'btn-primary', icon: 'plus' }) : ''}</div>`;
  }
  function mSubmit(m) {
    const rows = m.dates.map(date => {
      const r = measure(own(), date);
      const error = T.submissionError(actor(), db(), own(), date, asOf(), employee(own()));
      return { ...r, error };
    });
    const picked = rows.filter(r => !r.error && m.selected.includes(r.date));
    const selectedTotal = picked.reduce((sum, r) => sum + r.logged, 0);
    const weekRows = T.dates(m.start, m.end).map(date => measure(own(), date));
    const missing = weekRows.filter(r => r.exceptions.includes('missing')).reduce((n, r) => n + r.missing, 0);
    return `${head('Review & Submit', esc(period(m.start, m.end)))}
      <div class="modal-body"><p class="ts-muted-line">Selected days will be submitted separately. Other days stay unchanged.</p>
      ${m.problem ? alertBox('danger', 'alert', esc(m.problem)) : ''}
      ${missing ? alertBox('warning', 'alert', `${format(missing)} missing across past days this week. Under-target days can still be submitted for review.`) : ''}
      ${rows.length ? `<ul class="ts-reviewlist">${rows.map(r => `<li>
        <label><input type="checkbox" class="ts-check" data-act="timeSelectSubmit" data-a="${r.date}"
          ${r.error ? 'disabled' : ''} ${m.selected.includes(r.date) && !r.error ? 'checked' : ''}>
          <span><strong>${esc(fmtD(r.date))}</strong><small>${format(r.logged)} logged · ${r.expected == null ? 'schedule unavailable' : `${format(r.expected)} expected`}</small>
          ${r.error ? `<small class="ts-flag warning">${esc(r.error)}</small>` : exceptionBadges(r.exceptions)}</span></label>
        ${statusBadge(T.status(r.day))}</li>`).join('')}</ul>` : emptyState('No draft days to submit', 'Add time or correct a returned day, then review it here.', '', 'neutral')}
      </div><div class="modal-foot"><span class="small muted grow" aria-live="polite">${plural(picked.length, 'day')} selected · ${format(selectedTotal)}</span>
      ${btn('Cancel', { act: 'closeModal' })}${btn('Submit selected days', { act: 'timeSubmit', cls: 'btn-primary', disabled: !picked.length })}</div>`;
  }

  Object.assign(ACT, {
    timeRetry: () => {
      assignDb();
      try { saveSession(); writeProblem = ''; toast('Browser storage is available.', 'info'); }
      catch { writeProblem = 'Browser storage is still unavailable. Keep this tab open and try again.'; }
      render();
    },
    timeShift: n => { state().date = T.plus(selectedDate(), +n); render(); },
    timeToday: () => { state().date = asOf(); render(); },
    timeView: v => { state().view = v === 'daily' ? 'daily' : 'weekly'; render(); },
    timeDay: date => { if (!T.validDate(date)) return; state().date = date; state().view = 'daily'; render(); document.querySelector('.ts-date[aria-pressed="true"]')?.focus({ preventScroll: true }); },
    timeDraft: () => {
      if (retainPending(T.dates(T.week(selectedDate()), T.plus(T.week(selectedDate()), 6)), () => {
        try { saveSession(); writeProblem = ''; toast('Drafts saved. No days submitted.'); }
        catch { writeProblem = 'Drafts could not be saved in this browser session. Retry storage.'; toast(writeProblem, 'danger'); }
      })) render();
    },
    openTimeRow: () => { if (activeOptions().length) openModal({ type: 'timeRow', f: { project: '', task: '', search: '' } }); },
    timePair: (p, task) => {
      const m = S.ui.modal;
      if (!['timeEntry', 'timeRow'].includes(m?.type) || !T.assigned(db(), own(), p, task)) return;
      Object.assign(m.f, { project: p, task, search: '' }); m.errors = {}; render();
      document.getElementById(m.type === 'timeRow' ? 'ts-entry-task' : 'ts-entry-hours')?.focus();
    },
    timePreset: n => {
      const m = S.ui.modal;
      if (m?.type !== 'timeEntry') return;
      Object.assign(m.f, { hours: +n, minutes: 0 }); if (m.errors) delete m.errors.duration; render();
    },
    timeSaveEntry: () => saveEntry(),
    timeSaveAnother: () => saveEntry(true),
    timeSaveRow: () => {
      const m = S.ui.modal;
      if (m?.type !== 'timeRow') return;
      const { project: p, task: t } = m.f;
      if (!T.assigned(db(), own(), p, t)) { markErrors(m, !p ? { project: 'Choose a project.' } : { task: 'Choose an assigned task.' }); return; }
      const pin = pairKey(p, t);
      const pins = state().pins[own()] ||= [];
      if (!pins.includes(pin)) pins.push(pin);
      ACT.closeModal();
      const date = T.dates(T.week(selectedDate()), T.plus(T.week(selectedDate()), 6)).find(dt => canEdit(dt) && dt >= selectedDate()) || selectedDate();
      document.getElementById(cellId(date, p, t))?.focus();
      toast('Project / task row ready for time entry.');
    },
    timeUnpin: key => {
      if (pendingInputs().some(([k]) => k.endsWith('|' + key))) { toast('Save or discard the unfinished cell edit first.', 'warning'); return; }
      state().pins[own()] = (state().pins[own()] || []).filter(k => k !== key);
      render();
    },
    openTimeEntry: (date, id) => openEntry(date, id),
    openTimeCell: (date, pair) => {
      if (!T.validDate(date) || !pair) return;
      openModal({ type: 'timeCell', date, pair });
    },
    timeCellAdd: (date, pair) => openEntry(date, null, pair),
    timeDelete: (date, id) => {
      if (!canEdit(date)) return;
      const e = entries(T.getDay(db(), own(), date)).find(x => x.id === id);
      if (!e) return;
      if (inline.has(cellKey(date, e.project, e.task))) { toast('Save or discard the unfinished cell edit before deleting.', 'warning'); return; }
      confirmBox('Delete time entry?', `Remove ${esc(format(e.minutes))} for ${esc(taskName(e.project, e.task))} on ${esc(fmtD(date))}?`, 'Delete entry', 'danger',
        () => perform(next => T.removeEntry(actor(), next, own(), date, id, asOf(), employee(own())), 'Entry deleted.'));
    },
    timeCopy: kind => {
      const start = T.week(selectedDate());
      const days = kind === 'week' ? T.dates(start, T.plus(start, 6)) : [selectedDate()];
      if (!retainPending(days)) return;
      const offset = kind === 'week' ? -7 : -1;
      confirmBox(kind === 'week' ? 'Copy the previous week?' : 'Copy the previous day?',
        'Only empty project / task slots on editable draft or unstarted days are filled. Existing time stays unchanged. Copies stay in draft.',
        'Copy as draft', 'neutral', () => perform(next => T.copy(actor(), next, own(), days, offset, asOf(), employee(own())),
          r => r.copied ? `${plural(r.copied, 'entry', 'entries')} copied as drafts${r.skipped ? ` · ${r.skipped} skipped` : ''}.` : 'Nothing copied. No eligible source entries for empty days.'));
    },
    openTimeSubmit: () => {
      if (!available()) return;
      const start = T.week(selectedDate()), end = T.plus(start, 6), dates = T.dates(start, end);
      if (!retainPending(dates)) { render(); return; }
      const candidates = dates.filter(date => {
        const d = T.getDay(db(), own(), date);
        return d && T.editable(d);
      });
      openModal({ type: 'timeSubmit', start, end, dates: candidates,
        selected: candidates.filter(date => !T.submissionError(actor(), db(), own(), date, asOf(), employee(own()))) });
    },
    timeSelectSubmit: (date, _, el) => {
      const m = S.ui.modal;
      if (m?.type !== 'timeSubmit' || !m.dates.includes(date)) return;
      m.selected = el.checked ? [...new Set([...m.selected, date])] : m.selected.filter(dt => dt !== date);
      render();
    },
    timeSubmit: () => {
      const m = S.ui.modal;
      if (m?.type !== 'timeSubmit') return;
      try {
        const count = mutate(next => T.submit(actor(), next, own(), m.selected.filter(d => m.dates.includes(d)), asOf(), employee(own())));
        ACT.closeModal(); toast(`${plural(count, 'day')} submitted for approval.`);
      } catch (e) { m.problem = e.message; render(); }
    }
  });

  const originalHooks = modelHooks;
  modelHooks = function (path, value) {
    originalHooks(path, value);
    const m = S.ui.modal;
    if (path === 'ui.employeeTime.actor') {
      if (state().approval) state().approval.selected = [];
      if (state().report) state().report.detail = '';
    }
    if (path === 'ui.employeeTime.date' && !T.validDate(value)) state().date = asOf();
    if (!['timeEntry', 'timeRow'].includes(m?.type) || !path.startsWith(inputPath)) return;
    if (path === inputPath + 'project' && m.lastProject !== value && m.f.task && !T.assigned(db(), own(), value, m.f.task)) m.f.task = '';
    if (path === inputPath + 'project') m.lastProject = value;
  };
  document.addEventListener('input', e => {
    const el = e.target, key = el.dataset.tsCell;
    if (key) inline.set(key, { value: el.value });
    if (['ts-entry-hours', 'ts-entry-minutes'].includes(el.id) && S.ui.modal?.type === 'timeEntry') {
      const hint = document.getElementById('ts-entry-hint');
      if (hint) hint.textContent = entryHint(S.ui.modal);
    }
  });
  function commitCell(el) {
    const key = el.dataset.tsCell, edit = inline.get(key);
    if (!edit) return;
    try {
      mutate(next => flushPairs(next, [[key, edit]]));
      inline.delete(key);
    } catch (e) {
      edit.error = e.message;
      toast(e.message, 'warning');
    }
    requestRender();
  }
  document.addEventListener('change', e => { if (e.target.dataset.tsCell) commitCell(e.target); });
  document.addEventListener('keydown', e => {
    const el = e.target;
    if (!el.dataset?.tsCell) return;
    if (e.key === 'Enter') { e.preventDefault(); commitCell(el); }
    if (e.key === 'Escape' && inline.has(el.dataset.tsCell)) { inline.delete(el.dataset.tsCell); render(); }
    if (!e.altKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const dr = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    const dc = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    let r = +el.dataset.r, c = +el.dataset.c;
    const controls = [...document.querySelectorAll('[data-ts-cell]')];
    const maxRow = Math.max(...controls.map(x => +x.dataset.r));
    for (r += dr, c += dc; r >= 0 && c >= 0 && c <= 6 && r <= maxRow; r += dr, c += dc) {
      const next = controls.find(x => +x.dataset.r === r && +x.dataset.c === c);
      if (next) { next.focus(); break; }
    }
  });
  const shellCloseModal = ACT.closeModal;
  ACT.closeModal = (...args) => {
    const m = S.ui.modal;
    if (m?.type === 'timeEntry' && m.initial !== JSON.stringify(m.f)) {
      confirmBox('Discard unsaved entry changes?', 'Your previously saved entries will not change.', 'Discard changes', 'danger', () => shellCloseModal(...args));
    } else shellCloseModal(...args);
  };
  window.addEventListener('beforeunload', e => {
    const m = S.ui.modal;
    if (inline.size || (m?.type === 'timeEntry' && m.initial !== JSON.stringify(m.f))) { e.preventDefault(); e.returnValue = ''; }
  });

  MODALS.timeEntry = MODALS.timeRow = mEntry;
  MODALS.timeCell = mCell;
  MODALS.timeSubmit = mSubmit;
  Object.assign(MODAL_SIZE, { timeEntry: 'lg', timeRow: 'lg', timeCell: 'lg', timeSubmit: 'lg' });
  VIEWS[paths[0]] = myTimesheets;
  paths.forEach((p, i) => { META[p] = ['Timesheets', titles[i]]; });
  const nav = NAV_SECTIONS.find(s => s.id === 'employee').items.find(i => i.nest === 'timesheets');
  nav.children = paths.map((p, i) => [p, titles[i], ['timesheet', 'shield', 'users'][i]]);
  const previousCommands = cmdItems;
  cmdItems = () => [...previousCommands(), ...paths.map((path, i) => ({
    sec: 'Go to', id: `go-${path}`, label: titles[i], icon: 'timesheet', kw: 'timesheet time entry employee', run: () => go('#/' + path)
  }))];

  return { T, paths, titles, asOf, employee, db, state, actor, available, displayName, projectName, taskName,
    format, signed, period, shortDay, statusLabel, statusBadge, exceptions, exceptionBadges, measure, metricStrip,
    screen, denied, eye, layout, entryList, history, perform, mutate, lastReturn };
})();
