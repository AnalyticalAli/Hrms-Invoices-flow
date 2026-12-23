/* Attendance screens: employee login/lock and team tracking. Payroll reads the synced monthly figures. */
(() => {
  'use strict';
  const A = window.AttendanceCore;
  const paths = ['attendance', 'attendance-team'];
  const titles = ['My attendance', 'Team attendance'];
  const asOf = () => A.TODAY;
  const employee = id => S.data.payroll?.employees.find(p => p.id === id);
  const db = () => S.data.attendance;
  const state = () => (S.ui.attendance ||= { actor: 'employee', month: asOf().slice(0, 7), q: '' });
  /* One prototype persona for the whole app: the payroll "acting as" choice decides who is here. */
  const actor = () => {
    const pay = S.data.payroll, u = window.PayCore && pay && PayCore.user(pay, S.settings.payroll && S.settings.payroll.actor);
    if (u) return { id: u.id, employee: u.empId || '', role: u.attendance || (u.empId ? 'employee' : ''), label: u.name };
    return A.actor(state().actor) || A.actor('employee');
  };
  const mins = at => at ? +at.slice(11, 13) * 60 + +at.slice(14, 16) : 0;
  /* Tells whoever changes attendance what happens to payroll that already used it. */
  function payrollImpact(empId, date) {
    const pay = S.data.payroll, emp = employee(empId);
    if (!pay || !emp) return null;
    const r = pay.runs.find(x => x.month === date.slice(0, 7) && x.group === emp.group);
    if (!r) return null;
    const name = r.label + ' payroll';
    if (r.status === 'draft') return ['info', `${name} is a draft and picks this up automatically.`];
    if (r.status === 'returned') return ['info', `${name} was sent back. The next version the maker prepares picks this up automatically.`];
    if (r.status === 'finalized') return ['warning', `${name} is already finalized. The difference is deducted or refunded in the next month’s run, as its own line on the payslip.`];
    return ['warning', `${name} was already submitted and is ${PayCore.STATUS[r.status][0].toLowerCase()}. This change only reaches it if the run is sent back; once finalized, the difference moves to the next month’s run.`];
  }
  const impactBox = (empId, date) => { const i = payrollImpact(empId, date); return i ? alertBox(i[0], 'info', `<span>${esc(i[1])}</span>`) : ''; };
  const own = () => actor().employee;
  const displayName = id => employee(id)?.name || id;
  const statusBadge = status => {
    const [label, tone] = A.STATUS[status] || [status, 'neutral'];
    return badge(label, tone);
  };
  const timeLabel = at => at ? at.slice(11, 16) : '—';

  function assignDb() {
    if (!S.data.payroll && window.PayCore) S.data.payroll = PayCore.seed();
    if (!S.data.attendance || S.data.attendance.v !== 1 || !S.data.attendance.days) {
      S.data.attendance = A.seed(asOf(), S.data.payroll?.employees || []);
    }
    syncPayroll();
  }
  function syncPayroll() {
    if (!S.data.payroll || !db()) return;
    A.syncOpenMonths(db(), S.data.payroll, asOf());
  }
  function mutate(operation) {
    assignDb();
    const previous = db();
    const next = structuredClone(previous);
    const result = operation(next);
    S.data.attendance = next;
    syncPayroll();
    try { saveSession(); }
    catch {
      S.data.attendance = previous;
      throw new Error('Changes could not be saved in this browser session.');
    }
    return result;
  }
  function perform(operation, success) {
    try {
      const result = mutate(operation);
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
    if (typeof actingAs === 'function' && S.data.payroll) return actingAs();
    return `<div class="att-role">${field('Prototype role', sel('att-actor', 'ui.attendance.actor', actor().id,
      A.ACTORS.map(a => [a.id, `${a.label} · ${displayName(a.employee)}`])), { for: 'att-actor' })}</div>`;
  }
  function screen(title, subtitle, actions, content) {
    assignDb();
    return `<div class="page att-page">${pageHead(title, esc(subtitle), `${actions || ''}${demoRole()}`)}
      ${content()}</div>`;
  }
  function monthNav() {
    const month = state().month;
    return `<div class="row wrap">
      ${btn('Previous month', { act: 'attShift', a: -1, cls: 'btn-sm', icon: 'chevL' })}
      <strong>${esc(PayCore.monthLabel(month))}</strong>
      ${btn('Next month', { act: 'attShift', a: 1, cls: 'btn-sm', iconR: 'chevR' })}
    </div>`;
  }
  function metrics(sum) {
    return `<dl class="att-metrics" aria-label="This month">
      <div><dt>Working days so far</dt><dd>${sum.workingDays}</dd></div>
      <div><dt>Present</dt><dd>${sum.present}</dd></div>
      <div><dt>Half days</dt><dd>${sum.half}</dd></div>
      <div><dt>Loss of pay</dt><dd>${sum.lop}</dd></div>
    </dl>`;
  }
  function requestCell(r) {
    const req = A.pendingRequest(db(), r.employee || own(), r.date);
    if (req && req.state === 'pending') return badge('Correction requested', 'pending');
    if (req && req.state === 'declined') return `${badge('Request declined', 'danger')}${req.note ? `<div class="xs muted">${esc(req.note)}</div>` : ''}`;
    if (req && req.state === 'approved') return badge('Corrected', 'success');
    const today = r.date === asOf();
    const ask = (r.date < asOf() && ['absent', 'half'].includes(r.status)) || (today && r.status === 'half' && r.lockAt);
    return ask ? btn('Ask for a correction', { act: 'attRequestOpen', a: r.date, cls: 'btn-sm' }) : '';
  }
  function dayTable(sum, canCorrect, own) {
    const rows = sum.rows.filter(r => r.status !== 'before');
    canCorrect = canCorrect && sum.employee !== actor().employee;
    const action = canCorrect || own;
    return `<div class="att-table-scroll"><table class="tbl"><caption class="sr-only">Daily login and lock times</caption>
      <thead><tr><th>Date</th><th>Status</th><th>Logged in</th><th>Locked</th><th>Tracked</th>${action ? '<th>Action</th>' : ''}</tr></thead>
      <tbody>${rows.map(r => `<tr>
        <td>${esc(fmtD(r.date))}</td>
        <td>${statusBadge(r.status)}${r.note ? `<div class="xs muted">${esc(r.note)}</div>` : ''}</td>
        <td class="tnum">${esc(timeLabel(r.loginAt))}</td>
        <td class="tnum">${esc(timeLabel(r.lockAt))}</td>
        <td class="tnum">${esc(A.duration(r.minutes))}</td>
        ${canCorrect ? `<td>${r.date <= asOf() && !A.weekend(r.date) ? btn('Correct', { act: 'attCorrectOpen', a: sum.employee, b: r.date, cls: 'btn-sm' }) : ''}</td>` : own ? `<td>${requestCell(Object.assign({ employee: sum.employee }, r))}</td>` : ''}
      </tr>`).join('')}</tbody></table></div>`;
  }
  function clockCard() {
    const profile = employee(own());
    const day = A.dayOf(db(), own(), asOf());
    const status = A.dayStatus(db(), own(), asOf(), asOf(), profile);
    const loggedIn = !!day?.loginAt && !day.lockAt;
    const locked = !!day?.lockAt;
    return `<section class="att-clock" aria-labelledby="att-today">
      <div class="att-clock-main">
        <div>
          <h2 id="att-today" class="section-t">Today · ${esc(fmtD(asOf()))}</h2>
          <p>Log in when you start, then lock when you finish. Payroll uses these times. You do not type the days yourself.</p>
        </div>
        <div class="att-clock-actions">
          ${!day?.loginAt ? btn('Log in', { act: 'attLogin', cls: 'btn-primary', icon: 'clock' }) : ''}
          ${loggedIn ? btn('Lock', { act: 'attLock', cls: 'btn-primary', icon: 'lock' }) : ''}
          ${statusBadge(status)}
          ${locked ? `<span class="xs muted">Day locked</span>` : ''}
          ${locked && status === 'half' && !A.pendingRequest(db(), own(), asOf()) ? btn('Ask for a correction', { act: 'attRequestOpen', a: asOf(), cls: 'btn-sm' }) : ''}
        </div>
      </div>
      <dl class="att-times">
        <div><dt>Logged in</dt><dd>${esc(timeLabel(day?.loginAt))}</dd></div>
        <div><dt>Locked</dt><dd>${esc(timeLabel(day?.lockAt))}</dd></div>
        <div><dt>Tracked time</dt><dd>${esc(A.duration(day?.minutes))}</dd></div>
      </dl>
    </section>`;
  }

  function myAttendance() {
    return screen('My attendance', 'Your login and lock times are tracked here and used for payroll.', '', () => {
      const profile = employee(own());
      if (!profile) return `<section class="card">${emptyState('No employee record', 'This role is not linked to an employee attendance record.', '', 'neutral')}</section>`;
      const sum = A.monthSummary(db(), own(), state().month, asOf(), profile);
      return `${clockCard()}${metrics(sum)}
        <section class="card att-panel">
          <div class="att-panelhead"><div><h2 class="section-t">This month</h2><p>Loss of pay is calculated from days with no login and lock.</p></div>${monthNav()}</div>
          ${dayTable(sum, false, true)}
        </section>`;
    });
  }

  function teamAttendance() {
    return screen('Team attendance', 'Login and lock tracking for the workforce. Monthly loss of pay feeds payroll automatically.', '', () => {
      if (!A.canManage(actor())) {
        return `<section class="card">${emptyState('You don’t have access to team attendance',
          'Use My attendance to log in and lock your own day.', `<a class="btn" href="#/attendance">Go to My attendance</a>`, 'neutral')}</section>`;
      }
      const q = (state().q || '').trim().toLowerCase();
      const people = (S.data.payroll?.employees || []).filter(e => !q || e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q));
      const todayRows = people.map(e => {
        const status = A.dayStatus(db(), e.id, asOf(), asOf(), e);
        const day = A.dayOf(db(), e.id, asOf());
        const sum = A.monthSummary(db(), e.id, state().month, asOf(), e);
        return { e, status, day, sum };
      });
      const reqs = (db().requests || []).filter(x => x.state === 'pending');
      const queue = reqs.length ? `<section class="card att-panel" aria-labelledby="att-req-h">
          <div class="att-panelhead"><div><h2 class="section-t" id="att-req-h">Correction requests <span class="pr-count tnum">${reqs.length}</span></h2><p>Employees asked for these. Approving changes the day and the loss of pay.</p></div></div>
          <ul class="att-reqs">${reqs.map(x => {
            const e = employee(x.employee), mine = x.employee === actor().employee;
            const cur = A.dayStatus(db(), x.employee, x.date, asOf(), e);
            return `<li><div class="grow col gap4"><span class="medium">${esc(e?.name || x.employee)} · ${esc(fmtD(x.date))}</span>
              <span class="small">${statusBadge(cur)} → ${statusBadge(x.status)}</span><span class="small muted">“${esc(x.reason)}”</span>${impactBox(x.employee, x.date)}</div>
              <div class="row wrap">${mine ? '<span class="xs muted">Someone else decides on your own request</span>' : `${btn('Decline', { act: 'attDeclineOpen', a: x.id, cls: 'btn-sm' })}${btn('Approve', { act: 'attApprove', a: x.id, cls: 'btn-sm btn-primary', icon: 'check' })}`}</div></li>`;
          }).join('')}</ul></section>` : '';
      const missing = todayRows.filter(r => r.status === 'open').length;
      const inn = todayRows.filter(r => r.status === 'in').length;
      return `${queue}<dl class="att-metrics" aria-label="Today">
          <div><dt>Logged in now</dt><dd>${inn}</dd></div>
          <div><dt>Not logged in yet</dt><dd>${missing}</dd></div>
          <div><dt>People</dt><dd>${people.length}</dd></div>
        </dl>
        <section class="card att-panel">
          <div class="att-panelhead"><div><h2 class="section-t">${esc(PayCore.monthLabel(state().month))}</h2><p>Loss of pay is calculated from tracking. Payroll reads these figures.</p></div>${monthNav()}</div>
          <div class="att-toolbar">${field('Search', inp('att-q', 'ui.attendance.q', state().q, { ph: 'Name or ID', live: 'input' }), { for: 'att-q' })}</div>
          <div class="att-table-scroll"><table class="tbl"><caption class="sr-only">Team attendance</caption>
            <thead><tr><th>Employee</th><th>Today</th><th>Logged in</th><th>Locked</th><th class="num">Loss of pay</th><th>Action</th></tr></thead>
            <tbody>${todayRows.map(({ e, status, day, sum }) => `<tr>
              <td><span class="medium">${esc(e.name)}</span><div class="xs muted">${esc(e.id)} · ${esc(e.dept)}</div></td>
              <td>${statusBadge(status)}</td>
              <td class="tnum">${esc(timeLabel(day?.loginAt))}</td>
              <td class="tnum">${esc(timeLabel(day?.lockAt))}</td>
              <td class="num tnum">${sum.lop}</td>
              <td>${btn('View', { act: 'attOpenPerson', a: e.id, cls: 'btn-sm' })}</td>
            </tr>`).join('')}</tbody></table></div>
        </section>`;
    });
  }

  function mCorrect(m) {
    const emp = employee(m.employee);
    return `<div class="modal-head"><h2 id="md-title">Correct attendance</h2></div>
      <div class="modal-body col gap12">
        <p class="small muted">${esc(emp?.name || m.employee)} · ${esc(fmtD(m.date))}. Use this only when login tracking missed the day.</p>
        ${field('Status', sel('att-st', 'ui.modal.status', m.status, [['present', 'Present'], ['half', 'Half day'], ['absent', 'Absent'], ['leave', 'Leave']]), { for: 'att-st', req: true })}
        ${field('Reason', inp('att-why', 'ui.modal.reason', m.reason, { ph: 'Worked from the client site' }), { for: 'att-why', req: true })}
        ${impactBox(m.employee, m.date)}
      </div>
      <div class="modal-foot">${btn('Cancel', { act: 'closeModal' })}<span class="grow"></span>${btn('Save correction', { act: 'attCorrectSave', cls: 'btn-primary' })}</div>`;
  }
  function mRequest(m) {
    return `<div class="modal-head"><h2 id="md-title">Ask for a correction</h2></div>
      <div class="modal-body col gap12">
        <p class="small muted">${esc(fmtD(m.date))}. Your manager or HR checks it and changes the day if it’s right. You’ll see their answer here.</p>
        ${field('What should it be?', sel('att-rq-st', 'ui.modal.status', m.status, [['present', 'Present'], ['half', 'Half day'], ['leave', 'Leave']]), { for: 'att-rq-st', req: true })}
        ${field('What happened?', ta('att-rq-why', 'ui.modal.reason', m.reason, { rows: 3, ph: 'I locked by mistake right after logging in.' }), { for: 'att-rq-why', req: true, err: m.err || '' })}
      </div>
      <div class="modal-foot">${btn('Cancel', { act: 'closeModal' })}<span class="grow"></span>${btn('Send request', { act: 'attRequestSave', cls: 'btn-primary', icon: 'send' })}</div>`;
  }
  function mDecline(m) {
    const x = (db().requests || []).find(r => r.id === m.id);
    return `<div class="modal-head"><h2 id="md-title">Decline correction</h2></div>
      <div class="modal-body col gap12">
        <p class="small muted">${esc(employee(x?.employee)?.name || '')} · ${esc(x ? fmtD(x.date) : '')}. The employee sees your reason.</p>
        ${field('Reason', ta('att-dc-why', 'ui.modal.reason', m.reason, { rows: 3, ph: 'No login was recorded and your manager confirmed the absence.' }), { for: 'att-dc-why', req: true, err: m.err || '' })}
      </div>
      <div class="modal-foot">${btn('Cancel', { act: 'closeModal' })}<span class="grow"></span>${btn('Decline request', { act: 'attDeclineSave', cls: 'btn-danger-solid' })}</div>`;
  }
  function mPerson(m) {
    const emp = employee(m.employee);
    const sum = A.monthSummary(db(), m.employee, state().month, asOf(), emp);
    return `<div class="modal-head"><h2 id="md-title">${esc(emp?.name || m.employee)}</h2></div>
      <div class="modal-body">${metrics(sum)}${dayTable(sum, A.canManage(actor()))}</div>
      <div class="modal-foot"><span class="grow"></span>${btn('Close', { act: 'closeModal' })}</div>`;
  }

  Object.assign(ACT, {
    attLogin: () => perform(next => A.login(next, actor(), own(), asOf(), new Date(), employee(own())), 'Logged in. Lock when you finish.'),
    attLock: () => {
      const day = A.dayOf(db(), own(), asOf());
      const tracked = day?.loginAt ? Math.max(0, mins(A.stamp(asOf(), new Date())) - mins(day.loginAt)) : 0;
      const run = () => perform(next => A.lock(next, actor(), own(), asOf(), new Date()), d => d.status === 'half' ? 'Day locked as a half day.' : 'Day locked. Payroll will use this attendance.');
      if (tracked < 240) confirmBox('Lock today as a half day?', `You’ve tracked ${esc(A.duration(tracked))} today. Locking now records a half day, which is half a day’s loss of pay, and you can’t log in again today.`, 'Lock as half day', 'danger', run);
      else run();
    },
    attRequestOpen: date => openModal({ type: 'attRequest', date, status: 'present', reason: '', err: '' }),
    attRequestSave: () => {
      const m = S.ui.modal; if (m?.type !== 'attRequest') return;
      try { mutate(next => A.requestCorrection(next, actor(), { date: m.date, status: m.status, reason: m.reason }, asOf(), employee(own()))); }
      catch (e) { m.err = e.message; render(); return; }
      S.ui.modal = null; toast('Request sent. Your manager or HR will decide.'); render();
    },
    attApprove: id => {
      const x = (db().requests || []).find(r => r.id === id); if (!x) return;
      perform(next => A.decideRequest(next, actor(), id, true, '', asOf(), employee(x.employee)), 'Correction approved. Payroll figures updated.');
    },
    attDeclineOpen: id => openModal({ type: 'attDecline', id, reason: '', err: '' }),
    attDeclineSave: () => {
      const m = S.ui.modal; if (m?.type !== 'attDecline') return;
      const x = (db().requests || []).find(r => r.id === m.id); if (!x) return;
      try { mutate(next => A.decideRequest(next, actor(), m.id, false, m.reason, asOf(), employee(x.employee))); }
      catch (e) { m.err = e.message; render(); return; }
      S.ui.modal = null; toast('Request declined. The employee sees your reason.', 'info'); render();
    },
    attShift: n => {
      const [y, m] = state().month.split('-').map(Number);
      const d = new Date(Date.UTC(y, m - 1 + (+n), 1));
      state().month = d.toISOString().slice(0, 7);
      render();
    },
    attOpenPerson: id => { assignDb(); openModal({ type: 'attPerson', employee: id }); },
    attCorrectOpen: (id, date) => openModal({ type: 'attCorrect', employee: id, date, status: 'present', reason: '' }),
    attCorrectSave: () => {
      const m = S.ui.modal;
      if (m?.type !== 'attCorrect') return;
      if (perform(next => A.correct(next, actor(), { employee: m.employee, date: m.date, status: m.status, reason: m.reason }, asOf(), employee(m.employee)), 'Attendance corrected. Payroll figures updated.')) {
        S.ui.modal = null;
        render();
      }
    }
  });

  const originalHooks = modelHooks;
  modelHooks = function (path, value) {
    originalHooks(path, value);
    if (path === 'ui.attendance.actor' || path === 'ui.attendance.q' || path === 'settings.payroll.actor') render();
  };

  VIEWS[paths[0]] = myAttendance;
  VIEWS[paths[1]] = teamAttendance;
  paths.forEach((p, i) => { META[p] = ['Attendance', titles[i]]; });
  const nav = NAV_SECTIONS.find(s => s.id === 'employee').items.find(i => i.nest === 'attendance');
  if (nav) {
    delete nav.k;
    nav.children = paths.map((p, i) => [p, titles[i], ['clock', 'users'][i]]);
  }
  const previousCommands = cmdItems;
  cmdItems = () => [...previousCommands(), ...paths.map((path, i) => ({
    sec: 'Go to', id: 'go-' + path, label: titles[i], icon: 'clock', kw: 'attendance login lock clock payroll', run: () => go('#/' + path)
  }))];

  MODALS.attCorrect = mCorrect;
  MODALS.attPerson = mPerson;
  MODALS.attRequest = mRequest;
  MODALS.attDecline = mDecline;
  Object.assign(MODAL_SIZE, { attCorrect: '', attPerson: 'lg', attRequest: '', attDecline: '' });

  const origFresh = freshState;
  freshState = function () {
    const s = origFresh();
    if (!s.data.payroll && window.PayCore) s.data.payroll = PayCore.seed();
    s.data.attendance = A.seed(asOf(), s.data.payroll?.employees || []);
    if (s.data.payroll) A.syncOpenMonths(s.data.attendance, s.data.payroll, asOf());
    return s;
  };

  const origEnsure = typeof ensurePayroll === 'function' ? ensurePayroll : null;
  if (origEnsure) {
    ensurePayroll = function () {
      origEnsure();
      assignDb();
    };
  }

  const origPayCreate = ACT.payCreate;
  if (origPayCreate) {
    ACT.payCreate = () => {
      assignDb();
      origPayCreate();
    };
  }

  assignDb();
  if (HASH.startsWith('#/attendance') || HASH.startsWith('#/payroll') || /^#\/module\?name=Attendance$/.test(HASH)) onRoute();
  else render();
  window.AttendanceUI = { assignDb, syncPayroll, asOf };
})();
