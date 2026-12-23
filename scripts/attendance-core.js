/* Attendance tracking from employee login and lock.
   Screens call these functions and never edit punches directly.
   Payroll reads the monthly loss-of-pay figures this module writes. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AttendanceCore = api;
})(globalThis, function () {
  'use strict';

  const TODAY = '2026-11-16';
  const ACTORS = [
    { id: 'employee', employee: 'E-1114', role: 'employee', label: 'Employee' },
    { id: 'manager', employee: 'E-1120', role: 'manager', label: 'Manager' },
    { id: 'hr', employee: 'E-1108', role: 'hr', label: 'HR administrator' }
  ];
  const STATUS = {
    present: ['Present', 'success'],
    half: ['Half day', 'warning'],
    absent: ['Absent', 'danger'],
    in: ['Logged in', 'pending'],
    leave: ['On leave', 'info'],
    weekend: ['Weekend', 'neutral'],
    upcoming: ['Upcoming', 'neutral'],
    open: ['Not logged in', 'neutral'],
    before: ['Before start', 'neutral']
  };
  const ABSENCES = {
    'E-1120|2026-08-12': 1,
    'E-1048|2026-09-09': 1,
    'E-1102|2026-10-07': 1,
    'E-1102|2026-10-08': 1,
    'E-1108|2026-11-06': 1,
    'E-1301|2026-11-04': 1
  };

  class AttError extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }
  const fail = (code, message) => { throw new AttError(code, message); };
  const actor = id => ACTORS.find(a => a.id === id) || null;
  const pad = n => String(n).padStart(2, '0');
  const utc = date => new Date(date + 'T00:00:00Z');
  const iso = date => date.toISOString().slice(0, 10);
  const validDate = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(+utc(date)) && iso(utc(date)) === date;
  const validMonth = month => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(month || ''));
  const plus = (date, n) => iso(new Date(+utc(date) + n * 86400000));
  const weekday = date => utc(date).getUTCDay();
  const weekend = date => weekday(date) === 0 || weekday(date) === 6;
  const monthStart = month => month + '-01';
  const monthEnd = month => {
    const [y, m] = month.split('-').map(Number);
    return iso(new Date(Date.UTC(y, m, 0)));
  };
  const dates = (start, end) => {
    if (!validDate(start) || !validDate(end) || end < start) return [];
    const out = [];
    for (let d = start; d <= end; d = plus(d, 1)) out.push(d);
    return out;
  };
  const keyOf = (employee, date) => employee + '|' + date;
  const dayOf = (db, employee, date) => db.days[keyOf(employee, date)] || null;
  const canManage = a => a && (a.role === 'hr' || a.role === 'manager');
  const canSee = (a, employee) => !!a && (a.employee === employee || canManage(a));
  const stamp = (asOf, now) => {
    const src = now instanceof Date ? now : new Date();
    return asOf + 'T' + pad(src.getHours()) + ':' + pad(src.getMinutes());
  };
  const minutesBetween = (from, to) => {
    if (!from || !to) return 0;
    const a = Date.parse(from.length === 16 ? from + ':00Z' : from);
    const b = Date.parse(to.length === 16 ? to + ':00Z' : to);
    return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.round((b - a) / 60000)) : 0;
  };
  const duration = m => m == null ? '—' : !m ? '0m' : `${m >= 60 ? Math.floor(m / 60) + 'h' : ''}${m % 60 ? (m >= 60 ? ' ' : '') + (m % 60) + 'm' : ''}`;

  function workingDay(date, profile) {
    if (profile?.joinDate && date < profile.joinDate) return false;
    if (profile?.exitDate && date > profile.exitDate) return false;
    return !weekend(date);
  }

  function dayStatus(db, employee, date, asOf, profile) {
    if (profile?.joinDate && date < profile.joinDate) return 'before';
    if (profile?.exitDate && date > profile.exitDate) return 'before';
    if (weekend(date)) return 'weekend';
    if (profile?.onLeave) return 'leave';
    const day = dayOf(db, employee, date);
    if (day?.status === 'present' || day?.status === 'half' || day?.status === 'absent' || day?.status === 'leave') return day.status;
    // Records without tracked minutes are imported days; a tracked day under 4 hours is a half day, even 0 minutes.
    if (day?.loginAt && day?.lockAt) return day.minutes == null || day.minutes >= 240 ? 'present' : 'half';
    if (day?.loginAt && !day.lockAt) return date < asOf ? 'half' : 'in';
    if (date > asOf) return 'upcoming';
    if (date === asOf) return 'open';
    return 'absent';
  }

  function lopDays(status) {
    if (status === 'absent') return 1;
    if (status === 'half') return 0.5;
    return 0;
  }

  function monthSummary(db, employee, month, asOf, profile, opts) {
    const payroll = !!(opts && opts.payroll);
    if (!validMonth(month)) fail('INVALID', 'Choose a valid month.');
    const start = monthStart(month);
    const end = monthEnd(month);
    const through = end < asOf ? end : asOf;
    const rows = dates(start, end).map(date => {
      const status = dayStatus(db, employee, date, asOf, profile);
      const day = dayOf(db, employee, date);
      const counted = workingDay(date, profile) && date < asOf && date <= through && !['leave', 'before', 'weekend'].includes(status);
      // Payroll counts through the end of yesterday so its cut-off is the same for everyone.
      const todayDone = !payroll && date === asOf && ['present', 'half'].includes(status);
      return {
        date, status, counted: counted || todayDone,
        loginAt: day?.loginAt || '',
        lockAt: day?.lockAt || '',
        minutes: day?.minutes || 0,
        note: day?.note || '',
        lop: counted || todayDone ? lopDays(status) : 0
      };
    });
    const elapsed = rows.filter(r => r.counted);
    const lop = elapsed.reduce((n, r) => n + r.lop, 0);
    return {
      employee, month, rows,
      workingDays: elapsed.length,
      present: elapsed.filter(r => r.status === 'present' || r.status === 'in').length,
      half: elapsed.filter(r => r.status === 'half').length,
      absent: elapsed.filter(r => r.status === 'absent' || (r.date === asOf && r.status === 'absent' && !dayOf(db, employee, r.date)?.loginAt)).length,
      lop
    };
  }

  function seed(asOf, employees) {
    const db = { v: 1, asOf: asOf || TODAY, days: {}, log: [] };
    (employees || []).forEach(emp => {
      dates('2026-08-01', plus(db.asOf, -1)).forEach(date => {
        if (!workingDay(date, emp) || emp.onLeave) return;
        if (ABSENCES[keyOf(emp.id, date)]) return;
        db.days[keyOf(emp.id, date)] = {
          loginAt: date + 'T09:32', lockAt: date + 'T18:28', minutes: 536, source: 'login'
        };
      });
      if (workingDay(db.asOf, emp) && !emp.onLeave && emp.id !== 'E-1114') {
        db.days[keyOf(emp.id, db.asOf)] = {
          loginAt: db.asOf + 'T09:28', lockAt: db.asOf + 'T18:10', minutes: 522, source: 'login'
        };
      }
    });
    return db;
  }

  function requireActor(a, employee) {
    if (!a) fail('FORBIDDEN', 'Choose a prototype role first.');
    if (a.employee !== employee && a.role !== 'hr') fail('FORBIDDEN', 'You can only change your own login and lock times.');
  }

  function login(db, a, employee, asOf, now, profile) {
    requireActor(a, employee);
    if (!validDate(asOf)) fail('INVALID', 'The attendance date is invalid.');
    if (profile?.joinDate && asOf < profile.joinDate) fail('INVALID', 'Attendance starts on the joining date.');
    if (weekend(asOf)) fail('INVALID', 'Login tracking is for working days.');
    if (profile?.onLeave) fail('INVALID', 'This employee is on long leave.');
    const key = keyOf(employee, asOf);
    const day = db.days[key];
    if (day?.loginAt && !day.lockAt) fail('INVALID', 'You are already logged in.');
    if (day?.lockAt) fail('INVALID', 'Today is already locked. Ask HR if this needs a correction.');
    db.days[key] = { loginAt: stamp(asOf, now), lockAt: '', minutes: 0, source: 'login' };
    db.log.push({ at: db.days[key].loginAt, by: a.employee, employee, date: asOf, action: 'Logged in' });
    return db.days[key];
  }

  function lock(db, a, employee, asOf, now) {
    requireActor(a, employee);
    const key = keyOf(employee, asOf);
    const day = db.days[key];
    if (!day?.loginAt) fail('INVALID', 'Log in before you lock.');
    if (day.lockAt) fail('INVALID', 'Today is already locked.');
    day.lockAt = stamp(asOf, now);
    day.minutes = minutesBetween(day.loginAt, day.lockAt);
    day.status = day.minutes < 240 ? 'half' : 'present';
    db.log.push({ at: day.lockAt, by: a.employee, employee, date: asOf, action: 'Locked' });
    return day;
  }

  function correct(db, a, input, asOf, profile) {
    if (!canManage(a)) fail('FORBIDDEN', 'Only a manager or HR can correct attendance.');
    const employee = input && input.employee;
    if (employee && employee === a.employee) fail('SOD', 'You can’t correct your own attendance. Ask another manager or HR to do it.');
    const date = input && input.date;
    const status = input && input.status;
    const reason = String(input && input.reason || '').trim();
    if (!employee || !validDate(date)) fail('INVALID', 'Choose an employee and a date.');
    if (!['present', 'half', 'absent', 'leave'].includes(status)) fail('INVALID', 'Choose present, half day, absent or leave.');
    if (reason.length < 5) fail('INVALID', 'Enter a reason for this correction.');
    if (date > asOf) fail('INVALID', 'You can’t correct a future date.');
    if (!workingDay(date, profile) && status !== 'leave') fail('INVALID', 'That date is not a working day.');
    const key = keyOf(employee, date);
    const prev = db.days[key] || {};
    db.days[key] = Object.assign({}, prev, {
      status, note: reason, source: 'correction', correctedBy: a.employee, correctedAt: stamp(asOf)
    });
    if (status === 'present' && !db.days[key].loginAt) {
      db.days[key].loginAt = date + 'T09:30';
      db.days[key].lockAt = date + 'T18:30';
      db.days[key].minutes = 540;
    }
    if (status === 'absent') {
      db.days[key].loginAt = '';
      db.days[key].lockAt = '';
      db.days[key].minutes = 0;
    }
    db.log.push({ at: db.days[key].correctedAt, by: a.employee, employee, date, action: 'Corrected', note: reason });
    return db.days[key];
  }

  function payrollRecords(db, employees, month, asOf) {
    const records = {};
    (employees || []).forEach(emp => {
      if (emp.joinDate && emp.joinDate > monthEnd(month)) return;
      if (emp.exitDate && emp.exitDate < monthStart(month)) return;
      const sum = monthSummary(db, emp.id, month, asOf, emp, { payroll: true });
      records[emp.id] = {
        lop: sum.lop,
        present: sum.present,
        half: sum.half,
        absent: sum.absent,
        workingDays: sum.workingDays
      };
    });
    return records;
  }

  /* Employees ask; a manager or HR (not the same person) decides. */
  const REQUESTABLE = ['present', 'half', 'leave'];
  function requestCorrection(db, a, input, asOf, profile) {
    const employee = a && a.employee;
    if (!employee) fail('FORBIDDEN', 'Only employees with attendance can ask for a correction.');
    const date = input && input.date, status = input && input.status;
    const reason = String(input && input.reason || '').trim();
    if (!validDate(date)) fail('INVALID', 'Choose the day to correct.');
    if (date > asOf) fail('INVALID', 'You can’t ask to correct a future date.');
    if (!workingDay(date, profile)) fail('INVALID', 'That date is not a working day.');
    if (!REQUESTABLE.includes(status)) fail('INVALID', 'Choose present, half day or leave.');
    if (reason.length < 5) fail('INVALID', 'Tell your manager what happened (at least 5 characters).');
    db.requests = db.requests || [];
    if (db.requests.some(r => r.employee === employee && r.date === date && r.state === 'pending')) fail('DUPLICATE', 'You already asked for a correction on this day.');
    const req = { id: 'CR-' + (db.requests.length + 1), employee, date, status, reason, at: stamp(asOf), state: 'pending' };
    db.requests.push(req);
    db.log.push({ at: req.at, by: employee, employee, date, action: 'Correction requested', note: reason });
    return req;
  }
  function pendingRequest(db, employee, date) {
    return (db.requests || []).filter(r => r.employee === employee && r.date === date).slice(-1)[0] || null;
  }
  function decideRequest(db, a, id, approve, note, asOf, profile) {
    if (!canManage(a)) fail('FORBIDDEN', 'Only a manager or HR can decide on corrections.');
    const req = (db.requests || []).find(r => r.id === id);
    if (!req) fail('NOT_FOUND', 'That request no longer exists.');
    if (req.state !== 'pending') fail('INVALID', 'This request was already decided.');
    if (req.employee === a.employee) fail('SOD', 'Someone else must decide on your own request.');
    const why = String(note || '').trim();
    if (!approve && why.length < 5) fail('INVALID', 'Tell the employee why (at least 5 characters).');
    if (approve) correct(db, a, { employee: req.employee, date: req.date, status: req.status, reason: 'Approved request: ' + req.reason }, asOf, profile);
    Object.assign(req, { state: approve ? 'approved' : 'declined', decidedBy: a.employee, decidedAt: stamp(asOf), note: why });
    if (!approve) db.log.push({ at: req.decidedAt, by: a.employee, employee: req.employee, date: req.date, action: 'Correction declined', note: why });
    return req;
  }

  function syncPayroll(attDb, payDb, month, asOf, at) {
    if (!payDb || !validMonth(month)) return null;
    const records = payrollRecords(attDb, payDb.employees || [], month, asOf || attDb.asOf || TODAY);
    payDb.attendance = payDb.attendance || {};
    const yesterday = plus(asOf || attDb.asOf || TODAY, -1);
    payDb.attendance[month] = {
      source: 'Login and lock tracking',
      through: yesterday < monthEnd(month) ? yesterday : monthEnd(month),
      importedAt: at || stamp(asOf || TODAY),
      records
    };
    return payDb.attendance[month];
  }

  function syncOpenMonths(attDb, payDb, asOf, at) {
    const months = new Set(['2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    Object.keys(payDb?.attendance || {}).forEach(m => months.add(m));
    (payDb?.runs || []).forEach(r => months.add(r.month));
    months.forEach(month => syncPayroll(attDb, payDb, month, asOf, at));
  }

  return {
    TODAY, ACTORS, STATUS, AttError,
    actor, validDate, validMonth, plus, weekend, monthStart, monthEnd, dates, keyOf, dayOf,
    canManage, canSee, duration, workingDay, dayStatus, monthSummary, seed,
    login, lock, correct, requestCorrection, pendingRequest, decideRequest, payrollRecords, syncPayroll, syncOpenMonths, stamp
  };
});
