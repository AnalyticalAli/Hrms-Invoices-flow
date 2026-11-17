/* APTCORE payroll — operational pay runs and payroll reports.
   Sample records only. Calculations for new runs use the stored salary
   and the loss-of-pay days entered on the run. Nothing is transferred. */
const PAY_TODAY = '2026-11-16';
const PAY_STATUS = {
  draft:['Draft','neutral'],
  pending:['Pending approval','pending'],
  rejected:['Rejected','danger'],
  approved:['Approved','info'],
  finalized:['Finalized','violet'],
  paid:['Paid','success']
};

function inr(n){
  if(n==null || n==='') return '—';
  const v = Math.round(+n);
  if(!Number.isFinite(v)) return '—';
  return (v<0?'−':'')+'₹'+Math.abs(v).toLocaleString('en-IN');
}
function payEmployees(){ return (S.data.payroll && S.data.payroll.employees) || []; }
function payRuns(){ return (S.data.payroll && S.data.payroll.runs) || []; }
function payRun(id){ return payRuns().find(r=>r.id===id); }
function payEmp(id){ return payEmployees().find(e=>e.id===id); }
function payModel(){ return (S.settings.payroll && S.settings.payroll.approval) || 'maker-checker'; }
function payActor(){ return (S.settings.payroll && S.settings.payroll.actor) || 'maker'; }
function canPrepare(){ return payModel()==='single' || payActor()==='maker'; }
function canApprove(){ return payModel()==='single' || payActor()==='checker'; }
function actorName(){ return payActor()==='checker' ? 'Priya Shah' : 'Ganesh'; }
function payBadge(status){ const s = PAY_STATUS[status] || [status,'neutral']; return badge(s[0], s[1]); }
function monthLabel(ym){ const [y,m] = String(ym).split('-').map(Number); return MON[m-1]+' '+y; }
function monthEnd(ym){ const [y,m] = String(ym).split('-').map(Number); return ISO(new Date(Date.UTC(y, m, 0))); }
function sumKey(rows, k){ return (rows||[]).reduce((a,r)=>a+(+r[k]||0), 0); }
function runTotals(run){
  const lines = (run && run.lines) || [];
  return {
    gross:sumKey(lines,'gross'), deductions:sumKey(lines,'deductions'), net:sumKey(lines,'net'),
    employer:sumKey(lines,'employer'), lop:sumKey(lines,'lop'), pf:sumKey(lines,'pf'),
    esi:sumKey(lines,'esi'), tds:sumKey(lines,'tds'), count:lines.length,
    exceptions:lines.filter(l=>l.exception).length
  };
}
function basisText(emp){
  if(!emp || !emp.salary) return '';
  return emp.salary.basis==='annual' ? 'Annual CTC '+inr(emp.salary.ctc) : 'Monthly gross '+inr(emp.salary.monthly);
}
function calcLine(emp, workingDays, lopDays){
  const s = emp.salary;
  const working = Math.max(1, +workingDays || 22);
  const lopN = Math.min(working, Math.max(0, +lopDays || 0));
  if(!s) return { id:emp.id, name:emp.name, dept:emp.dept, title:emp.title||'', blocked: emp.block || 'Missing salary structure', lopDays:lopN };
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
    employer:erPf+erEsi, erPf, erEsi, basis:basisText(emp), exception:''
  };
}
function monthConflict(month, exceptId){
  return payRuns().filter(r => r.periodStart.slice(0,7)===month && r.id!==exceptId && r.status!=='rejected');
}
function nextOpenMonth(){
  for(let i=0;i<10;i++){
    const ym = new Date(Date.UTC(2026, 9+i, 1)).toISOString().slice(0,7);
    if(!monthConflict(ym).length) return ym;
  }
  return '2027-06';
}
function nextRunId(month){
  const [y,m] = month.split('-');
  const base = 'PR-'+y+'-'+m;
  const ids = new Set(payRuns().map(r=>r.id));
  if(!ids.has(base)) return base;
  let n = 2;
  while(ids.has(base+'-'+n)) n++;
  return base+'-'+n;
}
function touch(run, action, note){
  run.updated = PAY_TODAY;
  run.history = run.history || [];
  run.history.push({ at:PAY_TODAY, who:actorName(), action, note:note||'' });
}
function excludedFor(selectedIds){
  const set = new Set(selectedIds);
  return payEmployees().filter(e=>!set.has(e.id)).map(e=>({
    id:e.id, name:e.name, reason: e.block || (e.onLeave ? 'On leave' : 'Not selected')
  }));
}

function seedPayroll(){
  const employees = [
    { id:'E-1042', name:'Abraham', dept:'Engineering', title:'Developer', salary:{ basis:'monthly', monthly:52000, basic:20800, pf:true, esi:false, tds:1800 } },
    { id:'E-1048', name:'Amana Waghu', dept:'Engineering', title:'Developer', salary:{ basis:'monthly', monthly:48000, basic:19200, pf:true, esi:false, tds:1500 } },
    { id:'E-1102', name:'Bindhusha', dept:'IT', title:'Developer', salary:{ basis:'annual', ctc:720000, monthly:60000, basic:24000, pf:true, esi:false, tds:2200 } },
    { id:'E-1108', name:'Ganesh', dept:'HR', title:'HR administrator', salary:{ basis:'monthly', monthly:55000, basic:22000, pf:true, esi:false, tds:1600 } },
    { id:'E-1114', name:'Jabez Livingstone', dept:'Finance', title:'Analyst', salary:{ basis:'monthly', monthly:64000, basic:25600, pf:true, esi:false, tds:2400 } },
    { id:'E-1120', name:'Manikanta Muppidi', dept:'Engineering', title:'Developer', salary:{ basis:'monthly', monthly:45000, basic:18000, pf:true, esi:false, tds:900 } },
    { id:'E-1188', name:'Test Manager', dept:'General', title:'Employee', onLeave:true, salary:{ basis:'monthly', monthly:40000, basic:16000, pf:true, esi:false, tds:0 } },
    { id:'E-1190', name:'Sweety Pinjalar', dept:'Recruiting', title:'Recruiter', block:'Missing salary structure', salary:null }
  ];
  const byId = id => employees.find(e=>e.id===id);
  const snap = (ids, working, lop) => ids.map(id => calcLine(byId(id), working, lop && lop[id]));
  const eligible = ['E-1042','E-1048','E-1102','E-1108','E-1114','E-1120'];
  const leftOut = ids => {
    const set = new Set(ids);
    return employees.filter(e=>!set.has(e.id)).map(e=>({
      id:e.id, name:e.name, reason: e.block || (e.onLeave ? 'On leave' : 'Not selected')
    }));
  };
  const novLines = snap(eligible, 22, { 'E-1108':1 });
  const octLines = snap(eligible, 22, {});
  const decLines = snap(eligible, 23, { 'E-1114':2 });
  const rejIds = ['E-1042','E-1048','E-1102','E-1120'];
  const rejLines = snap(rejIds, 22, {});
  const bind = rejLines.find(l=>l.id==='E-1102');
  if(bind) bind.exception = 'Net pay does not match the approved salary structure.';
  const janLines = [
    { id:'E-1042', name:'Abraham', dept:'Engineering', title:'Developer', gross:68000, basic:27200, pf:5000, esi:0, tds:3200, lop:0, lopDays:0, deductions:8200, net:59800, employer:5800, exception:'' },
    { id:'E-1048', name:'Amana Waghu', dept:'Engineering', title:'Developer', gross:65000, basic:26000, pf:4800, esi:0, tds:3000, lop:500, lopDays:1, deductions:8300, net:56700, employer:5400, exception:'' },
    { id:'E-1102', name:'Bindhusha', dept:'IT', title:'Developer', gross:62000, basic:24800, pf:4600, esi:0, tds:2800, lop:0, lopDays:0, deductions:7400, net:54600, employer:5100, exception:'' },
    { id:'E-1108', name:'Ganesh', dept:'HR', title:'HR administrator', gross:70000, basic:28000, pf:5200, esi:0, tds:3400, lop:1000, lopDays:1, deductions:9600, net:60400, employer:6200, exception:'' },
    { id:'E-1114', name:'Jabez Livingstone', dept:'Finance', title:'Analyst', gross:64000, basic:25600, pf:4700, esi:0, tds:3200, lop:1000, lopDays:1, deductions:8900, net:55100, employer:5500, exception:'' },
    { id:'E-1120', name:'Manikanta Muppidi', dept:'Engineering', title:'Developer', gross:61301, basic:24520, pf:4450, esi:0, tds:3000, lop:0, lopDays:0, deductions:7450, net:53851, employer:5185, exception:'' }
  ];
  const novNet = sumKey(novLines,'net');
  const runs = [
    {
      id:'PR-2027-01', label:'January 2027', periodStart:'2027-01-01', periodEnd:'2027-01-31', payDate:'2027-01-31', workingDays:21,
      status:'finalized', payslips:true, lines:janLines,
      excluded:[
        { id:'E-1188', name:'Test Manager', reason:'On leave' },
        { id:'E-1190', name:'Sweety Pinjalar', reason:'Missing salary structure' }
      ],
      rejection:'', payment:null, updated:'2027-01-28',
      history:[
        { at:'2027-01-20', who:'Ganesh', action:'Submitted', note:'' },
        { at:'2027-01-22', who:'Priya Shah', action:'Approved', note:'' },
        { at:'2027-01-28', who:'Ganesh', action:'Finalized', note:'Payslips generated' }
      ]
    },
    {
      id:'PR-2026-12', label:'December 2026', periodStart:'2026-12-01', periodEnd:'2026-12-31', payDate:'2026-12-31', workingDays:23,
      status:'approved', payslips:false, lines:decLines, excluded:leftOut(eligible),
      rejection:'', payment:null, updated:'2026-12-18',
      history:[
        { at:'2026-12-16', who:'Ganesh', action:'Submitted', note:'' },
        { at:'2026-12-18', who:'Priya Shah', action:'Approved', note:'' }
      ]
    },
    {
      id:'PR-2026-11', label:'November 2026', periodStart:'2026-11-01', periodEnd:'2026-11-30', payDate:'2026-11-30', workingDays:22,
      status:'paid', payslips:true, lines:novLines, excluded:leftOut(eligible),
      rejection:'', updated:'2026-11-30',
      payment:{ amount:novNet, date:'2026-11-30', ref:'NEFT-NOV-2026-441', by:'Priya Shah' },
      history:[
        { at:'2026-11-18', who:'Ganesh', action:'Submitted', note:'' },
        { at:'2026-11-19', who:'Priya Shah', action:'Approved', note:'' },
        { at:'2026-11-20', who:'Ganesh', action:'Finalized', note:'Payslips generated' },
        { at:'2026-11-30', who:'Priya Shah', action:'Payment recorded', note:'NEFT-NOV-2026-441' }
      ]
    },
    {
      id:'PR-2026-11R', label:'November 2026', periodStart:'2026-11-01', periodEnd:'2026-11-30', payDate:'2026-11-30', workingDays:22,
      status:'rejected', payslips:false, lines:rejLines, excluded:leftOut(rejIds),
      rejection:'Net pay does not match the approved salary structure for Bindhusha.',
      payment:null, updated:'2026-11-03',
      history:[
        { at:'2026-11-02', who:'Ganesh', action:'Submitted', note:'' },
        { at:'2026-11-03', who:'Priya Shah', action:'Rejected', note:'Net pay does not match the approved salary structure for Bindhusha.' }
      ]
    },
    {
      id:'PR-2026-10-2', label:'October 2026', periodStart:'2026-10-01', periodEnd:'2026-10-31', payDate:'2026-10-31', workingDays:22,
      status:'pending', payslips:false, lines:octLines, excluded:leftOut(eligible),
      rejection:'', payment:null, updated:'2026-10-24',
      history:[{ at:'2026-10-24', who:'Ganesh', action:'Submitted', note:'' }]
    },
    {
      id:'PR-2026-10', label:'October 2026', periodStart:'2026-10-01', periodEnd:'2026-10-31', payDate:'2026-10-31', workingDays:22,
      status:'draft', payslips:false, lines:[], excluded:[], rejection:'', payment:null, updated:'2026-10-20',
      history:[{ at:'2026-10-20', who:'Ganesh', action:'Draft started', note:'' }]
    }
  ];
  const jan = runs[0];
  const t = runTotals(jan);
  const stat = sumKey(jan.lines,'pf')+sumKey(jan.lines,'esi')+sumKey(jan.lines,'tds');
  if(t.gross!==390301 || t.deductions!==49850 || t.net!==340451 || t.employer!==33185 || t.lop!==2500 || stat!==47350){
    console.error('January payroll sample does not reconcile', t, stat);
  }
  return { v:2, employees, runs };
}

