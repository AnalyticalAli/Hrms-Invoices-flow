/* Employee Timesheets — manager queue and workforce reporting. */
(() => {
  'use strict';
  const U = TimeUI, T = U.T;
  const { paths, titles, asOf, employee, db, state, actor, displayName, projectName, taskName,
    format, signed, period, statusLabel, statusBadge, exceptions, exceptionBadges, measure, metricStrip,
    screen, denied, eye, layout, entryList, history, perform, mutate, lastReturn } = U;
  const approvalPath = 'ui.employeeTime.approval.';
  const reportPath = 'ui.employeeTime.report.';
  const perPage = 12;
  const queueDefaults = () => ({ q: '', dept: '', project: '', status: 'pending', exception: '', from: '', to: '',
    order: 'attention', selected: [], page: 0 });
  const queue = () => (state().approval ||= queueDefaults());
  const reportDefaults = () => ({ q: '', employee: '', dept: '', manager: '', project: '', status: '', exception: '',
    preset: 'month', from: T.monthStart(asOf()), to: asOf(), sort: 'missing', direction: 'desc', page: 0 });
  const reports = () => (state().report ||= reportDefaults());
  const roster = () => S.data.payroll?.employees || [];
  const managers = () => [...new Set(Object.values(db().people).map(p => p.manager).filter(Boolean))].map(id => [id, displayName(id)]);
  const scopedRoster = () => roster().filter(e => T.isManager(actor(), db(), e.id));
  const deptOptions = employees => [...new Set(employees.map(e => e.dept).filter(Boolean))].sort().map(d => [d, d]);
  const projectOptions = () => db().projects.map(p => [p.id, p.name]);
  const exceptionOptions = Object.entries(exceptions).map(([v, [label]]) => [v, label]);
  const statuses = list => list.map(s => [s, statusLabel(s)]);
  const withAll = (label, options) => [['', label], ...options];
  const chip = (text, tone = 'neutral') => badge(text, tone);
  const col = (label, value, cls = '') => `<td role="cell" data-label="${esc(label)}" class="${cls}">
    <span class="ts-mobile-label" aria-hidden="true">${esc(label)}</span>${value}</td>`;
  const number = (label, time) => col(label, format(time), 'ts-num tnum');
  const selectFilter = (prefix, key, label, opts, current) => field(label,
    sel(`ts-${prefix}-${key}`, (prefix === 'queue' ? approvalPath : reportPath) + key, current, opts),
    { for: `ts-${prefix}-${key}` });
  const dateFilter = (prefix, key, label, current, bound) => field(label,
    inp(`ts-${prefix}-${key}`, (prefix === 'queue' ? approvalPath : reportPath) + key, current,
      { type: 'date', live: 'change', max: bound || asOf() }), { for: `ts-${prefix}-${key}` });
  const search = (prefix, current) => field('Search employees',
    inp(`ts-${prefix}-search`, (prefix === 'queue' ? approvalPath : reportPath) + 'q',
      current, { type: 'search', live: 'input', ph: 'Name or employee ID' }), { for: `ts-${prefix}-search`, cls: 'ts-search-field' });
  const searchMatches = (e, term) => `${e?.name || ''} ${e?.id || ''}`.toLowerCase().includes(term.trim().toLowerCase());
  const profile = e => `<div class="ts-person"><span class="avatar sm" aria-hidden="true">${esc(initials(e?.name || ''))}</span>
    <span><strong>${esc(e?.name || 'Employee')}</strong><small>${esc(e?.id || '')}${e?.dept ? ` · ${esc(e.dept)}` : ''}</small></span></div>`;
  const table = (label, heads, rows) => `<div class="tbl-wrap ts-table-scroll" id="ts-listing-${esc(ROUTE.path)}" data-keep-scroll-x role="region" aria-label="${esc(label)}, scrollable">
    <table class="tbl ts-table" role="table"><caption class="sr-only">${esc(label)}</caption><thead role="rowgroup"><tr role="row">${heads}</tr></thead><tbody role="rowgroup">${rows}</tbody></table></div>`;
  const th = label => `<th scope="col">${esc(label)}</th>`;
  const safePage = (f, count) => Math.min(Math.max(0, +f.page || 0), Math.max(0, Math.ceil(count / perPage) - 1));
  const dateTime = at => at ? fmtDT(at) : '—';
  const timeWaiting = at => {
    const mins = Math.max(0, Math.floor((Date.now() - new Date(at).getTime()) / 60000));
    if (!Number.isFinite(mins)) return '—';
    return mins >= 1440 ? `${Math.floor(mins / 1440)}d` : mins >= 60 ? `${Math.floor(mins / 60)}h` : `${mins}m`;
  };
  const check = (label, action, key, enabled, checked) => `<label class="ts-tick"><input class="ts-check" type="checkbox"
    data-act="${action}" data-a="${esc(key || '')}" ${enabled ? '' : 'disabled'} ${checked ? 'checked' : ''}>
    <span class="sr-only">${esc(label)}</span></label>`;
  function dateProblem(f, required = false) {
    if ((required || f.from) && !T.validDate(f.from) || (required || f.to) && !T.validDate(f.to)) return 'Choose valid start and end dates.';
    if (f.from && f.to && f.from > f.to) return 'Start date must be on or before end date.';
    if (required && f.to > asOf()) return 'Choose an end date that is today or earlier.';
    if (required && T.span(f.from, f.to) > 366) return 'Choose a reporting range of 366 days or fewer.';
    return '';
  }

  function queueData(f) {
    const ids = new Set(scopedRoster().map(e => e.id));
    const submitted = Object.values(db().days).filter(d => ids.has(d.employee) &&
      ['pending', 'approved', 'returned', 'locked'].includes(d.status));
    const base = submitted.filter(d => (!f.from || d.date >= f.from) && (!f.to || d.date <= f.to) &&
      searchMatches(employee(d.employee), f.q) && (!f.dept || employee(d.employee)?.dept === f.dept) &&
      (!f.project || T.entries(d).some(e => e.project === f.project))).map(d => measure(d.employee, d.date));
    const flagged = r => r.exceptions.length > 0 || r.day.history.some(e => e.action === 'Returned');
    const oldest = (a, b) => a.day.submitted.localeCompare(b.day.submitted) || a.date.localeCompare(b.date);
    const sorters = {
      attention: (a, b) => Number(flagged(b)) - Number(flagged(a)) || oldest(a, b),
      oldest, newest: (a, b) => oldest(b, a), dates: (a, b) => b.date.localeCompare(a.date),
      waiting: (a, b) => Number(b.day.status === 'pending') - Number(a.day.status === 'pending') || oldest(a, b)
    };
    const visible = base.filter(r => (!f.status || r.day.status === f.status) &&
      (!f.exception || (f.exception === 'any' ? flagged(r) : f.exception === 'resubmitted' ?
        r.day.status === 'pending' && r.day.history.some(e => e.action === 'Resubmitted') : f.exception === 'bulk' ?
          T.canBulk(actor(), db(), r.day, asOf(), employee(r.day.employee)) : r.exceptions.includes(f.exception))))
      .sort(sorters[f.order] || sorters.attention);
    const page = safePage(f, visible.length);
    const pageRows = visible.slice(page * perPage, (page + 1) * perPage);
    return { base, visible, page, pageRows, selected: pageRows.filter(r => f.selected.includes(T.keyOf(r.day.employee, r.date)) &&
      T.canBulk(actor(), db(), r.day, asOf(), employee(r.day.employee))), flagged };
  }
  function approvals() {
    return screen(titles[1], 'Review submitted time for your direct reports.', '', () => {
      if (actor().role !== 'manager') return denied();
      const f = queue(), dateError = dateProblem(f), data = dateError ? null : queueData(f);
      const pending = data?.base.filter(r => r.day.status === 'pending') || [];
      const metrics = data ? metricStrip([
        ['Pending submissions', pending.length], ['Employees awaiting review', new Set(pending.map(r => r.day.employee)).size],
        ['Approved submissions', data.base.filter(r => ['approved', 'locked'].includes(r.day.status)).length],
        ['Returned submissions', data.base.filter(r => r.day.status === 'returned').length],
        ['Exceptions to review', pending.filter(data.flagged).length]
      ], 'Approval overview') : '';
      const filters = `<div class="ts-filters">${search('queue', f.q)}
        ${selectFilter('queue', 'dept', 'Department', withAll('All departments', deptOptions(scopedRoster())), f.dept)}
        ${selectFilter('queue', 'project', 'Project', withAll('All projects', projectOptions()), f.project)}
        ${selectFilter('queue', 'status', 'Status', withAll('All submitted statuses', statuses(['pending', 'approved', 'returned', 'locked'])), f.status)}
        ${selectFilter('queue', 'exception', 'Review type / exception', withAll('All review types', [
          ['any', 'Needs attention'], ['bulk', 'Eligible for bulk approval'], ['resubmitted', 'Resubmitted'], ...exceptionOptions]), f.exception)}
        ${dateFilter('queue', 'from', 'From work date', f.from, f.to)}
        ${dateFilter('queue', 'to', 'To work date', f.to)}
        ${selectFilter('queue', 'order', 'Sort by', [['attention', 'Needs attention first'], ['oldest', 'Oldest submission'],
          ['newest', 'Newest submission'], ['waiting', 'Longest waiting'], ['dates', 'Most recent work date']], f.order)}</div>`;
      const reset = btn('Clear filters', { act: 'timeQueueReset', cls: 'btn-ghost' });
      if (dateError) return layout('Approval queue', 'Choose work dates or leave them blank to include older submissions.', reset,
        filters + `<div class="ts-panelnotice">${alertBox('danger', 'alert', esc(dateError))}</div>`);
      const { visible, pageRows, selected, page } = data;
      const eligible = pageRows.filter(r => T.canBulk(actor(), db(), r.day, asOf(), employee(r.day.employee)));
      const bulk = `<div class="ts-bulk"><div class="row wrap">
        ${check('Select all eligible submissions on this page', 'timeSelectAll', '', !!eligible.length, selected.length > 0 && selected.length === eligible.length)}
        <strong aria-live="polite">${selected.length} selected</strong>
        <span class="small muted">Exceptions and resubmissions need individual review.</span></div>
        ${btn('Approve selected', { act: 'timeBulkApprove', cls: selected.length ? 'btn-primary' : '', icon: 'check', disabled: !selected.length })}</div>`;
      const heads = `<th scope="col"><span class="sr-only">Select</span></th>${['Employee', 'Work date / submitted', 'Projects / tasks',
        'Expected', 'Logged', 'Variance', 'Status / exception', 'Action'].map(th).join('')}`;
      const listing = visible.length ? bulk + table('Timesheet approval queue', heads, pageRows.map(r => {
        const d = r.day, key = T.keyOf(d.employee, d.date);
        const ps = [...new Set(d.entries.map(e => projectName(e.project)))];
        const tasks = [...new Set(d.entries.map(e => taskName(e.project, e.task)))];
        const eligible = T.canBulk(actor(), db(), d, asOf(), employee(d.employee));
        const re = d.status === 'pending' && d.history.some(e => e.action === 'Resubmitted');
        return `<tr role="row" data-row="openTimeReview" data-id="${esc(key)}" ${selected.some(x => x.day === d) ? 'class="ts-selected"' : ''}>
          ${col('Select', check(`Select ${displayName(d.employee)} for ${fmtD(d.date)}`, 'timeSelectOne', key, eligible, selected.some(x => x.day === d)))}
          ${col('Employee', profile(employee(d.employee)))}
          ${col('Work date', `<strong>${esc(fmtD(d.date))}</strong><small>${esc(dateTime(d.submitted))}${d.status === 'pending' ? ` · ${timeWaiting(d.submitted)} waiting` : ''}</small>`)}
          ${col('Projects / tasks', `<strong>${esc(ps.join(', '))}</strong><small>${esc(tasks.join(', '))}</small>`)}
          ${number('Expected', r.expected)}${number('Logged', r.logged)}
          ${col('Variance', signed(r.expected == null ? null : r.logged - r.expected), 'ts-num tnum')}
          ${col('Status', `<div class="ts-statusset">${statusBadge(d.status)}${re ? chip('Resubmitted', 'info') : ''}${exceptionBadges(r.exceptions.filter(k => k !== 'returned'))}</div>`)}
          ${col('Action', btn('Review', { act: 'openTimeReview', a: key, aria: `Review ${displayName(d.employee)} for ${fmtD(d.date)}`, cls: 'btn-sm', iconR: 'chevR' }))}</tr>`;
      }).join('')) + pager(visible.length, page, perPage, approvalPath + 'page', 'timePage') :
        emptyState(!data.base.length && !f.from && !f.to && !f.q && !f.project && !f.dept ? 'No submissions yet' :
          !pending.length && f.status === 'pending' && !f.from && !f.to && !f.q && !f.project && !f.dept && !f.exception ? 'No pending submissions' : 'No submissions match',
          'Clear filters to expand the queue, or change the status to see completed reviews.', '', 'neutral');
      return metrics + layout('Approval queue', 'Work dates are unbounded by default, so older pending submissions stay in view.', reset, filters + listing);
    });
  }
  function reviewDrawer(panel) {
    const d = db()?.days[panel.id];
    if (!d || !T.isManager(actor(), db(), d.employee)) return dhead('Submission unavailable', 'This submission is outside your review scope.');
    const r = measure(d.employee, d.date), correction = lastReturn(d);
    const group = new Map();
    d.entries.forEach(e => {
      if (!group.has(e.project)) group.set(e.project, []);
      group.get(e.project).push(e);
    });
    return `${dhead(esc(displayName(d.employee)), `${esc(d.employee)} · ${esc(employee(d.employee)?.dept || '—')} · ${esc(fmtD(d.date))}`)}
    <div class="drawer-body ts-overlay-body" id="drawer-body" data-keep-scroll>
      <div class="row wrap">${statusBadge(d.status)}${exceptionBadges(r.exceptions.filter(k => k !== 'returned'))}</div>
      ${metricStrip([['Expected', format(r.expected)], ['Logged', format(r.logged)], ['Variance', signed(r.expected == null ? null : r.logged - r.expected)]], 'Daily review totals')}
      ${r.label ? `<p class="ts-muted-line">Schedule context: ${esc(r.label)}</p>` : ''}
      ${correction ? alertBox('warning', 'alert', `<strong>Previous correction request</strong><span>${esc(correction.reason)}</span>`) : ''}
      <section><h3 class="section-t">Work entries</h3>${[...group].map(([p, es]) =>
        `<div class="ts-detail-project"><strong>${esc(projectName(p))}</strong><strong>${format(T.total(es))}</strong></div>${entryList(es, d.date)}`).join('')}</section>
      <section><h3 class="section-t">Approval history</h3>${history(d)}</section>
    </div><div class="drawer-foot ts-drawer-foot">${btn('Close', { act: 'closeDrawer' })}<span class="grow"></span>
      ${d.status === 'pending' ? `${btn('Return for Correction', { act: 'openTimeReturn', a: panel.id })}
        ${btn('Approve', { act: 'timeApprove', a: panel.id, cls: 'btn-primary', icon: 'check' })}` : ''}</div>`;
  }
  function returnModal(m) {
    const d = db()?.days[m.id];
    if (!d || !T.isManager(actor(), db(), d.employee)) return head('Submission unavailable', 'You don’t have access to this submission.');
    return `${head('Return for Correction', `${esc(displayName(d.employee))} · ${esc(fmtD(d.date))}`)}
      <form class="ts-entry-form" data-act-submit="timeReturn" novalidate>
      <div class="modal-body">${m.problem ? alertBox('danger', 'alert', esc(m.problem)) : ''}
      ${field('Correction reason', ta('ts-return-reason', 'ui.modal.reason', m.reason, { rows: 4, err: m.error,
        ph: 'Identify the affected entries and explain what to correct.' }).replace('<textarea ', '<textarea aria-required="true" maxlength="1000" '),
      { for: 'ts-return-reason', req: true, err: m.error, help: 'The employee will see this reason in My Timesheets.' })}</div>
      <div class="modal-foot">${btn('Cancel', { act: 'closeModal' })}<span class="grow"></span>
      <button type="submit" class="btn btn-primary">Return submission</button></div></form>`;
  }
  Object.assign(ACT, {
    timePage: (scope, step) => {
      if (scope === approvalPath + 'page' && actor().role === 'manager') {
        queue().page = Math.max(0, +step || 0);
        queue().selected = [];
      } else if (scope === reportPath + 'page' && T.canReport(actor())) reports().page = Math.max(0, +step || 0);
      else return;
      render();
    },
    timeQueueReset: () => { state().approval = queueDefaults(); render(); },
    timeSelectAll: (_, __, el) => {
      if (actor().role !== 'manager' || dateProblem(queue())) return;
      queue().selected = el.checked ? queueData(queue()).pageRows.filter(r =>
        T.canBulk(actor(), db(), r.day, asOf(), employee(r.day.employee))).map(r => T.keyOf(r.day.employee, r.date)) : [];
      render();
    },
    timeSelectOne: (key, _, el) => {
      if (actor().role !== 'manager' || dateProblem(queue())) return;
      const r = queueData(queue()).pageRows.find(x => T.keyOf(x.day.employee, x.date) === key);
      if (!r || !T.canBulk(actor(), db(), r.day, asOf(), employee(r.day.employee))) return;
      queue().selected = el.checked ? [...new Set([...queue().selected, key])] : queue().selected.filter(k => k !== key);
      render();
    },
    openTimeReview: key => {
      const d = db()?.days[key];
      if (!d || !T.isManager(actor(), db(), d.employee) || !d.history.length) { toast('You don’t have access to review this submission.', 'danger'); return; }
      openDrawer({ type: 'timeReview', id: key });
    },
    timeApprove: key => {
      if (S.ui.drawer?.type !== 'timeReview' || S.ui.drawer.id !== key) return;
      perform(next => T.review(actor(), next, [key], 'approved', '', asOf(), employee), 'Submission approved.', () => {
        queue().selected = queue().selected.filter(k => k !== key);
        S.ui.drawer = null;
        S.ui._restore = S.ui._opener || { act: 'timeQueueReset' };
        requestAnimationFrame(() => { if (!document.activeElement?.closest('.ts-page')) document.querySelector('.ts-page h1')?.focus(); });
      });
    },
    timeBulkApprove: () => {
      if (actor().role !== 'manager' || dateProblem(queue())) return;
      const chosen = queueData(queue()).selected.map(r => T.keyOf(r.day.employee, r.date));
      if (!chosen.length) return;
      confirmBox(`Approve ${plural(chosen.length, 'submission')}?`, 'These employees’ days will be marked approved and become read-only.',
        'Approve selected', 'neutral', () => perform(next => T.review(actor(), next, chosen, 'approved', '', asOf(), employee, { bulk: true }),
          n => `${plural(n, 'submission')} approved.`, () => { queue().selected = []; S.ui._restore = { act: 'timeQueueReset' }; }));
    },
    openTimeReturn: key => {
      const d = db()?.days[key];
      if (d?.status !== 'pending' || !T.isManager(actor(), db(), d.employee)) { toast('This submission can’t be returned.', 'warning'); return; }
      openModal({ type: 'timeReturn', id: key, reason: '' });
    },
    timeReturn: () => {
      const m = S.ui.modal;
      if (m?.type !== 'timeReturn') return;
      if (!m.reason.trim() || m.reason.length > 1000) {
        m.error = 'Explain what the employee needs to correct (up to 1,000 characters).';
        render(); document.getElementById('ts-return-reason')?.focus(); return;
      }
      try {
        mutate(next => T.review(actor(), next, [m.id], 'returned', m.reason, asOf(), employee));
        queue().selected = queue().selected.filter(k => k !== m.id);
        S.ui.modal = null; S.ui._focus = 'drawer'; render(); toast('Returned for correction. The reason is visible to the employee.');
      } catch (e) { m.problem = e.message; render(); }
    }
  });

  function rangeOf(f) {
    const now = asOf();
    if (f.preset === 'week') return [T.week(now), now];
    if (f.preset === 'month') return [T.monthStart(now), now];
    if (f.preset === 'last') {
      const from = T.shiftMonth(now, -1);
      return [from, T.monthEnd(from)];
    }
    return [f.from, f.to];
  }
  function summarize(f) {
    if (!T.canReport(actor())) return { error: 'You don’t have access to workforce reports.', rows: [] };
    const [from, to] = rangeOf(f), error = dateProblem({ from, to }, true);
    if (error) return { error, rows: [] };
    const days = T.dates(from, to);
    const rows = roster().filter(e => searchMatches(e, f.q) &&
      (!f.employee || f.employee === e.id) && (!f.dept || f.dept === e.dept) &&
      (!f.manager || db().people[e.id]?.manager === f.manager) &&
      (!e.joinDate || e.joinDate <= to)).map(e => {
      const details = days.filter(date => !e.joinDate || date >= e.joinDate)
        .map(date => measure(e.id, date)).filter(r => (!f.project || T.entries(r.day).some(e => e.project === f.project)) &&
          (!f.status || T.status(r.day) === f.status) && (!f.exception || (f.exception === 'any' ? r.exceptions.length : r.exceptions.includes(f.exception))));
      // Today's shortfall is excluded until the day ends unless a submission is already complete.
      const counts = T.aggregate(details.map(r => ({ ...r, missing: r.date === asOf() && !r.exceptions.includes('missing') && r.expected != null ? 0 : r.missing })));
      const expectedDays = details.filter(r => r.expected > 0);
      const completed = expectedDays.filter(r => ['approved', 'locked'].includes(r.day?.status)).length;
      const missingDays = details.filter(r => r.exceptions.includes('missing')).length;
      const label = counts.expected == null ? 'Schedule unavailable' : missingDays ? `${plural(missingDays, 'day')} missing hours`
        : expectedDays.length && completed === expectedDays.length ? 'Approved' : counts.pending ? 'Pending Approval'
        : counts.logged ? 'Time recorded' : expectedDays.length ? 'Not Started' : 'No scheduled hours';
      return { e, details, missingDays, label, ...counts };
    }).filter(r => r.details.length);
    const sort = (a, b) => {
      const av = f.sort === 'name' ? a.e.name : f.sort === 'id' ? a.e.id : f.sort === 'dept' ? a.e.dept : a[f.sort];
      const bv = f.sort === 'name' ? b.e.name : f.sort === 'id' ? b.e.id : f.sort === 'dept' ? b.e.dept : b[f.sort];
      if (av == null || bv == null) return Number(av == null) - Number(bv == null) || a.e.name.localeCompare(b.e.name);
      const cmp = typeof av === 'string' ? av.localeCompare(bv) : av - bv;
      return (f.direction === 'desc' ? -cmp : cmp) || a.e.name.localeCompare(b.e.name);
    };
    return { from, to, rows: rows.sort(sort) };
  }
  const sortHead = (f, k, label) => `<th scope="col" ${f.sort === k ? `aria-sort="${f.direction === 'asc' ? 'ascending' : 'descending'}"` : ''}>
    <span class="ts-mobile-sort-label">${esc(label)}</span>${btn(label, { act: 'timeSortReport', a: k, cls: 'btn-ghost btn-sm', iconR: f.sort === k ? 'chevD' : '' })}</th>`;
  function reportView() {
    return screen(titles[2], 'Compare workforce time and find missing or unapproved hours.', '', () => {
      if (!T.canReport(actor())) return denied();
      const f = reports(), result = summarize(f);
      const filters = `<div class="ts-filters">${selectFilter('report', 'preset', 'Date range', [
        ['week', 'This week'], ['month', 'This month'], ['last', 'Last month'], ['custom', 'Custom range']], f.preset)}
        ${f.preset === 'custom' ? dateFilter('report', 'from', 'From', f.from, f.to) + dateFilter('report', 'to', 'To', f.to) : ''}
        ${search('report', f.q)}
        ${selectFilter('report', 'employee', 'Employee', withAll('All employees', roster().map(e => [e.id, e.name])), f.employee)}
        ${selectFilter('report', 'dept', 'Department', withAll('All departments', deptOptions(roster())), f.dept)}
        ${selectFilter('report', 'manager', 'Manager', withAll('All managers', managers()), f.manager)}
        ${selectFilter('report', 'project', 'Project', withAll('All projects', projectOptions()), f.project)}
        ${selectFilter('report', 'status', 'Status', withAll('All statuses', statuses(['empty', 'draft', 'pending', 'approved', 'returned', 'locked'])), f.status)}
        ${selectFilter('report', 'exception', 'Exception', withAll('All exceptions', [['any', 'Any exception'], ...exceptionOptions]), f.exception)}</div>`;
      const clr = btn('Clear filters', { act: 'timeReportReset', cls: 'btn-ghost' });
      const { rows, from, to, error } = result;
      if (error) return layout('Employee summary', '', clr, filters + `<div class="ts-panelnotice">${alertBox('danger', 'alert', esc(error))}</div>`);
      const totals = rows.length ? T.aggregate(rows) : null;
      const unknown = rows.filter(r => r.expected == null).length;
      const knownTotals = unknown && unknown < rows.length ? T.aggregate(rows.filter(r => r.expected != null)) : totals;
      const coverage = unknown ? `${plural(unknown, 'schedule')} unavailable` : '';
      const metrics = metricStrip([
        ['Expected', format(knownTotals?.expected), coverage || 'Scheduled hours'],
        ['Logged', format(totals?.logged)], ['Approved', format(totals?.approved)], ['Pending approval', format(totals?.pending)],
        ['Missing', format(knownTotals?.missing), unknown ? 'Known schedules only' : 'Daily shortfalls to date'],
        ['Overtime', format(knownTotals?.overtime), unknown ? 'Known schedules only' : 'Above daily schedule']
      ], 'Filtered workforce hours');
      const exports = ['CSV', 'Excel', 'Print / PDF'].map((label, i) => btn(label, {
        act: 'timeExport', a: ['csv', 'excel', 'pdf'][i], icon: i ? '' : 'download', cls: 'btn-sm', disabled: !rows.length
      })).join('');
      const heads = `${sortHead(f, 'name', 'Employee')}${sortHead(f, 'id', 'Employee ID')}${sortHead(f, 'dept', 'Department')}${[['expected', 'Expected'], ['logged', 'Logged'],
        ['approved', 'Approved'], ['pending', 'Pending'], ['missing', 'Missing'], ['overtime', 'Overtime']].map(([k, label]) => sortHead(f, k, label)).join('')}
        ${th('Compliance')}${th('Action')}`;
      const page = safePage(f, rows.length);
      const listing = rows.length ? table('Employee timesheet summary', heads, rows.slice(page * perPage, (page + 1) * perPage).map(r =>
        `<tr role="row" data-row="openTimeReport" data-id="${esc(r.e.id)}">${col('Employee', profile(r.e))}${col('Employee ID', esc(r.e.id))}${col('Department', esc(r.e.dept || '—'))}
        ${number('Expected', r.expected)}${number('Logged', r.logged)}${number('Approved', r.approved)}${number('Pending', r.pending)}
        ${number('Missing', r.missing)}${number('Overtime', r.overtime)}
        ${col('Compliance', chip(r.label, r.missingDays ? 'warning' : r.label === 'Approved' ? 'success' : 'neutral'))}
        ${col('Action', eye('openTimeReport', r.e.id, `View details for ${r.e.name}`))}</tr>`).join('')) +
        pager(rows.length, page, perPage, reportPath + 'page', 'timePage') : emptyState('No employee days match',
        'Try a wider date range or clear filters to see more employee records.', '', 'neutral');
      const mobileSort = `<div class="ts-mobile-sort">${selectFilter('report', 'sort', 'Sort by',
        [['name', 'Employee'], ['id', 'Employee ID'], ['dept', 'Department'], ['expected', 'Expected'], ['logged', 'Logged'], ['approved', 'Approved'],
          ['pending', 'Pending'], ['missing', 'Missing'], ['overtime', 'Overtime']], f.sort)}
        ${selectFilter('report', 'direction', 'Order', [['asc', 'Ascending'], ['desc', 'Descending']], f.direction)}</div>`;
      return metrics + layout('Employee summary', `${period(from, to)} · ${plural(rows.length, 'employee')}`, exports,
        `${filters}<div class="ts-filter-foot"><p>${f.project ? 'Project matches include the entire workday; expected hours are not allocated to projects.' :
          'Reports show days matching your filters. — means schedule or data unavailable.'}</p>${clr}${mobileSort}</div>${listing}`);
    });
  }
  const monthLabel = date => new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(T.utc(date));
  function reportDrawer(d) {
    const info = summarize(reports()), r = info.rows.find(x => x.e.id === d.id);
    if (!r) return dhead('Employee report unavailable', 'Change the filters or choose an employee within your reporting scope.');
    const map = new Map(r.details.map(m => [m.date, m]));
    const chosen = map.get(d.date), currentMonth = d.month;
    const boxes = T.dates(currentMonth, T.monthEnd(currentMonth)).map(date => {
      const x = map.get(date), isChosen = date === d.date;
      if (!x) return `<div class="ts-cal-out" aria-label="${esc(fmtD(date))}, outside report filters">${Number(date.slice(-2))}</div>`;
      const mark = x.day ? { pending: 'P', approved: 'A', returned: 'R', draft: 'D', locked: 'L' }[x.day.status] : x.exceptions.includes('missing') ? '!' : '–';
      return `<button type="button" class="btn ts-cal-day" data-act="timeReportDay" data-a="${date}" aria-pressed="${isChosen}"
        aria-label="${esc(`${fmtD(date)} · ${statusLabel(T.status(x.day))} · ${format(x.logged)} logged${x.exceptions.length ? ` · ${x.exceptions.map(k => exceptions[k][0]).join(', ')}` : ''}`)}">
        <strong>${Number(date.slice(-2))}</strong><small>${esc(mark || '–')}</small></button>`;
    });
    return `${dhead(esc(r.e.name), `${esc(r.e.id)} · ${esc(r.e.dept || '—')} · ${esc(period(info.from, info.to))}`)}
      <div class="drawer-body ts-overlay-body" id="drawer-body" data-keep-scroll>
      ${metricStrip([['Period expected', format(r.expected)], ['Period logged', format(r.logged)], ['Period approved', format(r.approved)]], 'Filtered period totals')}
      <section class="ts-calendar" aria-label="Monthly timesheet calendar"><div class="ts-dayheading">
        <h3 class="section-t">${esc(monthLabel(currentMonth))}</h3><div class="row">
        ${btn('', { act: 'timeReportMonth', a: -1, icon: 'chevL', aria: 'Previous month', disabled: currentMonth <= T.monthStart(info.from) })}
        ${btn('', { act: 'timeReportMonth', a: 1, icon: 'chevR', aria: 'Next month', disabled: currentMonth >= T.monthStart(info.to) })}</div></div>
        <div class="ts-calendar-grid">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(s => `<span class="ts-cal-label">${s}</span>`).join('')}
          ${'<span aria-hidden="true"></span>'.repeat(T.weekday(currentMonth))}${boxes.join('')}</div>
          <p class="small muted ts-cal-key">A Approved · P Pending · D Draft · R Returned · L Locked · ! Missing hours</p>
        </section>
        ${chosen ? `<section class="ts-report-day"><div class="ts-dayheading"><div><h3 class="section-t">${esc(fmtD(chosen.date))}</h3>
          <p class="small muted">${format(chosen.logged)} logged · ${chosen.expected == null ? 'Schedule unavailable' : `${format(chosen.expected)} expected`}${chosen.label ? ` · ${esc(chosen.label)}` : ''}</p>
          </div><div class="row wrap">${statusBadge(T.status(chosen.day))}${exceptionBadges(chosen.exceptions.filter(k => k !== 'returned'))}</div></div>
          ${entryList(T.entries(chosen.day), chosen.date)}<h4 class="section-t">Submission history</h4>${history(chosen.day)}</section>`
          : '<p class="ts-muted-line">No days match the active filters in this month.</p>'}
      </div><div class="drawer-foot ts-drawer-foot">${btn('Close', { act: 'closeDrawer' })}</div>`;
  }

  const exportHeadings = ['Employee', 'Employee ID', 'Department', 'Expected (h)', 'Logged (h)', 'Approved (h)',
    'Pending (h)', 'Missing (h)', 'Overtime (h)', 'Compliance'];
  const hoursDecimal = min => min == null ? null : Math.round(min / 60 * 10000) / 10000;
  const exportRow = r => [r.e.name, r.e.id, r.e.dept, ...['expected', 'logged', 'approved', 'pending', 'missing', 'overtime'].map(k => hoursDecimal(r[k])), r.label];
  function csvCell(v) {
    if (v == null) return '';
    const text = typeof v === 'string' && /^(?:[\u0000-\u0020]*[=+\-@]|[\t\r\n])/.test(v) ? `'${v}` : String(v);
    return `"${text.replaceAll('"', '""')}"`;
  }
  function spreadsheet(rows) {
    const xmlEscape = s => esc(String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''));
    return `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Employee timesheets"><Table>${
      rows.map(row => `<Row>${row.map(v => v == null ? '<Cell/>' : `<Cell><Data ss:Type="${typeof v === 'number' ? 'Number' : 'String'}">${xmlEscape(v)}</Data></Cell>`).join('')}</Row>`).join('')
    }</Table></Worksheet></Workbook>`;
  }
  function printReport(rows, from, to) {
    document.getElementById('ts-print')?.remove();
    const section = document.createElement('section');
    section.id = 'ts-print';
    section.innerHTML = `<h1>APTCORE · Employee Timesheets</h1><p>${esc(period(from, to))} · ${plural(rows.length, 'employee')}</p>
      <table><thead><tr>${exportHeadings.map(th).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${exportRow(r).map(v => `<td>${esc(v == null ? '—' : String(v))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    document.body.append(section);
    window.addEventListener('afterprint', () => section.remove(), { once: true });
    window.print();
  }
  Object.assign(ACT, {
    timeReportReset: () => { state().report = reportDefaults(); render(); },
    timeSortReport: k => {
      if (!T.canReport(actor()) || !['name', 'id', 'dept', 'expected', 'logged', 'approved', 'pending', 'missing', 'overtime'].includes(k)) return;
      const f = reports();
      f.direction = f.sort === k ? (f.direction === 'asc' ? 'desc' : 'asc') : (['name', 'id', 'dept'].includes(k) ? 'asc' : 'desc');
      f.sort = k; f.page = 0; render();
    },
    openTimeReport: id => {
      const r = summarize(reports()).rows.find(x => x.e.id === id);
      if (!r) { toast('This employee is outside the current report.', 'warning'); return; }
      const date = (r.details.findLast(x => x.exceptions.includes('missing')) || r.details.at(-1)).date;
      openDrawer({ type: 'timeReport', id, date, month: T.monthStart(date) });
    },
    timeReportDay: date => {
      const d = S.ui.drawer;
      if (d?.type !== 'timeReport') return;
      const r = summarize(reports()).rows.find(x => x.e.id === d.id);
      if (!r?.details.some(x => x.date === date)) return;
      d.date = date; render();
    },
    timeReportMonth: step => {
      const d = S.ui.drawer;
      if (d?.type !== 'timeReport') return;
      const data = summarize(reports()), r = data.rows.find(x => x.e.id === d.id);
      if (!r) return;
      const month = T.shiftMonth(d.month, +step);
      if (month < T.monthStart(data.from) || month > T.monthStart(data.to)) return;
      d.month = month;
      d.date = r.details.findLast(x => x.date.startsWith(month.slice(0, 7)))?.date || '';
      render();
    },
    timeExport: kind => {
      const { rows, from, to, error } = summarize(reports());
      if (error || !rows.length) { toast(error || 'No records match the export filters.', 'warning'); return; }
      const records = [exportHeadings, ...rows.map(exportRow)];
      const filename = `aptcore-timesheets-${from}-to-${to}`;
      try {
        if (kind === 'pdf') { printReport(rows, from, to); return; }
        if (kind === 'csv') payDownload(`${filename}.csv`, 'text/csv;charset=utf-8', '\uFEFF' + records.map(row => row.map(csvCell).join(',')).join('\r\n'));
        else if (kind === 'excel') payDownload(`${filename}.xml`, 'application/xml;charset=utf-8', spreadsheet(records));
        else return;
        toast(`Exported ${plural(rows.length, 'employee')} matching your filters.`);
      } catch { toast('Report export failed. Try again or choose another format.', 'danger'); }
    }
  });
  const hooks = modelHooks;
  modelHooks = function (path, value) {
    hooks(path, value);
    if (path.startsWith(approvalPath)) {
      const f = queue();
      f.selected = [];
      if (path !== approvalPath + 'page') f.page = 0;
    }
    if (path.startsWith(reportPath) && path !== reportPath + 'page') {
      const f = reports(); f.page = 0;
      if (path === reportPath + 'preset' && value !== 'custom') [f.from, f.to] = rangeOf(f);
    }
  };

  VIEWS[paths[1]] = approvals;
  VIEWS[paths[2]] = reportView;
  DRAWERS.timeReview = reviewDrawer;
  DRAWERS.timeReport = reportDrawer;
  MODALS.timeReturn = returnModal;
  if (HASH.startsWith('#/employee-time') || /^#\/module\?name=Timesheets$/.test(HASH)) onRoute();
  else render();
})();
