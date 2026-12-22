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
  const actor = () => A.actor(state().actor) || A.actor('employee');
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
  function dayTable(sum, canCorrect) {
    const rows = sum.rows.filter(r => r.status !== 'before');
    return `<div class="att-table-scroll"><table class="tbl"><caption class="sr-only">Daily login and lock times</caption>
      <thead><tr><th>Date</th><th>Status</th><th>Logged in</th><th>Locked</th><th>Tracked</th>${canCorrect ? '<th>Action</th>' : ''}</tr></thead>
      <tbody>${rows.map(r => `<tr>
        <td>${esc(fmtD(r.date))}</td>
        <td>${statusBadge(r.status)}${r.note ? `<div class="xs muted">${esc(r.note)}</div>` : ''}</td>
        <td class="tnum">${esc(timeLabel(r.loginAt))}</td>
        <td class="tnum">${esc(timeLabel(r.lockAt))}</td>
        <td class="tnum">${esc(A.duration(r.minutes))}</td>
        ${canCorrect ? `<td>${r.date <= asOf() && !A.weekend(r.date) ? btn('Correct', { act: 'attCorrectOpen', a: sum.employee, b: r.date, cls: 'btn-sm' }) : ''}</td>` : ''}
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
          ${locked ? badge('Day locked', 'success') : statusBadge(status)}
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
          ${dayTable(sum, false)}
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
      const missing = todayRows.filter(r => r.status === 'open').length;
      const inn = todayRows.filter(r => r.status === 'in').length;
      return `<dl class="att-metrics" aria-label="Today">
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
      </div>
      <div class="modal-foot">${btn('Cancel', { act: 'closeModal' })}<span class="grow"></span>${btn('Save correction', { act: 'attCorrectSave', cls: 'btn-primary' })}</div>`;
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
    attLock: () => perform(next => A.lock(next, actor(), own(), asOf(), new Date()), 'Day locked. Payroll will use this attendance.'),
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
    if (path === 'ui.attendance.actor' || path === 'ui.attendance.q') render();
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
  Object.assign(MODAL_SIZE, { attCorrect: '', attPerson: 'lg' });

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