function ensurePayroll(){
  if(!S.data.payroll || S.data.payroll.v!==2) S.data.payroll = seedPayroll();
  if(!S.settings.payroll) S.settings.payroll = { approval:'maker-checker', actor:'maker' };
  const base = { q:'', period:'', status:'all', expanded:{}, reportTab:'overview', reportRun:'PR-2027-01', flow:null };
  S.ui.pay = Object.assign(base, S.ui.pay||{});
  if(!S.ui.pay.expanded) S.ui.pay.expanded = {};
  S.ui.nestsOpen = S.ui.nestsOpen || {};
  if(S.ui.nestsOpen.payroll==null) S.ui.nestsOpen.payroll = true;
}
function wirePayrollNav(){
  const sec = NAV_SECTIONS.find(s=>s.id==='performance');
  const item = sec && sec.items.find(i=>i.nest==='payroll' || i.l==='Payroll');
  if(!item || item.children) return;
  delete item.k;
  item.l = 'Payroll';
  item.i = 'cash';
  item.nest = 'payroll';
  item.children = [
    ['payroll','Pay runs','cash','payAttention'],
    ['payroll-reports','Payroll reports','pie']
  ];
}

function filteredRuns(){
  const f = S.ui.pay, q = (f.q||'').trim().toLowerCase();
  return payRuns().filter(r=>{
    if(f.period && r.periodStart.slice(0,7)!==f.period) return false;
    if(f.status==='attention' && r.status!=='rejected' && r.status!=='pending') return false;
    if(f.status && f.status!=='all' && f.status!=='attention' && r.status!==f.status) return false;
    if(!q) return true;
    const blob = [r.id, r.label, (PAY_STATUS[r.status]||[])[0], ...(r.lines||[]).map(l=>l.name), ...(r.excluded||[]).map(e=>e.name)].join(' ').toLowerCase();
    return blob.includes(q);
  }).sort((a,b)=> b.periodStart.localeCompare(a.periodStart) || b.updated.localeCompare(a.updated) || b.id.localeCompare(a.id));
}
function peopleCell(run){
  const t = runTotals(run);
  if(!t.count) return '<span class="muted">—</span>';
  const extra = [];
  if((run.excluded||[]).length) extra.push(`<span class="xs muted">${run.excluded.length} not included</span>`);
  if(t.exceptions) extra.push(`<span class="xs diff">${plural(t.exceptions,'exception')}</span>`);
  return `<div class="col gap4"><span class="tnum medium">${t.count}</span>${extra.join('')}</div>`;
}
function netCell(run){
  const t = runTotals(run);
  return t.count ? `<span class="tnum medium">${inr(t.net)}</span>` : '<span class="muted">Not calculated</span>';
}
function paidCell(run){
  if(run.payment) return `<div class="col gap4"><span class="tnum medium">${inr(run.payment.amount)}</span><span class="xs muted">${fmtD(run.payment.date)}</span></div>`;
  if(run.status==='draft') return '<span class="muted">—</span>';
  return '<span class="muted">Not recorded</span>';
}
function primaryAct(run){
  if(run.status==='draft' && canPrepare()) return { label:'Continue', act:'payContinue', cls:'btn-xs btn-primary' };
  if(run.status==='pending' && canApprove()) return { label:'Review', act:'payOpen', cls:'btn-xs btn-primary' };
  if(run.status==='rejected' && canPrepare()) return { label:'Correct', act:'payCorrect', cls:'btn-xs btn-primary' };
  if(run.status==='approved' && canPrepare()) return { label:'Finalize', act:'payFinalize', cls:'btn-xs btn-primary' };
  if(run.status==='finalized' && canPrepare()) return { label:'Record payment', act:'payRecord', cls:'btn-xs btn-primary' };
  return { label:'View', act:'payOpen', cls:'btn-xs' };
}
function payMenu(run){
  const items = [
    { label:'View run', act:'payOpen', a:run.id, b:'summary', icon:'eye' },
    { label:'View approval history', act:'payOpen', a:run.id, b:'history', icon:'clock' }
  ];
  if(run.status!=='draft') items.push({ label:'View payment details', act:'payOpen', a:run.id, b:'payment', icon:'cash' });
  if(run.status==='draft' && canPrepare()) items.push('-', { label:'Delete draft', act:'payDelete', a:run.id, icon:'trash', danger:true });
  return rowMenu('pay-'+run.id, items);
}
function payFacts(run){
  const t = runTotals(run);
  const notIn = (run.excluded||[]).length
    ? (run.excluded.map(e=>esc(e.name)+' · '+esc(e.reason)).join('<br>'))
    : '—';
  return kv([
    ['Last updated', fmtD(run.updated)],
    ['Pay period', esc(fmtD(run.periodStart)+' – '+fmtD(run.periodEnd))],
    ['Employees', t.count ? String(t.count) : 'Not calculated'],
    ['Not included', notIn],
    ['Exceptions', t.exceptions ? String(t.exceptions) : 'None'],
    ['Payslips', run.payslips ? 'Generated' : 'Not generated'],
    ['Payment', run.payment ? inr(run.payment.amount)+' · '+fmtD(run.payment.date)+' · '+esc(run.payment.ref) : (run.status==='draft' ? '—' : 'Not recorded')]
  ]);
}
function payLog(run){
  const items = (run.history||[]).slice().reverse();
  if(!items.length) return '<p class="small muted" style="margin:0">No approval history yet.</p>';
  return `<ol class="pay-log">${items.map(h=>`<li><span class="medium">${esc(h.action)}</span><span class="xs muted">${fmtD(h.at)} · ${esc(h.who)}</span>${h.note?`<span class="small">${esc(h.note)}</span>`:''}</li>`).join('')}</ol>`;
}
function statusBits(run){
  return `<div class="col gap4">${payBadge(run.status)}${run.status==='rejected'&&run.rejection?`<span class="xs diff pay-reason">${esc(run.rejection)}</span>`:''}</div>`;
}
function settingsBtn(){ return btn('Payroll settings',{ act:'paySettings', icon:'settings', cls:'btn-ghost' }); }
function reportsLink(){ return `<a class="btn" href="#/payroll-reports">${ic('pie',16,2)}<span>Payroll reports</span></a>`; }
function runsLink(){ return `<a class="btn" href="#/payroll">${ic('cash',16,2)}<span>Pay runs</span></a>`; }
function newRunBtn(){
  return btn('New pay run',{ act:canPrepare()?'payNew':'', cls:'btn-primary', icon:'plus', disabled:!canPrepare(), title:canPrepare()?'':'Makers create pay runs.' });
}

