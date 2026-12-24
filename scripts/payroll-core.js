/* APTCORE payroll core: rules, calculations and every state change for pay runs.
   Screens call these functions and never edit runs directly, so the same checks hold
   whichever screen triggers them. This is the in-browser stand-in for the payroll
   service: a production backend must enforce the same rules on its side.
   Scope: APTCORE prepares, checks, approves and finalizes payroll and issues payslips.
   It never initiates, sends or confirms salary transfers. */
(function (root) {
  'use strict';

  const CALC_VERSION = 'calc-2026.1';
  const FULL_MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const ROLE_LABEL = { maker:'Payroll maker', checker:'Payroll checker', employee:'Employee' };
  const ROLE_PERMS = {
    maker:['view','prepare','submit','finalize','reports','payslips.all','settings'],
    checker:['view','review','reports','payslips.all'],
    employee:['payslips.own']
  };
  const STATUS = {
    draft:['Draft','neutral'],
    pending:['Awaiting approval','pending'],
    returned:['Sent back','danger'],
    approved:['Approved','info'],
    finalized:['Finalized','violet']
  };
  const SETTING_RULES = {
    approvalLeadDays:{ label:'Approval due', unit:'days before pay date', min:0, max:15 },
    defaultWorkingDays:{ label:'Default working days', unit:'days', min:1, max:31 },
    unusualPct:{ label:'Unusual change warning', unit:'% change in net pay', min:1, max:100 }
  };

  class PayError extends Error {
    constructor(code, message){ super(message); this.code = code; }
  }
  const fail = (code, message) => { throw new PayError(code, message); };

  let clock = () => new Date().toISOString().slice(0,16);
  const now = () => clock();

  /* ---------- small helpers ---------- */
  const clone = o => o==null ? o : JSON.parse(JSON.stringify(o));
  function deepFreeze(o){
    if(o && typeof o==='object' && !Object.isFrozen(o)){
      Object.freeze(o);
      Object.keys(o).forEach(k => deepFreeze(o[k]));
    }
    return o;
  }
  const sum = (rows, k) => (rows||[]).reduce((a,r)=>a+(+r[k]||0), 0);
  const money = n => Math.round(+n||0);
  function monthLabel(ym){ const [y,m] = String(ym).split('-').map(Number); return FULL_MON[m-1]+' '+y; }
  function monthEnd(ym){ const [y,m] = String(ym).split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0,10); }
  function daysInMonth(ym){ return +monthEnd(ym).slice(8,10); }
  function addDays(iso, n){ const d = new Date(iso.slice(0,10)+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); }
  const SHORT_MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function dateLabel(iso){ const [y,m,d] = String(iso).slice(0,10).split('-').map(Number); return d+' '+SHORT_MON[m-1]+' '+y; }
  function validMonth(ym){ return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(ym||'')); }
  function shiftMonth(ym, n){ const [y,m] = String(ym).split('-').map(Number); return new Date(Date.UTC(y, m-1+n, 1)).toISOString().slice(0,7); }
  function weekdaysBetween(from, to){
    let n = 0;
    for(let d = from; d && to && d<=to; d = addDays(d, 1)){ const w = new Date(d+'T00:00:00Z').getUTCDay(); if(w!==0 && w!==6) n++; }
    return n;
  }

  /* ---------- people and permissions ---------- */
  const user = (db, id) => (db.users||[]).find(u=>u.id===id) || null;
  const userName = (db, id) => { const u = user(db, id); return u ? u.name : (id||'—'); };
  function can(u, perm){ return !!u && (u.roles||[]).some(r => (ROLE_PERMS[r]||[]).includes(perm)); }
  function need(u, perm, message){ if(!can(u, perm)) fail('FORBIDDEN', message || 'You don’t have permission for this payroll action.'); }
  const employee = (db, id) => (db.employees||[]).find(e=>e.id===id) || null;
  const bothGroups = {id:'BOTH', name:'Salaried staff and interns'};
  const runGroups = db => [...db.groups, bothGroups];
  const includesGroup = (id, member) => id===member || (id==='BOTH' && ['SAL','INT'].includes(member));
  const group = (db, id) => id==='BOTH' ? bothGroups : (db.groups||[]).find(g=>g.id===id) || null;
  const run = (db, id) => (db.runs||[]).find(r=>r.id===id) || null;
  function mustRun(db, id){ const r = run(db, id); if(!r) fail('NOT_FOUND', 'Pay run '+id+' was not found.'); return r; }

  /* ---------- settings with effective dates ---------- */
  function settingAt(db, key, month){
    const s = db.settings || {};
    let val = s.base ? s.base[key] : undefined;
    (s.history||[]).filter(h=>h.key===key && (!month || h.effectiveFrom<=month))
      .sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom) || a.at.localeCompare(b.at))
      .forEach(h=>{ val = h.to; });
    return val;
  }
  function updateSetting(db, actor, key, value, opts){
    need(actor, 'settings', 'Only payroll makers can change payroll settings.');
    const rule = SETTING_RULES[key]; if(!rule) fail('INVALID', 'That setting can’t be changed here.');
    const v = Number(value);
    if(!Number.isInteger(v) || v<rule.min || v>rule.max) fail('INVALID', `Enter a whole number from ${rule.min} to ${rule.max}.`);
    const effectiveFrom = opts && opts.effectiveFrom;
    if(!validMonth(effectiveFrom)) fail('INVALID', 'Choose the month this change takes effect.');
    const reason = String(opts && opts.reason || '').trim();
    if(reason.length<5) fail('INVALID', 'Enter a reason for this change.');
    const from = settingAt(db, key, effectiveFrom);
    if(from===v) fail('INVALID', 'That is already the value for '+monthLabel(effectiveFrom)+'.');
    db.settings.history = db.settings.history || [];
    const entry = deepFreeze({ key, from, to:v, effectiveFrom, reason, by:actor.id, at:now() });
    db.settings.history.push(entry);
    appendLog(db, actor, { action:'Setting changed', note:`${rule.label}: ${from} → ${v} from ${monthLabel(effectiveFrom)}. ${reason}` });
    return entry;
  }

  /* ---------- calculation (formulas unchanged from the previous payroll screen) ---------- */
  function salaryFor(emp, month){
    const list = (emp && emp.salaries || []).filter(s=>!month || s.from<=month).sort((a,b)=>a.from.localeCompare(b.from));
    return list.length ? list[list.length-1] : null;
  }
  function priorSalary(emp, month){
    const cur = salaryFor(emp, month); if(!cur) return null;
    const list = (emp.salaries||[]).filter(s=>s.from<cur.from).sort((a,b)=>a.from.localeCompare(b.from));
    return list.length ? list[list.length-1] : null;
  }
  function basisText(s){
    if(!s) return '';
    return s.basis==='annual' ? 'Annual CTC ₹'+Math.round(s.ctc).toLocaleString('en-IN') : 'Monthly gross ₹'+Math.round(s.monthly).toLocaleString('en-IN');
  }
  function calcLine(emp, s, workingDays, lopDays){
    const working = Math.max(1, +workingDays || 22);
    const lopN = Math.min(working, Math.max(0, +lopDays || 0));
    if(!s) return { id:emp.id, name:emp.name, dept:emp.dept, title:emp.title||'', blocked:'Missing salary structure', lopDays:lopN };
    const gross = Math.round(s.monthly);
    const basic = Math.round(s.basic);
    const lop = Math.round(gross / working * lopN);
    const pf = s.pf ? Math.round(Math.min(basic, 15000) * 0.12) : 0;
    const esiBase = Math.max(0, gross - lop);
    const esi = s.esi && esiBase <= 21000 ? Math.round(esiBase * 0.0075) : 0;
    const tds = Math.round(s.tds || 0);
    const deductions = pf + esi + tds + lop;
    const erPf = s.pf ? pf : 0;
    const erEsi = s.esi && esiBase <= 21000 ? Math.round(esiBase * 0.0325) : 0;
    return {
      id:emp.id, name:emp.name, dept:emp.dept, title:emp.title||'',
      gross, basic, pf, esi, tds, lop, lopDays:lopN, deductions, net:gross-deductions,
      employer:erPf+erEsi, erPf, erEsi, basis:basisText(s), exception:''
    };
  }

  /* ---------- eligibility ---------- */
  function eligibility(db, emp, r){
    if(!includesGroup(r.group, emp.group)) return null;
    if(emp.joinDate && emp.joinDate>r.periodEnd) return { code:'notJoined', label:'Joins '+dateLabel(emp.joinDate), selectable:false, preselect:false };
    if(emp.exitDate && emp.exitDate<r.periodStart) return { code:'exited', label:'Left on '+dateLabel(emp.exitDate), selectable:false, preselect:false };
    if(!salaryFor(emp, r.month)) return { code:'noSalary', label:'Missing salary structure', selectable:false, preselect:false, owner:'HR' };
    if(emp.onLeave) return { code:'leave', label:'On long leave', selectable:true, preselect:false };
    if(!emp.pan) return { code:'incomplete', label:'PAN missing', selectable:true, preselect:true, owner:'HR' };
    return { code:'eligible', label:'Eligible', selectable:true, preselect:true };
  }
  function roster(db, r){
    return (db.employees||[]).map(e=>({ emp:e, el:eligibility(db, e, r) })).filter(x=>x.el);
  }

  /* ---------- attendance ---------- */
  function attendanceSource(db, month, empId){
    const m = db.attendance && db.attendance[month];
    return m && m.records && m.records[empId] ? m.records[empId] : null;
  }
  function attendanceMeta(db, month){
    const m = db.attendance && db.attendance[month];
    return m ? { source:m.source, importedAt:m.importedAt, through:m.through||null } : null;
  }
  /* How much of the pay period the attendance figures cover. Days after the cut-off are paid
     as present; absences found later are carried into the next month's run (see priorLopAdjustment). */
  function coverage(r, meta){
    const through = meta && meta.through;
    if(!through || through>=r.periodEnd) return { through:through||null, state:'complete', remaining:0 };
    if(through<r.periodStart) return { through, state:'notStarted', remaining:weekdaysBetween(r.periodStart, r.periodEnd) };
    return { through, state:'partial', remaining:weekdaysBetween(addDays(through, 1), r.periodEnd) };
  }
  function lopFor(db, r, draft, empId){
    const o = draft.att && draft.att[empId];
    if(o) return o.lop;
    const s = attendanceSource(db, r.month, empId);
    return s ? s.lop : null;
  }

  /* ---------- lines and totals ---------- */
  /* Loss of pay that changed after last month's run was finalized: absences after its cut-off,
     or corrections made later. Carried into this run as an automatic line, never edited by hand.
     Months where the maker overrode the figure are left alone: the override was a decision. */
  function priorLopAdjustment(db, r, emp){
    const prevMonth = shiftMonth(r.month, -1);
    const prev = (db.runs||[]).find(x=>includesGroup(x.group, emp.group) && x.month===prevMonth && x.status==='finalized');
    if(!prev) return null;
    const pv = versionOf(prev, prev.finalized.v);
    const pl = pv && pv.lines.find(l=>l.id===emp.id);
    if(!pl || (pv.inputs && pv.inputs.att && pv.inputs.att[emp.id])) return null;
    const cur = attendanceSource(db, prev.month, emp.id);
    if(!cur) return null;
    const delta = Math.round((cur.lop - (pl.lopDays||0))*2)/2;
    if(!delta) return null;
    const rate = (pl.baseGross!=null ? pl.baseGross : pl.gross) / Math.max(1, pv.workingDays || 22);
    const amount = Math.round(rate*Math.abs(delta));
    if(!amount) return null;
    const days = Math.abs(delta)+(Math.abs(delta)===1?' day':' days');
    return {
      id:'AUTO-PRIOR-'+prev.month, auto:true, kind:delta>0 ? 'deduction' : 'allowance',
      label:delta>0 ? `${prev.label} loss of pay found after finalizing (${days})` : `${prev.label} loss of pay refunded (${days})`,
      amount, reason:`${prev.label} attendance now shows ${cur.lop} loss-of-pay days; ${pl.lopDays||0} were deducted when it was finalized.`,
      by:'system', at:'', fromRun:prev.id, days:delta
    };
  }
  function lineFor(db, r, draft, emp){
    const s = salaryFor(emp, r.month);
    const lopRaw = lopFor(db, r, draft, emp.id);
    const base = calcLine(emp, s, r.workingDays, lopRaw);
    if(base.blocked) return base;
    const prior = priorLopAdjustment(db, r, emp);
    const adj = ((draft.adj && draft.adj[emp.id]) || []).concat(prior ? [prior] : []);
    const adjEarn = adj.filter(a=>a.kind!=='deduction').reduce((t,a)=>t+money(a.amount), 0);
    const adjDed = adj.filter(a=>a.kind==='deduction').reduce((t,a)=>t+money(a.amount), 0);
    const line = Object.assign(base, {
      pan:emp.pan||'', group:emp.group,
      baseGross:base.gross, adjEarn, adjDed, adjustments:clone(adj)
    });
    line.gross = base.gross + adjEarn;
    line.deductions = base.deductions + adjDed;
    line.net = line.gross - line.deductions;
    if(emp.onLeave) line.exception = 'On long leave and included';
    return line;
  }
  function draftLines(db, r){
    const d = r.draft || {};
    return roster(db, r).filter(x=>d.selected && d.selected[x.emp.id] && x.el.selectable).map(x=>lineFor(db, r, d, x.emp));
  }
  function draftExcluded(db, r){
    const d = r.draft || {};
    return roster(db, r).filter(x=>!(d.selected && d.selected[x.emp.id] && x.el.selectable)).map(x=>{
      const manual = d.removed && d.removed[x.emp.id];
      const reason = x.el.code==='eligible' || x.el.code==='incomplete'
        ? (manual ? 'Removed by '+userName(db, manual.by) : 'Not selected')
        : x.el.label;
      return { id:x.emp.id, name:x.emp.name, reason };
    });
  }
  function totals(lines){
    lines = lines || [];
    return {
      count:lines.length, gross:sum(lines,'gross'), deductions:sum(lines,'deductions'), net:sum(lines,'net'),
      employer:sum(lines,'employer'), basic:sum(lines,'basic'), pf:sum(lines,'pf'), esi:sum(lines,'esi'),
      tds:sum(lines,'tds'), lop:sum(lines,'lop'), adjEarn:sum(lines,'adjEarn'), adjDed:sum(lines,'adjDed'),
      erPf:sum(lines,'erPf'), erEsi:sum(lines,'erEsi')
    };
  }

  /* ---------- versions and comparisons ---------- */
  const latest = r => r && r.versions && r.versions.length ? r.versions[r.versions.length-1] : null;
  const versionOf = (r, v) => (r && r.versions || []).find(x=>x.v===v) || null;
  function decisionFor(r, v){ return (r.decisions||[]).filter(d=>d.v===v).slice(-1)[0] || null; }
  function linesOf(r){
    if(!r) return [];
    if(r.status==='finalized' || r.status==='approved'){ const s = versionOf(r, r.approvedVersion); return s ? s.lines : []; }
    const s = latest(r);
    if(r.status==='pending' || r.status==='returned') return s ? s.lines : [];
    return [];
  }
  function previousFinalized(db, r){
    return (db.runs||[]).filter(x=>includesGroup(x.group,r.group) && x.status==='finalized' && x.month<r.month)
      .sort((a,b)=>b.month.localeCompare(a.month))[0] || null;
  }
  function comparisonBase(db, r){
    const sources = db.groups.filter(g=>includesGroup(r.group,g.id)).map(g=>({
      group:g.id, run:previousFinalized(db,{month:r.month,group:g.id})
    })).filter(x=>x.run);
    if(!sources.length) return null;
    const runs = [...new Set(sources.map(x=>x.run))];
    return {
      label:[...new Set(runs.map(x=>x.label))].join(' / '),
      description:runs.map(x=>x.label+' - '+group(db,x.group).name+' (v'+x.finalized.v+')').join(', '),
      lines:sources.flatMap(x=>linesOf(x.run).filter(l=>l.group===x.group))
    };
  }
  function compareLines(before, after){
    const a = new Map((before||[]).map(l=>[l.id,l])), b = new Map((after||[]).map(l=>[l.id,l]));
    const ids = [...new Set([...a.keys(), ...b.keys()])];
    return ids.map(id=>{
      const x = a.get(id), y = b.get(id);
      const kind = !x ? 'added' : !y ? 'removed' : (x.net!==y.net || x.gross!==y.gross || x.deductions!==y.deductions) ? 'changed' : 'same';
      return { id, name:(y||x).name, kind, before:x||null, after:y||null, delta:(y?y.net:0)-(x?x.net:0) };
    }).sort((p,q)=>p.name.localeCompare(q.name));
  }

  /* What changed in a revision against the version that was sent back, and why. */
  function revisionChanges(db, r){
    if(!r.revisionOf) return [];
    const prior = versionOf(r, r.revisionOf); if(!prior) return [];
    const before = new Map(prior.lines.map(l=>[l.id,l]));
    const after = new Map(draftLines(db, r).map(l=>[l.id,l]));
    const pin = prior.inputs || {}, d = r.draft || {};
    const out = [];
    const push = (l, step, cause, detail, delta) => out.push({ id:l.id, name:l.name, step, cause, detail, delta });
    [...new Set([...before.keys(), ...after.keys()])].forEach(id=>{
      const a = before.get(id), b = after.get(id);
      if(!b){ push(a, 2, 'removed', 'Removed from this run', -a.net); return; }
      if(!a){ push(b, 2, 'added', 'Added to this run', b.net); return; }
      if((a.lopDays||0)!==(b.lopDays||0)){
        const o = d.att && d.att[id], po = pin.att && pin.att[id];
        const manual = o && (!po || po.lop!==o.lop);
        push(b, 3, manual ? 'override' : 'tracking', `${manual ? 'Loss of pay overridden' : 'Attendance tracking updated'}: ${a.lopDays||0} → ${b.lopDays||0} ${b.lopDays===1?'day':'days'}`, -(b.lop - a.lop));
      }
      const ka = new Map((a.adjustments||[]).map(x=>[x.id,x])), kb = new Map((b.adjustments||[]).map(x=>[x.id,x]));
      kb.forEach((x,k)=>{ if(!ka.has(k)) push(b, 4, x.auto?'carried':'adjustment', `${x.auto?'Carried':'Added'}: ${x.label} ${x.kind==='deduction'?'−':'+'}₹${money(x.amount).toLocaleString('en-IN')}`, x.kind==='deduction'?-x.amount:x.amount); });
      ka.forEach((x,k)=>{ if(!kb.has(k)) push(b, 4, 'adjustment', `Removed: ${x.label}`, x.kind==='deduction'?x.amount:-x.amount); });
      if(a.baseGross!==b.baseGross) push(b, 4, 'salary', `Salary changed: ₹${money(a.baseGross).toLocaleString('en-IN')} → ₹${money(b.baseGross).toLocaleString('en-IN')}`, b.baseGross-a.baseGross);
    });
    return out.sort((x,y)=>x.step-y.step || x.name.localeCompare(y.name));
  }

  /* ---------- validation ---------- */
  function validate(db, r){
    const d = r.draft || {};
    const issues = [];
    const add = (sev, code, msg, step, extra) => issues.push(Object.assign({ id:code+'-'+(extra&&extra.emp||'run'), sev, code, msg, step, owner:'Payroll maker' }, extra||{}));
    const dim = daysInMonth(r.month);
    if(!Number.isInteger(+r.workingDays) || +r.workingDays<1 || +r.workingDays>dim) add('critical','workingDays',`Working days must be a whole number from 1 to ${dim}.`, 1);
    if(!r.payDate) add('critical','payDate','Enter the pay date.', 1);
    else if(r.payDate<r.periodStart) add('critical','payDate','The pay date can’t be before the pay period starts.', 1);
    const list = roster(db, r);
    const chosen = list.filter(x=>d.selected && d.selected[x.emp.id]);
    if(!chosen.length) add('critical','none','Select at least one employee.', 2);
    const working = +r.workingDays || 0;
    const prev = comparisonBase(db, r);
    const prevMap = new Map(prev ? prev.lines.map(l=>[l.id,l]) : []);
    const pct = settingAt(db, 'unusualPct', r.month) || 20;
    const cov = coverage(r, attendanceMeta(db, r.month));
    const nextLabel = monthLabel(shiftMonth(r.month, 1));
    if(chosen.length && cov.state==='partial' && cov.remaining)
      add('warning','cutoff',`Attendance is counted through ${dateLabel(cov.through)}. The ${cov.remaining} working ${cov.remaining===1?'day':'days'} after that are paid as present; absences in them are deducted in the ${nextLabel} run.`, 3);
    if(chosen.length && cov.state==='notStarted')
      add('warning','cutoff',`${monthLabel(r.month)} hasn’t started, so no attendance is tracked yet. Every day is paid as present; absences are deducted in the ${nextLabel} run.`, 3);
    chosen.forEach(({ emp, el })=>{
      const who = { emp:emp.id, empName:emp.name };
      if(!el.selectable){ add('critical','ineligible',`${emp.name} can’t be paid in this run: ${el.label.toLowerCase()}.`, 2, who); return; }
      if(el.code==='incomplete') add('critical','pan',`${emp.name} has no PAN on file. HR must add it, or remove ${emp.name} from this run.`, 2, Object.assign({ owner:'HR' }, who));
      if(el.code==='leave') add('warning','leave',`${emp.name} is on long leave and included in this run.`, 2, who);
      const src = attendanceSource(db, r.month, emp.id);
      const o = d.att && d.att[emp.id];
      if(!src && !o) add('critical','attMissing',`Attendance isn’t recorded for ${emp.name}. Enter loss-of-pay days for this run.`, 3, who);
      if(o){
        const v = o.lop;
        if(v==='' || v==null || !Number.isFinite(+v)) add('critical','attInvalid',`Enter loss-of-pay days for ${emp.name}.`, 3, who);
        else if(+v<0 || +v>working) add('critical','attInvalid',`Loss-of-pay days for ${emp.name} must be from 0 to ${working}.`, 3, who);
        else if(Math.round(+v*2)!==+v*2) add('critical','attInvalid',`Use whole or half days for ${emp.name}’s loss of pay.`, 3, who);
        if(!String(o.reason||'').trim()) add('critical','attReason',`Add a reason for the attendance change for ${emp.name}.`, 3, who);
      }
      const line = lineFor(db, r, d, emp);
      (db.users||[]).filter(u=>u.empId===emp.id).forEach(u=>{
        const what = [];
        const o2 = d.att && d.att[emp.id];
        if(o2 && o2.by===u.id) what.push(`loss of pay set to ${o2.lop} ${+o2.lop===1?'day':'days'}`);
        ((d.adj && d.adj[emp.id])||[]).filter(a=>a.by===u.id).forEach(a=>what.push(`${a.label} ${a.kind==='deduction'?'−':'+'}₹${money(a.amount).toLocaleString('en-IN')}`));
        if(what.length) add('warning','self',`${u.name} changed their own pay: ${what.join(', ')}. The approver must check this line.`, o2 && o2.by===u.id && what.length===1 ? 3 : 4, who);
      });
      (line.adjustments||[]).forEach(a=>{ if(!String(a.reason||'').trim() || !(money(a.amount)>0)) add('critical','adj',`A salary change for ${emp.name} is missing an amount or reason.`, 4, who); });
      if(line.net<=0) add('critical','net',`Net pay for ${emp.name} is ${line.net<0?'negative':'zero'}. Check deductions.`, 4, who);
      const p = prevMap.get(emp.id);
      if(p && p.net>0 && line.net>0){
        const change = (line.net - p.net) / p.net * 100;
        if(Math.abs(change)>=pct) add('warning','unusual',`Net pay for ${emp.name} changed ${change>0?'+':''}${Math.round(change)}% from ${prev.label}.`, 4, who);
      }
    });
    const lines = draftLines(db, r);
    const t = totals(lines);
    const checks = [
      { label:'Every employee’s gross minus deductions equals net pay', ok:lines.every(l=>l.gross - l.deductions===l.net) },
      { label:'Run totals add up to the employee lines', ok:t.gross - t.deductions===t.net },
      { label:'Each employee appears once', ok:new Set(lines.map(l=>l.id)).size===lines.length },
      { label:'Calculated with '+CALC_VERSION, ok:true }
    ];
    checks.filter(c=>!c.ok).forEach(c=>add('critical','reconcile', c.label+' failed. Contact payroll support before submitting.', 5));
    return {
      issues,
      critical:issues.filter(i=>i.sev==='critical'),
      warnings:issues.filter(i=>i.sev==='warning'),
      checks, lines, totals:t
    };
  }

  /* ---------- activity log: append-only with a hash chain ---------- */
  function fnv(str){
    let h = 0x811c9dc5;
    for(let i=0;i<str.length;i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8,'0');
  }
  function entryHash(prev, e){
    const { h, ...rest } = e;
    return fnv(prev+'|'+JSON.stringify(rest));
  }
  function appendLog(db, actor, entry){
    db.log = db.log || [];
    const prev = db.log.length ? db.log[db.log.length-1].h : '0';
    const e = Object.assign({ seq:db.log.length+1, at:now(), who:actor ? actor.id : 'system', role:actor ? (actor.roles||[]).join('+') : '' }, entry);
    e.h = entryHash(prev, e);
    db.log.push(deepFreeze(e));
    return e;
  }
  function verifyLog(db){
    let prev = '0';
    const log = db.log || [];
    for(let i=0;i<log.length;i++){
      const e = log[i];
      if(e.seq!==i+1 || entryHash(prev, e)!==e.h) return { ok:false, count:log.length, brokenAt:i+1 };
      prev = e.h;
    }
    return { ok:true, count:log.length, brokenAt:null };
  }

  /* ---------- run lifecycle ---------- */
  function runCode(groupId){ return groupId; }
  function duplicateRuns(db, month, groupId){ return (db.runs||[]).filter(r=>r.month===month && (includesGroup(r.group,groupId) || includesGroup(groupId,r.group))); }
  function createRun(db, actor, input){
    need(actor, 'prepare', 'Only payroll makers can create pay runs.');
    const month = input && input.month, groupId = input && input.group;
    if(!validMonth(month)) fail('INVALID', 'Choose a payroll month.');
    const g = group(db, groupId); if(!g) fail('INVALID', 'Choose an employee group.');
    const dup = duplicateRuns(db, month, groupId);
    if(dup.length) fail('DUPLICATE', `${monthLabel(month)} · ${g.name} already has a pay run (${dup[0].id}).`);
    const workingDays = +input.workingDays || settingAt(db, 'defaultWorkingDays', month) || 22;
    const r = {
      id:'PR-'+month+'-'+runCode(groupId), month, group:groupId, label:monthLabel(month),
      periodStart:month+'-01', periodEnd:monthEnd(month), payDate:input.payDate || monthEnd(month), workingDays,
      status:'draft', createdBy:actor.id, createdAt:now(), step:2, reached:2,
      draft:{ selected:{}, att:{}, adj:{}, removed:{}, editors:[actor.id], updatedAt:now(), updatedBy:actor.id },
      versions:[], decisions:[], revisionOf:null, reviewer:null, approvedVersion:null, finalized:null
    };
    roster(db, r).forEach(x=>{ if(x.el.selectable && x.el.preselect) r.draft.selected[x.emp.id] = true; });
    db.runs.push(r);
    appendLog(db, actor, { action:'Draft created', run:r.id, note:`${monthLabel(month)} · ${g.name}` });
    return r;
  }
  function editable(db, actor, runId){
    const r = mustRun(db, runId);
    need(actor, 'prepare', 'Only payroll makers can edit a pay run.');
    if(r.status!=='draft') fail('LOCKED', `${r.id} is ${STATUS[r.status][0].toLowerCase()} and can’t be edited.`);
    return r;
  }
  function touched(r, actor){
    const d = r.draft;
    d.editors = d.editors || [];
    if(!d.editors.includes(actor.id)) d.editors.push(actor.id);
    d.updatedAt = now(); d.updatedBy = actor.id;
  }
  function setBasics(db, actor, runId, patch){
    const r = editable(db, actor, runId);
    if(patch.workingDays!==undefined) r.workingDays = patch.workingDays==='' ? '' : +patch.workingDays;
    if(patch.payDate!==undefined) r.payDate = patch.payDate;
    touched(r, actor);
    return r;
  }
  function setStep(db, actor, runId, step){
    const r = editable(db, actor, runId);
    const n = Math.max(1, Math.min(6, +step||1));
    r.step = n; r.reached = Math.max(r.reached||1, n);
    return r;
  }
  function setSelected(db, actor, runId, empId, on){
    const r = editable(db, actor, runId);
    const emp = employee(db, empId); const el = emp && eligibility(db, emp, r);
    if(!el) fail('INVALID', 'That employee isn’t in this group.');
    if(on && !el.selectable) fail('INVALID', `${emp.name} can’t be paid in this run: ${el.label.toLowerCase()}.`);
    r.draft.removed = r.draft.removed || {};
    if(on){ r.draft.selected[empId] = true; delete r.draft.removed[empId]; }
    else { delete r.draft.selected[empId]; r.draft.removed[empId] = { by:actor.id, at:now() }; }
    touched(r, actor);
    return r;
  }
  function setLop(db, actor, runId, empId, value){
    const r = editable(db, actor, runId);
    const src = attendanceSource(db, r.month, empId);
    const cur = r.draft.att[empId];
    const v = value==='' || value==null ? '' : +value;
    if(src && v!=='' && v===src.lop){ delete r.draft.att[empId]; touched(r, actor); return r; }
    r.draft.att[empId] = { lop:v, from:src ? src.lop : null, reason:cur ? cur.reason : '', by:actor.id, at:now() };
    touched(r, actor);
    return r;
  }
  function setLopReason(db, actor, runId, empId, reason){
    const r = editable(db, actor, runId);
    const o = r.draft.att[empId]; if(!o) return r;
    o.reason = String(reason||'').slice(0,240); o.by = actor.id; o.at = now();
    touched(r, actor);
    return r;
  }
  function addAdjustment(db, actor, runId, empId, input){
    const r = editable(db, actor, runId);
    if(!r.draft.selected[empId]) fail('INVALID', 'Add the employee to this run first.');
    const kind = input && input.kind;
    if(!['bonus','allowance','deduction'].includes(kind)) fail('INVALID', 'Choose the type of change.');
    const label = String(input.label||'').trim();
    if(!label) fail('INVALID', 'Enter a description.');
    const amount = money(input.amount);
    if(!(amount>0)) fail('INVALID', 'Enter an amount greater than zero.');
    const reason = String(input.reason||'').trim();
    if(reason.length<5) fail('INVALID', 'Enter the reason for this change.');
    const list = r.draft.adj[empId] = r.draft.adj[empId] || [];
    const a = { id:'A'+(Date.now().toString(36))+list.length, kind, label:label.slice(0,80), amount, reason:reason.slice(0,240), by:actor.id, at:now() };
    list.push(a);
    touched(r, actor);
    const emp = employee(db, empId);
    appendLog(db, actor, { action:'Salary change added', run:r.id, note:`${emp?emp.name:empId}: ${a.label} ${kind==='deduction'?'−':'+'}₹${amount.toLocaleString('en-IN')}. ${reason}` });
    return a;
  }
  function removeAdjustment(db, actor, runId, empId, adjId){
    const r = editable(db, actor, runId);
    const list = r.draft.adj[empId] || [];
    const a = list.find(x=>x.id===adjId); if(!a) return r;
    r.draft.adj[empId] = list.filter(x=>x.id!==adjId);
    touched(r, actor);
    const emp = employee(db, empId);
    appendLog(db, actor, { action:'Salary change removed', run:r.id, note:`${emp?emp.name:empId}: ${a.label} ₹${money(a.amount).toLocaleString('en-IN')}` });
    return r;
  }
  /* Month and group can change until the first submission: nobody has approved them yet. */
  function periodChangeable(r){ return !!r && r.status==='draft' && !r.versions.length && !r.revisionOf; }
  function changePeriod(db, actor, runId, input){
    const r = editable(db, actor, runId);
    if(!periodChangeable(r)) fail('LOCKED', 'Month and group are fixed after the first submission, because the approver checked them. Start next month’s run instead.');
    const month = input && input.month || r.month, groupId = input && input.group || r.group;
    if(!validMonth(month)) fail('INVALID', 'Choose a payroll month.');
    const g = group(db, groupId); if(!g) fail('INVALID', 'Choose an employee group.');
    if(month===r.month && groupId===r.group) fail('INVALID', 'Choose a different month or group.');
    const dup = duplicateRuns(db, month, groupId).filter(x=>x.id!==r.id);
    if(dup.length) fail('DUPLICATE', `${monthLabel(month)} · ${g.name} already has a pay run (${dup[0].id}).`);
    const from = r.id, fromLabel = `${r.label} · ${(group(db, r.group)||{}).name||r.group}`;
    const sameGroup = groupId===r.group;
    Object.assign(r, {
      id:'PR-'+month+'-'+runCode(groupId), month, group:groupId, label:monthLabel(month),
      periodStart:month+'-01', periodEnd:monthEnd(month),
      workingDays: settingAt(db, 'defaultWorkingDays', month) || r.workingDays || 22,
      payDate: input && input.payDate || monthEnd(month), step:1, reached:Math.min(r.reached||2, 2)
    });
    /* Attendance overrides belong to the old month; one-off changes are kept only for the same people. */
    r.draft.att = {};
    if(!sameGroup){ r.draft.adj = {}; r.draft.removed = {}; r.draft.selected = {}; roster(db, r).forEach(x=>{ if(x.el.selectable && x.el.preselect) r.draft.selected[x.emp.id] = true; }); }
    touched(r, actor);
    appendLog(db, actor, { action:'Period changed', run:r.id, note:`${fromLabel} → ${r.label} · ${g.name} (was ${from})` });
    return r;
  }
  function deleteDraft(db, actor, runId){
    const r = editable(db, actor, runId);
    if(r.versions.length) fail('LOCKED', 'This run has submitted versions. Its history must be kept, so it can’t be deleted.');
    db.runs = db.runs.filter(x=>x.id!==runId);
    appendLog(db, actor, { action:'Draft deleted', run:runId, note:r.label });
  }
  function reviewersFor(db, r){
    const preparers = new Set((r.draft && r.draft.editors) || []);
    return (db.users||[]).filter(u=>can(u,'review') && !preparers.has(u.id));
  }
  function submit(db, actor, runId, input){
    need(actor, 'submit', 'Only payroll makers can submit pay runs.');
    const r = mustRun(db, runId);
    if(r.status!=='draft') fail('LOCKED', `${r.id} is already ${STATUS[r.status][0].toLowerCase()}.`);
    const res = validate(db, r);
    if(res.critical.length) fail('BLOCKED', `Fix ${res.critical.length} critical ${res.critical.length===1?'error':'errors'} before submitting.`);
    if(res.warnings.length && !(input && input.ackWarnings)) fail('ACK', 'Confirm you’ve reviewed the warnings.');
    const preparers = [...new Set([...(r.draft.editors||[]), actor.id])];
    const reviewer = user(db, input && input.reviewer);
    if(!reviewer || !can(reviewer, 'review')) fail('INVALID', 'Choose an approver.');
    if(preparers.includes(reviewer.id)) fail('SOD', `${reviewer.name} helped prepare this run and can’t approve it.`);
    const v = r.versions.length + 1;
    const snap = deepFreeze({
      v, submittedBy:actor.id, submittedAt:now(), preparers, reviewer:reviewer.id,
      comment:String(input.comment||'').trim().slice(0,500), calc:CALC_VERSION,
      workingDays:+r.workingDays, payDate:r.payDate, lines:clone(res.lines), excluded:draftExcluded(db, r),
      totals:res.totals, warnings:res.warnings.map(w=>w.msg), basedOn:r.revisionOf,
      warningItems:res.warnings.map(w=>({ code:w.code, msg:w.msg, emp:w.emp||'' })),
      coverage:coverage(r, attendanceMeta(db, r.month)),
      inputs:clone({ selected:r.draft.selected, att:r.draft.att, adj:r.draft.adj, removed:r.draft.removed }),
      attendance:attendanceMeta(db, r.month), unusualPct:settingAt(db, 'unusualPct', r.month)
    });
    r.versions.push(snap);
    r.status = 'pending'; r.reviewer = reviewer.id;
    appendLog(db, actor, { action:v>1?'Resubmitted':'Submitted', run:r.id, v, note:`Version ${v} · ${res.totals.count} employees · net ₹${res.totals.net.toLocaleString('en-IN')} · approver ${reviewer.name}${snap.comment?' · '+snap.comment:''}` });
    return snap;
  }
  function reviewable(db, actor, runId, v){
    need(actor, 'review', 'Only payroll checkers can approve or send back pay runs.');
    const r = mustRun(db, runId);
    if(r.status!=='pending') fail('LOCKED', `${r.id} isn’t awaiting approval.`);
    const s = latest(r);
    if(v!=null && s.v!==+v) fail('STALE', 'A newer version was submitted. Reload the run and review it again.');
    if(s.preparers.includes(actor.id)) fail('SOD', 'You prepared this version, so another approver must review it.');
    if(r.reviewer && r.reviewer!==actor.id) fail('NOT_ASSIGNED', `This run is assigned to ${userName(db, r.reviewer)}.`);
    return { r, s };
  }
  function approve(db, actor, runId, v){
    const { r, s } = reviewable(db, actor, runId, v);
    r.decisions.push(deepFreeze({ v:s.v, action:'approved', by:actor.id, at:now(), reason:'' }));
    r.status = 'approved'; r.approvedVersion = s.v;
    appendLog(db, actor, { action:'Approved', run:r.id, v:s.v, note:`Version ${s.v} · net ₹${s.totals.net.toLocaleString('en-IN')}` });
    return r;
  }
  function sendBack(db, actor, runId, v, reason){
    const { r, s } = reviewable(db, actor, runId, v);
    const why = String(reason||'').trim();
    if(why.length<10) fail('INVALID', 'Explain what needs fixing (at least 10 characters).');
    r.decisions.push(deepFreeze({ v:s.v, action:'returned', by:actor.id, at:now(), reason:why.slice(0,1000) }));
    r.status = 'returned';
    appendLog(db, actor, { action:'Sent back', run:r.id, v:s.v, note:why });
    return r;
  }
  function startRevision(db, actor, runId){
    need(actor, 'prepare', 'Only payroll makers can correct a returned run.');
    const r = mustRun(db, runId);
    if(r.status!=='returned') fail('LOCKED', `${r.id} wasn’t sent back, so it can’t be revised.`);
    const s = latest(r);
    const inputs = clone(s.inputs);
    r.draft = Object.assign({ selected:{}, att:{}, adj:{}, removed:{} }, inputs, { editors:[actor.id], updatedAt:now(), updatedBy:actor.id });
    r.workingDays = s.workingDays; r.payDate = s.payDate;
    r.revisionOf = s.v; r.status = 'draft'; r.reviewer = null; r.step = 2; r.reached = 6;
    appendLog(db, actor, { action:'Revision started', run:r.id, v:s.v+1, note:`Version ${s.v+1} started from returned version ${s.v}. Version ${s.v} is kept unchanged.` });
    return r;
  }
  function finalizeCheck(db, r){
    const s = versionOf(r, r.approvedVersion);
    const t = s ? totals(s.lines) : null;
    const missing = s ? s.lines.filter(l=>!l.name || !l.id || !l.pan) : [];
    return [
      { label:'Approved version found', ok:!!s },
      { label:'Totals match the approved version', ok:!!s && t.gross===s.totals.gross && t.deductions===s.totals.deductions && t.net===s.totals.net },
      { label:'Every line reconciles (gross − deductions = net)', ok:!!s && s.lines.every(l=>l.gross-l.deductions===l.net) },
      { label:missing.length ? `Payslip details missing for ${missing.map(l=>l.name).join(', ')}` : 'Payslip details complete', ok:!!s && !missing.length },
      { label:'Not finalized before', ok:!r.finalized }
    ];
  }
  function finalize(db, actor, runId, input){
    need(actor, 'finalize', 'Only payroll makers can finalize pay runs.');
    const r = mustRun(db, runId);
    if(r.status==='finalized' || r.finalized) fail('ALREADY', `${r.id} is already finalized.`);
    if(r.status!=='approved') fail('LOCKED', `${r.id} must be approved before it can be finalized.`);
    if(!(input && input.confirm)) fail('CONFIRM', 'Confirm that you understand finalizing locks these figures.');
    const bad = finalizeCheck(db, r).filter(c=>!c.ok);
    if(bad.length) fail('BLOCKED', bad.map(c=>c.label).join('. ')+'.');
    const s = versionOf(r, r.approvedVersion);
    const at = now();
    r.status = 'finalized';
    r.finalized = deepFreeze({ by:actor.id, at, v:s.v });
    db.payslips = db.payslips || [];
    s.lines.forEach(l=>{
      db.payslips.push(deepFreeze({
        id:'PS-'+r.month+'-'+r.group+'-'+l.id, runId:r.id, runVersion:s.v, rev:1, empId:l.id,
        month:r.month, label:r.label, periodStart:r.periodStart, periodEnd:r.periodEnd, payDate:s.payDate,
        workingDays:s.workingDays, line:clone(l), issuedAt:at, issuedBy:actor.id,
        attendanceThrough:s.coverage && s.coverage.state!=='complete' ? s.coverage.through : null
      }));
    });
    appendLog(db, actor, { action:'Finalized', run:r.id, v:s.v, note:`Figures locked. ${s.lines.length} payslips generated. Salary transfers happen outside APTCORE.` });
    return r;
  }

  /* ---------- payslips ---------- */
  function canSeePayslip(actor, ps){
    if(!actor || !ps) return false;
    if(can(actor, 'payslips.all')) return true;
    return can(actor, 'payslips.own') && !!actor.empId && actor.empId===ps.empId;
  }
  function listPayslips(db, actor){ return (db.payslips||[]).filter(ps=>canSeePayslip(actor, ps)); }
  function getPayslip(db, actor, id){
    const ps = (db.payslips||[]).find(p=>p.id===id);
    if(!ps) fail('NOT_FOUND', 'Payslip not found.');
    if(!canSeePayslip(actor, ps)) fail('FORBIDDEN', 'You can only open your own payslips.');
    return ps;
  }
  function recordPayslipEvent(db, actor, id, type){
    const ps = getPayslip(db, actor, id);
    const email = type==='email-demo' || type==='email-draft';
    if(email) need(actor,'payslips.all','Only payroll staff can email payslips.');
    if(!email && !['viewed','downloaded'].includes(type)) fail('INVALID', 'Unknown payslip event.');
    const self = !email && !!actor.empId && actor.empId===ps.empId;
    db.payslipEvents = db.payslipEvents || [];
    const ev = deepFreeze({ ps:id, type, by:actor.id, self, at:now() });
    db.payslipEvents.push(ev);
    if(email) appendLog(db,actor,{action:type==='email-demo'?'Payslip email simulated':'Payslip email draft downloaded',run:ps.runId,note:ps.line.name+' / '+ps.label});
    if(type==='downloaded') appendLog(db, actor, { action:'Payslip downloaded', run:ps.runId, note:`${ps.line.name} · ${ps.label}${self?'':' · by payroll staff'}` });
    return ev;
  }
  function payslipEvents(db, id){ return (db.payslipEvents||[]).filter(e=>e.ps===id); }
  function recordBulkDownload(db, actor, runId, count){
    need(actor, 'payslips.all', 'Only payroll staff can download payslips in bulk.');
    appendLog(db, actor, { action:'Payslips downloaded', run:runId, note:`${count} payslips in one file` });
  }

  /* ---------- derived scheduling ---------- */
  function dueDate(db, r){ if(!r.payDate) return null; return addDays(r.payDate, -(settingAt(db, 'approvalLeadDays', r.month) || 0)); }

  /* ---------- sample data, built through the same rules ---------- */
  function seed(){
    const db = {
      v:4, groups:[{ id:'SAL', name:'Salaried staff' }, { id:'INT', name:'Interns' }],
      users:[
        { id:'u-ganesh', name:'Ganesh', title:'HR administrator', roles:['maker'], empId:'E-1108', attendance:'hr' },
        { id:'u-arun', name:'Arun Mehta', title:'Finance controller', roles:['maker','checker'] },
        { id:'u-priya', name:'Priya Shah', title:'Payroll approver', roles:['checker'] },
        { id:'u-jabez', name:'Jabez Livingstone', title:'Analyst', roles:['employee'], empId:'E-1114', attendance:'employee' },
        { id:'u-mani', name:'Manikanta Muppidi', title:'Engineering team lead', roles:['employee'], empId:'E-1120', attendance:'manager' }
      ],
      employees:[
        { id:'E-1042', name:'Abraham', dept:'Engineering', title:'Developer', group:'SAL', pan:'AQKPA1042F', joinDate:'2023-06-12',
          salaries:[{ from:'2024-04', basis:'monthly', monthly:52000, basic:20800, pf:true, esi:false, tds:1800 }, { from:'2026-11', basis:'monthly', monthly:58000, basic:23200, pf:true, esi:false, tds:2300 }] },
        { id:'E-1048', name:'Amana Waghu', dept:'Engineering', title:'Developer', group:'SAL', pan:'BWRPW1048K', joinDate:'2023-09-04',
          salaries:[{ from:'2024-04', basis:'monthly', monthly:48000, basic:19200, pf:true, esi:false, tds:1500 }] },
        { id:'E-1102', name:'Bindhusha', dept:'IT', title:'Developer', group:'SAL', pan:'CBNPB1102M', joinDate:'2024-01-15',
          salaries:[{ from:'2024-04', basis:'annual', ctc:720000, monthly:60000, basic:24000, pf:true, esi:false, tds:2200 }] },
        { id:'E-1108', name:'Ganesh', dept:'HR', title:'HR administrator', group:'SAL', pan:'DGHPG1108L', joinDate:'2022-11-01',
          salaries:[{ from:'2024-04', basis:'monthly', monthly:55000, basic:22000, pf:true, esi:false, tds:1600 }] },
        { id:'E-1114', name:'Jabez Livingstone', dept:'Finance', title:'Analyst', group:'SAL', pan:'ELJPL1114Q', joinDate:'2024-03-18',
          salaries:[{ from:'2024-04', basis:'monthly', monthly:64000, basic:25600, pf:true, esi:false, tds:2400 }] },
        { id:'E-1120', name:'Manikanta Muppidi', dept:'Engineering', title:'Developer', group:'SAL', pan:'FMMPM1120R', joinDate:'2024-07-01',
          salaries:[{ from:'2024-07', basis:'monthly', monthly:45000, basic:18000, pf:true, esi:false, tds:900 }] },
        { id:'E-1188', name:'Test Manager', dept:'General', title:'Employee', group:'SAL', pan:'GTMPT1188S', joinDate:'2024-02-01', onLeave:true,
          salaries:[{ from:'2024-04', basis:'monthly', monthly:40000, basic:16000, pf:true, esi:false, tds:0 }] },
        { id:'E-1190', name:'Sweety Pinjalar', dept:'Recruiting', title:'Recruiter', group:'SAL', pan:'HSPPP1190T', joinDate:'2026-08-01', salaries:[] },
        { id:'E-1195', name:'Kavya Nair', dept:'Finance', title:'Accountant', group:'SAL', pan:'', joinDate:'2026-11-01',
          salaries:[{ from:'2026-11', basis:'monthly', monthly:42000, basic:16800, pf:true, esi:false, tds:600 }] },
        { id:'E-1201', name:'Rohan Iyer', dept:'Engineering', title:'Developer', group:'SAL', pan:'JRIPI1201V', joinDate:'2027-01-04',
          salaries:[{ from:'2027-01', basis:'monthly', monthly:50000, basic:20000, pf:true, esi:false, tds:1200 }] },
        { id:'E-1301', name:'Neha Kulkarni', dept:'Engineering', title:'Engineering intern', group:'INT', pan:'KNKPK1301W', joinDate:'2026-10-01',
          salaries:[{ from:'2026-10', basis:'monthly', monthly:20000, basic:20000, pf:false, esi:true, tds:0 }] },
        { id:'E-1302', name:'Arjun Rao', dept:'People Operations', title:'HR intern', group:'INT', pan:'LARPR1302X', joinDate:'2026-10-01',
          salaries:[{ from:'2026-10', basis:'monthly', monthly:18000, basic:18000, pf:false, esi:true, tds:0 }] }
      ],
      attendance:{}, runs:[], payslips:[], payslipEvents:[], log:[],
      settings:{ base:{ approvalLeadDays:3, defaultWorkingDays:22, unusualPct:20 }, history:[] }
    };
    const att = (month, importedAt, records) => { db.attendance[month] = { source:'Attendance module', importedAt, records }; };
    const zero = ids => Object.fromEntries(ids.map(id=>[id,{ lop:0 }]));
    const sal = ['E-1042','E-1048','E-1102','E-1108','E-1114','E-1120','E-1188'];
    att('2026-08', '2026-08-21T18:00', Object.assign(zero(sal), { 'E-1120':{ lop:1 } }));
    att('2026-09', '2026-09-19T18:00', Object.assign(zero(sal), { 'E-1048':{ lop:1 } }));
    att('2026-10', '2026-10-21T18:00', Object.assign(zero(sal), zero(['E-1301','E-1302']), { 'E-1102':{ lop:2 } }));
    att('2026-11', '2026-11-11T18:00', Object.assign(zero(sal), zero(['E-1302']), { 'E-1301':{ lop:1 } }));

    const U = id => user(db, id);
    const ganesh = U('u-ganesh'), arun = U('u-arun'), priya = U('u-priya');
    const saved = clock;
    const at = t => { clock = () => t; };
    try{
      /* August: straight through */
      at('2026-08-24T10:05'); createRun(db, ganesh, { month:'2026-08', group:'SAL', workingDays:21 });
      at('2026-08-24T11:40'); submit(db, ganesh, 'PR-2026-08-SAL', { reviewer:'u-priya', ackWarnings:true });
      at('2026-08-25T09:15'); approve(db, priya, 'PR-2026-08-SAL', 1);
      at('2026-08-26T16:30'); finalize(db, ganesh, 'PR-2026-08-SAL', { confirm:true });
      /* September: sent back once, corrected in version 2 */
      at('2026-09-22T10:00'); createRun(db, ganesh, { month:'2026-09', group:'SAL', workingDays:22 });
      at('2026-09-22T12:20'); submit(db, ganesh, 'PR-2026-09-SAL', { reviewer:'u-priya', ackWarnings:true });
      at('2026-09-23T09:40'); sendBack(db, priya, 'PR-2026-09-SAL', 1, 'Amana Waghu had 2 unpaid leave days after the attendance correction on 19 Sep, not 1.');
      at('2026-09-23T11:05'); startRevision(db, ganesh, 'PR-2026-09-SAL');
      setLop(db, ganesh, 'PR-2026-09-SAL', 'E-1048', 2);
      setLopReason(db, ganesh, 'PR-2026-09-SAL', 'E-1048', 'Attendance correction approved by her manager on 19 Sep.');
      at('2026-09-23T11:30'); submit(db, ganesh, 'PR-2026-09-SAL', { reviewer:'u-priya', ackWarnings:true, comment:'Amana Waghu LOP updated to 2 days.' });
      at('2026-09-24T10:10'); approve(db, priya, 'PR-2026-09-SAL', 2);
      at('2026-09-25T15:45'); finalize(db, ganesh, 'PR-2026-09-SAL', { confirm:true });
      /* October: salaried finalized, interns approved and waiting to be finalized */
      at('2026-10-22T10:30'); createRun(db, ganesh, { month:'2026-10', group:'SAL', workingDays:21 });
      at('2026-10-22T14:00'); submit(db, ganesh, 'PR-2026-10-SAL', { reviewer:'u-priya', ackWarnings:true });
      at('2026-10-23T09:30'); approve(db, priya, 'PR-2026-10-SAL', 1);
      at('2026-10-27T11:00'); createRun(db, arun, { month:'2026-10', group:'INT', workingDays:21 });
      at('2026-10-27T11:25'); submit(db, arun, 'PR-2026-10-INT', { reviewer:'u-priya', ackWarnings:true });
      at('2026-10-27T17:10'); finalize(db, ganesh, 'PR-2026-10-SAL', { confirm:true });
      at('2026-10-29T10:45'); approve(db, priya, 'PR-2026-10-INT', 1);
      /* November: salaried sent back, interns awaiting Priya */
      at('2026-11-12T09:20'); createRun(db, ganesh, { month:'2026-11', group:'SAL', workingDays:21 });
      setSelected(db, ganesh, 'PR-2026-11-SAL', 'E-1195', false);
      addAdjustment(db, ganesh, 'PR-2026-11-SAL', 'E-1114', { kind:'bonus', label:'Q3 performance bonus', amount:15000, reason:'Approved in the Q3 performance review on 4 Nov.' });
      at('2026-11-12T15:10'); submit(db, ganesh, 'PR-2026-11-SAL', { reviewer:'u-priya', ackWarnings:true, comment:'Includes Abraham’s salary revision and Jabez’s Q3 bonus.' });
      at('2026-11-13T10:24'); sendBack(db, priya, 'PR-2026-11-SAL', 1, 'Ganesh took 1 day of unpaid leave on 6 Nov. Attendance still shows 0 loss-of-pay days, so his pay is overstated.');
      at('2026-11-14T11:05'); createRun(db, arun, { month:'2026-11', group:'INT', workingDays:21 });
      at('2026-11-14T11:40'); submit(db, arun, 'PR-2026-11-INT', { reviewer:'u-priya', ackWarnings:true });
      at('2026-11-16T09:10');
      recordPayslipEvent(db, U('u-jabez'), 'PS-2026-10-SAL-E-1114', 'viewed');
      recordPayslipEvent(db, U('u-jabez'), 'PS-2026-10-SAL-E-1114', 'downloaded');
    } finally {
      clock = saved;
    }
    return db;
  }

  /* Re-freeze immutable records after loading from storage. */
  function seal(db){
    (db.runs||[]).forEach(r=>{ (r.versions||[]).forEach(deepFreeze); (r.decisions||[]).forEach(deepFreeze); if(r.finalized) deepFreeze(r.finalized); });
    (db.payslips||[]).forEach(deepFreeze); (db.payslipEvents||[]).forEach(deepFreeze); (db.log||[]).forEach(deepFreeze);
    ((db.settings||{}).history||[]).forEach(deepFreeze);
    return db;
  }

  const api = {
    CALC_VERSION, STATUS, ROLE_LABEL, SETTING_RULES, PayError,
    setClock(fn){ clock = fn; }, now:() => now(),
    clone, monthLabel, monthEnd, daysInMonth, addDays, validMonth, shiftMonth, dateLabel, weekdaysBetween,
    user, userName, can, employee, group, runGroups, includesGroup, comparisonBase, run, roster, eligibility,
    salaryFor, priorSalary, basisText, calcLine, lineFor, draftLines, draftExcluded, totals,
    attendanceSource, attendanceMeta, coverage, lopFor, priorLopAdjustment, revisionChanges,
    latest, versionOf, decisionFor, linesOf, previousFinalized, compareLines,
    validate, settingAt, updateSetting, duplicateRuns, reviewersFor, dueDate,
    createRun, setBasics, setStep, setSelected, setLop, setLopReason, addAdjustment, removeAdjustment, deleteDraft, changePeriod, periodChangeable,
    submit, approve, sendBack, startRevision, finalizeCheck, finalize,
    canSeePayslip, listPayslips, getPayslip, recordPayslipEvent, payslipEvents, recordBulkDownload,
    appendLog, verifyLog, seed, seal
  };
  root.PayCore = api;
  if(typeof module!=='undefined' && module.exports) module.exports = api;
})(typeof window!=='undefined' ? window : globalThis);
