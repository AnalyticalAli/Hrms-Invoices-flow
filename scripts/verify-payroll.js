/* Payroll rule checks. Run: node scripts/verify-payroll.js */
const P = require('./payroll-core.js');

let passed = 0;
const failures = [];
function check(name, fn){
  try{ fn(); passed++; }
  catch(e){ failures.push(name+': '+(e && e.message || e)); }
}
function eq(a, b, msg){ if(a!==b) throw new Error((msg||'')+' expected '+JSON.stringify(b)+', got '+JSON.stringify(a)); }
function ok(v, msg){ if(!v) throw new Error(msg||'expected true'); }
function throwsCode(fn, code){
  try{ fn(); }catch(e){ if(e.code===code) return; throw new Error('expected '+code+', got '+(e.code||e.message)); }
  throw new Error('expected '+code+', nothing thrown');
}

let t = 0;
P.setClock(() => { t++; return '2026-11-16T'+String(8+Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0'); });
const fresh = () => P.seal(P.seed());
const U = (db, id) => P.user(db, id);

check('calculation formula is unchanged', () => {
  const emp = { id:'X', name:'X', dept:'D', salaries:[] };
  const s = { basis:'monthly', monthly:52000, basic:20800, pf:true, esi:false, tds:1800 };
  const l = P.calcLine(emp, s, 22, 1);
  eq(l.lop, 2364, 'lop'); eq(l.pf, 1800, 'pf'); eq(l.deductions, 1800+1800+2364, 'deductions'); eq(l.net, 52000-5964, 'net');
  const i = P.calcLine(emp, { basis:'monthly', monthly:20000, basic:20000, pf:false, esi:true, tds:0 }, 21, 1);
  eq(i.esi, 143, 'esi'); eq(i.erEsi, Math.round(19048*0.0325), 'employer esi');
});

check('seed runs reconcile and use every state except draft', () => {
  const db = fresh();
  const states = new Set(db.runs.map(r=>r.status));
  ['finalized','approved','pending','returned'].forEach(s=>ok(states.has(s), 'missing '+s));
  db.runs.forEach(r=>(r.versions||[]).forEach(v=>{
    const tt = P.totals(v.lines);
    eq(tt.gross - tt.deductions, tt.net, r.id+' v'+v.v);
    eq(tt.net, v.totals.net, r.id+' stored total');
  }));
  ok(P.verifyLog(db).ok, 'seed log verifies');
});

check('duplicate run for the same month and group is blocked', () => {
  const db = fresh();
  throwsCode(() => P.createRun(db, U(db,'u-ganesh'), { month:'2026-11', group:'SAL' }), 'DUPLICATE');
  const r = P.createRun(db, U(db,'u-ganesh'), { month:'2026-12', group:'SAL' });
  eq(r.status, 'draft');
});

check('checkers and employees cannot create runs', () => {
  const db = fresh();
  throwsCode(() => P.createRun(db, U(db,'u-priya'), { month:'2026-12', group:'SAL' }), 'FORBIDDEN');
  throwsCode(() => P.createRun(db, U(db,'u-jabez'), { month:'2026-12', group:'SAL' }), 'FORBIDDEN');
});

check('eligibility: not joined, missing salary and incomplete records', () => {
  const db = fresh();
  const r = P.createRun(db, U(db,'u-ganesh'), { month:'2026-12', group:'SAL' });
  const by = Object.fromEntries(P.roster(db, r).map(x=>[x.emp.id, x.el.code]));
  eq(by['E-1201'], 'notJoined'); eq(by['E-1190'], 'noSalary'); eq(by['E-1195'], 'incomplete'); eq(by['E-1188'], 'leave');
  ok(!r.draft.selected['E-1201'] && !r.draft.selected['E-1190'], 'ineligible not preselected');
  throwsCode(() => P.setSelected(db, U(db,'u-ganesh'), r.id, 'E-1201', true), 'INVALID');
});

check('critical errors block submission in the service layer', () => {
  const db = fresh();
  const g = U(db,'u-ganesh');
  const r = P.createRun(db, g, { month:'2026-12', group:'SAL' });
  const v = P.validate(db, r);
  ok(v.critical.some(i=>i.code==='pan'), 'missing PAN is critical');
  ok(v.critical.some(i=>i.code==='attMissing'), 'missing attendance is critical');
  throwsCode(() => P.submit(db, g, r.id, { reviewer:'u-priya', ackWarnings:true }), 'BLOCKED');
  eq(r.status, 'draft');
});

check('invalid attendance and missing reasons are critical', () => {
  const db = fresh();
  const g = U(db,'u-ganesh');
  const r = P.createRun(db, g, { month:'2026-12', group:'SAL' });
  P.setLop(db, g, r.id, 'E-1042', 40);
  const v = P.validate(db, r);
  ok(v.critical.some(i=>i.code==='attInvalid' && i.emp==='E-1042'), 'LOP above working days');
  ok(v.critical.some(i=>i.code==='attReason' && i.emp==='E-1042'), 'reason required');
});

check('maker cannot approve their own run; assigned checker can', () => {
  const db = fresh();
  const arun = U(db,'u-arun'), priya = U(db,'u-priya');
  throwsCode(() => P.approve(db, arun, 'PR-2026-11-INT', 1), 'SOD');
  throwsCode(() => P.approve(db, U(db,'u-ganesh'), 'PR-2026-11-INT', 1), 'FORBIDDEN');
  P.approve(db, priya, 'PR-2026-11-INT', 1);
  eq(P.run(db,'PR-2026-11-INT').status, 'approved');
});

check('a preparer cannot be chosen as approver', () => {
  const db = fresh();
  const arun = U(db,'u-arun');
  const r = P.createRun(db, arun, { month:'2026-12', group:'INT' });
  ['E-1301','E-1302'].forEach(id=>{ P.setLop(db, arun, r.id, id, 0); P.setLopReason(db, arun, r.id, id, 'No unpaid leave recorded by manager.'); });
  throwsCode(() => P.submit(db, arun, r.id, { reviewer:'u-arun', ackWarnings:true }), 'SOD');
  ok(!P.reviewersFor(db, r).some(u=>u.id==='u-arun'), 'not offered as reviewer');
});

check('stale approval is refused', () => {
  const db = fresh();
  throwsCode(() => P.approve(db, U(db,'u-priya'), 'PR-2026-11-INT', 7), 'STALE');
});

check('send back needs a reason and keeps the submitted version', () => {
  const db = fresh();
  const priya = U(db,'u-priya'), g = U(db,'u-ganesh');
  throwsCode(() => P.sendBack(db, priya, 'PR-2026-11-INT', 1, 'no'), 'INVALID');
  const r = P.run(db, 'PR-2026-11-SAL');
  const before = JSON.stringify(r.versions[0]);
  P.startRevision(db, g, r.id);
  P.setLop(db, g, r.id, 'E-1108', 1);
  P.setLopReason(db, g, r.id, 'E-1108', 'Unpaid leave on 6 Nov confirmed.');
  P.submit(db, g, r.id, { reviewer:'u-priya', ackWarnings:true });
  eq(JSON.stringify(r.versions[0]), before, 'version 1 unchanged');
  eq(r.versions.length, 2); eq(r.versions[1].basedOn, 1);
  ok(Object.isFrozen(r.versions[0]), 'version is frozen');
  throwsCode(() => { 'use strict'; r.versions[0].lines[0].net = 1; }, undefined);
});

check('finalize locks, generates payslips once and never pays', () => {
  const db = fresh();
  const g = U(db,'u-ganesh');
  throwsCode(() => P.finalize(db, g, 'PR-2026-10-INT', {}), 'CONFIRM');
  const before = db.payslips.length;
  P.finalize(db, g, 'PR-2026-10-INT', { confirm:true });
  const r = P.run(db, 'PR-2026-10-INT');
  eq(r.status, 'finalized'); eq(db.payslips.length - before, r.versions[0].lines.length);
  throwsCode(() => P.finalize(db, g, 'PR-2026-10-INT', { confirm:true }), 'ALREADY');
  throwsCode(() => P.setLop(db, g, 'PR-2026-10-INT', 'E-1301', 3), 'LOCKED');
  ok(!JSON.stringify(r).match(/"paid"|payment/i), 'no payment fields on the run');
});

check('employees only see their own payslips', () => {
  const db = fresh();
  const jabez = U(db,'u-jabez');
  const mine = P.listPayslips(db, jabez);
  ok(mine.length>0 && mine.every(p=>p.empId==='E-1114'), 'own only');
  const other = db.payslips.find(p=>p.empId!=='E-1114');
  throwsCode(() => P.getPayslip(db, jabez, other.id), 'FORBIDDEN');
  throwsCode(() => P.recordPayslipEvent(db, jabez, other.id, 'downloaded'), 'FORBIDDEN');
  eq(P.listPayslips(db, U(db,'u-priya')).length, db.payslips.length, 'staff see all');
});

check('settings changes are dated and do not rewrite finalized runs', () => {
  const db = fresh();
  const g = U(db,'u-ganesh');
  const oct = JSON.stringify(P.run(db,'PR-2026-10-SAL').versions);
  throwsCode(() => P.updateSetting(db, U(db,'u-priya'), 'unusualPct', 10, { effectiveFrom:'2026-12', reason:'Tighter checks' }), 'FORBIDDEN');
  throwsCode(() => P.updateSetting(db, g, 'unusualPct', 10, { effectiveFrom:'2026-12', reason:'' }), 'INVALID');
  P.updateSetting(db, g, 'unusualPct', 10, { effectiveFrom:'2026-12', reason:'Tighter checks from December.' });
  eq(P.settingAt(db, 'unusualPct', '2026-11'), 20); eq(P.settingAt(db, 'unusualPct', '2026-12'), 10);
  eq(JSON.stringify(P.run(db,'PR-2026-10-SAL').versions), oct, 'finalized snapshot unchanged');
});

check('activity log detects edits', () => {
  const db = fresh();
  ok(P.verifyLog(db).ok);
  const copy = JSON.parse(JSON.stringify(db));
  copy.log[3].note = 'edited';
  const res = P.verifyLog(copy);
  ok(!res.ok && res.brokenAt===4, 'tampering found at entry 4');
});

check('submitted drafts cannot be deleted', () => {
  const db = fresh();
  const g = U(db,'u-ganesh');
  P.startRevision(db, g, 'PR-2026-11-SAL');
  throwsCode(() => P.deleteDraft(db, g, 'PR-2026-11-SAL'), 'LOCKED');
});

check('absences found after finalizing are carried into the next run', () => {
  const db = fresh(), g = U(db,'u-ganesh');
  db.attendance['2026-10'].records['E-1114'] = { lop:1 };
  P.startRevision(db, g, 'PR-2026-11-SAL');
  const r = P.run(db, 'PR-2026-11-SAL');
  const jab = P.draftLines(db, r).find(l=>l.id==='E-1114');
  const auto = jab.adjustments.find(a=>a.auto);
  ok(auto, 'automatic line exists'); eq(auto.kind, 'deduction'); eq(auto.amount, Math.round(64000/21));
  const others = P.draftLines(db, r).filter(l=>l.id!=='E-1114' && l.adjustments.some(a=>a.auto));
  eq(others.length, 0, 'seed months carry nothing');
});

check('the cut-off is a warning the maker must confirm', () => {
  const db = fresh(), g = U(db,'u-ganesh');
  db.attendance['2026-11'].through = '2026-11-15';
  P.startRevision(db, g, 'PR-2026-11-SAL');
  const v = P.validate(db, P.run(db, 'PR-2026-11-SAL'));
  const w = v.warnings.find(x=>x.code==='cutoff');
  ok(w && /15 Nov 2026/.test(w.msg) && /11 working days/.test(w.msg), w && w.msg);
  throwsCode(()=>P.submit(db, g, 'PR-2026-11-SAL', { reviewer:'u-priya' }), 'ACK');
});

check('a maker changing their own pay is flagged for the approver', () => {
  const db = fresh(), g = U(db,'u-ganesh');
  P.startRevision(db, g, 'PR-2026-11-SAL');
  P.addAdjustment(db, g, 'PR-2026-11-SAL', 'E-1108', { kind:'bonus', label:'Retention bonus', amount:5000, reason:'Agreed retention' });
  const v = P.validate(db, P.run(db, 'PR-2026-11-SAL'));
  ok(v.warnings.some(x=>x.code==='self' && /Ganesh changed their own pay/.test(x.msg)), 'self warning');
  const s = P.submit(db, g, 'PR-2026-11-SAL', { reviewer:'u-priya', ackWarnings:true });
  ok(s.warningItems.some(x=>x.code==='self'), 'kept on the version');
});

check('a revision lists what changed since the returned version', () => {
  const db = fresh(), g = U(db,'u-ganesh');
  db.attendance['2026-11'].records['E-1108'] = { lop:1 };
  P.startRevision(db, g, 'PR-2026-11-SAL');
  const ch = P.revisionChanges(db, P.run(db, 'PR-2026-11-SAL'));
  const c = ch.find(x=>x.id==='E-1108');
  ok(c && c.cause==='tracking' && c.step===3, JSON.stringify(ch));
});

check('an unsubmitted draft can change month; a submitted run or a taken month cannot', () => {
  const db = fresh(), g = U(db,'u-ganesh');
  const r = P.createRun(db, g, { month:'2027-01', group:'SAL', workingDays:22, payDate:'2027-01-31' });
  const moved = P.changePeriod(db, g, r.id, { month:'2026-12', group:'SAL' });
  ok(moved.id==='PR-2026-12-SAL' && moved.periodStart==='2026-12-01' && moved.payDate==='2026-12-31' && !P.run(db,'PR-2027-01-SAL'), JSON.stringify(moved).slice(0,200));
  let dup; try{ P.changePeriod(db, g, moved.id, { month:'2026-11', group:'SAL' }); }catch(e){ dup = e.code; }
  ok(dup==='DUPLICATE', 'taken month: '+dup);
  let locked; try{ P.changePeriod(db, g, 'PR-2026-11-SAL', { month:'2027-02', group:'SAL' }); }catch(e){ locked = e.code; }
  ok(locked==='LOCKED', 'submitted run: '+locked);
});

check('combined payroll covers both groups and blocks overlapping runs', () => {
  const db=fresh(), maker=U(db,'u-ganesh'), month='2026-12';
  const r=P.createRun(db,maker,{month,group:'BOTH'});
  const lines=P.draftLines(db,r);
  for(const group of ['SAL','INT']){
    ok(lines.some(l=>l.group===group),group);
    throwsCode(()=>P.createRun(db,maker,{month,group}),'DUPLICATE');
  }
  eq(new Set(lines.map(l=>l.id)).size,lines.length);
  throwsCode(()=>P.createRun(db,maker,{month:'2026-08',group:'BOTH'}),'DUPLICATE');
  P.finalize(db,maker,'PR-2026-10-INT',{confirm:true});
  ok(P.comparisonBase(db,r).lines.some(l=>l.group==='INT'));
});

check('payslip email is staff-only and does not count as employee access',()=>{
  const db=fresh(), emp=U(db,'u-jabez'), ps=P.listPayslips(db,emp)[0];
  for(const type of ['email-demo','email-draft']){
    throwsCode(()=>P.recordPayslipEvent(db,emp,ps.id,type),'FORBIDDEN');
    const ev=P.recordPayslipEvent(db,U(db,'u-ganesh'),ps.id,type);
    eq(ev.self,false);
    eq(P.payslipEvents(db,ps.id).slice(-1)[0].type,type);
  }
});

if(failures.length){
  console.error('PAYROLL CHECK FAILED ('+failures.length+')');
  failures.forEach(f=>console.error(' - '+f));
  process.exit(1);
}
console.log('OK', passed, 'payroll rule checks passed');