function noticeList(){
  const items = [];
  payRuns().filter(r=>r.status==='rejected').forEach(r=>{
    const title = 'Payroll rejected';
    const detail = `${r.id} · ${r.rejection||'See approval history.'}`;
    items.push({
      label: title+' '+detail,
      html: alertBox('danger','alert', `<b>${title}</b><span>${esc(r.id)} · ${esc(r.rejection||'See approval history.')}</span><div>${btn(canPrepare()?'Correct':'View',{act:canPrepare()?'payCorrect':'payOpen',a:r.id,cls:'btn-xs'})}</div>`)
    });
  });
  payRuns().filter(r=>r.status==='pending').forEach(r=>{
    const wait = canApprove() ? '' : ' · Waiting for the checker';
    const title = 'Pending approval';
    const detail = `${r.id} · ${r.label}${wait}`;
    items.push({
      label: title+' '+detail,
      html: alertBox(canApprove()?'warning':'info', canApprove()?'alert':'info', `<b>${title}</b><span>${esc(r.id)} · ${esc(r.label)}${wait}</span><div>${btn(canApprove()?'Review':'View',{act:'payOpen',a:r.id,cls:'btn-xs'})}</div>`)
    });
  });
  return items;
}
function attentionAlerts(){
  const items = noticeList();
  if(!items.length) return '';
  if(items.length===1) return `<div class="pay-alerts">${items[0].html}</div>`;
  let i = +S.ui.pay.notice || 0;
  if(i<0 || i>=items.length) i = 0;
  S.ui.pay.notice = i;
  const slides = items.map((it,n)=>`<div class="pay-alert-slide" id="pay-notice-${n}" ${n===i?'':'aria-hidden="true" inert'}>${it.html}</div>`).join('');
  const dots = items.map((it,n)=>`<button type="button" class="pay-dot" role="tab" id="pay-dot-${n}" data-act="payNotice" data-a="${n}" aria-selected="${n===i}" aria-controls="pay-notice-${n}" tabindex="${n===i?0:-1}" aria-label="${esc(it.label.replace(/[.\s]+$/,''))}. Notice ${n+1} of ${items.length}"></button>`).join('');
  return `<div class="pay-alerts" role="region" aria-roledescription="carousel" aria-label="Payroll notices">
    <div class="pay-alert-viewport">
      <div class="pay-alert-track" style="transform:translateX(-${i*100}%)">${slides}</div>
    </div>
    <div class="pay-dots" role="tablist" aria-label="Payroll notices">${dots}</div>
  </div>`;
}

