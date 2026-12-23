/* Attendance rule checks. Run: node scripts/verify-attendance.js */
const A = require('./attendance-core.js');
const P = require('./payroll-core.js');

let passed = 0;
const failures = [];
function check(name, fn) {
  try { fn(); passed++; }
  catch (e) { failures.push(name + ': ' + (e && e.message || e)); }
}
function eq(a, b, msg) { if (a !== b) throw new Error((msg || '') + ' expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a)); }
function ok(v, msg) { if (!v) throw new Error(msg || 'expected true'); }
function throwsCode(fn, code) {
  try { fn(); } catch (e) { if (e.code === code) return; throw new Error('expected ' + code + ', got ' + (e.code || e.message)); }
  throw new Error('expected ' + code + ', nothing thrown');
}

const pay = P.seed();
const asOf = A.TODAY;
const db = A.seed(asOf, pay.employees);
const emp = A.actor('employee');
const hr = A.actor('hr');
const jabez = pay.employees.find(e => e.id === 'E-1114');

check('seed marks known unpaid days and leaves today open for Jabez', () => {
  eq(A.dayStatus(db, 'E-1108', '2026-11-06', asOf, pay.employees.find(e => e.id === 'E-1108')), 'absent');
  eq(A.dayStatus(db, 'E-1114', asOf, asOf, jabez), 'open');
  ok(!A.dayOf(db, 'E-1114', asOf), 'Jabez has not logged in today');
});

check('login then lock records the day as present', () => {
  A.login(db, emp, 'E-1114', asOf, new Date('2026-11-16T09:40:00'), jabez);
  eq(A.dayStatus(db, 'E-1114', asOf, asOf, jabez), 'in');
  A.lock(db, emp, 'E-1114', asOf, new Date('2026-11-16T18:20:00'));
  eq(A.dayStatus(db, 'E-1114', asOf, asOf, jabez), 'present');
  throwsCode(() => A.login(db, emp, 'E-1114', asOf, new Date(), jabez), 'INVALID');
});

check('employees cannot clock another person', () => {
  throwsCode(() => A.login(db, emp, 'E-1120', asOf, new Date(), pay.employees.find(e => e.id === 'E-1120')), 'FORBIDDEN');
});

check('monthly loss of pay comes from missing login days', () => {
  const ganesh = A.monthSummary(db, 'E-1108', '2026-11', asOf, pay.employees.find(e => e.id === 'E-1108'));
  eq(ganesh.lop, 1, 'Ganesh unpaid leave on 6 Nov');
  const intern = A.monthSummary(db, 'E-1301', '2026-11', asOf, pay.employees.find(e => e.id === 'E-1301'));
  eq(intern.lop, 1, 'intern absence');
});

check('payroll attendance is filled from tracking', () => {
  A.syncPayroll(db, pay, '2026-11', asOf, '2026-11-16T18:20');
  eq(pay.attendance['2026-11'].source, 'Login and lock tracking');
  eq(pay.attendance['2026-11'].records['E-1108'].lop, 1);
  eq(pay.attendance['2026-11'].records['E-1114'].lop, 0);
  const run = P.createRun(pay, P.user(pay, 'u-ganesh'), { month: '2026-12', group: 'SAL', workingDays: 22 });
  A.syncPayroll(db, pay, '2026-12', asOf, '2026-11-16T18:21');
  const v = P.validate(pay, run);
  ok(!v.critical.some(i => i.code === 'attMissing'), 'December attendance is recorded from tracking');
});

check('a manager can correct a day and payroll follows', () => {
  A.correct(db, A.actor('manager'), { employee: 'E-1108', date: '2026-11-06', status: 'present', reason: 'Worked from the client site.' }, asOf, pay.employees.find(e => e.id === 'E-1108'));
  A.syncPayroll(db, pay, '2026-11', asOf);
  eq(pay.attendance['2026-11'].records['E-1108'].lop, 0);
});

check('nobody can correct their own attendance', () => {
  throwsCode(() => A.correct(db, hr, { employee: 'E-1108', date: '2026-11-05', status: 'absent', reason: 'Testing own change.' }, asOf, pay.employees.find(e => e.id === 'E-1108')), 'SOD');
});

check('a day locked under 4 hours is a half day, even at 0 minutes', () => {
  const d2 = A.seed(asOf, pay.employees);
  A.login(d2, emp, 'E-1114', asOf, new Date('2026-11-16T11:53:00'), jabez);
  A.lock(d2, emp, 'E-1114', asOf, new Date('2026-11-16T11:53:00'));
  eq(A.dayStatus(d2, 'E-1114', asOf, asOf, jabez), 'half');
  eq(A.dayOf(d2, 'E-1114', asOf).minutes, 0);
});

check('payroll counts attendance through yesterday and says so', () => {
  const d3 = A.seed(asOf, pay.employees);
  A.login(d3, emp, 'E-1114', asOf, new Date('2026-11-16T09:00:00'), jabez);
  A.lock(d3, emp, 'E-1114', asOf, new Date('2026-11-16T10:00:00'));
  const p3 = P.seed();
  A.syncPayroll(d3, p3, '2026-11', asOf);
  eq(p3.attendance['2026-11'].through, '2026-11-15');
  eq(p3.attendance['2026-11'].records['E-1114'].lop, 0, 'today is not counted until tomorrow');
  A.syncPayroll(d3, p3, '2026-10', asOf);
  eq(p3.attendance['2026-10'].through, '2026-10-31');
});

check('employees ask for corrections; someone else decides', () => {
  const d4 = A.seed(asOf, pay.employees);
  const ganesh = pay.employees.find(e => e.id === 'E-1108');
  throwsCode(() => A.requestCorrection(d4, emp, { date: '2026-11-20', status: 'present', reason: 'Future day' }, asOf, jabez), 'INVALID');
  const req = A.requestCorrection(d4, hr, { date: '2026-11-06', status: 'present', reason: 'I worked from home that day.' }, asOf, ganesh);
  throwsCode(() => A.requestCorrection(d4, hr, { date: '2026-11-06', status: 'present', reason: 'Asking again.' }, asOf, ganesh), 'DUPLICATE');
  throwsCode(() => A.decideRequest(d4, hr, req.id, true, '', asOf, ganesh), 'SOD');
  throwsCode(() => A.decideRequest(d4, A.actor('manager'), req.id, false, 'no', asOf, ganesh), 'INVALID');
  A.decideRequest(d4, A.actor('manager'), req.id, true, '', asOf, ganesh);
  eq(A.dayStatus(d4, 'E-1108', '2026-11-06', asOf, ganesh), 'present');
  eq(A.pendingRequest(d4, 'E-1108', '2026-11-06').state, 'approved');
});

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(passed + ' attendance checks passed');