function vPayroll(){
  if(S.ui.pay.flow) return payWizard();
  const f = S.ui.pay;
  const list = filteredRuns();
  const months = [...new Set(payRuns().map(r=>r.periodStart.slice(0,7)))].sort().reverse();
  const filtersOn = !!(f.q || f.period || (f.status && f.status!=='all'));
  const headActions = settingsBtn()+reportsLink()+newRunBtn();
  const narrow = window.matchMedia('(max-width:760px)').matches;
  const table = !list.length ? emptyState(filtersOn?'No pay runs match':'No pay runs yet', filtersOn?'Try another period, status or search.':'Start a pay run for the next period.', filtersOn?btn('Clear filters',{act:'payClear',cls:'btn-sm'}):newRunBtn(), 'neutral')
    : narrow ? `<div class="pay-mob" style="display:block">${list.map(r=>{
      const open = !!f.expanded[r.id];
      const act = primaryAct(r);
      return `<article class="pay-card">
        <div class="row" style="align-items:flex-start"><div class="grow"><div class="medium">${esc(r.label)}</div><div class="mono xs">${esc(r.id)}</div><div class="xs muted">${fmtD(r.periodStart)} – ${fmtD(r.periodEnd)}</div></div>${statusBits(r)}</div>
        <dl class="pay-pair"><div><dt>Employees</dt><dd>${peopleCell(r)}</dd></div><div><dt>Net payroll payable</dt><dd>${netCell(r)}</dd></div><div><dt>Paid amount</dt><dd>${paidCell(r)}</dd></div></dl>
        <div class="row wrap">${btn(act.label,{act:act.act,a:r.id,cls:act.cls})}${act.act==='payOpen'?'':btn('View',{act:'payOpen',a:r.id,cls:'btn-xs'})}${r.status==='draft'&&canPrepare()?btn('Delete',{act:'payDelete',a:r.id,cls:'btn-xs btn-ghost'}):''}<button type="button" class="btn btn-xs btn-ghost" data-act="payToggle" data-a="${esc(r.id)}" aria-expanded="${open}" ${open?`aria-controls="pay-m-${esc(r.id)}"`:''}>${open?'Hide details':'Details'}</button></div>
        ${open?`<div id="pay-m-${esc(r.id)}" class="col gap12">${payFacts(r)}<h3 class="section-t">Approval history</h3>${payLog(r)}</div>`:''}
      </article>`;
    }).join('')}</div>` : `<div class="pay-desk"><div class="tbl-wrap"><table class="tbl pay-table"><caption class="sr-only">Pay runs</caption><thead><tr>
      <th scope="col" style="width:44px"><span class="sr-only">Details</span></th>
      <th scope="col">Pay period</th><th scope="col">Run ID</th><th scope="col">Status</th>
      <th scope="col" class="num">Employees</th><th scope="col" class="num">Net payroll payable</th>
      <th scope="col" class="num">Paid amount ${qmark('Confirmed external payment only. Finalizing a run generates payslips and does not transfer salaries.')}</th>
      <th scope="col" class="right">Actions</th>
    </tr></thead><tbody>
    ${list.map(r=>{
      const open = !!f.expanded[r.id];
      const act = primaryAct(r);
      return `<tr class="clickable" data-row="payOpen" data-id="${esc(r.id)}" tabindex="0">
        <td><button type="button" class="att-expand" data-act="payToggle" data-a="${esc(r.id)}" aria-expanded="${open}" ${open?`aria-controls="pay-d-${esc(r.id)}"`:''} aria-label="${open?'Hide':'Show'} details for ${esc(r.label)}, ${esc(r.id)}">${ic(open?'chevD':'chevR',16,2)}</button></td>
        <td><span class="medium">${esc(r.label)}</span></td>
        <td><span class="mono">${esc(r.id)}</span></td>
        <td>${statusBits(r)}</td>
        <td class="num">${peopleCell(r)}</td>
        <td class="num">${netCell(r)}</td>
        <td class="num">${paidCell(r)}</td>
        <td><div class="actions">${btn(act.label,{act:act.act,a:r.id,cls:act.cls})}${payMenu(r)}</div></td>
      </tr>${open?`<tr class="pay-more" id="pay-d-${esc(r.id)}"><td colspan="8"><div class="col gap12">${payFacts(r)}<h3 class="section-t">Approval history</h3>${payLog(r)}</div></td></tr>`:''}`;
    }).join('')}
    </tbody></table></div></div>`;
  return `<div class="page">
    ${pageHead('Payroll','Manage payroll runs and payslips.', headActions)}
    ${attentionAlerts()}
    <section class="card" aria-labelledby="pay-runs-h">
      <div class="card-head"><h2 class="card-title" id="pay-runs-h">Pay runs</h2><span class="xs muted" aria-live="polite">${plural(list.length,'run')}</span></div>
      <div class="toolbar">
        <label class="search">${ic('search',16)}<input type="search" id="pay-q" data-model="ui.pay.q" data-live="input" value="${esc(f.q)}" placeholder="Search name, period or run ID" aria-label="Search pay runs"></label>
        ${sel('pay-period','ui.pay.period', f.period, [['','All periods'], ...months.map(m=>[m, monthLabel(m)])], { aria:'Pay period', style:'width:auto' })}
        ${sel('pay-status','ui.pay.status', f.status, [['all','All statuses'],['attention','Needs attention'],['draft','Draft'],['pending','Pending approval'],['rejected','Rejected'],['approved','Approved'],['finalized','Finalized'],['paid','Paid']], { aria:'Status', style:'width:auto' })}
        ${filtersOn?btn('Clear filters',{act:'payClear',cls:'btn-ghost btn-sm'}):''}
      </div>
      ${table}
    </section>
  </div>`;
}
function flowLines(flow){
  return payEmployees().filter(e=>flow.selected[e.id] && e.salary).map(e=>{
    const line = calcLine(e, flow.workingDays, flow.lop && flow.lop[e.id]);
    if(e.onLeave) line.exception = 'On leave and included';
    return line;
  });
}
function visibleEmployees(flow){
  const q = (flow.q||'').trim().toLowerCase();
  return payEmployees().filter(e=>{
    if(flow.dept && flow.dept!=='all' && e.dept!==flow.dept) return false;
    if(!q) return true;
    return (e.name+' '+e.id+' '+e.dept).toLowerCase().includes(q);
  });
}
function payWizard(){
  const flow = S.ui.pay.flow;
  const steps = ['Period','Employees','Review'];
  const conflict = flow.mode==='create' ? monthConflict(flow.month, flow.runId) : [];
  const months = [];
  for(let i=0;i<8;i++) months.push(new Date(Date.UTC(2026, 9+i, 1)).toISOString().slice(0,7));
  if(!months.includes(flow.month)) months.push(flow.month);
  const lines = flowLines(flow);
  const totals = { gross:sumKey(lines,'gross'), deductions:sumKey(lines,'deductions'), net:sumKey(lines,'net'), exceptions:lines.filter(l=>l.exception).length };
  const depts = ['all', ...new Set(payEmployees().map(e=>e.dept))];
  const selectedCount = payEmployees().filter(e=>flow.selected[e.id] && e.salary).length;
  const blocked = payEmployees().filter(e=>!e.salary);
  let body = '';
  if(flow.step===1){
    body = `<div class="form-grid">
      ${field('Pay period', sel('pay-month','ui.pay.flow.month', flow.month, months.map(m=>[m, monthLabel(m)]), { live:'change', disabled:flow.mode!=='create' }), { for:'pay-month', req:true })}
      ${field('Working days', inp('pay-days','ui.pay.flow.workingDays', flow.workingDays, { type:'number', min:1, max:31, live:'change' }), { for:'pay-days', req:true, help:'Used to prorate loss of pay.' })}
      ${field('Payment date', inp('pay-pdate','ui.pay.flow.payDate', flow.payDate, { type:'date', live:'change' }), { for:'pay-pdate', req:true })}
    </div>
    ${conflict.length?alertBox('danger','alert', `<b>A pay run already exists for ${esc(monthLabel(flow.month))}.</b><span>${conflict.map(r=>esc(r.id)+' · '+esc(PAY_STATUS[r.status][0])).join(', ')}. Open that run, or correct a rejected run.</span>`):''}`;
  } else if(flow.step===2){
    const rows = visibleEmployees(flow);
    body = `<div class="toolbar" style="padding-left:0;padding-right:0">
      <label class="search">${ic('search',16)}<input type="search" id="pay-eq" data-model="ui.pay.flow.q" data-live="input" value="${esc(flow.q||'')}" placeholder="Search employees" aria-label="Search employees"></label>
      ${sel('pay-dept','ui.pay.flow.dept', flow.dept||'all', depts.map(d=>[d, d==='all'?'All departments':d]), { aria:'Department', style:'width:auto' })}
      ${btn('Select eligible',{ act:'paySelectEligible', cls:'btn-sm' })}
      <span class="xs muted">${selectedCount} selected${blocked.length?` · ${blocked.length} not eligible`:''}</span>
    </div>
    <div>${rows.map(e=>{
      const off = !e.salary;
      const reason = e.block || (e.onLeave ? 'On leave' : '');
      return `<label class="pay-pick ${off?'is-off':''}"><input type="checkbox" data-model="ui.pay.flow.selected.${e.id}" data-live="change" ${flow.selected[e.id]?'checked':''} ${off?'disabled':''} aria-describedby="pay-el-${esc(e.id)}"><span class="grow col gap4"><span class="medium">${esc(e.name)}</span><span class="xs muted">${esc(e.id)} · ${esc(e.dept)}${e.salary?' · '+esc(basisText(e)):''}</span>${reason?`<span class="xs ${off?'diff':'muted'}" id="pay-el-${esc(e.id)}">${esc(reason)}</span>`:`<span class="sr-only" id="pay-el-${esc(e.id)}">Eligible</span>`}</span></label>`;
    }).join('') || '<p class="small muted">No employees match.</p>'}</div>`;
  } else {
    body = `${lines.length?`<div class="tbl-wrap"><table class="tbl"><caption class="sr-only">Calculated pay</caption><thead><tr>
        <th scope="col">Employee</th><th scope="col" class="num">Loss of pay (days)</th><th scope="col" class="num">Gross</th><th scope="col" class="num">Deductions</th><th scope="col" class="num">Net pay</th>
      </tr></thead><tbody>
      ${lines.map(l=>`<tr>
        <td><span class="medium">${esc(l.name)}</span><div class="xs muted">${esc(l.dept)}${l.basis?' · '+esc(l.basis):''}</div>${l.exception?`<div class="xs diff">${esc(l.exception)}</div>`:''}</td>
        <td class="num"><input class="input" style="width:72px;margin-left:auto" type="number" min="0" max="${+flow.workingDays||22}" data-model="ui.pay.flow.lop.${l.id}" data-num data-live="change" value="${+flow.lop[l.id]||0}" aria-label="Loss of pay days for ${esc(l.name)}"></td>
        <td class="num tnum">${inr(l.gross)}</td>
        <td class="num tnum">${inr(l.deductions)}<div class="xs muted">PF ${inr(l.pf)} · TDS ${inr(l.tds)}${l.lop?` · LOP ${inr(l.lop)}`:''}</div></td>
        <td class="num tnum medium">${inr(l.net)}</td>
      </tr>`).join('')}
      </tbody><tfoot><tr><td class="medium">Total</td><td></td><td class="num tnum medium">${inr(totals.gross)}</td><td class="num tnum medium">${inr(totals.deductions)}</td><td class="num tnum medium">${inr(totals.net)}</td></tr></tfoot></table></div>`:alertBox('warning','alert','<b>No employees selected.</b><span>Go back and select at least one eligible employee.</span>')}
      ${lines.length?`<p class="xs muted" style="margin:0">Sample calculation from stored salary and the loss-of-pay days on this run.${totals.exceptions?' '+plural(totals.exceptions,'employee')+' included with a warning.':''}</p>`:''}`;
  }
  const wiz = `<div class="wiz" role="list" aria-label="New pay run steps">${steps.map((s,i)=>{
    const n = i+1, done = n<flow.step, cur = n===flow.step;
    return `${i?`<span class="wiz-line ${done?'done':''}" aria-hidden="true"></span>`:''}<button type="button" role="listitem" class="wiz-step ${done?'done':''}" ${cur?'aria-current="step"':''} data-act="payStep" data-a="${n}" ${n>flow.step?'disabled':''}><span class="n">${done?ic('check',14,2.5):n}</span>${esc(s)}</button>`;
  }).join('')}</div>`;
  const title = flow.mode==='correct' ? 'Correct pay run' : flow.mode==='draft' ? 'Continue pay run' : 'New pay run';
  const editing = flow.runId ? payRun(flow.runId) : null;
  const sub = editing ? esc(editing.label)+' · '+esc(editing.id) : 'Choose a period, then who is included.';
  return `<div class="page">
    ${pageHead(title, sub, runsLink())}
    <section class="card">
      ${wiz}
      <div class="card-body" style="padding-top:16px">${body}</div>
      <div class="sticky-foot">
        ${btn(flow.step===1?'Cancel':'Back',{ act:flow.step===1?'payFlowClose':'payBack', cls:'btn' })}
        <span class="grow"></span>
        ${flow.step<3
          ? btn('Continue',{ act:'payNext', cls:'btn-primary', disabled:flow.step===1 && conflict.length>0 })
          : btn('Submit for approval',{ act:'paySubmit', cls:'btn-primary', disabled:!lines.length })}
      </div>
    </section>
  </div>`;
}

function reportRun(){
  const id = S.ui.pay.reportRun;
  return payRun(id) || payRuns().slice().sort((a,b)=>b.periodStart.localeCompare(a.periodStart))[0];
}
const PAY_REPORT_TABS = [
  ['overview','Executive overview'],
  ['register','Salary register'],
  ['statutory','Statutory reports'],
  ['departments','Department analysis'],
  ['trends','Monthly trends']
];

function PayrollReportHeader(){
  return pageHead('Payroll reports','Understand payroll performance and investigate details.', settingsBtn()+runsLink());
}
function PayrollRunSelector(run, options){
  return `<div class="pr-context">
    <label class="pr-run" for="pay-report-run"><span class="pr-run-l">Pay run</span>
      ${sel('pay-report-run','ui.pay.reportRun', run.id, options, { style:'width:100%' })}
    </label>
    ${payBadge(run.status)}
  </div>`;
}
function PayrollReportTabs(tab){
  return `<div class="pr-tabs" id="pr-tabs" role="tablist" aria-label="Payroll reports" aria-orientation="horizontal">${PAY_REPORT_TABS.map(([k,l])=>{
    const on = tab===k;
    return `<button type="button" role="tab" id="pr-tab-${k}" aria-selected="${on}" aria-controls="pr-panel" tabindex="${on?0:-1}" data-act="setModel" data-a="ui.pay.reportTab" data-b="${k}">${esc(l)}</button>`;
  }).join('')}</div>`;
}
function PayrollCalculationSummary(t){
  if(!t.count) return '';
  const ok = t.gross - t.deductions === t.net;
  if(!ok) return `<p class="sr-only">Gross payroll ${inr(t.gross)}. Employee deductions ${inr(t.deductions)}. Net payroll payable ${inr(t.net)}. These stored totals do not reconcile. Employer contributions of ${inr(t.employer)} are excluded.</p>`;
  return `<p class="sr-only">Gross payroll ${inr(t.gross)} minus employee deductions ${inr(t.deductions)} equals net payroll payable ${inr(t.net)}. Employer contributions of ${inr(t.employer)} are excluded.</p>`;
}
function PaymentConfirmation(run){
  if(run.payment){
    const p = run.payment;
    return `<div class="pr-pay">
      <p class="pr-pay-line"><span class="pr-pay-status">${ic('checkCircle',15,2)}<span>Payment recorded</span></span><span class="tnum">${inr(p.amount)}</span><span class="pr-pay-meta">${fmtD(p.date)}</span><span class="mono">${esc(p.ref)}</span></p>
      <details class="pr-details">
        <summary>View details</summary>
        <dl class="pr-mini">
          <dt>Recorded by</dt><dd>${esc(p.by||'—')}</dd>
          <dt>Amount</dt><dd class="tnum">${inr(p.amount)}</dd>
          <dt>Date</dt><dd>${fmtD(p.date)}</dd>
          <dt>Reference</dt><dd class="mono">${esc(p.ref)}</dd>
        </dl>
      </details>
    </div>`;
  }
  if(run.status==='draft') return '';
  const extra = run.status==='finalized' ? '<span class="pr-pay-meta">Payslips are generated. No salary transfer is recorded.</span>' : '';
  return `<p class="pr-pay-line is-open"><span class="pr-pay-status">${ic('alert',15,2)}<span>Payment not recorded</span></span>${extra}</p>`;
}
function PayrollKpiSection(run, t){
  const ready = t.count>0;
  const ok = ready && t.gross - t.deductions === t.net;
  return `<section class="pr-ledger" aria-label="Financial overview">
    ${PayrollCalculationSummary(t)}
    <div class="pr-term"><span class="pr-k">Gross payroll</span><span class="pr-v tnum">${ready?inr(t.gross):'Not calculated'}</span></div>
    ${ready?'<span class="pr-op" aria-hidden="true">−</span>':''}
    <div class="pr-term"><span class="pr-k">Employee deductions</span><span class="pr-v tnum">${ready?inr(t.deductions):'—'}</span></div>
    ${ok?'<span class="pr-op" aria-hidden="true">=</span>':''}
    <div class="pr-term pr-net">
      <span class="pr-k">Net payroll payable</span>
      <span class="pr-v tnum">${ready?inr(t.net):'Not calculated'}</span>
      ${!ok && ready?'<p class="pr-mismatch">Stored totals do not reconcile.</p>':''}
      ${PaymentConfirmation(run)}
    </div>
  </section>`;
}
function payLines(parts, total){
  const bars = parts.filter(p=>p.amount>0).length>1 && total>0;
  return `<ul class="pr-lines">${parts.map(p=>{
    const pct = bars ? Math.round((p.amount/total)*100) : null;
    const width = bars ? Math.max(0, Math.min(100, (p.amount/total)*100)).toFixed(1) : 0;
    return `<li>
      <div class="pr-line-top"><span>${esc(p.label)}</span><span class="tnum">${inr(p.amount)}${pct!=null?` <span class="pr-pct">${pct}%</span>`:''}</span></div>
      ${bars?`<span class="pr-track" aria-hidden="true"><span style="width:${width}%"></span></span>`:''}
    </li>`;
  }).join('')}</ul>`;
}
function earningsParts(run, t){
  const basic = sumKey(run.lines,'basic');
  const parts = [];
  if(run.lines.some(l=>l.basic!=null)) parts.push({ label:'Basic', amount:basic });
  const other = t.gross - basic;
  if(other>0) parts.push({ label:'Other earnings', amount:other });
  return parts;
}
function EarningsBreakdown(parts, total){
  return `<section class="pr-col" aria-labelledby="pr-earn-h">
    <header class="pr-col-h"><h2 id="pr-earn-h">Earnings</h2><span class="tnum">${inr(total)}</span></header>
    ${parts.length?payLines(parts, total):'<p class="pr-empty">No earnings components are itemized.</p>'}
  </section>`;
}
function DeductionsBreakdown(parts, total){
  return `<section class="pr-col" aria-labelledby="pr-ded-h">
    <header class="pr-col-h"><h2 id="pr-ded-h">Employee deductions</h2><span class="tnum">${inr(total)}</span></header>
    ${payLines(parts, total)}
  </section>`;
}
function employerParts(run){
  const split = run.lines.some(l=>l.erPf!=null || l.erEsi!=null);
  if(split) return [
    { label:'Provident fund', amount:sumKey(run.lines,'erPf') },
    { label:'ESI', amount:sumKey(run.lines,'erEsi') }
  ];
  return [{ label:'Contributions', amount:sumKey(run.lines,'employer') }];
}
function EmployerContributions(parts, total){
  return `<section class="pr-col" aria-labelledby="pr-er-h">
    <header class="pr-col-h"><span class="pr-h-row"><h2 id="pr-er-h">Employer contributions</h2>${qmark('Excluded from net payroll payable.')}</span><span class="tnum">${inr(total)}</span></header>
    ${payLines(parts, total)}
  </section>`;
}
function PayrollComposition(run, t){
  const ded = [
    { label:'Provident fund', amount:t.pf },
    { label:'ESI', amount:t.esi },
    { label:'TDS', amount:t.tds },
    { label:'Loss of pay', amount:t.lop }
  ];
  return `<div class="pr-compose">
    ${EarningsBreakdown(earningsParts(run, t), t.gross)}
    ${DeductionsBreakdown(ded, t.deductions)}
    ${EmployerContributions(employerParts(run), t.employer)}
  </div>`;
}
function EmployeeExceptions(run){
  const list = run.excluded||[];
  if(!list.length) return '';
  return `<section class="pr-except" aria-labelledby="pr-except-h">
    <h2 id="pr-except-h">Employees not included <span class="pr-count tnum">${list.length}</span></h2>
    <ul class="pr-except-list">${list.map(e=>`<li><span class="medium">${esc(e.name)}</span><span class="pr-dash" aria-hidden="true">—</span><span class="pr-reason">${esc(e.reason)}</span>${e.id?`<span class="xs muted">${esc(e.id)}</span>`:''}</li>`).join('')}</ul>
  </section>`;
}
function deptRows(run){
  const map = new Map();
  (run.lines||[]).forEach(l=>{
    const g = map.get(l.dept) || { dept:l.dept, n:0, gross:0, net:0 };
    g.n++; g.gross+=l.gross; g.net+=l.net; map.set(l.dept, g);
  });
  return [...map.values()].sort((a,b)=>b.net-a.net);
}
function DepartmentDistribution(rows){
  const sumNet = rows.reduce((a,r)=>a+r.net, 0);
  return `<div class="pr-lead">
    <h2>Net pay by department</h2>
    <ol class="pr-rank">${rows.map(r=>{
      const pct = sumNet>0 ? (r.net/sumNet)*100 : 0;
      return `<li>
        <span class="pr-rank-lab"><span class="medium">${esc(r.dept)}</span><span class="xs muted">${plural(r.n,'employee')}</span></span>
        <span class="pr-track" aria-hidden="true"><span style="width:${pct.toFixed(1)}%"></span></span>
        <span class="pr-rank-amt tnum">${inr(r.net)} <span class="pr-pct">${Math.round(pct)}%</span></span>
      </li>`;
    }).join('')}</ol>
  </div>`;
}
function PayrollTrendChart(ordered){
  const pts = ordered.map(r=>{
    const net = runTotals(r);
    return { run:r, net:net.net, count:net.count, inn:r.status==='finalized'||r.status==='paid' };
  }).filter(p=>p.count);
  if(pts.length<2) return '';
  const max = Math.max(...pts.map(p=>p.net), 1);
  return `<div class="pr-lead">
    <h2>Net payroll payable</h2>
    <ol class="pr-rank">${pts.map(p=>{
      const width = Math.max(0, Math.min(100, (p.net/max)*100)).toFixed(1);
      const state = p.inn ? 'In total' : 'Not in total';
      return `<li>
        <span class="pr-rank-lab"><span class="medium">${esc(p.run.label)}</span><span class="xs muted">${esc(p.run.id)} · ${esc((PAY_STATUS[p.run.status]||[p.run.status])[0])} · ${state}</span></span>
        <span class="pr-track" aria-hidden="true"><span style="width:${width}%"></span></span>
        <span class="pr-rank-amt tnum">${inr(p.net)}</span>
      </li>`;
    }).join('')}</ol>
  </div>`;
}
function vPayReports(){
  const run = reportRun();
  if(!run) return `<div class="page">${PayrollReportHeader()}${emptyState('No payroll runs','Create a pay run before opening reports.', runsLink(), 'neutral')}</div>`;
  S.ui.pay.reportRun = run.id;
  const tab = PAY_REPORT_TABS.some(([k])=>k===S.ui.pay.reportTab) ? S.ui.pay.reportTab : 'overview';
  const options = payRuns().slice().sort((a,b)=>b.periodStart.localeCompare(a.periodStart)||b.id.localeCompare(a.id))
    .map(r=>[r.id, r.label+' · '+r.id+' · '+(PAY_STATUS[r.status][0])]);
  return `<div class="page pr-page">
    ${PayrollReportHeader()}
    ${PayrollRunSelector(run, options)}
    ${PayrollReportTabs(tab)}
    <div id="pr-panel" class="pr-sheet" role="tabpanel" aria-labelledby="pr-tab-${tab}" tabindex="0">${payReportBody(run, tab)}</div>
  </div>`;
}
function payReportBody(run, tab){
  const t = runTotals(run);
  if(tab==='overview'){
    return `${PayrollKpiSection(run, t)}${t.count?PayrollComposition(run, t):'<p class="pr-empty">Pay is not calculated for this run.</p>'}${EmployeeExceptions(run)}`;
  }
  if(tab==='register'){
    if(!run.lines.length) return emptyState('Pay is not calculated','This draft has no payslip lines yet.','', 'neutral');
    return `<div class="tbl-wrap"><table class="tbl"><caption class="sr-only">Salary register for ${esc(run.label)}</caption><thead><tr>
      <th scope="col">Employee</th><th scope="col">Department</th><th scope="col" class="num">Gross</th><th scope="col" class="num">Basic</th>
      <th scope="col" class="num">PF</th><th scope="col" class="num">ESI</th><th scope="col" class="num">TDS</th><th scope="col" class="num">Loss of pay</th>
      <th scope="col" class="num">Deductions</th><th scope="col" class="num">Net pay</th>
    </tr></thead><tbody>
    ${run.lines.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(l=>`<tr>
      <td><span class="medium">${esc(l.name)}</span>${l.exception?`<div class="xs diff">${esc(l.exception)}</div>`:''}<div class="xs muted">${esc(l.id)}</div></td>
      <td>${esc(l.dept)}</td>
      <td class="num tnum">${inr(l.gross)}</td><td class="num tnum">${inr(l.basic)}</td>
      <td class="num tnum">${inr(l.pf)}</td><td class="num tnum">${inr(l.esi)}</td><td class="num tnum">${inr(l.tds)}</td><td class="num tnum">${inr(l.lop)}</td>
      <td class="num tnum">${inr(l.deductions)}</td><td class="num tnum medium">${inr(l.net)}</td>
    </tr>`).join('')}
    </tbody><tfoot><tr><td class="medium" colspan="2">Total</td>
      <td class="num tnum">${inr(t.gross)}</td><td class="num tnum">${inr(sumKey(run.lines,'basic'))}</td>
      <td class="num tnum">${inr(t.pf)}</td><td class="num tnum">${inr(t.esi)}</td><td class="num tnum">${inr(t.tds)}</td><td class="num tnum">${inr(t.lop)}</td>
      <td class="num tnum">${inr(t.deductions)}</td><td class="num tnum">${inr(t.net)}</td></tr></tfoot></table></div>
    ${(run.excluded||[]).length?`<p class="small" style="margin:12px 0 0"><span class="medium">Employees not included.</span> ${run.excluded.map(e=>esc(e.name)+' ('+esc(e.reason)+')').join(', ')}</p>`:''}`;
  }
  if(tab==='statutory'){
    const split = run.lines.some(l=>l.erPf!=null || l.erEsi!=null);
    const rows = [
      ['Provident fund, employee', t.pf, 'Not recorded', 'Not recorded'],
      ['ESI, employee', t.esi, 'Not recorded', 'Not recorded'],
      ['TDS', t.tds, 'Not recorded', 'Not recorded'],
      ['Loss of pay', t.lop, '—', '—']
    ];
    if(split){
      rows.push(['Provident fund, employer', sumKey(run.lines,'erPf'), 'Not recorded', 'Not recorded']);
      rows.push(['ESI, employer', sumKey(run.lines,'erEsi'), 'Not recorded', 'Not recorded']);
    } else rows.push(['Employer contributions', t.employer, 'Not recorded', 'Not recorded']);
    return `<p class="pr-note">Calculated on this run. Filing and payment stay unrecorded until a record exists.</p>
      <div class="tbl-wrap"><table class="tbl"><caption class="sr-only">Statutory amounts for ${esc(run.label)}</caption><thead><tr><th scope="col">Component</th><th scope="col" class="num">Calculated</th><th scope="col">Filing</th><th scope="col">Payment</th></tr></thead><tbody>
      ${rows.map(r=>`<tr><td class="medium">${esc(r[0])}</td><td class="num tnum">${inr(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td></tr>`).join('')}
      </tbody></table></div>`;
  }
  if(tab==='departments'){
    const rows = deptRows(run);
    if(!rows.length) return emptyState('No department totals','This run has no calculated payslips.','', 'neutral');
    const sumNet = rows.reduce((a,r)=>a+r.net, 0);
    return `${DepartmentDistribution(rows)}
      <div class="tbl-wrap"><table class="tbl"><caption class="sr-only">Payroll by department</caption><thead><tr><th scope="col">Department</th><th scope="col" class="num">Employees</th><th scope="col" class="num">Gross</th><th scope="col" class="num">Net pay</th><th scope="col" class="num">Share of net</th></tr></thead><tbody>
      ${rows.map(r=>{
        const pct = sumNet>0 ? Math.round((r.net/sumNet)*100) : 0;
        return `<tr><td class="medium">${esc(r.dept)}</td><td class="num tnum">${r.n}</td><td class="num tnum">${inr(r.gross)}</td><td class="num tnum medium">${inr(r.net)}</td><td class="num"><div class="pr-share"><span class="pr-track" aria-hidden="true"><span style="width:${pct}%"></span></span><span class="tnum xs">${pct}%</span></div></td></tr>`;
      }).join('')}
      </tbody></table></div>`;
  }
  const comparable = payRuns().filter(r=>r.status==='finalized'||r.status==='paid');
  const total = comparable.reduce((a,r)=>a+runTotals(r).net, 0);
  const ordered = payRuns().slice().sort((a,b)=>a.periodStart.localeCompare(b.periodStart)||a.id.localeCompare(b.id));
  return `${PayrollTrendChart(ordered)}
    <p class="pr-note">The total includes finalized and paid runs only. Rejected runs are left out so a period is not counted twice.</p>
    <div class="tbl-wrap"><table class="tbl"><caption class="sr-only">Payroll runs over time</caption><thead><tr>
      <th scope="col">Period</th><th scope="col">Run ID</th><th scope="col">Status</th><th scope="col" class="num">Net payroll payable</th><th scope="col">In total</th>
    </tr></thead><tbody>
    ${ordered.map(r=>{
      const net = runTotals(r);
      const inn = r.status==='finalized'||r.status==='paid';
      return `<tr><td>${esc(r.label)}</td><td class="mono">${esc(r.id)}</td><td>${payBadge(r.status)}</td><td class="num tnum">${net.count?inr(net.net):'<span class="muted">Not calculated</span>'}</td><td>${inn?'Yes':'No'}</td></tr>`;
    }).join('')}
    </tbody><tfoot><tr><td class="medium" colspan="3">Finalized and paid</td><td class="num tnum medium">${inr(total)}</td><td></td></tr></tfoot></table></div>`;
}

function dPayRun(d){
  const run = payRun(d.id); if(!run) return '';
  const t = runTotals(run);
  const section = d.section || 'summary';
  const people = (run.lines||[]).map(l=>`<details class="pay-person" ${section==='people'?'open':''}>
    <summary><span><span class="medium">${esc(l.name)}</span><span class="xs muted"> ${esc(l.dept)}</span>${l.exception?`<span class="xs diff"> ${esc(l.exception)}</span>`:''}</span><span class="tnum medium">${inr(l.net)}</span></summary>
    ${kv([['Gross',inr(l.gross)],['Basic',inr(l.basic)],['Provident fund',inr(l.pf)],['ESI',inr(l.esi)],['TDS',inr(l.tds)],['Loss of pay',inr(l.lop)],['Deductions',inr(l.deductions)],['Net pay',inr(l.net)]])}
  </details>`).join('') || '<p class="small muted" style="margin:0">Not calculated yet.</p>';
  const foot = [];
  if(run.status==='pending' && canApprove()){
    foot.push(btn('Reject',{ act:'payReject', a:run.id, cls:'btn-danger' }));
    foot.push(btn('Approve',{ act:'payApprove', a:run.id, cls:'btn-primary' }));
  }
  if(run.status==='approved' && canPrepare()) foot.push(btn('Finalize',{ act:'payFinalize', a:run.id, cls:'btn-primary' }));
  if(run.status==='finalized' && canPrepare()) foot.push(btn('Record payment',{ act:'payRecord', a:run.id, cls:'btn-primary' }));
  if(run.status==='rejected' && canPrepare()) foot.push(btn('Correct',{ act:'payCorrect', a:run.id, cls:'btn-primary' }));
  if(run.status==='draft' && canPrepare()) foot.push(btn('Continue',{ act:'payContinue', a:run.id, cls:'btn-primary' }));
  return `${dhead(esc(run.label), esc(run.id)+' · '+fmtD(run.periodStart)+' – '+fmtD(run.periodEnd), `<div style="margin-top:6px">${payBadge(run.status)}</div>`)}
    <div class="drawer-body" id="drawer-body" data-keep-scroll>
      ${run.status==='rejected'?alertBox('danger','alert', `<b>Payroll rejected</b><span>${esc(run.rejection||'See approval history.')}</span>`):''}
      <div id="pay-sec-summary">${payFacts(run)}</div>
      <div id="pay-sec-people"><h3 class="section-t">Employees</h3><p class="xs muted" style="margin:0">Net payroll payable ${t.count?inr(t.net):'is not calculated'}.</p>${people}</div>
      ${(run.excluded||[]).length?`<div><h3 class="section-t">Not included</h3><ul class="pay-log">${run.excluded.map(e=>`<li><span class="medium">${esc(e.name)}</span><span class="small">${esc(e.reason)}</span></li>`).join('')}</ul></div>`:''}
      <div id="pay-sec-payment"><h3 class="section-t">Payment</h3>${run.payment?kv([['Amount',inr(run.payment.amount)],['Date',fmtD(run.payment.date)],['Reference',esc(run.payment.ref)],['Recorded by',esc(run.payment.by||'—')]]):'<p class="small" style="margin:0">Payment not recorded.</p>'}</div>
      <div id="pay-sec-history"><h3 class="section-t">Approval history</h3>${payLog(run)}</div>
    </div>
    ${foot.length?`<div class="drawer-foot"><span class="grow"></span>${foot.join('')}</div>`:''}`;
}
function dPaySettings(){
  const p = S.settings.payroll;
  return `${dhead('Payroll settings','Approval applies to every pay run.')}
    <div class="drawer-body">
      <fieldset class="fieldset"><legend>Approval</legend>
        <div class="radio-cards">
          <label class="radio-card"><input type="radio" name="pay-approval" value="single" data-model="settings.payroll.approval" data-live="change" ${p.approval==='single'?'checked':''}><span><span class="medium">Single-level</span><span class="xs muted">One person submits and approves.</span></span></label>
          <label class="radio-card"><input type="radio" name="pay-approval" value="maker-checker" data-model="settings.payroll.approval" data-live="change" ${p.approval!=='single'?'checked':''}><span><span class="medium">Maker–Checker</span><span class="xs muted">Maker submits. Checker approves or rejects.</span></span></label>
        </div>
      </fieldset>
      <fieldset class="fieldset"><legend>Prototype</legend>
        <p class="xs muted" style="margin:0">Changes who the next action is attributed to. Stored history is kept.</p>
        <div class="radio-cards">
          <label class="radio-card"><input type="radio" name="pay-actor" value="maker" data-model="settings.payroll.actor" data-live="change" ${p.actor!=='checker'?'checked':''}><span><span class="medium">Maker</span><span class="xs muted">Ganesh</span></span></label>
          <label class="radio-card"><input type="radio" name="pay-actor" value="checker" data-model="settings.payroll.actor" data-live="change" ${p.actor==='checker'?'checked':''}><span><span class="medium">Checker</span><span class="xs muted">Priya Shah</span></span></label>
        </div>
      </fieldset>
    </div>
    <div class="drawer-foot"><span class="grow"></span>${btn('Done',{ act:'closeDrawer', cls:'btn-primary' })}</div>`;
}
function mPayReject(m){
  const run = payRun(m.id);
  return `${head('Reject payroll', run?esc(run.label)+' · '+esc(run.id):'')}
    <div class="modal-body">
      ${field('Reason', ta('pay-reason','ui.modal.reason', m.reason||'', { rows:3, ph:'Why is this run being rejected?', err:m.err }), { for:'pay-reason', req:true, err:m.err||'' })}
      <p class="xs muted" style="margin:0">The run stays in the list. The maker can correct it and submit again.</p>
    </div>
    <div class="modal-foot">${btn('Cancel',{ act:'closeModal' })}<span class="grow"></span>${btn('Reject payroll',{ act:'payRejectSave', cls:'btn-danger-solid' })}</div>`;
}
function mPayRecord(m){
  const run = payRun(m.id);
  const net = run ? runTotals(run).net : 0;
  return `${head('Record payment', run?esc(run.label)+' · '+esc(run.id):'')}
    <div class="modal-body">
      <p class="small" style="margin:0">Record an external salary payment that has already been confirmed. This does not send a transfer.</p>
      ${field('Amount', inp('pay-amt','ui.modal.amount', m.amount, { type:'number', min:0, step:1, live:'change', err:m.errAmount }), { for:'pay-amt', req:true, err:m.errAmount||'', help:'Must match net payroll payable ('+inr(net)+').' })}
      ${field('Payment date', inp('pay-dt','ui.modal.date', m.date||'', { type:'date', live:'change', err:m.errDate }), { for:'pay-dt', req:true, err:m.errDate||'' })}
      ${field('Reference', inp('pay-ref','ui.modal.ref', m.ref||'', { ph:'Bank reference', err:m.errRef }), { for:'pay-ref', req:true, err:m.errRef||'' })}
    </div>
    <div class="modal-foot">${btn('Cancel',{ act:'closeModal' })}<span class="grow"></span>${btn('Record payment',{ act:'payRecordSave', cls:'btn-primary' })}</div>`;
}

function startFlow(mode, run){
  const month = run ? run.periodStart.slice(0,7) : nextOpenMonth();
  const selected = {}, lop = {};
  if(run && run.lines && run.lines.length){
    run.lines.forEach(l=>{ selected[l.id] = true; lop[l.id] = l.lopDays||0; });
  } else if(mode==='create'){
    payEmployees().filter(e=>e.salary && !e.onLeave).forEach(e=>{ selected[e.id] = true; lop[e.id] = 0; });
  }
  S.ui.pay.flow = {
    mode, runId: run?run.id:null, step: mode==='create'?1:2, month,
    workingDays: run?run.workingDays:22, payDate: run?run.payDate:monthEnd(month),
    selected, lop, q:'', dept:'all'
  };
  S.ui.drawer = null;
  render();
}
function commitFlow(){
  const flow = S.ui.pay.flow; if(!flow) return;
  const lines = flowLines(flow).map(l=>({ ...l }));
  const ids = lines.map(l=>l.id);
  const excluded = excludedFor(ids);
  let run = flow.runId ? payRun(flow.runId) : null;
  if(!run){
    run = {
      id: nextRunId(flow.month), label: monthLabel(flow.month),
      periodStart: flow.month+'-01', periodEnd: monthEnd(flow.month),
      history:[], rejection:'', payment:null, payslips:false
    };
    payRuns().push(run);
    touch(run, 'Submitted', '');
  } else {
    touch(run, flow.mode==='correct'?'Resubmitted':'Submitted', '');
  }
  Object.assign(run, {
    label: monthLabel(flow.month), periodStart: flow.month+'-01', periodEnd: monthEnd(flow.month),
    payDate: flow.payDate || monthEnd(flow.month), workingDays:+flow.workingDays||22,
    status:'pending', payslips:false, lines, excluded, rejection:'', payment: run.payment && run.payment.amount ? null : null
  });
  if(run.payment) run.payment = null;
  S.ui.pay.flow = null;
  toast(run.id+' submitted for approval', 'success');
  render();
}

ACT.payNotice = n => {
  const count = noticeList().length;
  n = Math.max(0, Math.min(count-1, +n||0));
  if(S.ui.pay.notice===n) return;
  S.ui.pay.notice = n;
  render();
  const dot = document.getElementById('pay-dot-'+n);
  if(dot) dot.focus();
};
ACT.payToggle = id => { S.ui.pay.expanded[id] = !S.ui.pay.expanded[id]; render(); };
ACT.payClear = () => { Object.assign(S.ui.pay, { q:'', period:'', status:'all' }); render(); };
ACT.payNew = () => { if(!canPrepare()){ toast('Makers create pay runs.','warning'); return; } startFlow('create', null); };
ACT.payContinue = id => { const run = payRun(id); if(!run || !canPrepare()) return; startFlow('draft', run); };
ACT.payCorrect = id => { const run = payRun(id); if(!run || !canPrepare()) return; startFlow('correct', run); };
ACT.payFlowClose = () => {
  const flow = S.ui.pay.flow;
  if(flow && flow.step>1) confirmBox('Leave this pay run?', 'Nothing is saved until you submit.', 'Leave', 'danger', () => { S.ui.pay.flow = null; });
  else { S.ui.pay.flow = null; render(); }
};
ACT.payBack = () => { const flow = S.ui.pay.flow; if(!flow) return; flow.step = Math.max(1, flow.step-1); render(); };
ACT.payStep = n => { n = +n; const flow = S.ui.pay.flow; if(!flow || n>flow.step) return; flow.step = n; render(); };
ACT.payNext = () => {
  const flow = S.ui.pay.flow; if(!flow) return;
  if(flow.step===1 && monthConflict(flow.month, flow.runId).length) return;
  if(flow.step===2 && !payEmployees().some(e=>flow.selected[e.id] && e.salary)){ toast('Select at least one eligible employee.','warning'); return; }
  flow.step = Math.min(3, flow.step+1);
  render();
};
ACT.paySelectEligible = () => {
  const flow = S.ui.pay.flow; if(!flow) return;
  const list = visibleEmployees(flow).filter(e=>e.salary && !e.onLeave);
  const all = list.length && list.every(e=>flow.selected[e.id]);
  list.forEach(e=>{ flow.selected[e.id] = !all; });
  render();
};
ACT.paySubmit = () => {
  const flow = S.ui.pay.flow; if(!flow) return;
  const lines = flowLines(flow);
  if(!lines.length){ toast('Select at least one eligible employee.','warning'); return; }
  if(flow.mode==='create' && monthConflict(flow.month, flow.runId).length){ toast('That period already has a pay run.','warning'); return; }
  const gross = sumKey(lines,'gross'), ded = sumKey(lines,'deductions'), net = sumKey(lines,'net');
  const warns = lines.filter(l=>l.exception).length;
  confirmBox('Submit for approval?', `${esc(monthLabel(flow.month))} · ${lines.length} employees<br>Gross ${inr(gross)} · Deductions ${inr(ded)} · Net ${inr(net)}${warns?`<br>${plural(warns,'warning')} on included employees.`:''}<br>Submitting does not pay employees.`, 'Submit', 'info', commitFlow);
};
ACT.payOpen = (id, section) => {
  if(!payRun(id)) return;
  openDrawer({ type:'payrun', id, section: section||'summary' });
  const el = document.getElementById('pay-sec-'+(section||'summary'));
  if(el) el.scrollIntoView({ block:'start' });
};
ACT.paySettings = () => openDrawer({ type:'paysettings' });
ACT.payDelete = id => {
  const run = payRun(id); if(!run || run.status!=='draft' || !canPrepare()) return;
  confirmBox('Delete this draft?', esc(run.id)+' will be removed from the list.', 'Delete draft', 'danger', () => {
    S.data.payroll.runs = payRuns().filter(r=>r.id!==id);
    toast('Draft deleted','info');
  });
};
ACT.payApprove = id => {
  const run = payRun(id); if(!run || run.status!=='pending' || !canApprove()) return;
  confirmBox('Approve payroll?', `${esc(run.id)} · ${esc(run.label)}<br>Approval does not generate payslips or transfer salaries.`, 'Approve', 'info', () => {
    run.status = 'approved'; run.rejection = '';
    touch(run, 'Approved', '');
    toast('Payroll approved','success');
  });
};
ACT.payReject = id => { const run = payRun(id); if(!run || !canApprove()) return; openModal({ type:'payreject', id, reason:'', err:'' }); };
ACT.payRejectSave = () => {
  const m = S.ui.modal; if(!m) return;
  const reason = String(m.reason||'').trim();
  if(!reason){ m.err = 'Enter the reason for rejection.'; render(); return; }
  const run = payRun(m.id); if(!run) return;
  run.status = 'rejected'; run.rejection = reason;
  touch(run, 'Rejected', reason);
  S.ui.modal = null;
  toast('Payroll rejected','warning');
  render();
};
ACT.payFinalize = id => {
  const run = payRun(id); if(!run || run.status!=='approved' || !canPrepare()) return;
  confirmBox('Finalize payroll?', `${esc(run.label)} · ${esc(run.id)}<br>Generates payslips. Does not transfer salaries.`, 'Finalize', 'info', () => {
    run.status = 'finalized'; run.payslips = true;
    touch(run, 'Finalized', 'Payslips generated');
    toast('Payslips generated','success');
  });
};
ACT.payRecord = id => {
  const run = payRun(id); if(!run || run.status!=='finalized' || !canPrepare()) return;
  openModal({ type:'payrecord', id, amount:runTotals(run).net, date:run.payDate||PAY_TODAY, ref:'', errAmount:'', errDate:'', errRef:'' });
};
ACT.payRecordSave = () => {
  const m = S.ui.modal; if(!m) return;
  const run = payRun(m.id); if(!run) return;
  const net = runTotals(run).net;
  m.errAmount = ''; m.errDate = ''; m.errRef = '';
  const amount = Math.round(+m.amount);
  if(!Number.isFinite(amount)) m.errAmount = 'Enter the amount that was paid.';
  else if(amount!==net) m.errAmount = 'Amount must match net payroll payable ('+inr(net)+').';
  if(!m.date) m.errDate = 'Enter the payment date.';
  if(!String(m.ref||'').trim()) m.errRef = 'Enter the bank reference.';
  if(m.errAmount || m.errDate || m.errRef){ render(); return; }
  run.payment = { amount, date:m.date, ref:String(m.ref).trim(), by:actorName() };
  run.status = 'paid';
  touch(run, 'Payment recorded', run.payment.ref);
  S.ui.modal = null;
  toast('Payment recorded','success');
  render();
};

const origFreshState = freshState;
freshState = function(){
  const s = origFreshState();
  s.data.payroll = seedPayroll();
  s.settings.payroll = { approval:'maker-checker', actor:'maker' };
  s.ui.pay = { q:'', period:'', status:'all', expanded:{}, reportTab:'overview', reportRun:'PR-2027-01', flow:null };
  s.ui.nestsOpen.payroll = true;
  return s;
};
const origC = C;
C = function(){
  const c = origC();
  c.payAttention = payRuns().filter(r=>r.status==='rejected'||r.status==='pending').length;
  return c;
};
const origHooks = modelHooks;
modelHooks = function(path, val){
  origHooks(path, val);
  if(path==='ui.pay.flow.month' && S.ui.pay.flow) S.ui.pay.flow.payDate = monthEnd(val);
  if(path==='settings.payroll.approval') toast(val==='maker-checker'?'Maker–Checker approval is on':'Single-level approval is on','info');
  if(path==='settings.payroll.actor') toast(val==='checker'?'Acting as checker':'Acting as maker','info');
};
const origCmdItems = cmdItems;
cmdItems = function(){
  const items = origCmdItems();
  items.push(
    { sec:'Go to', id:'go-payroll', label:'Payroll', icon:'cash', kw:'pay run payslip salary', run:()=>go('#/payroll') },
    { sec:'Go to', id:'go-payroll-reports', label:'Payroll reports', icon:'pie', kw:'statutory register trends', run:()=>go('#/payroll-reports') },
    { sec:'Actions', id:'new-pay-run', label:'New pay run', icon:'plus', kw:'create payroll', run:()=>{ go('#/payroll'); setTimeout(()=>ACT.payNew(), 0); } }
  );
  return items;
};

document.addEventListener('keydown', e => {
  const dot = e.target.closest && e.target.closest('.pay-dot');
  if(dot && (e.key==='ArrowRight' || e.key==='ArrowLeft' || e.key==='Home' || e.key==='End')){
    const dots = [...document.querySelectorAll('.pay-dot')];
    const i = dots.indexOf(dot);
    let n = i;
    if(e.key==='ArrowRight') n = Math.min(dots.length-1, i+1);
    else if(e.key==='ArrowLeft') n = Math.max(0, i-1);
    else if(e.key==='Home') n = 0;
    else n = dots.length-1;
    if(n!==i){ e.preventDefault(); ACT.payNotice(n); }
    return;
  }
  if(!ROUTE || ROUTE.path!=='payroll-reports') return;
  const tab = e.target.closest && e.target.closest('#pr-tabs [role="tab"]');
  if(!tab) return;
  if(e.key!=='ArrowRight' && e.key!=='ArrowLeft' && e.key!=='Home' && e.key!=='End') return;
  const tabs = [...document.querySelectorAll('#pr-tabs [role="tab"]')];
  const ti = tabs.indexOf(tab);
  let tn = ti;
  if(e.key==='ArrowRight') tn = (ti+1) % tabs.length;
  else if(e.key==='ArrowLeft') tn = (ti-1+tabs.length) % tabs.length;
  else if(e.key==='Home') tn = 0;
  else tn = tabs.length-1;
  if(tn===ti) return;
  e.preventDefault();
  const id = tabs[tn].id;
  ACT.setModel('ui.pay.reportTab', tabs[tn].getAttribute('data-b'));
  const el = document.getElementById(id);
  if(el){ el.focus(); el.scrollIntoView({ block:'nearest', inline:'nearest' }); }
});
document.addEventListener('click', e => {
  const tab = e.target.closest && e.target.closest('#pr-tabs [role="tab"]');
  if(!tab) return;
  const id = tab.id;
  setTimeout(() => {
    const el = document.getElementById(id);
    if(el) el.scrollIntoView({ block:'nearest', inline:'nearest' });
  }, 0);
});

ensurePayroll();
wirePayrollNav();
let payWasNarrow = window.matchMedia('(max-width:760px)').matches;
window.addEventListener('resize', () => {
  const n = window.matchMedia('(max-width:760px)').matches;
  if(n===payWasNarrow) return;
  payWasNarrow = n;
  if(ROUTE && (ROUTE.path==='payroll' || ROUTE.path==='payroll-reports')) render();
});
META.payroll = ['Payroll','Pay runs'];
META['payroll-reports'] = ['Payroll','Reports'];
VIEWS.payroll = vPayroll;
VIEWS['payroll-reports'] = vPayReports;
DRAWERS.payrun = dPayRun;
DRAWERS.paysettings = dPaySettings;
MODALS.payreject = mPayReject;
MODALS.payrecord = mPayRecord;
if((location.hash||'').indexOf('#/payroll')===0) onRoute();
else render();
