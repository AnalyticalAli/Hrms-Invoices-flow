/* APTCORE payroll screens: overview, pay run workspace, approvals, payslips, reports,
   activity and settings. Every change goes through PayCore (scripts/payroll-core.js),
   which holds the rules. Sample records only.
   APTCORE prepares, checks, approves and finalizes payroll and issues payslips.
   Employers transfer salaries outside APTCORE. Nothing here records or sends a payment. */
const P = window.PayCore;
const PAY_TODAY = '2026-11-16';
P.setClock(() => {
  const d = new Date();
  let at = PAY_TODAY+'T'+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
  const log = S && S.data && S.data.payroll && S.data.payroll.log;
  const last = log && log.length ? log[log.length-1].at : '';
  if(last && last>at) at = last;
  return at;
});
// Keep PayCore's saved steps and issue destinations stable across the five visible stages.
const PAY_STEPS = ['Setup','Employees','Attendance','Salary changes','Validate','Review'];
const PAY_STAGES = ['Setup','Employees','Prepare','Validate','Review'];
const PAY_NEXT = ['Continue to employees','Prepare payroll','Review salary changes','Validate payroll','Review payroll'];
function payStage(step){ return step>3 ? step-1 : step; }
const PAY_REPORT_TABS = [
  ['overview','Executive overview'],
  ['register','Salary register'],
  ['statutory','Statutory reports'],
  ['departments','Department analysis'],
  ['trends','Monthly trends']
];
const PAY_RUN_TABS = [['summary','Summary'],['employees','Employees'],['evidence','Changes and evidence'],['compare','Comparison'],['history','History']];

/* ---------- basics ---------- */
function inr(n){
  if(n==null || n==='') return '—';
  const v = Math.round(+n);
  if(!Number.isFinite(v)) return '—';
  return (v<0?'−':'')+'₹'+Math.abs(v).toLocaleString('en-IN');
}
function signedInr(n){ const v = Math.round(+n||0); return v===0 ? '₹0' : (v>0?'+':'−')+'₹'+Math.abs(v).toLocaleString('en-IN'); }
function fmtDT(at){ return at ? fmtD(at.slice(0,10))+', '+at.slice(11,16) : '—'; }
function fmtDay(at){ return at ? fmtD(at.slice(0,10)) : '—'; }
const pdb = () => S.data.payroll;
function me(){ const db = pdb(); return P.user(db, S.settings.payroll && S.settings.payroll.actor) || db.users[0]; }
const can = perm => P.can(me(), perm);
const who = id => P.userName(pdb(), id);
function groupName(id){ const g = P.group(pdb(), id); return g ? g.name : id; }
function runTitle(r){ if(r.year) return "Annual "+r.year; return r.label+' · '+groupName(r.group); }
function runHref(id, tab){ return '#/payroll-run?id='+encodeURIComponent(id)+(tab?'&tab='+encodeURIComponent(tab):''); }
function payBadge(status){ const s = P.STATUS[status] || [status,'neutral']; return badge(s[0], s[1]); }
function td(label, html, cls){ return `<td data-label="${esc(label)}"${cls?` class="${cls}"`:''}>${html}</td>`; }
function payTry(fn){
  try{ fn(); return true; }
  catch(e){
    if(e && e.code){ toast(e.message, e.code==='FORBIDDEN'||e.code==='SOD'?'danger':'warning'); render(); return false; }
    throw e;
  }
}
function payDownload(name, mime, text){
  const blob = new Blob([text], { type:mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 1000);
}
function maskPan(p){ return p ? 'XXXXXX'+String(p).slice(-4) : 'Not on file'; }
function coverText(c, short){
  if(!c || !c.through || c.state==='complete') return c && c.through ? 'Complete month' : '';
  if(c.state==='notStarted') return short ? 'Not started · all days paid as present' : 'Month not started. Every day is paid as present.';
  return short ? `Through ${fmtD(c.through)} · ${plural(c.remaining,'day')} paid as present` : `Counted through ${fmtD(c.through)}. ${plural(c.remaining,'working day')} after that ${c.remaining===1?'is':'are'} paid as present.`;
}
/* The prototype persona drives the account shown in the shell and the attendance role. */
window.PROTO_PERSON = () => {
  const u = me(); if(!u) return null;
  const init = u.name.split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase();
  return { name:u.name, title:u.title, init };
};

/* ---------- role switcher (prototype only) ---------- */
function paySelect(id,model,value,options,o={}){
  const items=options.map(x=>Array.isArray(x)?x:[x,x]);
  const current=items.find(x=>String(x[0])===String(value))||items[0];
  const label=current?.[1]||'';
  const width=o.style==='width:auto'?Math.min(44,Math.max(16,label.length+6))+'ch':'100%';
  return `<input class="select pay-choice" type="text" id="${id}" style="width:${width}" autocomplete="off" spellcheck="false"
    role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="${id}-options"
    ${o.aria?`aria-label="${esc(o.aria)}"`:''} value="${esc(label)}" placeholder="Search options"
    data-path="${esc(model)}" data-items="${esc(JSON.stringify(items))}" data-current="${esc(current?.[0]??'')}" ${!current||o.disabled?'disabled':''}>
    <span id="${id}-options" class="pay-options" popover="manual" role="listbox" aria-label="${esc(o.aria||'Options')}"></span>`;
}

(()=>{
  let active;
  function close(){
    if(!active) return;
    const {input,list}=active;
    active=null;
    input.value=input.defaultValue;
    input.setAttribute('aria-expanded','false');
    input.removeAttribute('aria-activedescendant');
    if(list.isConnected) list.hidePopover();
  }
  function highlight(index){
    const {input,list}=active;
    const rows=list.querySelectorAll('[role=option]');
    active.index=Math.max(0,Math.min(index,rows.length-1));
    rows.forEach((row,i)=>row.classList.toggle('is-active',i===active.index));
    const row=rows[active.index];
    if(!row){ input.removeAttribute('aria-activedescendant'); return; }
    input.setAttribute('aria-activedescendant',row.id);
    row.scrollIntoView({block:'nearest'});
  }
  function filter(){
    const {input,list,items}=active;
    const words=input.value.toLowerCase().trim().split(/\s+/);
    const matches=active.matches=items.filter(item=>words.every(w=>(item.join(' ')+' '+(P.STATUS[item[2]]?.[0]||'')).toLowerCase().includes(w)));
    list.innerHTML=matches.map(([value,label,status],i)=>{
      const selected=String(value)===input.dataset.current;
      return `<span role="option" id="${input.id}-opt-${i}" data-index="${i}" aria-selected="${selected}">
        <span class="grow">${esc(label)}</span>${status?badge(P.STATUS[status][0],P.STATUS[status][1]):''}
        ${selected?ic('check',15):''}</span>`;
    }).join('')||'<span class="pay-empty" role="status">No matches. Try another search.</span>';
    highlight(input.value?0:matches.findIndex(x=>String(x[0])===input.dataset.current));
  }
  function open(input,typed=false){
    if(active?.input===input) return;
    close();
    const list=document.getElementById(input.id+'-options');
    const box=input.getBoundingClientRect(), below=innerHeight-box.bottom-12;
    const above=below<230 && box.top>below;
    const width=Math.min(innerWidth-24,Math.max(box.width,input.id==='pay-report-run'?420:288));
    Object.assign(list.style,{width:width+'px',left:Math.max(12,Math.min(box.left,innerWidth-width-12))+'px',
      top:above?'auto':box.bottom+5+'px',bottom:above?innerHeight-box.top+5+'px':'auto',
      maxHeight:Math.min(320,above?box.top-12:below)+'px'});
    active={input,list,items:JSON.parse(input.dataset.items)};
    if(!typed) input.value='';
    input.setAttribute('aria-expanded','true');
    list.showPopover();
    filter();
  }
  function choose(index){
    const {input,matches}=active;
    if(!matches[index]) return;
    close();
    ACT.setModel(input.dataset.path,String(matches[index][0]));
    document.getElementById(input.id)?.focus({preventScroll:true});
  }
  document.addEventListener('click',e=>{
    const row=e.target.closest('.pay-options [role=option]');
    if(row && active){e.preventDefault(); choose(+row.dataset.index);}
    else if(e.target.matches('.pay-choice:enabled')) open(e.target);
  });
  document.addEventListener('mousedown',e=>{
    if(e.target.closest('.pay-options')) e.preventDefault();
  });
  document.addEventListener('focusin',e=>{
    if(e.target.matches('.pay-choice')) e.target.select();
  });
  document.addEventListener('focusout',e=>{if(active?.input===e.target) close();});
  document.addEventListener('input',e=>{
    if(!e.target.matches('.pay-choice')) return;
    if(active?.input===e.target) filter(); else open(e.target,true);
  });
  document.addEventListener('keydown',e=>{
    if(!e.target.matches('.pay-choice')||e.isComposing) return;
    const step=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;
    if(!step && e.key!=='Enter' && !(active && e.key==='Escape')) return;
    e.preventDefault(); e.stopPropagation();
    if(!active || active.input!==e.target) open(e.target);
    else if(step) highlight(active.index+step);
    else if(e.key==='Enter') choose(active.index);
    else {close(); e.target.select();}
  },true);
  window.addEventListener('resize',close);
  document.addEventListener('scroll',e=>{
    if(active && e.target!==active.list && e.target!==active.input) close();
  },true);
})();
function actingAs(){
  const u = me();
  const opts = pdb().users.map(x=>[x.id, x.name+' · '+x.roles.map(r=>P.ROLE_LABEL[r]).join(' & ')+(x.attendance==='manager'?' · Team lead':'')]);
  return `<label class="pay-as" for="pay-actor"><span class="pay-as-l">${ic('flask',13,2)}Prototype · acting as</span>
    ${paySelect('pay-actor','settings.payroll.actor', u.id, opts, { style:'width:auto' })}</label>`;
}
function denied(title, body){
  const own = can('payslips.own');
  return `<div class="page">${pageHead(title||'Payroll', 'Access depends on your payroll role.', actingAs())}
    <section class="card">${emptyState('You don’t have access to this page', body||'Ask a payroll administrator if you need it.', own?'<a class="btn btn-sm" href="#/payroll-payslips">Open my payslips</a>':'', 'neutral')}</section></div>`;
}

/* ---------- run status helpers ---------- */
function runOwnerLine(r){
  const db = pdb(), s = P.latest(r);
  if(r.status==='draft') return r.revisionOf ? `Revision ${r.revisionOf+1} · ${esc(who(r.draft.updatedBy))}` : `Preparing · ${esc(who(r.draft.updatedBy))}`;
  if(r.status==='pending'){
    const due = P.dueDate(db, r), late = due && due<PAY_TODAY;
    return `With ${esc(who(r.reviewer))}${due?` · <span class="${late?'pay-late':''}">${late?'overdue since':'due'} ${fmtD(due)}</span>`:''}`;
  }
  if(r.status==='returned'){ const d = P.decisionFor(r, s.v); return `Sent back by ${esc(who(d.by))} · ${fmtDay(d.at)}`; }
  if(r.status==='approved'){ const d = P.decisionFor(r, r.approvedVersion); return `Approved by ${esc(who(d.by))} · ready to finalize`; }
  return `Finalized ${fmtDay(r.finalized.at)} · payslips issued`;
}
function runVersionText(r){
  if(r.status==='draft') return r.revisionOf ? 'v'+(r.revisionOf+1)+' draft' : 'Not submitted';
  if(r.status==='approved' || r.status==='finalized') return 'v'+r.approvedVersion;
  const s = P.latest(r); return s ? 'v'+s.v : '—';
}
function runNet(r){
  const lines = r.status==='draft' ? P.draftLines(pdb(), r) : P.linesOf(r);
  return { t:P.totals(lines), live:r.status==='draft' };
}
function isPreparer(r, u){ const s = P.latest(r); return !!s && s.preparers.includes(u.id); }
function payNextAction(r){
  const u = me();
  if(r.status==='draft' && can('prepare')) return { label:'Continue', tone:'neutral', primary:true };
  if(r.status==='pending' && can('review') && r.reviewer===u.id && !isPreparer(r,u)) return { label:'Review', tone:'pending', primary:true };
  if(r.status==='returned' && can('prepare')) return { label:'Correct', tone:'danger', primary:true };
  if(r.status==='approved' && can('finalize')) return { label:'Finalize', tone:'info', primary:true };
  return { label:'View', tone:'neutral', primary:false };
}
function myQueue(){
  return pdb().runs.map(r=>({ r, a:payNextAction(r) })).filter(x=>x.a.primary)
    .sort((x,y)=>{
      const rank = { danger:0, pending:1, info:2, neutral:3 };
      return rank[x.a.tone]-rank[y.a.tone] || x.r.month.localeCompare(y.r.month);
    });
}
function inboxRuns(){
  const u = me();
  if(!can('review')) return [];
  return pdb().runs.filter(r=>r.status==='pending' && r.reviewer===u.id && !isPreparer(r,u));
}

/* ---------- overview ---------- */
const PAY_OVERVIEW_STAGES = {all:'All runs',draft:'Drafts',pending:'Awaiting approval',returned:'Needs correction',approved:'Approved',finalized:'Finalized'};
function payOverviewStats(runs,selected){
  return `<div class="po-stats" aria-label="Payroll summary">${[
    ['all','Total runs','layers'],['pending','Awaiting approval','clock'],
    ['returned','Needs correction','alertCircle'],['approved','Ready to finalize','checkCircle']
  ].map(([key,label,icon])=>`<button type="button" class="po-stat po-${key}" data-act="payStage" data-a="${key}" aria-pressed="${key===selected}">
    <span class="po-icon">${ic(icon,26,1.8)}</span><span>${label}<strong>${key==='all'?runs.length:runs.filter(r=>r.status===key).length}</strong></span>
  </button>`).join('')}</div>`;
}
ACT.payStage = status => {
  Object.assign(S.ui.pay,{q:'',group:'all',period:'all',status});
  render();
  document.getElementById('pay-runs-h')?.scrollIntoView({block:'nearest'});
};
function runUpdated(r){
  if(r.status==='draft') return r.draft.updatedAt;
  const s=P.latest(r);
  return r.finalized?.at || P.decisionFor(r,s.v)?.at || s.submittedAt;
}
function filteredRuns(){
  const f = S.ui.pay, q = (f.q||'').trim().toLowerCase();
  return pdb().runs.filter(r=>{
    if(f.period && f.period!=='all' && r.month!==f.period) return false;
    if(f.group && f.group!=='all' && !P.includesGroup(r.group,f.group)) return false;
    if(f.status && f.status!=='all' && r.status!==f.status) return false;
    if(!q) return true;
    const blob = [r.id, r.label, groupName(r.group), PAY_OVERVIEW_STAGES[r.status], P.STATUS[r.status][0]].join(' ').toLowerCase();
    return blob.includes(q);
  }).sort((a,b)=> b.month.localeCompare(a.month) || a.group.localeCompare(b.group));
}
function queueItem(x){
  const r = x.r, s = P.latest(r);
  let meta = '';
  if(r.status==='returned'){ const d = P.decisionFor(r, s.v); meta = `Sent back by ${esc(who(d.by))} · ${fmtDay(d.at)}. ${esc(d.reason)}`; }
  else if(r.status==='draft') meta = `${r.revisionOf?'Revision '+(r.revisionOf+1)+' · ':''}Step ${payStage(r.step)} of 5, ${esc(PAY_STEPS[r.step-1].toLowerCase())} · saved ${fmtDT(r.draft.updatedAt)}`;
  else if(r.status==='pending'){ const due = P.dueDate(pdb(), r); meta = `Submitted by ${esc(who(s.submittedBy))} · version ${s.v} · ${plural(s.warnings.length,'warning')}${due?' · due '+fmtD(due):''}`; }
  else if(r.status==='approved'){ const d = P.decisionFor(r, r.approvedVersion), totals=runNet(r).t; meta = `Approved by ${esc(who(d.by))} · ${fmtDay(d.at)} · ${plural(totals.count,"employee")} &middot; ${inr(totals.net)}`; }
  const icon = { danger:'alertCircle', pending:'clock', info:'checkCircle', neutral:'edit' }[x.a.tone];
  return `<li class="pay-next-i is-${x.a.tone}">
    <span class="pay-next-ic" aria-hidden="true">${ic(icon,16,2)}</span>
    <div class="grow col gap4"><span class="medium">${esc(runTitle(r))}</span><span class="small muted pay-clamp">${meta}</span></div>
    <a class="btn btn-sm ${x.a.tone==='info'||x.a.tone==='pending'?'btn-primary':''}" href="${runHref(r.id)}" aria-label="${esc(x.a.label+' '+runTitle(r))}">${x.a.tone==="danger"?"Review &amp; correct":esc(x.a.label)}</a>
  </li>`;
}
function vPayroll(){
  if(!can('view')) return denied('Payroll', 'Employees can open their own payslips.');
  const f = S.ui.pay;
  const list = filteredRuns();
  const queue = myQueue();
  const runs=pdb().runs, periods=[...new Set(runs.map(r=>r.month))].sort().reverse();
  const filtersOn = !!(f.q || (f.period && f.period!=="all") || (f.group && f.group!=='all') || (f.status && f.status!=='all'));
  const create = can('prepare') ? `<a class="btn btn-primary" href="#/payroll-new">${ic('plus',16,2)}<span>New pay run</span></a>` : '';
  const tid = 'pay-runs';
  const useDt = window.DT && DT.configs[tid];
  const rows = list.map(r=>{
    const a = payNextAction(r), n = runNet(r);
    const cells = {
      period: td('Pay period', `<a class="medium" href="${runHref(r.id)}">${esc(r.label)}</a><div class="xs muted">${esc(groupName(r.group))}</div>`, 'pay-rt-main'),
      runId: td('Run ID', `<span class="mono">${esc(r.id)}</span>`),
      stage: td('Status', badge(r.status==='returned'?'Needs correction':P.STATUS[r.status][0],P.STATUS[r.status][1])),
      updated: td('Last updated',fmtDay(runUpdated(r))),
      version: td('Version', `<span class="small">${esc(runVersionText(r))}</span>`),
      employees: td('Employees', `<span class="tnum">${n.t.count||'—'}</span>`, 'num'),
      net: td('Net payroll', n.t.count?`<span class="tnum medium">${inr(n.t.net)}</span>${n.live?'<div class="xs muted">Draft figure</div>':''}`:'<span class="muted">—</span>', 'num'),
      actions: td('Action', `<a class="btn btn-xs ${a.primary?'btn-primary':''}" href="${runHref(r.id)}" aria-label="${esc(a.label+' '+runTitle(r))}">${esc(a.label)}</a>`, 'right')
    };
    if(!useDt) return `<tr>${Object.values(cells).join('')}</tr>`;
    const order = DT.resolve(tid).layout.order;
    const vis = DT.resolve(tid).layout.visible;
    return `<tr>${order.map(id => {
      if(vis[id]===false) return '';
      const html = cells[id]||'';
      return html.replace(/^<td/, `<td data-col="${id}"`);
    }).join('')}</tr>`;
  }).join('');
  const heads = useDt
    ? DT.th(tid,'period','Pay period')+DT.th(tid,'runId','Run ID')+DT.th(tid,'stage','Status')+DT.th(tid,'version','Version')+DT.th(tid,'employees','Employees','num')+DT.th(tid,'net','Net payroll','num')+DT.th(tid,'updated','Last updated')+DT.th(tid,'actions','Action','right')
    : `<th scope="col">Pay period</th><th scope="col">Run ID</th><th scope="col">Status</th><th scope="col">Last updated</th><th scope="col">Version</th><th scope="col" class="num">Employees</th><th scope="col" class="num">Net payroll</th><th scope="col" class="right"><span class="sr-only">Action</span></th>`;
  const table = list.length ? `${useDt?DT.wrapOpen(tid,'pay-rt'):'<div class="tbl-wrap"><table class="tbl pay-rt">'}${`<caption class="sr-only">Pay runs</caption><thead><tr>${heads}</tr></thead><tbody>${rows}</tbody>`}${useDt?DT.wrapClose():'</table></div>'}`
    : emptyState(filtersOn?'No pay runs match':'No pay runs yet', filtersOn?'Try another group or status, or clear the search.':'Create a pay run to start preparing payroll.', filtersOn?btn('Clear filters',{act:'payClear',cls:'btn-sm'}):create, 'neutral');
  return `<div class="page po-page">
    ${pageHead('Payroll','Prepare, review, approve and finalize pay runs.',actingAs()+create)}
    ${payOverviewStats(runs,f.status)}
    <section class="card po-attention" aria-labelledby="pay-next-h">
      <div class="card-head">${ic(queue.length?'alertCircle':'checkCircle',20)}<h2 class="card-title" id="pay-next-h">Requires attention</h2><span class="po-count">${queue.length}</span>
        ${queue.length>2?btn(f.showAllActions?'Show fewer':'View all actions',{act:'payExpandActions',cls:'btn-ghost btn-sm'}):''}</div>
      ${queue.length ? `<ul class="pay-next">${queue.slice(0,f.showAllActions?queue.length:2).map(queueItem).join('')}</ul>` : `<p class="pay-quiet">${ic('checkCircle',16,2)}Nothing needs you right now.</p>`}
    </section>
    <section class="card po-runs" aria-labelledby="pay-runs-h">
      <div class="card-head"><h2 class="card-title" id="pay-runs-h">Pay runs</h2><span class="xs muted" aria-live="polite">${plural(list.length,'run')}</span></div>
      <div class="po-tabs" role="group" aria-label="Filter by status">
        ${Object.entries(PAY_OVERVIEW_STAGES).map(([key,label])=>{
          const count=key==='all'?runs.length:runs.filter(r=>r.status===key).length;
          if(key==='draft'&&!count&&f.status!==key) return '';
          return `<button type="button" data-act="setModel" data-a="ui.pay.status" data-b="${key}" aria-pressed="${f.status===key}">${label}<span>${count}</span></button>`;
        }).join('')}
      </div>
      <div class="toolbar po-tools">
        <label class="search">${ic('search',16)}<input type="search" id="pay-q" data-model="ui.pay.q" data-live="input" value="${esc(f.q||'')}" placeholder="Search pay runs..." aria-label="Search pay runs"></label>
        ${paySelect('pay-period','ui.pay.period',f.period||'all',[['all','Pay period'],...periods.map(m=>[m,P.monthLabel(m)])],{aria:'Pay period',style:'width:auto'})}
        ${paySelect('pay-group','ui.pay.group', f.group||'all', [['all','All groups'], ...P.runGroups(pdb()).map(g=>[g.id, g.name])], { aria:'Employee group', style:'width:auto' })}
        ${paySelect('pay-status','ui.pay.status', f.status||'all', Object.entries(PAY_OVERVIEW_STAGES).map(([k,v])=>[k,k==='all'?'Status':v]), { aria:'Stage', style:'width:auto' })}
        ${filtersOn?btn('Clear filters',{act:'payClear',cls:'btn-ghost btn-sm'}):''}
        ${useDt?DT.toolbar(tid,{customOnly:true}):''}
      </div>
      ${table}
    </section>
  </div>`;
}

/* ---------- create ---------- */
function payMonths(){
  const out = [];
  for(let i=0;i<9;i++) out.push(new Date(Date.UTC(2026, 7+i, 1)).toISOString().slice(0,7));
  return out;
}
function nextOpenMonth(groupId){
  return payMonths().find(m=>m>='2026-11' && !P.duplicateRuns(pdb(), m, groupId).length) || '2027-04';
}
function newForm(){
  const f = S.ui.pay.newf = S.ui.pay.newf || {};
  if(!f.group) f.group = 'SAL';
  if(!f.month) f.month = nextOpenMonth(f.group);
  if(f.wd==null || f.wd==='') f.wd = P.settingAt(pdb(), 'defaultWorkingDays', f.month);
  if(!f.pd) f.pd = P.monthEnd(f.month);
  return f;
}
function payGroupCards(db, selected, model){
  const counts = Object.fromEntries(P.runGroups(db).map(g=>[g.id, db.employees.filter(e=>P.includesGroup(g.id,e.group)).length]));
  return `<fieldset class="fieldset"><legend>Employee group</legend>
          <div class="radio-cards">${P.runGroups(db).map(g=>`<label class="radio-card"><input type="radio" name="pay-ng" value="${esc(g.id)}" data-model="${model}" data-live="change" ${selected===g.id?'checked':''}><span class="col gap4"><span class="medium">${g.id==="BOTH"?"Both groups":esc(g.name)}</span><span class="xs muted">${plural(counts[g.id],'employee')} on record</span></span></label>`).join('')}</div>
        </fieldset>`;
}
function vPayNew(){
  if(!can('prepare')) return denied('Create payroll', 'Only payroll makers can create pay runs.');
  const f = newForm(), db = pdb();
  const dup = P.duplicateRuns(db, f.month, f.group);

  const dim = P.daysInMonth(f.month);
  const wdErr = f.tried && (!Number.isInteger(+f.wd) || +f.wd<1 || +f.wd>dim) ? `Enter a whole number from 1 to ${dim}.` : '';
  const pdErr = f.tried && (!f.pd || f.pd<f.month+'-01') ? 'Choose a pay date on or after the first day of the month.' : '';
  return `<div class="page pay-narrow">
    ${pageHead('Create payroll', 'Choose the month and employee group. Your draft saves at every step.', actingAs())}
    <section class="card">
      <div class="card-body pay-form" style="padding-top:20px">
        ${payGroupCards(db, f.group, "ui.pay.newf.group")}
        <div class="form-grid g3">
          ${field('Payroll month', paySelect('pay-nm','ui.pay.newf.month', f.month, payMonths().map(m=>[m, P.monthLabel(m)])), { for:'pay-nm', req:true })}
          ${field('Working days', inp('pay-nwd','ui.pay.newf.wd', f.wd, { type:'number', min:1, max:dim, live:'change', err:wdErr, attrs:'data-num inputmode="numeric"' }), { for:'pay-nwd', req:true, err:wdErr, help:'Used to prorate loss of pay.' })}
          ${field('Pay date', inp('pay-npd','ui.pay.newf.pd', f.pd, { type:'date', live:'change', err:pdErr }), { for:'pay-npd', req:true, err:pdErr, help:'The date your bank transfer is planned. APTCORE doesn’t send it.' })}
        </div>
        ${(()=>{ if(dup.length || !f.pd || pdErr) return ''; const due = P.dueDate(db, {month:f.month, payDate:f.pd}); return due<PAY_TODAY ? alertBox('warning','clock', `<b>Approval was due ${fmtD(due)}</b><span>With this pay date your approver will see the run as overdue as soon as you submit. Choose a later pay date, or tell them it’s coming.</span>`) : `<p class="pay-deadline" role="status">${ic('clock',16)} Approval due ${fmtD(due)} · Pay date ${fmtD(f.pd)}</p>`; })()}
        ${dup.length ? alertBox('danger','alert', `<b>${esc(P.monthLabel(f.month))} · ${esc(groupName(dup[0].group))} already has a pay run.</b><span>${esc(dup[0].id)} is ${esc(P.STATUS[dup[0].status][0].toLowerCase())}. Each month and group has one run, and corrections are made as new versions of it.</span><div><a class="btn btn-xs" href="${runHref(dup[0].id)}">Open ${esc(dup[0].id)}</a></div>`) : ''}
      </div>
      <div class="sticky-foot"><a class="btn" href="#/payroll">Cancel</a><span class="grow"></span>${btn('Create draft',{ act:'payCreate', cls:'btn-primary' })}</div>
    </section>
  </div>`;
}

/* ---------- run page ---------- */
function stageTrack(r){
  const s = P.latest(r);
  const submitted = r.versions.length ? s : null;
  const dec = submitted ? P.decisionFor(r, submitted.v) : null;
  const appr = r.approvedVersion ? P.decisionFor(r, r.approvedVersion) : null;
  const items = [
    { t:'Prepared', d:`${who(r.createdBy)} · ${fmtDay(r.createdAt)}`, st:'done' },
    { t:'Submitted', d: r.status==='draft' ? (r.revisionOf?`Version ${r.revisionOf+1} in progress`:'Not yet') : `Version ${submitted.v} · ${fmtDay(submitted.submittedAt)}`, st: r.status==='draft' ? 'cur' : 'done' },
    { t: r.status==='returned' ? 'Sent back' : 'Approved', d: r.status==='returned' ? `${who(dec.by)} · ${fmtDay(dec.at)}` : appr ? `${who(appr.by)} · ${fmtDay(appr.at)}` : r.status==='pending' ? `Waiting for ${who(r.reviewer)}` : 'Not yet', st: r.status==='returned' ? 'bad' : appr ? 'done' : r.status==='pending' ? 'cur' : '' },
    { t:'Finalized and locked', d: r.finalized ? `${who(r.finalized.by)} · ${fmtDay(r.finalized.at)}` : r.status==='approved' ? 'Ready' : 'Not yet', st: r.finalized ? 'done' : r.status==='approved' ? 'cur' : '' }
  ];
  return `<ol class="pay-stage" aria-label="Pay run progress">${items.map(i=>`<li class="${i.st?'is-'+i.st:''}" ${i.st==='cur'?'aria-current="step"':''}><span class="pay-stage-dot" aria-hidden="true">${i.st==='done'?ic('check',12,3):i.st==='bad'?ic('x',12,3):''}</span><span class="col"><span class="pay-stage-t">${esc(i.t)}</span><span class="xs muted">${esc(i.d)}</span></span></li>`).join('')}
    <li class="is-ext"><span class="pay-stage-dot" aria-hidden="true"></span><span class="col"><span class="pay-stage-t">Salary transfer</span><span class="xs muted">By the employer, outside APTCORE</span></span></li></ol>`;
}
function vPayRun(){
  if(!can('view')) return denied('Pay run', 'Employees can open their own payslips.');
  const r = P.run(pdb(), ROUTE.params.id);
  if(!r) return `<div class="page">${pageHead('Pay run not found', 'It may have been a draft that was deleted.', actingAs()+'<a class="btn" href="#/payroll">All pay runs</a>')}<section class="card">${emptyState('This pay run doesn’t exist', 'Open the pay run list to find the run you need.', '<a class="btn btn-sm" href="#/payroll">All pay runs</a>', 'neutral')}</section></div>`;
  if(S.ui.pay.cur!==r.id) resetRoster();
  S.ui.pay.cur = r.id;
  if(r.status==='draft' && can('prepare') && r.step===2){
    const dates=[['calendar','Pay period',PD(r.periodStart).getUTCDate()+' – '+fmtD(r.periodEnd)],['calendar','Pay date',fmtD(r.payDate)],['clock','Approval due',fmtD(P.dueDate(pdb(),r))]];
    return `<div class="page roster-page"><a class="roster-back" href="#/payroll">${ic('chevL',16)} Back to all pay runs</a>
      <header class="roster-head"><div><div class="row wrap"><h1>${esc(r.label)} pay run</h1>${payBadge(r.status)}</div><span>${esc(groupName(r.group))} &middot; ${esc(r.id)}</span></div>
      <dl>${dates.map(([icon,label,value])=>`<div><dt>${ic(icon,18)}${label}</dt><dd>${value}</dd></div>`).join('')}</dl></header>
      ${payWizard(r)}</div>`;
  }
  const head = pageHead(runTitle(r), `<span class="mono">${esc(r.id)}</span> · ${fmtD(r.periodStart)} – ${fmtD(r.periodEnd)} · pay date ${fmtD(r.payDate)}`, actingAs()+'<a class="btn" href="#/payroll">All pay runs</a>', payBadge(r.status));
  const body = r.status==='draft' && can('prepare') ? payWizard(r) : payReview(r);
  return `<div class="page">${head}${stageTrack(r)}${body}</div>`;
}

/* ---------- wizard ---------- */
function stepIssues(v, step){ return v.issues.filter(i=>i.step===step); }
function empIssue(v, empId, step){ return v.issues.filter(i=>i.emp===empId && (step==null || i.step===step)); }
function payWizard(r){
  const v = P.validate(pdb(), r);
  const step = Math.max(1, Math.min(6, r.step||1));
  const reached = Math.max(step, r.reached||1);
  const stage = payStage(step), unlocked = payStage(reached);
  const wiz = `<nav class="wiz pay-wiz" aria-label="Pay run steps">${PAY_STAGES.map((label,i)=>{
    const n = i+1, cur = n===stage;
    const target = n===3 && cur ? step : n>3 ? n+1 : n;
    const count = n===4 ? v.critical.length : n<4 && n<unlocked ? v.critical.filter(x=>payStage(x.step)===n).length : 0;
    const done = n<unlocked && !cur && !count;
    return `${i?`<span class="wiz-line ${n<=unlocked?'done':''}" aria-hidden="true"></span>`:''}<button type="button" class="wiz-step ${done?'done':''}" aria-label="${n}. ${label}${count?', '+plural(count,'critical error'):''}" ${cur?'aria-current="step"':''} data-act="payStep" data-a="${target}" ${n>unlocked?'disabled':''}><span class="n">${done?ic('check',14,2.5):n}</span><span class="pay-wiz-l">${label}</span>${count?`<span class="pay-cnt">${count}</span>`:''}</button>`;
  }).join('')}</nav><p class="pay-wiz-mob">Step ${stage} of 5 · ${PAY_STAGES[stage-1]}</p>`;
  const prepare = stage===3 ? `<div class="pay-prepare" role="group" aria-label="Prepare payroll">${[3,4].map(n=>{
    const issues = stepIssues(v,n), errors = issues.filter(x=>x.sev==='critical').length;
    return `<button type="button" data-act="payStep" data-a="${n}" aria-pressed="${step===n}">${PAY_STEPS[n-1]}${issues.length?`<span class="pay-chip ${errors?'is-bad':'is-warn'}">${plural(issues.length,'issue')}</span>`:''}</button>`;
  }).join('')}</div>` : '';
  let rev = '';
  if(r.revisionOf){
    const sv = P.versionOf(r, r.revisionOf), d = P.decisionFor(r, r.revisionOf);
    const ch = P.revisionChanges(pdb(), r);
    const cause = { tracking:'From attendance', override:'Your override', adjustment:'Salary change', carried:'Automatic', salary:'Salary record', added:'Selection', removed:'Selection' };
    const list = ch.length ? `<ul class="pay-revch">${ch.map(c=>`<li><span class="col gap4"><span class="medium">${esc(c.name)}</span><span class="xs muted">${esc(cause[c.cause]||'')}</span></span><span class="small">${esc(c.detail)}</span><span class="tnum small medium">${signedInr(c.delta)}</span>${btn(PAY_STEPS[c.step-1],{ act:'payFix', a:c.step, b:c.id, cls:'btn-xs', aria:'Open '+PAY_STEPS[c.step-1]+' for '+c.name })}</li>`).join('')}</ul>`
      : `<p class="small muted" style="margin:0">Nothing has changed since version ${sv.v} yet.</p>`;
    const auto = ch.length && ch.every(c=>c.cause==='tracking'||c.cause==='carried');
    rev = `<div class="card-body col gap12" style="padding-top:16px">${alertBox('danger','undo', `<b>Version ${sv.v} was sent back by ${esc(who(d.by))} on ${fmtDT(d.at)}</b><span>${esc(d.reason)}</span><span class="xs">Your changes become version ${sv.v+1}. Version ${sv.v} stays exactly as submitted.</span>`)}
      <section class="pay-revbox" aria-labelledby="pay-revch-h"><h3 class="section-t" id="pay-revch-h">Since version ${sv.v} <span class="pr-count tnum">${ch.length}</span></h3>${auto?`<p class="small" style="margin:0">Attendance has already updated these figures. Check they answer the reason above, then submit.</p>`:''}${list}</section></div>`;
  }
  const bodies = [stepPeriod, stepEmployees, stepAttendance, stepChanges, stepCheck, stepReview];
  if(step===2) return `<section class="pay-work"><div class="card">${wiz}</div>
    <div class="card roster-card">${rev}${stepEmployees(r,v)}</div>
    <div class="sticky-foot card">${btn('Back',{act:'payStep',a:1,icon:'chevL'})}
      <span class="pay-saved" title="${fmtDT(r.draft.updatedAt)}">${ic('check',16,3)} All changes saved</span>
      <span>Selected: <b>${v.totals.count}</b> employees</span><span>Estimated net payroll: <b class="tnum">${inr(v.totals.net)}</b></span>
      <a class="btn" href="#/payroll">Save &amp; exit</a>${btn('Continue to prepare',{act:'payStep',a:3,cls:'btn-primary',iconR:'chevR'})}
    </div></section>`;
  const saved = `<span class="xs muted pay-saved" role="status">${ic('check',13,2.5)}Saved ${fmtDT(r.draft.updatedAt)}</span>`;
  const del = !r.versions.length ? btn('Delete draft',{ act:'payDelete', a:r.id, cls:'btn-ghost btn-danger btn-sm' }) : '';
  return `<section class="card pay-work">
    ${wiz}
    <div class="pay-draft-summary">
      <span>${plural(v.totals.count,'employee')} · Draft net pay <strong class="tnum">${inr(v.totals.net)}</strong></span>
      <span>${ic('clock',15)} Approval due ${P.dueDate(pdb(),r)?fmtD(P.dueDate(pdb(),r)):'—'}</span>
    </div>
    ${rev}${prepare}
    <div class="card-body" style="padding-top:18px">${bodies[step-1](r, v)}</div>
    <div class="sticky-foot">
      ${step>1?btn('Back',{ act:'payStep', a:step-1, icon:'chevL' }):''}
      <a class="btn btn-ghost" href="#/payroll">Save and close</a>${del}
      <span class="grow"></span>${saved}
      ${step<6 ? btn(PAY_NEXT[step-1],{ act:'payStep', a:step+1, cls:'btn-primary', iconR:'chevR' }) : btn('Submit for approval',{ act:'paySubmit', a:r.id, cls:'btn-primary', icon:'send' })}
    </div>
  </section>`;
}
function stepHead(title, sub){ return `<div class="pay-step-h"><h2 class="card-title">${esc(title)}</h2>${sub?`<p class="small muted">${sub}</p>`:''}</div>`; }
function stepPeriod(r, v){
  const dim = P.daysInMonth(r.month);
  const wdErr = (stepIssues(v,1).find(i=>i.code==='workingDays')||{}).msg || '';
  const pdErr = (stepIssues(v,1).find(i=>i.code==='payDate')||{}).msg || '';
  const open = P.periodChangeable(r);
  return `${stepHead('Pay period', open ? 'You can change the month or group until you first submit this run.' : 'Month and group are fixed: the approver checked them when this run was first submitted.')}
    ${kv([['Payroll month', esc(r.label)], ...(open ? [] : [['Employee group', esc(groupName(r.group))]]), ['Pay period', fmtD(r.periodStart)+' – '+fmtD(r.periodEnd)], ['Calculation', esc(P.CALC_VERSION)]])}
    ${open ? `<div style="margin-top:12px">${btn('Change payroll month',{ act:'payPeriodOpen', a:r.id, cls:'btn-sm', icon:'calendar' })}</div>` : ''}
    ${open ? `<div style="margin-top:18px">${payGroupCards(pdb(), r.group, "ui.pay.proposedGroup")}</div>` : ''}
    <div class="form-grid" style="margin-top:18px">
      ${field('Working days', inp('pay-wd','ui.pay.in.wd', r.workingDays, { type:'number', min:1, max:dim, live:'change', err:wdErr, attrs:'data-num inputmode="numeric"' }), { for:'pay-wd', req:true, err:wdErr, help:'Used to prorate loss of pay.' })}
      ${field('Pay date', inp('pay-pd','ui.pay.in.pd', r.payDate, { type:'date', live:'change', err:pdErr }), { for:'pay-pd', req:true, err:pdErr, help:P.dueDate(pdb(), r) ? `Approval is due ${fmtD(P.dueDate(pdb(), r))}, ${P.settingAt(pdb(),'approvalLeadDays',r.month)} days before this date.` : 'Approval is due a few days before this date.' })}
    </div>`;
}
function eligBadge(el){
  if(el.code==='eligible') return badge('Eligible','success');
  if(el.code==='incomplete') return badge('PAN missing','danger');
  if(el.code==='leave') return badge('On long leave','warning');
  if(el.code==='noSalary') return badge('Missing salary structure','neutral');
  return badge(el.label,'neutral');
}
const rosterViews = ['All','Selected','Excluded','Ineligible'];
function bulkEligible(x){ return x.el.selectable && x.el.code==='eligible'; }
function rosterView(r){
  const f=S.ui.pay, all=P.roster(pdb(),r), q=(f.eq||'').trim().toLowerCase();
  const state=x=>!x.el.selectable?'Ineligible':r.draft.selected[x.emp.id]?'Selected':'Excluded';
  const count=name=>name==='All'?all.length:all.filter(x=>state(x)===name).length;
  const tab=f.rosterTab||'All';
  const filtered=all.filter(x=>{
    const e=x.emp;
    return (!q || [e.name,e.id,e.email,e.dept].join(' ').toLowerCase().includes(q))
      && (!f.rosterDept || e.dept===f.rosterDept) && (!f.rosterType || e.group===f.rosterType)
      && (!f.rosterStatus || x.el.code===f.rosterStatus) && (tab==='All'||state(x)===tab);
  }).sort((a,b)=>b.el.selectable-a.el.selectable || a.emp.name.localeCompare(b.emp.name));
  const pages=Math.max(1,Math.ceil(filtered.length/10));
  const page=Math.min(pages,Math.max(1,+f.rosterPage||1)), start=(page-1)*10;
  const rows=filtered.slice(start,start+10);
  return {all,count,tab,filtered,pages,page,start,rows};
}
function resetRoster(){
  Object.assign(S.ui.pay,{eq:'',rosterDept:'',rosterType:'',rosterStatus:'',rosterTab:'All',rosterPage:1});
}
function stepEmployees(r, v){
  const d=r.draft, f=S.ui.pay;
  const {all,count,tab,filtered,pages,page,start,rows}=rosterView(r);
  const eligible=rows.filter(bulkEligible), checked=eligible.filter(x=>d.selected[x.emp.id]).length;
  const allOn=eligible.length>0 && checked===eligible.length;
  const filter=(label,key,items)=>`<select class="select" aria-label="${label}" data-model="ui.pay.${key}" data-live="change">
    <option value="">${label}: All</option>${[...new Map(items)].map(([value,name])=>`<option value="${esc(value)}" ${f[key]===value?'selected':''}>${esc(name)}</option>`).join('')}</select>`;
  const pageBtn=(n,label,icon)=>`<button type="button" class="btn btn-sm" data-act="payRosterPage" data-a="${n}" aria-label="${label}" ${!icon&&n===page?'aria-current="page"':''} ${n<1||n>pages?'disabled':''}>${icon?ic(icon,15):n}</button>`;
  return `<div class="pay-step-h roster-title"><h2>Select employees</h2>
    <div class="roster-counts" role="status">${rosterViews.map(name=>`<span>${name==='All'?'Total employees':name} <b>${count(name)}</b></span>`).join('')}</div></div>
    <div class="roster-tools">
      <label class="search">${ic('search',16)}<input type="search" id="pay-eq" data-model="ui.pay.eq" data-live="input" value="${esc(f.eq||'')}" placeholder="Search by name, ID or ${all.some(x=>x.emp.email)?'email':'department'}" aria-label="Search employees"></label>
      ${filter('Department','rosterDept',all.map(x=>[x.emp.dept,x.emp.dept]).sort())}
      ${filter('Employee type','rosterType',all.map(x=>[x.emp.group,groupName(x.emp.group)]))}
      ${filter('Status','rosterStatus',all.map(x=>[x.el.code,x.el.label]))}
      <details class="roster-more"><summary aria-label="Employee list options" title="Employee list options">&#8942;</summary>
        <div class="card">${btn('Reset filters',{act:'payRosterReset',cls:'btn-ghost'})}${actingAs()}
        ${!r.versions.length?btn('Delete draft',{act:'payDelete',a:r.id,cls:'btn-ghost btn-danger'}):''}</div></details>
    </div>
    <div class="roster-tabs" role="group" aria-label="Show employees">${rosterViews.map(name=>`<button type="button" data-act="payRosterTab" data-a="${name}" aria-pressed="${name===tab}">${name} <b>${count(name)}</b></button>`).join('')}</div>
    ${btn((allOn?'Clear':'Select')+' eligible on this page',{act:'paySelectEligible',a:allOn?'0':'1',cls:'btn-sm roster-mobile-bulk',disabled:!eligible.length})}
    <div class="tbl-wrap"><table class="tbl pay-rt"><caption class="sr-only">Employees in ${esc(groupName(r.group))}</caption><thead><tr>
      <th scope="col" style="width:44px"><button type="button" role="checkbox" class="roster-all" data-act="paySelectEligible" data-a="${allOn?'0':'1'}" aria-checked="${allOn?'true':checked?'mixed':'false'}" ${eligible.length?'':'disabled'} aria-label="Select eligible employees on this page" title="Select eligible employees on this page">${allOn?ic('check',14):checked?'&minus;':''}</button></th><th scope="col">Employee</th><th scope="col">Department</th><th scope="col" class="num">Salary basis</th><th scope="col">Eligibility</th>
    </tr></thead><tbody>${rows.map(({emp, el})=>{
      const on = !!d.selected[emp.id] && el.selectable;
      const s = P.salaryFor(emp, r.month);
      const removed = !on && el.selectable && d.removed && d.removed[emp.id];
      const issues = on ? empIssue(v, emp.id, 2) : [];
      const why = removed ? 'Removed from this run by '+who(removed.by) : !el.selectable ? 'Can’t be included' : '';
      return `<tr class="${S.ui.pay.focus===emp.id?'pay-hl':''} ${!el.selectable?'is-off':''}" id="pay-row-${esc(emp.id)}">
        <td class="pay-rt-check"><input type="checkbox" id="pay-sel-${esc(emp.id)}" data-model="ui.pay.in.sel.${esc(emp.id)}" data-live="change" ${on?'checked':''} ${el.selectable?'':'disabled'} aria-describedby="pay-why-${esc(emp.id)}"></td>
        ${td('Employee', `<label for="pay-sel-${esc(emp.id)}" class="col gap4"><span class="medium">${esc(emp.name)}</span><span class="xs muted">${esc(emp.id)}${emp.title?' · '+esc(emp.title):''}</span></label>`, 'pay-rt-main')}
        ${td('Department', esc(emp.dept))}
        ${td('Salary basis', s?`<div class="col num"><b>${inr(s.basis==='annual'?s.ctc:s.monthly)}</b><span class="xs muted">${s.basis==='annual'?'Annual CTC':'Monthly gross'}</span></div>`:'<span class="muted">—</span>')}
        ${td('Eligibility', `<div class="col gap4">${eligBadge(el)}<span class="xs muted" id="pay-why-${esc(emp.id)}">${esc(why||(!on?'Excluded':''))}</span>${issues.map(i=>`<span class="xs diff">${esc(i.msg)}</span>`).join('')}</div>`)}
      </tr>`;
    }).join('') || `<tr><td colspan="5">${emptyState('No employees match', 'Try another search or reset the filters.', btn('Reset filters',{act:'payRosterReset'}), 'neutral')}</td></tr>`}</tbody></table></div>
    <div class="roster-pages"><span role="status">Showing ${rows.length?start+1:0}&ndash;${start+rows.length} of ${filtered.length}</span>
      <nav aria-label="Employee pages">${pageBtn(page-1,'Previous page','chevL')}${Array.from({length:pages},(_,i)=>pageBtn(i+1,'Page '+(i+1))).join('')}${pageBtn(page+1,'Next page','chevR')}</nav></div>`;
}
function stepAttendance(r, v){
  if(window.AttendanceUI) AttendanceUI.syncPayroll();
  const db = pdb(), d = r.draft;
  const meta = P.attendanceMeta(db, r.month);
  const lines = P.draftLines(db, r);
  const src = meta ? `Source: ${esc(meta.source)} · updated ${fmtDT(meta.importedAt)} · ${r.workingDays} working days` : '';
  const cov = P.coverage(r, meta), next = P.monthLabel(P.shiftMonth(r.month, 1));
  const prior = r.revisionOf ? P.versionOf(r, r.revisionOf) : null;
  const priorMap = new Map(prior ? prior.lines.map(l=>[l.id,l]) : []);
  const team = '<a href="#/attendance-team">Open team attendance</a>';
  const banner = !meta ? alertBox('warning','alert','<b>Attendance not tracked</b><span>Open Attendance so login and lock times can populate payroll.</span>')
    : cov.state==='notStarted' ? alertBox('warning','clock', `<b>${esc(r.label)} hasn’t started</b><span>Nothing is tracked yet, so every day is paid as present. Absences are deducted in the ${esc(next)} run, as their own line on the payslip.</span>`)
    : cov.state==='partial' ? alertBox('warning','clock', `<b>Attendance counted through ${fmtD(cov.through)}</b><span>The ${plural(cov.remaining,'working day')} after that ${cov.remaining===1?'is':'are'} paid as present. Absences in ${cov.remaining===1?'it':'them'} are deducted in the ${esc(next)} run, as their own line on the payslip. ${team}</span>`)
    : alertBox('info','clock', `<b>Filled from login and lock tracking${cov.through?' · whole month':''}</b><span>Loss-of-pay days come from attendance. Override a figure only when a correction is approved. ${team}</span>`);
  return `${stepHead('Attendance and unpaid leave', src || 'Login and lock tracking has not populated this month yet.')}
    ${banner}
    ${lines.length ? `<div class="tbl-wrap"><table class="tbl pay-rt"><caption class="sr-only">Loss of pay for this run</caption><thead><tr>
      <th scope="col">Employee</th><th scope="col" class="num">Recorded</th><th scope="col">Loss of pay this run</th><th scope="col">Reason for change</th><th scope="col" class="num">Deduction</th><th scope="col" class="num">Net pay</th>
    </tr></thead><tbody>${lines.map(l=>{
      const rec = P.attendanceSource(db, r.month, l.id);
      const o = d.att[l.id];
      const val = o ? o.lop : rec ? rec.lop : '';
      const editing = !!(S.ui.pay.lopEdit && S.ui.pay.lopEdit[l.id]) || !!o;
      const errs = empIssue(v, l.id, 3);
      const valErr = errs.find(e=>e.code==='attInvalid' || e.code==='attMissing');
      const whyErr = errs.find(e=>e.code==='attReason');
      const lopCell = editing
        ? `<div class="col gap4"><input class="input pay-num ${valErr?'invalid':''}" id="pay-lop-${esc(l.id)}" type="number" min="0" max="${+r.workingDays||31}" step="0.5" inputmode="decimal" data-model="ui.pay.in.lop.${esc(l.id)}" data-num data-live="change" value="${val===''||val==null?'':esc(val)}" aria-label="Loss-of-pay days for ${esc(l.name)}" ${valErr?`aria-invalid="true" aria-describedby="pay-lop-${esc(l.id)}-err"`:''}>${valErr?`<span class="err" id="pay-lop-${esc(l.id)}-err">${ic('alertCircle',13,2)}${esc(valErr.code==='attMissing'?'Attendance is missing for this employee.':valErr.msg.replace(' for '+l.name,''))}</span>`:''}${o&&o.from!=null?`<span class="xs muted">Changed from ${o.from}</span>`:''}</div>`
        : `<div class="col gap4"><span class="tnum medium">${rec ? esc(rec.lop) : '—'}</span>${rec?btn('Override',{ act:'payLopEdit', a:l.id, cls:'btn-xs' }):''}${valErr?`<span class="err">${ic('alertCircle',13,2)}${esc(valErr.msg)}</span>`:''}</div>`;
      return `<tr class="${S.ui.pay.focus===l.id?'pay-hl':''}" id="pay-row-${esc(l.id)}">
        ${td('Employee', `<span class="medium">${esc(l.name)}</span><div class="xs muted">${esc(l.dept)}</div>`, 'pay-rt-main')}
        ${td('Recorded', (rec ? `<span class="tnum">${rec.lop}</span> <span class="xs muted">days</span>` : '<span class="xs diff">Not recorded</span>')+(prior && rec && !o && priorMap.has(l.id) && (priorMap.get(l.id).lopDays||0)!==rec.lop ? `<div class="xs pay-rev">${ic('refresh',12,2)}Was ${priorMap.get(l.id).lopDays||0} in version ${prior.v}</div>` : ''), 'num')}
        ${td('Loss of pay this run', lopCell)}
        ${td('Reason for change', o ? `<div class="col gap4"><input class="input ${whyErr?'invalid':''}" id="pay-why-${esc(l.id)}" data-model="ui.pay.in.why.${esc(l.id)}" data-live="change" value="${esc(o.reason||'')}" placeholder="Approved correction after login review" aria-label="Reason for changing loss of pay for ${esc(l.name)}" ${whyErr?`aria-invalid="true" aria-describedby="pay-why-${esc(l.id)}-err"`:''}>${whyErr?`<span class="err" id="pay-why-${esc(l.id)}-err">${ic('alertCircle',13,2)}Add a reason.</span>`:''}</div>` : '<span class="xs muted">Matches tracking</span>')}
        ${td('Deduction', `<span class="tnum">${inr(l.lop)}</span>`, 'num')}
        ${td('Net pay', `<span class="tnum medium">${inr(l.net)}</span>`, 'num')}
      </tr>`;
    }).join('')}</tbody></table></div>` : emptyState('No employees selected', 'Select employees before reviewing attendance.', btn('Go to employees',{ act:'payStep', a:2, cls:'btn-sm' }), 'neutral')}`;
}
ACT.payRerun = () => {
  const r = curRun();
  if(!r || r.status!=='draft') return;
  const v = P.validate(pdb(), r);
  render();
  toast('Payroll recalculated. Net pay ' + inr(v.totals.net) +
    (v.critical.length ? ' with '+plural(v.critical.length,'critical error') : ''),
    v.critical.length ? 'info' : 'success');
};
function stepChanges(r, v){
  const db = pdb(), d = r.draft;
  const lines = P.draftLines(db, r);
  const prev = P.comparisonBase(db, r);
  const prevMap = new Map(prev ? prev.lines.map(l=>[l.id,l]) : []);
  return `${stepHead('Review salary changes', prev ? `Compared with finalized payroll for ${esc(prev.description)}.` : 'No finalized run to compare with yet.')}
    ${lines.length ? `<div class="row gap8" style="margin-bottom:12px">${btn("Rerun payroll",{act:"payRerun",icon:"refresh",cls:"btn-sm"})}<span class="small muted">Net pay ${inr(v.totals.net)}</span></div><div class="tbl-wrap"><table class="tbl pay-rt"><caption class="sr-only">Salary for this run</caption><thead><tr>
      <th scope="col">Employee</th><th scope="col">Salary basis</th><th scope="col" class="num">Statutory ${qmark('PF, ESI and TDS come from the salary structure. They can’t be edited in a pay run.')}</th><th scope="col">One-off changes</th><th scope="col" class="num">Net pay</th><th scope="col" class="num">Vs last run</th>
    </tr></thead><tbody>${lines.map(l=>{
      const emp = P.employee(db, l.id), s = P.salaryFor(emp, r.month), ps = P.priorSalary(emp, r.month);
      const revised = s && ps && s.from===r.month;
      const p = prevMap.get(l.id);
      const delta = p ? l.net - p.net : null;
      const pct = p && p.net ? Math.round(delta/p.net*100) : null;
      const errs = empIssue(v, l.id, 4);
      return `<tr class="${S.ui.pay.focus===l.id?'pay-hl':''}" id="pay-row-${esc(l.id)}">
        ${td('Employee', `<span class="medium">${esc(l.name)}</span><div class="xs muted">${esc(l.dept)}</div>`, 'pay-rt-main')}
        ${td('Salary basis', `<div class="col gap4"><span class="small">${esc(l.basis)}</span>${revised?`<span class="xs pay-rev">${ic('refresh',12,2)}Revised from ${inr(ps.monthly)} on ${fmtD(s.from+'-01')}</span>`:''}</div>`)}
        ${td('Statutory', `<div class="col gap4"><span class="tnum small">${inr(l.pf+l.esi+l.tds)}</span><span class="xs muted">PF ${inr(l.pf)} · ESI ${inr(l.esi)} · TDS ${inr(l.tds)}</span></div>`, 'num')}
        ${td('One-off changes', `<div class="col gap4">${(l.adjustments||[]).map(a=>`<span class="pay-adj"><span class="grow"><span class="small medium">${esc(a.label)}</span> <span class="tnum small ${a.kind==='deduction'?'':'pay-up'}">${a.kind==='deduction'?'−':'+'}${inr(a.amount)}</span><span class="xs muted pay-clamp">${esc(a.reason)}</span>${a.auto?`<span class="xs pay-rev">${ic('refresh',12,2)}Automatic · from ${esc(a.fromRun)}</span>`:''}</span>${a.auto?'':`<button type="button" class="kebab" data-act="payAdjRemove" data-a="${esc(l.id)}" data-b="${esc(a.id)}" aria-label="Remove ${esc(a.label)} for ${esc(l.name)}">${ic('x',14,2)}</button>`}</span>`).join('')}${btn('Add change',{ act:'payAdjOpen', a:l.id, cls:'btn-xs', icon:'plus', aria:'Add a salary change for '+l.name })}</div>`)}
        ${td('Net pay', `<span class="tnum medium">${inr(l.net)}</span>${errs.map(e=>`<div class="xs diff">${esc(e.sev==='critical'?e.msg:'Unusual change')}</div>`).join('')}`, 'num')}
        ${td('Vs last run', p ? `<span class="tnum small ${Math.abs(pct)>=P.settingAt(db,'unusualPct',r.month)?'pay-warn':''}">${signedInr(delta)}</span><div class="xs muted">${pct>0?'+':''}${pct}%</div>` : '<span class="xs muted">New in this group</span>', 'num')}
      </tr>`;
    }).join('')}</tbody></table></div>
    <p class="pr-note" style="margin-top:12px">One-off changes add to gross pay or deductions. They don’t change PF, ESI or TDS (${esc(P.CALC_VERSION)}).</p>` : emptyState('No employees selected', 'Select employees first.', btn('Go to employees',{ act:'payStep', a:2, cls:'btn-sm' }), 'neutral')}`;
}
function issueRow(i){
  return `<li class="pay-issue is-${i.sev}">
    <span class="pay-issue-ic" aria-hidden="true">${ic(i.sev==='critical'?'xCircle':'alert',16,2)}</span>
    <div class="grow col gap4"><span class="small"><span class="sr-only">${i.sev==='critical'?'Critical:':'Warning:'} </span>${esc(i.msg)}</span><span class="xs muted">${esc(PAY_STEPS[i.step-1])} · ${esc(i.owner)}</span></div>
    ${(()=>{ const l = (i.owner==='HR'&&i.code==='pan') || i.code==='cutoff' || i.code==='self' ? 'Review' : 'Fix'; return btn(l,{ act:'payFix', a:i.step, b:i.emp||'', cls:'btn-xs', aria:l+': '+i.msg }); })()}
  </li>`;
}
function stepCheck(r, v){
  const passed = v.checks.filter(c=>c.ok);
  const errors = v.critical.length, warnings = v.warnings.length;
  const reconciled = passed.length === v.checks.length;
  return `<div class="pay-validation">
    ${stepHead('Payroll validation')}
    <div role="status" class="pv-status ${errors?'is-blocked':''}">
      ${ic(errors?'xCircle':'checkCircle',24,2)}
      <div><strong>${errors?'Resolve critical errors before submission':'Ready for payroll review'}</strong>
      <p>${errors?'Use the actions below to review and correct the issues.':'All reconciliation checks passed.'} ${warnings?'Confirm '+(warnings===1?'the warning':'all warnings')+' when you submit.':errors?'':'No errors or warnings.'}</p></div>
    </div>
    <dl class="pv-totals">
      <div class="${errors?'is-blocked':''}"><dt>${ic('xCircle',20,2)}Blocking errors</dt><dd>${errors}</dd></div>
      <div class="${warnings?'is-caution':''}"><dt>${ic('alert',20,2)}Warnings</dt><dd>${warnings}</dd></div>
      <div class="${reconciled?'is-clear':'is-blocked'}"><dt>${ic('checkCircle',20,2)}Checks passed</dt><dd>${passed.length} / ${v.checks.length}</dd></div>
    </dl>
    ${errors?`<section><h3>Critical errors <span class="pay-chip is-bad">${errors}</span></h3><ul class="pay-issues">${v.critical.map(issueRow).join('')}</ul></section>`:''}
    ${warnings?`<section><h3>Warnings requiring review <span class="pay-chip is-warn">${warnings}</span></h3><ul class="pay-issues">${v.warnings.map(issueRow).join('')}</ul></section>`:''}
    <details class="pr-details"><summary>Reconciliation checks <span class="pay-chip ${reconciled?'is-ok':'is-bad'}">${passed.length} of ${v.checks.length} passed</span></summary>
      <ul class="pay-checks">${v.checks.map(c=>`<li class="${c.ok?'':'is-bad'}">${ic(c.ok?'check':'x',14,2.5)}<span>${esc(c.label)}</span></li>`).join('')}</ul>
    </details></div>`;
}
function ledger(t, note){
  if(!t.count) return '<p class="pr-empty">No employees in this run.</p>';
  return `<section class="pr-ledger" aria-label="Payroll totals">
    <p class="sr-only">Gross pay ${inr(t.gross)} minus employee deductions ${inr(t.deductions)} equals net pay ${inr(t.net)}.</p>
    <div class="pr-term"><span class="pr-k">Gross pay</span><span class="pr-v tnum">${inr(t.gross)}</span></div>
    <span class="pr-op" aria-hidden="true">−</span>
    <div class="pr-term"><span class="pr-k">Employee deductions</span><span class="pr-v tnum">${inr(t.deductions)}</span></div>
    <span class="pr-op" aria-hidden="true">=</span>
    <div class="pr-term pr-net"><span class="pr-k">Net pay · ${plural(t.count,'employee')}</span><span class="pr-v tnum">${inr(t.net)}</span>${note?`<p class="pr-pay-line is-note">${note}</p>`:''}</div>
  </section>`;
}
function changeTable(rows, labelA, labelB){
  const ch = rows.filter(x=>x.kind!=='same');
  if(!ch.length) return '<p class="small muted" style="margin:0">No differences.</p>';
  return `<div class="tbl-wrap"><table class="tbl pay-rt"><thead><tr><th scope="col">Employee</th><th scope="col">Change</th><th scope="col" class="num">${esc(labelA)}</th><th scope="col" class="num">${esc(labelB)}</th><th scope="col" class="num">Difference</th></tr></thead><tbody>
    ${ch.map(x=>`<tr>${td('Employee', `<span class="medium">${esc(x.name)}</span>`, 'pay-rt-main')}${td('Change', badge(x.kind==='added'?'Added':x.kind==='removed'?'Removed':'Changed', x.kind==='removed'?'warning':'info'))}${td(labelA, x.before?inr(x.before.net):'—','num tnum')}${td(labelB, x.after?inr(x.after.net):'—','num tnum')}${td('Difference', `<span class="tnum medium">${signedInr(x.delta)}</span>`,'num')}</tr>`).join('')}
  </tbody></table></div>`;
}
function reviewInputs(r, lines){
  if(!lines.length) return '';
  return `<h3 class="section-t">Attendance and salary changes</h3>
    <div class="tbl-wrap"><table class="tbl pay-rt"><thead><tr>
      <th scope="col">Employee</th><th scope="col">Loss of pay</th><th scope="col">Salary changes</th><th scope="col" class="num">Net pay</th>
    </tr></thead><tbody>${lines.map(l=>{
      const edit = r.draft.att[l.id];
      const changes = (l.adjustments||[]).map(a=>`<div>${esc(a.label)} ${signedInr(a.kind==='deduction'?-a.amount:a.amount)}<div class="xs muted">${esc(a.reason)}</div></div>`);
      const emp = P.employee(pdb(), l.id), salary = P.salaryFor(emp,r.month), prev = P.priorSalary(emp,r.month);
      if(salary && prev && salary.from===r.month) changes.unshift(`Salary revised from ${inr(prev.monthly)} to ${inr(salary.monthly)}`);
      return `<tr>${td('Employee',esc(l.name),'pay-rt-main')}
        ${td('Loss of pay',`${edit && edit.from!=null ? esc(edit.from)+' &rarr; ' : ''}${plural(l.lopDays,'day')} (${inr(l.lop)})<div class="xs muted">${esc(edit?.reason||'')}</div>`)}
        ${td('Salary changes',changes.join('')||'&mdash;')}
        ${td('Net pay',inr(l.net),'num tnum')}</tr>`;
    }).join('')}</tbody></table></div>`;
}
function stepReview(r, v){
  const db = pdb();
  const t = v.totals;
  const excluded = P.draftExcluded(db, r);
  const reviewers = P.reviewersFor(db, r);
  const f = S.ui.pay;
  if(f.rev && !reviewers.some(u=>u.id===f.rev)) f.rev = '';
  const prior = r.revisionOf ? P.versionOf(r, r.revisionOf) : null;
  if(!f.rev && reviewers.length){
    const back = prior && P.decisionFor(r, prior.v);
    f.rev = (back && reviewers.some(u=>u.id===back.by)) ? back.by : (reviewers.find(u=>u.roles.length===1) || reviewers[0]).id;
  }
  const nextV = r.versions.length + 1;
  const errs = S.ui.pay.subErr || '';
  return `${stepHead('Review and submit', `This becomes version ${nextV}. You can’t edit it after submitting.`)}
    ${v.critical.length ? alertBox('danger','alert', `<b>${plural(v.critical.length,'critical error')} must be fixed before you submit</b><div>${btn('Check errors',{ act:'payStep', a:5, cls:'btn-xs' })}</div>`) : ''}
    ${ledger(t, `Employer contributions of ${inr(t.employer)} are not part of net pay.`)}
    <div class="pay-review-grid">
    <div class="pay-review-lines">
    ${reviewInputs(r,v.lines)}
    ${prior ? `<h3 class="section-t" style="margin-top:24px">Changes from version ${prior.v}</h3>${changeTable(P.compareLines(prior.lines, v.lines), 'Version '+prior.v, 'Version '+nextV)}` : ''}
    ${excluded.length ? `<details class="pr-details" style="margin-top:16px"><summary>${plural(excluded.length,'employee')} not included</summary><ul class="pr-except-list">${excluded.map(e=>`<li><span class="medium">${esc(e.name)}</span><span class="pr-dash" aria-hidden="true">—</span><span class="pr-reason">${esc(e.reason)}</span></li>`).join('')}</ul></details>` : ''}
    </div>
    <div class="pay-submit">
      <h3 class="section-t">Approval details</h3>
      ${reviewers.length ? field('Approver', paySelect('pay-rev','ui.pay.rev', f.rev, reviewers.map(u=>[u.id, u.name+' · '+u.title])), { for:'pay-rev', req:true, help:'People who prepared this run can’t approve it.' })
        : alertBox('warning','alert','<b>No approver available</b><span>Everyone with approval rights helped prepare this run. Ask an administrator to assign another payroll checker.</span>')}
      ${field('Note for the approver', ta('pay-note','ui.pay.note', f.note||'', { rows:2, ph:'Includes Abraham’s salary revision.' }), { for:'pay-note', opt:true })}
      ${v.warnings.length ? `<label class="pay-ack ${errs==='ack'?'is-err':''}"><input type="checkbox" id="pay-ack" data-model="ui.pay.ack" data-live="change" ${f.ack?'checked':''} ${errs==='ack'?'aria-invalid="true" aria-describedby="pay-ack-err"':''}><span>I’ve reviewed ${plural(v.warnings.length,'warning')} and they’re correct for this run.</span></label>${errs==='ack'?`<span class="err" id="pay-ack-err">${ic('alertCircle',13,2)}Confirm the warnings to submit.</span>`:''}` : ''}
    </div>
    </div>`;
}

/* ---------- read-only run review ---------- */
function viewVersion(r){
  const want = +S.ui.pay.viewV;
  const s = (want && P.versionOf(r, want)) || (r.approvedVersion ? P.versionOf(r, r.approvedVersion) : null) || P.latest(r);
  return s;
}
function actionPanel(r, s){
  const db = pdb(), u = me();
  if(r.status==='pending'){
    if(can('review') && s.v===P.latest(r).v){
      if(isPreparer(r, u)) return panel('You prepared this version', `<p class="small" style="margin:0">Another approver must review it. ${esc(who(r.reviewer))} is assigned.</p>`, 'info');
      if(r.reviewer!==u.id) return panel('Assigned to '+who(r.reviewer), '<p class="small" style="margin:0">Only the assigned approver can decide on this version.</p>', 'info');
      const due = P.dueDate(db, r);
      const items = s.warningItems || s.warnings.map(m=>({ code:'', msg:m }));
      const self = items.filter(w=>w.code==='self');
      const cov = coverText(s.coverage, true);
      return panel(`Review version ${s.v}`, `${self.length?alertBox('warning','alert', `<b>The maker changed their own pay</b><span>Check ${self.length===1?'that line':'those lines'} on the Employees tab before you approve.</span>`):''}
        ${kv([['Submitted by', esc(who(s.submittedBy))+' · '+fmtDT(s.submittedAt)], ['Due', due?fmtD(due)+(due<PAY_TODAY?' · overdue':''):'—'], cov?['Attendance', esc(cov)]:null])}
        ${items.length?`<div class="col gap4"><span class="xs muted">${plural(items.length,'warning')} confirmed by the maker</span><ul class="pay-wlist">${items.map(w=>`<li class="${w.code==='self'?'is-self':''}">${ic('alert',14,2)}<span>${esc(w.msg)}</span></li>`).join('')}</ul></div>`:'<p class="xs muted" style="margin:0">No warnings.</p>'}
        ${s.comment?`<p class="small pay-quote">“${esc(s.comment)}”</p>`:''}
        <div class="pay-panel-act">${btn('Send back',{ act:'payReturnOpen', a:r.id, cls:'btn-danger' })}${btn('Approve',{ act:'payApprove', a:r.id, b:s.v, cls:'btn-primary', icon:'check' })}</div>`, 'pending');
    }
    return panel('Awaiting approval', `<p class="small" style="margin:0">${esc(who(r.reviewer))} reviews version ${P.latest(r).v}${P.dueDate(db,r)?' by '+fmtD(P.dueDate(db,r)):''}.</p>`, 'info');
  }
  if(r.status==='returned'){
    const d = P.decisionFor(r, s.v);
    return panel(`Sent back by ${who(d.by)}`, `<p class="small" style="margin:0">${esc(d.reason)}</p><p class="xs muted" style="margin:0">${fmtDT(d.at)}</p>
      ${can('prepare')?`<div class="pay-panel-act">${btn('Start version '+(s.v+1),{ act:'payRevise', a:r.id, cls:'btn-primary', icon:'edit' })}</div><p class="xs muted" style="margin:0">Version ${s.v} stays unchanged.</p>`:''}`, 'danger');
  }
  if(r.status==='approved'){
    const d = P.decisionFor(r, r.approvedVersion);
    if(!can('finalize')) return panel('Approved', `<p class="small" style="margin:0">Version ${r.approvedVersion} approved by ${esc(who(d.by))} on ${fmtDT(d.at)}. A payroll maker finalizes it.</p>`, 'info');
    const checks = P.finalizeCheck(db, r);
    const ok = checks.every(c=>c.ok);
    const ack = !!S.ui.pay.finAck;
    const av = P.versionOf(r, r.approvedVersion), cov = av.coverage;
    const partial = cov && cov.state!=='complete' && cov.through;
    return panel('Finalize and lock', `${kv([['Approved by', esc(who(d.by))], ['Approved', fmtDT(d.at)], ['Version', 'v'+r.approvedVersion], ['Payslips', String(av.lines.length)], coverText(cov, true)?['Attendance', esc(coverText(cov, true))]:null])}
      ${partial?`<p class="small" style="margin:0">${esc(coverText(cov))} Absences after ${cov.state==='partial'?fmtD(cov.through):'the cut-off'} are deducted in the ${esc(P.monthLabel(P.shiftMonth(r.month,1)))} run, and employees see the cut-off on their payslip.</p>`:''}
      <ul class="pay-checks">${checks.map(c=>`<li class="${c.ok?'':'is-bad'}">${ic(c.ok?'check':'x',14,2.5)}<span>${esc(c.label)}</span></li>`).join('')}</ul>
      <label class="pay-ack ${S.ui.pay.finErr?'is-err':''}"><input type="checkbox" data-model="ui.pay.finAck" data-live="change" ${ack?'checked':''} ${ok?'':'disabled'}><span>I understand finalizing locks these figures and issues payslips. It doesn’t pay anyone.</span></label>
      ${S.ui.pay.finErr?`<span class="err">${ic('alertCircle',13,2)}Tick the box to finalize.</span>`:''}
      <div class="pay-panel-act">${btn('Finalize and lock',{ act:'payFinalize', a:r.id, cls:'btn-primary', icon:'lock', disabled:!ok })}</div>`, 'info');
  }
  if(r.status==='finalized'){
    return panel('Finalized and locked', `<p class="small" style="margin:0">Version ${r.finalized.v} locked by ${esc(who(r.finalized.by))} on ${fmtDT(r.finalized.at)}. ${plural(P.versionOf(r, r.finalized.v).lines.length,'payslip')} issued.</p>
      <p class="xs muted" style="margin:0">Finalized means the figures are fixed, not that salaries were paid. Corrections after finalization need a reissue process that isn’t defined yet.</p>
      <div class="pay-panel-act"><a class="btn btn-sm" href="#/payroll-payslips?run=${encodeURIComponent(r.id)}">${ic('file',15,2)}<span>View payslips</span></a></div>`, 'violet');
  }
  return '';
}
function panel(title, body, tone){ return `<aside class="pay-panel is-${tone}" aria-label="${esc(title)}"><h2 class="pay-panel-t">${esc(title)}</h2>${body}</aside>`; }
function payReview(r){
  if(!r.versions.length){
    return `<section class="card">${emptyState('Not submitted yet', `${esc(who(r.draft.updatedBy))} is preparing this run. You’ll see it here once it’s submitted.`, '<a class="btn btn-sm" href="#/payroll">All pay runs</a>', 'neutral')}</section>`;
  }
  const s = viewVersion(r);
  const tab = PAY_RUN_TABS.some(([k])=>k===S.ui.pay.tab) ? S.ui.pay.tab : 'summary';
  const vs = r.versions.length>1 ? `<label class="pay-vsel" for="pay-vv"><span class="xs muted">Version</span>${paySelect('pay-vv','ui.pay.viewV', s.v, r.versions.slice().reverse().map(x=>{ const d = P.decisionFor(r, x.v); return [x.v, `v${x.v} · ${d?(d.action==='approved'?'approved':'sent back'):'awaiting decision'}`]; }), { style:'width:auto' })}</label>` : '';
  const draftNote = r.status==='draft' ? alertBox('info','info', `<b>Version ${r.revisionOf+1} is being prepared</b><span>${esc(who(r.draft.updatedBy))} is correcting this run. Below is version ${s.v} as submitted.</span>`) : '';
  return `${draftNote}<div class="pay-review${r.status==='pending'?' pay-awaiting':''}">
    <div class="pay-review-main">
      <div class="pay-tabs-row">
        <div class="pr-tabs" id="pay-tabs" role="tablist" aria-label="Pay run details">${PAY_RUN_TABS.map(([k,l])=>`<button type="button" role="tab" id="pay-tab-${k}" aria-selected="${tab===k}" aria-controls="pay-panel" tabindex="${tab===k?0:-1}" data-act="setModel" data-a="ui.pay.tab" data-b="${k}">${esc(l)}</button>`).join('')}</div>
        ${vs}
      </div>
      <div id="pay-panel" class="pr-sheet" role="tabpanel" aria-labelledby="pay-tab-${tab}" tabindex="0">${reviewBody(r, s, tab)}</div>
    </div>
    ${actionPanel(r, s)}
  </div>`;
}
function reviewBody(r, s, tab){
  const db = pdb();
  const t = s.totals;
  if(tab==='summary'){
    return `${r.status==='pending'?'<h2 class="card-title">Payroll summary</h2>':''}
      <div class="pay-sumline"><span class="medium">Version ${s.v}</span><span class="xs muted">Submitted by ${esc(who(s.submittedBy))} · ${fmtDT(s.submittedAt)} · ${esc(s.calc)}</span></div>
      ${ledger(t, `Employer contributions of ${inr(t.employer)} are not part of net pay.`)}
      ${PayrollComposition(s.lines, t)}
      ${s.comment?`<div><h3 class="section-t">Note from ${esc(who(s.submittedBy))}</h3><p class="small pay-quote">“${esc(s.comment)}”</p></div>`:''}
      ${s.warnings.length?`<div><h3 class="section-t">Warnings confirmed at submission</h3><ul class="pay-issues">${s.warnings.map(w=>`<li class="pay-issue is-warning"><span class="pay-issue-ic" aria-hidden="true">${ic('alert',16,2)}</span><span class="small grow">${esc(w)}</span></li>`).join('')}</ul></div>`:''}
      ${s.excluded.length?`<section class="pr-except"><h3 class="section-t">Not included <span class="pr-count tnum">${s.excluded.length}</span></h3><ul class="pr-except-list">${s.excluded.map(e=>`<li><span class="medium">${esc(e.name)}</span><span class="pr-dash" aria-hidden="true">—</span><span class="pr-reason">${esc(e.reason)}</span></li>`).join('')}</ul></section>`:''}`;
  }
  if(tab==='employees'){
    const prev = P.comparisonBase(db, r);
    const pm = new Map(prev ? prev.lines.map(l=>[l.id,l]) : []);
    return `<div class="tbl-wrap"><table class="tbl pay-rt"><caption class="sr-only">Employees in version ${s.v}</caption><thead><tr>
      <th scope="col">Employee</th><th scope="col" class="num">Gross</th><th scope="col" class="num">Deductions</th><th scope="col" class="num">Net pay</th><th scope="col" class="num">Vs ${prev?esc(prev.label):'last run'}</th>
    </tr></thead><tbody>${s.lines.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(l=>{
      const p = pm.get(l.id);
      return `<tr>${td('Employee', `<span class="medium">${esc(l.name)}</span><div class="xs muted">${esc(l.dept)} · ${esc(l.basis)}</div>${l.exception?`<div class="xs pay-warn">${esc(l.exception)}</div>`:''}`, 'pay-rt-main')}
        ${td('Gross', `<span class="tnum">${inr(l.gross)}</span>${l.adjEarn?`<div class="xs muted">incl. ${inr(l.adjEarn)} one-off</div>`:''}`, 'num')}
        ${td('Deductions', `<span class="tnum">${inr(l.deductions)}</span><div class="xs muted">PF ${inr(l.pf)} · TDS ${inr(l.tds)}${l.esi?' · ESI '+inr(l.esi):''}${l.lop?' · LOP '+inr(l.lop):''}${l.adjDed?' · other '+inr(l.adjDed):''}</div>`, 'num')}
        ${td('Net pay', `<span class="tnum medium">${inr(l.net)}</span>`, 'num')}
        ${td('Vs last run', p?`<span class="tnum small">${signedInr(l.net-p.net)}</span>`:'<span class="xs muted">—</span>', 'num')}</tr>`;
    }).join('')}</tbody><tfoot><tr><td class="medium">Total</td><td class="num tnum">${inr(t.gross)}</td><td class="num tnum">${inr(t.deductions)}</td><td class="num tnum">${inr(t.net)}</td><td></td></tr></tfoot></table></div>`;
  }
  if(tab==='evidence'){
    const att = Object.entries(s.inputs.att||{});
    const adj = Object.entries(s.inputs.adj||{}).flatMap(([id, list])=>(list||[]).map(a=>Object.assign({ emp:id }, a)));
    const name = id => { const e = P.employee(db, id); return e ? e.name : id; };
    const pv = s.v>1 ? P.versionOf(r, s.v-1) : null;
    const pmap = new Map(pv ? pv.lines.map(l=>[l.id,l]) : []);
    const tracked = pv ? s.lines.filter(l=>pmap.has(l.id) && (pmap.get(l.id).lopDays||0)!==(l.lopDays||0) && !(s.inputs.att||{})[l.id]) : [];
    const carried = s.lines.flatMap(l=>(l.adjustments||[]).filter(a=>a.auto).map(a=>Object.assign({ emp:l.id, name:l.name }, a)));
    const cov = coverText(s.coverage);
    return `<div class="col gap4"><h3 class="section-t">Attendance source</h3><p class="small muted" style="margin:0">${s.attendance?`${esc(s.attendance.source)} · updated ${fmtDT(s.attendance.importedAt)} · ${s.workingDays} working days`:'No login tracking was available. Loss-of-pay days were entered as an override.'}</p>${cov?`<p class="small" style="margin:0">${esc(cov)}</p>`:''}</div>
      ${pv?`<div class="col gap12"><h3 class="section-t">Tracking updates since version ${pv.v} <span class="pr-count tnum">${tracked.length}</span></h3>${tracked.length?`<div class="tbl-wrap"><table class="tbl pay-rt"><thead><tr><th scope="col">Employee</th><th scope="col" class="num">Version ${pv.v}</th><th scope="col" class="num">Version ${s.v}</th><th scope="col" class="num">Net pay change</th></tr></thead><tbody>
        ${tracked.map(l=>`<tr>${td('Employee', `<span class="medium">${esc(l.name)}</span><div class="xs muted">From login and lock tracking</div>`, 'pay-rt-main')}${td('Version '+pv.v, plural(pmap.get(l.id).lopDays||0,'day'),'num tnum')}${td('Version '+s.v, plural(l.lopDays||0,'day'),'num tnum')}${td('Net pay change', `<span class="tnum medium">${signedInr(l.net-pmap.get(l.id).net)}</span>`,'num')}</tr>`).join('')}
      </tbody></table></div>`:'<p class="small muted" style="margin:0">None.</p>'}</div>`:''}
      ${carried.length?`<div class="col gap12"><h3 class="section-t">Carried from last month <span class="pr-count tnum">${carried.length}</span></h3><div class="tbl-wrap"><table class="tbl pay-rt"><thead><tr><th scope="col">Employee</th><th scope="col">Line</th><th scope="col" class="num">Amount</th><th scope="col">Why</th></tr></thead><tbody>
        ${carried.map(a=>`<tr>${td('Employee', `<span class="medium">${esc(a.name)}</span>`, 'pay-rt-main')}${td('Line', `<span class="small">${esc(a.label)}</span>`)}${td('Amount', `<span class="tnum">${a.kind==='deduction'?'−':'+'}${inr(a.amount)}</span>`,'num')}${td('Why', `<span class="small">${esc(a.reason)}</span>`)}</tr>`).join('')}
      </tbody></table></div></div>`:''}
      <div class="col gap12"><h3 class="section-t">Manual overrides <span class="pr-count tnum">${att.length}</span></h3>${att.length?`<div class="tbl-wrap"><table class="tbl pay-rt"><thead><tr><th scope="col">Employee</th><th scope="col" class="num">Recorded</th><th scope="col" class="num">Used</th><th scope="col">Reason</th><th scope="col">Changed by</th></tr></thead><tbody>
        ${att.map(([id,o])=>`<tr>${td('Employee', `<span class="medium">${esc(name(id))}</span>`, 'pay-rt-main')}${td('Recorded', o.from==null?'Not recorded':String(o.from),'num tnum')}${td('Used', String(o.lop),'num tnum')}${td('Reason', `<span class="small">${esc(o.reason)}</span>`)}${td('Changed by', `<span class="small">${esc(who(o.by))}</span><div class="xs muted">${fmtDT(o.at)}</div>`)}</tr>`).join('')}
      </tbody></table></div>`:`<p class="small muted" style="margin:0">None. Every loss-of-pay figure comes from login and lock tracking.</p>`}</div>
      <div class="col gap12"><h3 class="section-t">One-off salary changes <span class="pr-count tnum">${adj.length}</span></h3>${adj.length?`<div class="tbl-wrap"><table class="tbl pay-rt"><thead><tr><th scope="col">Employee</th><th scope="col">Change</th><th scope="col" class="num">Amount</th><th scope="col">Reason</th><th scope="col">Added by</th></tr></thead><tbody>
        ${adj.map(a=>`<tr>${td('Employee', `<span class="medium">${esc(name(a.emp))}</span>`, 'pay-rt-main')}${td('Change', `<span class="small">${esc(a.label)}</span><div class="xs muted">${a.kind==='deduction'?'Deduction':a.kind==='bonus'?'Bonus':'Allowance'}</div>`)}${td('Amount', `<span class="tnum">${a.kind==='deduction'?'−':'+'}${inr(a.amount)}</span>`,'num')}${td('Reason', `<span class="small">${esc(a.reason)}</span>`)}${td('Added by', `<span class="small">${esc(who(a.by))}</span><div class="xs muted">${fmtDT(a.at)}</div>`)}</tr>`).join('')}
      </tbody></table></div>`:'<p class="small muted" style="margin:0">None.</p>'}</div>`;
  }
  if(tab==='compare'){
    const prev = P.comparisonBase(db, r);
    const prevT = prev ? P.totals(prev.lines) : null;
    const before = s.v>1 ? P.versionOf(r, s.v-1) : null;
    const row = (k, a, b) => `<tr>${td('Measure', `<span class="medium">${k}</span>`, 'pay-rt-main')}${td(prev.label, inr(a),'num tnum')}${td('This run', inr(b),'num tnum')}${td('Change', `<span class="tnum medium">${signedInr(b-a)}</span>`,'num')}</tr>`;
    return `<div class="col gap12"><h3 class="section-t">Against the previous period</h3>
      ${prev ? `<p class="small muted" style="margin:0">${esc(prev.description)}</p>
        <div class="tbl-wrap"><table class="tbl pay-rt"><thead><tr><th scope="col">Measure</th><th scope="col" class="num">${esc(prev.label)}</th><th scope="col" class="num">This run</th><th scope="col" class="num">Change</th></tr></thead><tbody>
          ${row('Employees', prevT.count, t.count).replace(/₹/g,'')}${row('Gross pay', prevT.gross, t.gross)}${row('Deductions', prevT.deductions, t.deductions)}${row('Net pay', prevT.net, t.net)}
        </tbody></table></div>
        ${changeTable(P.compareLines(prev.lines, s.lines), prev.label, 'This run')}`
        : '<p class="small muted" style="margin:0">There’s no finalized run for this group before this month, so there’s nothing reliable to compare with.</p>'}</div>
      ${before ? `<div class="col gap12"><h3 class="section-t">Version ${s.v} against version ${before.v}</h3>${changeTable(P.compareLines(before.lines, s.lines), 'Version '+before.v, 'Version '+s.v)}</div>` : ''}`;
  }
  const events = (db.log||[]).filter(e=>e.run===r.id).slice().reverse();
  return `<ol class="pay-log">${events.map(e=>`<li><span class="medium">${esc(e.action)}${e.v?` · v${e.v}`:''}</span><span class="xs muted">${fmtDT(e.at)} · ${esc(who(e.who))}</span>${e.note?`<span class="small">${esc(e.note)}</span>`:''}</li>`).join('')}</ol>`;
}

/* ---------- approvals ---------- */
function vPayApprovals(){
  if(!can('view')) return denied('Approvals');
  const db = pdb(), u = me();
  const inbox = inboxRuns().map(r=>({ r, s:P.latest(r), due:P.dueDate(db, r) }))
    .sort((a,b)=>(a.due||'9').localeCompare(b.due||'9') || b.s.warnings.length-a.s.warnings.length);
  const mine = db.runs.filter(r=>r.status==='pending' && isPreparer(r, u));
  const others = can('review') ? db.runs.filter(r=>r.status==='pending' && r.reviewer!==u.id && !isPreparer(r,u)) : [];
  const decided = db.runs.flatMap(r=>(r.decisions||[]).filter(d=>d.by===u.id).map(d=>({ r, d }))).sort((a,b)=>b.d.at.localeCompare(a.d.at)).slice(0,6);
  const tid='pay-approvals', useDt=window.DT&&DT.configs[tid];
  const inboxTable = inbox.length ? (function(){
    const heads=useDt?DT.th(tid,'run','Pay run')+DT.th(tid,'submitted','Submitted')+DT.th(tid,'employees','Employees','num')+DT.th(tid,'net','Net pay','num')+DT.th(tid,'warnings','Warnings')+DT.th(tid,'due','Due')+DT.th(tid,'actions','<span class="sr-only">Action</span>','right')
      :'<th scope="col">Pay run</th><th scope="col">Submitted</th><th scope="col" class="num">Employees</th><th scope="col" class="num">Net pay</th><th scope="col">Warnings</th><th scope="col">Due</th><th scope="col" class="right"><span class="sr-only">Action</span></th>';
    const rows=inbox.map(({r,s,due})=>{
      const late=due&&due<PAY_TODAY;
      const cells={
        run:td('Pay run', `<div class="col gap4"><a class="medium" href="${runHref(r.id)}">${esc(runTitle(r))}</a><span class="xs muted"><span class="mono">${esc(r.id)}</span> · version ${s.v}</span>${s.v>1||(s.warningItems||[]).some(w=>w.code==='self')?`<span class="row wrap" style="gap:4px">${s.v>1?badge('Resubmitted','info'):''}${(s.warningItems||[]).some(w=>w.code==='self')?badge('Own pay edited','warning'):''}</span>`:''}</div>`, 'pay-rt-main'),
        submitted:td('Submitted', `<span class="small">${esc(who(s.submittedBy))}</span><div class="xs muted">${fmtDT(s.submittedAt)}</div>`),
        employees:td('Employees', `<span class="tnum">${s.totals.count}</span>`, 'num'),
        net:td('Net pay', `<span class="tnum medium">${inr(s.totals.net)}</span>`, 'num'),
        warnings:td('Warnings', s.warnings.length?badge(plural(s.warnings.length,'warning'),'warning'):'<span class="small muted">None</span>'),
        due:td('Due', due?`<span class="small ${late?'pay-late':''}">${late?'Overdue · ':''}${fmtD(due)}</span>`:'—'),
        actions:td('Action', `<a class="btn btn-xs btn-primary" href="${runHref(r.id)}" aria-label="Review ${esc(runTitle(r))}">Review</a>`, 'right')
      };
      if(!useDt) return `<tr>${Object.values(cells).join('')}</tr>`;
      const rsv=DT.resolve(tid); return `<tr>${rsv.layout.order.map(id=>rsv.layout.visible[id]===false?'':(cells[id]||'').replace(/^<td/, `<td data-col="${id}"`)).join('')}</tr>`;
    }).join('');
    return `${useDt?DT.wrapOpen(tid,'pay-rt'):'<div class="tbl-wrap"><table class="tbl pay-rt">'}${`<caption class="sr-only">Pay runs assigned to you</caption><thead><tr>${heads}</tr></thead><tbody>${rows}</tbody>`}${useDt?DT.wrapClose():'</table></div>'}`;
  })() : emptyState('No pay runs waiting for you', can('review')?'Runs assigned to you appear here when a maker submits them.':'You don’t approve pay runs. Runs you submit are listed below.', '', 'neutral');
  return `<div class="page">
    ${pageHead('Approvals', 'Pay runs waiting for a decision. The person who prepares a run can’t approve it.', actingAs())}
    ${can('review')?`<section class="card" aria-labelledby="pay-in-h"><div class="card-head"><h2 class="card-title" id="pay-in-h">Assigned to you</h2><span class="xs muted">${plural(inbox.length,'run')}</span></div>${useDt?`<div style="padding:0 20px">${DT.toolbar(tid)}</div>`:''}${inboxTable}</section>`:''}
    ${mine.length||can('prepare')?`<section class="card" aria-labelledby="pay-mine-h"><div class="card-head"><h2 class="card-title" id="pay-mine-h">Submitted by you</h2><span class="xs muted">${plural(mine.length,'run')} awaiting approval</span></div>
      ${mine.length?`<ul class="pay-next">${mine.map(r=>{ const s = P.latest(r), due = P.dueDate(db,r); return `<li class="pay-next-i is-neutral"><span class="pay-next-ic" aria-hidden="true">${ic('clock',16,2)}</span><div class="grow col gap4"><span class="medium">${esc(runTitle(r))} · version ${s.v}</span><span class="small muted">With ${esc(who(r.reviewer))} · submitted ${fmtDT(s.submittedAt)}${due?' · due '+fmtD(due):''}</span></div><a class="btn btn-sm" href="${runHref(r.id)}">View</a></li>`; }).join('')}</ul>`:'<p class="pay-quiet">Nothing you submitted is waiting.</p>'}</section>`:''}
    ${others.length?`<section class="card"><div class="card-head"><h2 class="card-title">Assigned to other approvers</h2><span class="xs muted">${plural(others.length,'run')}</span></div><ul class="pay-next">${others.map(r=>`<li class="pay-next-i is-neutral"><span class="pay-next-ic" aria-hidden="true">${ic('user',16,2)}</span><div class="grow col gap4"><span class="medium">${esc(runTitle(r))}</span><span class="small muted">With ${esc(who(r.reviewer))}</span></div><a class="btn btn-sm" href="${runHref(r.id)}">View</a></li>`).join('')}</ul></section>`:''}
    ${decided.length?`<section class="card"><div class="card-head"><h2 class="card-title">Your recent decisions</h2></div><ol class="pay-log" style="padding:0 20px 20px">${decided.map(({r,d})=>`<li><span class="medium">${d.action==='approved'?'Approved':'Sent back'} ${esc(runTitle(r))} · v${d.v}</span><span class="xs muted">${fmtDT(d.at)}</span>${d.reason?`<span class="small">${esc(d.reason)}</span>`:''}</li>`).join('')}</ol></section>`:''}
  </div>`;
}

/* ---------- payslips ---------- */
function payslipActivity(ps){
  const ev = P.payslipEvents(pdb(), ps.id).filter(e=>e.self);
  const dl = ev.filter(e=>e.type==='downloaded').slice(-1)[0], vw = ev.filter(e=>e.type==='viewed').slice(-1)[0];
  if(dl) return `<span class="small">Downloaded by employee</span><div class="xs muted">${fmtDT(dl.at)}</div>`;
  if(vw) return `<span class="small">Viewed by employee</span><div class="xs muted">${fmtDT(vw.at)}</div>`;
  return '<span class="small muted">Not opened by employee</span>';
}
function vPayPayslips(){
  const u = me(), db = pdb();
  if(!can('payslips.all') && !can('payslips.own')) return denied('Payslips');
  const list = P.listPayslips(db, u);
  if(!can('payslips.all')){
    const mine = list.slice().sort((a,b)=>b.month.localeCompare(a.month));
    const emp = u.empId;
    const coming = emp ? db.runs.filter(r=>r.status!=='finalized' && (r.status==='draft' ? !!(r.draft.selected||{})[emp] : (P.latest(r)||{lines:[]}).lines.some(l=>l.id===emp))).sort((a,b)=>a.month.localeCompare(b.month)) : [];
    const STAGES = ['Being prepared','Being checked','Approved','Issued'];
    const at = r => r.status==='approved' ? 2 : r.status==='pending' ? 1 : 0;
    const upcoming = coming.map(r=>`<li class="pay-next-i is-pending pay-coming"><span class="pay-next-ic" aria-hidden="true">${ic('clock',16,2)}</span><div class="grow col gap4"><span class="medium">${esc(r.label)} <span class="xs muted">· on its way</span></span>
        <ol class="pay-mini" aria-label="Payslip progress">${STAGES.map((t,i)=>`<li class="${i<at(r)?'done':i===at(r)?'cur':''}" ${i===at(r)?'aria-current="step"':''}>${esc(t)}</li>`).join('')}</ol>
        <span class="small muted">Planned pay date ${fmtD(r.payDate)}. Your payslip appears here once payroll locks the figures.</span></div></li>`).join('');
    return `<div class="page pay-narrow">
      ${pageHead('My payslips', 'Only you and authorized payroll staff can see these.', actingAs())}
      ${upcoming?`<section class="card" aria-label="Payslips on their way"><ul class="pay-next">${upcoming}</ul></section>`:''}
      <section class="card">${mine.length?`<ul class="pay-next">${mine.map(ps=>`<li class="pay-next-i is-neutral"><span class="pay-next-ic" aria-hidden="true">${ic('file',16,2)}</span><div class="grow col gap4"><span class="medium">${esc(ps.label)}</span><span class="small muted">Net pay <span class="tnum">${inr(ps.line.net)}</span> · issued ${fmtDay(ps.issuedAt)}</span></div>${btn('View',{ act:'payslipOpen', a:ps.id, cls:'btn-sm', aria:'View payslip for '+ps.label })}${btn('Download',{ act:'payslipDownload', a:ps.id, cls:'btn-sm btn-ghost', icon:'download', aria:'Download payslip for '+ps.label })}</li>`).join('')}</ul>`
        : emptyState('No payslips yet', 'Payslips appear here after payroll for a month is finalized.', '', 'neutral')}</section>
    </div>`;
  }
  const finals = db.runs.filter(r=>r.status==='finalized').sort((a,b)=>b.month.localeCompare(a.month) || a.group.localeCompare(b.group));
  const want = ROUTE.params.run;
  if(want && finals.some(r=>r.id===want)) S.ui.pay.psRun = want;
  if(!finals.some(r=>r.id===S.ui.pay.psRun)) S.ui.pay.psRun = finals.length ? finals[0].id : '';
  const r = P.run(db, S.ui.pay.psRun);
  const q = (S.ui.pay.psq||'').trim().toLowerCase();
  const rows = list.filter(ps=>r && ps.runId===r.id && (!q || (ps.line.name+' '+ps.empId).toLowerCase().includes(q))).sort((a,b)=>a.line.name.localeCompare(b.line.name));
  const all = r ? list.filter(ps=>ps.runId===r.id).length : 0;
  return `<div class="page">
    ${pageHead('Payslips', 'Issued when a pay run is finalized. Employees see only their own.', actingAs()+(r&&all?btn(`Download all (${all})`,{ act:'payslipBulk', a:r.id, icon:'download' }):''))}
    <section class="card">
      <div class="toolbar" style="padding-top:16px">
        ${finals.length?paySelect('pay-psrun','ui.pay.psRun', S.ui.pay.psRun, finals.map(x=>[x.id, runTitle(x)+' · v'+x.finalized.v]), { aria:'Pay run', style:'width:auto' }):''}
        <label class="search">${ic('search',16)}<input type="search" id="pay-psq" data-model="ui.pay.psq" data-live="input" value="${esc(S.ui.pay.psq||'')}" placeholder="Name or employee ID" aria-label="Search payslips"></label>
        <span class="xs muted" aria-live="polite">${plural(rows.length,'payslip')}</span>
      </div>
      ${!finals.length ? emptyState('No payslips yet', 'Payslips are issued when a pay run is finalized.', '<a class="btn btn-sm" href="#/payroll">Open pay runs</a>', 'neutral')
        : rows.length ? (function(){
          const tid='pay-payslips', useDt=window.DT&&DT.configs[tid];
          const heads=useDt?DT.th(tid,'employee','Employee')+DT.th(tid,'net','Net pay','num')+DT.th(tid,'issued','Issued')+DT.th(tid,'access','Employee access')+DT.th(tid,'actions','<span class="sr-only">Actions</span>','right')
            :'<th scope="col">Employee</th><th scope="col" class="num">Net pay</th><th scope="col">Issued</th><th scope="col">Employee access</th><th scope="col" class="right"><span class="sr-only">Actions</span></th>';
          const body=rows.map(ps=>{
            const email=lastPayslipEmail(ps);
            const cells={
              employee:td('Employee', `<span class="medium">${esc(ps.line.name)}</span><div class="xs muted">${esc(ps.empId)} · ${esc(ps.line.dept)}</div>`, 'pay-rt-main'),
              net:td('Net pay', `<span class="tnum medium">${inr(ps.line.net)}</span>`, 'num'),
              issued:td('Issued', `<span class="small">${fmtDT(ps.issuedAt)}</span><div class="xs muted">by ${esc(who(ps.issuedBy))}</div>`),
              access:td('Employee access', payslipActivity(ps)+(email?`<div class="xs muted">Email simulated ${fmtDT(email.at)}</div>`:'')),
              actions:td('Actions', `<div class="actions">${btn('View',{ act:'payslipOpen', a:ps.id, cls:'btn-xs', aria:'View payslip for '+ps.line.name })}${btn('',{ act:'payslipDownload', a:ps.id, cls:'btn-xs btn-ghost', icon:'download', aria:'Download payslip for '+ps.line.name })}${btn('Email',{act:'payslipEmail',a:ps.id,cls:'btn-xs',icon:'send',aria:'Email payslip to '+ps.line.name})}</div>`, 'right')
            };
            if(!useDt) return `<tr>${Object.values(cells).join('')}</tr>`;
            const rsv=DT.resolve(tid); return `<tr>${rsv.layout.order.map(id=>rsv.layout.visible[id]===false?'':(cells[id]||'').replace(/^<td/, `<td data-col="${id}"`)).join('')}</tr>`;
          }).join('');
          return `${useDt?`<div style="padding:0 20px">${DT.toolbar(tid)}</div>`:''}${useDt?DT.wrapOpen(tid,'pay-rt'):'<div class="tbl-wrap"><table class="tbl pay-rt">'}${`<caption class="sr-only">Payslips for ${esc(runTitle(r))}</caption><thead><tr>${heads}</tr></thead><tbody>${body}</tbody>`}${useDt?DT.wrapClose():'</table></div>'}`;
        })() : emptyState('No payslips match', 'Try another name or ID.', '', 'neutral')}
    </section>
  </div>`;
}
function payslipRows(l){
  const earn = [['Basic', l.basic], ['Other earnings', l.baseGross - l.basic]].concat((l.adjustments||[]).filter(a=>a.kind!=='deduction').map(a=>[a.label, a.amount])).filter(x=>x[1]);
  const ded = [['Provident fund', l.pf], ['ESI', l.esi], ['TDS', l.tds], ['Loss of pay ('+l.lopDays+' days)', l.lop]].concat((l.adjustments||[]).filter(a=>a.kind==='deduction').map(a=>[a.label, a.amount])).filter(x=>x[1]);
  return { earn, ded };
}
function payslipDoc(ps){
  const l = ps.line, { earn, ded } = payslipRows(l);
  return `<article class="pay-doc" aria-label="Payslip for ${esc(l.name)}, ${esc(ps.label)}">
    <header class="pay-doc-h"><div class="col gap4"><span class="pay-doc-co">APT CORE</span><span class="xs muted">Payslip · ${esc(ps.label)}</span></div><div class="col gap4 right"><span class="mono">${esc(ps.id)}</span><span class="xs muted">Version ${ps.rev} · from ${esc(ps.runId)} v${ps.runVersion}</span></div></header>
    ${kv([['Employee', esc(l.name)], ['Employee ID', esc(l.id)], ['Department', esc(l.dept)], ['Designation', esc(l.title||'—')], ['PAN', esc(maskPan(l.pan))], ['Pay period', fmtD(ps.periodStart)+' – '+fmtD(ps.periodEnd)], ['Working days', String(ps.workingDays)], ['Loss-of-pay days', String(l.lopDays)]], 'g3')}
    <div class="pay-doc-cols">
      <table class="tbl"><caption class="pay-doc-cap">Earnings</caption><tbody>${earn.map(([k,v])=>`<tr><th scope="row">${esc(k)}</th><td class="num tnum">${inr(v)}</td></tr>`).join('')}</tbody><tfoot><tr><th scope="row">Gross pay</th><td class="num tnum">${inr(l.gross)}</td></tr></tfoot></table>
      <table class="tbl"><caption class="pay-doc-cap">Deductions</caption><tbody>${ded.map(([k,v])=>`<tr><th scope="row">${esc(k)}</th><td class="num tnum">${inr(v)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">None</td></tr>'}</tbody><tfoot><tr><th scope="row">Total deductions</th><td class="num tnum">${inr(l.deductions)}</td></tr></tfoot></table>
    </div>
    <div class="pay-doc-net"><span>Net pay</span><span class="tnum">${inr(l.net)}</span></div>
    ${ps.attendanceThrough?`<p class="small" style="margin:0">Loss of pay is counted through ${fmtD(ps.attendanceThrough)}. Any absence after that date appears on next month’s payslip.</p>`:''}
    <p class="xs muted" style="margin:0">Issued ${fmtDT(ps.issuedAt)} from finalized payroll. This payslip records the approved figures. It isn’t confirmation that salary was paid.</p>
  </article>`;
}
/* A small PDF writer: Helvetica text, lines and grey boxes, one A4 page per payslip. No library needed. */
const PDF_W = { ' ':.278, ',':.278, '.':.278, '-':.333, '(':.333, ')':.333, '/':.278, ':':.278, '|':.26, R:.722, s:.5, I:.278, i:.222, l:.222, t:.278, f:.278, j:.222, r:.333, m:.833, w:.722, M:.833, W:.944 };
function pdfAscii(t){ return String(t).replace(/₹/g,'Rs ').replace(/[−–—]/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/·/g,'-').replace(/…/g,'...').replace(/[^\x20-\x7e]/g,''); }
function pdfWidth(t, size){ return [...pdfAscii(t)].reduce((w,c)=>w+(PDF_W[c]!=null?PDF_W[c]:/[A-Z]/.test(c)?.667:.556), 0)*size; }
function pdfDoc(pages){
  const esc2 = t => pdfAscii(t).replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
  const stream = ops => ops.map(o=>{
    if(o.t==='text'){ const x = o.align==='right' ? o.x - pdfWidth(o.s, o.size) : o.x; return `BT /${o.bold?'F2':'F1'} ${o.size} Tf ${o.grey?'0.4 g ':'0 g '}1 0 0 1 ${x.toFixed(1)} ${o.y.toFixed(1)} Tm (${esc2(o.s)}) Tj ET`; }
    if(o.t==='line') return `0.85 G 0.6 w ${o.x1} ${o.y1} m ${o.x2} ${o.y2} l S`;
    return `0.95 g ${o.x} ${o.y} ${o.w} ${o.h} re f 0 g`;
  }).join('\n');
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
  const kids = [];
  pages.forEach(ops=>{
    const body = stream(ops);
    objs.push(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${objs.length} 0 R >>`);
    kids.push(objs.length+' 0 R');
  });
  objs[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o,i)=>{ offs.push(out.length); out += `${i+1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length+1}\n0000000000 65535 f \n${offs.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objs.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Uint8Array([...out].map(c=>c.charCodeAt(0)&255));
}
function payslipPdfOps(ps){
  const l = ps.line, { earn, ded } = payslipRows(l), ops = [], L = 48, Rt = 547;
  const T = (x, y, s, size, o) => ops.push(Object.assign({ t:'text', x, y, s:String(s), size }, o||{}));
  const amt = n => 'Rs '+Math.round(+n||0).toLocaleString('en-IN');
  T(L, 790, 'APT CORE', 18, { bold:true }); T(L, 772, 'Payslip - '+ps.label, 11, { grey:true });
  T(Rt, 790, ps.id, 10, { align:'right' }); T(Rt, 776, `Version ${ps.rev} - from ${ps.runId} v${ps.runVersion}`, 8, { align:'right', grey:true });
  ops.push({ t:'line', x1:L, y1:758, x2:Rt, y2:758 });
  const info = [['Employee', l.name], ['Employee ID', l.id], ['Department', l.dept], ['Designation', l.title||'-'], ['PAN', maskPan(l.pan)], ['Pay period', fmtD(ps.periodStart)+' - '+fmtD(ps.periodEnd)], ['Working days', ps.workingDays], ['Loss-of-pay days', l.lopDays], ['Pay date', ps.payDate?fmtD(ps.payDate):'-']];
  info.forEach(([k,v],i)=>{ const x = L + (i%3)*170, y = 736 - Math.floor(i/3)*34; T(x, y, k, 8, { grey:true }); T(x, y-13, v, 10); });
  const table = (x, w, title, rows, totalLabel, total) => {
    let y = 620; T(x, y, title, 11, { bold:true }); y -= 8; ops.push({ t:'line', x1:x, y1:y, x2:x+w, y2:y });
    rows.forEach(([k,v])=>{ y -= 18; T(x, y, k, 9.5); T(x+w, y, amt(v), 9.5, { align:'right' }); y -= 6; ops.push({ t:'line', x1:x, y1:y, x2:x+w, y2:y }); });
    y -= 18; T(x, y, totalLabel, 10, { bold:true }); T(x+w, y, amt(total), 10, { align:'right', bold:true });
    return y;
  };
  const y1 = table(L, 235, 'Earnings', earn, 'Gross pay', l.gross), y2 = table(312, 235, 'Deductions', ded.length?ded:[['None',0]], 'Total deductions', l.deductions);
  let y = Math.min(y1, y2) - 40;
  ops.push({ t:'rect', x:L, y:y-10, w:Rt-L, h:34 }); T(L+12, y+2, 'Net pay', 12, { bold:true }); T(Rt-12, y+2, amt(l.net), 14, { align:'right', bold:true });
  y -= 36;
  if(ps.attendanceThrough){ T(L, y, `Loss of pay is counted through ${fmtD(ps.attendanceThrough)}. Any absence after that date appears on next month's payslip.`, 8.5); y -= 14; }
  T(L, y, `Issued ${fmtDT(ps.issuedAt)} from finalized payroll. This payslip records the approved figures. It isn't confirmation that salary was paid.`, 8, { grey:true });
  return ops;
}
function mPayslip(m){
  let ps;
  try{ ps = P.getPayslip(pdb(), me(), m.id); }
  catch(e){ return `${head('Payslip', '')}<div class="modal-body">${alertBox('danger','ban', `<b>${esc(e.message)}</b>`)}</div><div class="modal-foot"><span class="grow"></span>${btn('Close',{ act:'closeModal' })}</div>`; }
  return `${head('Payslip · '+esc(ps.label), esc(ps.line.name))}
    <div class="modal-body">${payslipDoc(ps)}</div>
    <div class="modal-foot"><span class="xs muted grow">Finalized payslips can’t be edited.</span>${btn('Close',{ act:'closeModal' })}${btn('Download',{ act:'payslipDownload', a:ps.id, cls:'btn-primary', icon:'download' })}</div>`;
}

/* ---------- reports (five views kept; figures come from submitted versions) ---------- */
function reportRuns(){ return pdb().runs.filter(r=>r.versions.length).sort((a,b)=>b.month.localeCompare(a.month) || a.group.localeCompare(b.group)); }
function annualReports(){
  const years = new Map();
  for(const run of reportRuns()){
    const year = run.month.slice(0,4);
    if(!years.has(year)) years.set(year,{id:'annual-'+year,year,runs:[]});
    years.get(year).runs.push(run);
  }
  return [...years.values()];
}
function annualLines(report){
  const groups = new Map();
  for(const line of report.runs.flatMap(reportLines)){
    const key = JSON.stringify([line.id,line.dept]);
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(line);
  }
  return [...groups.values()].map(rows=>{
    const {id,name,dept} = rows[0];
    return {id,name,dept,...P.totals(rows)};
  });
}
function reportRun(){
  const list = reportRuns();
  return annualReports().concat(list).find(r=>r.id===S.ui.pay.reportRun) || list.find(r=>r.status==='finalized') || list[0];
}
function reportSource(r){
  if(r.year){
    const pending = r.runs.filter(x=>x.status!=='finalized').length;
    const months = new Set(r.runs.map(x=>x.month)).size;
    return {text:months+' of 12 months across all groups, '+plural(r.runs.length,'pay run')+
      (pending ? ' including '+pending+' not finalized' : ', all finalized'), tone:pending?'pending':'violet'};
  }
  if(r.status==='finalized') return { text:`Finalized ${fmtDay(r.finalized.at)} · version ${r.finalized.v} · locked`, tone:'violet' };
  if(r.status==='approved') return { text:`Approved version ${r.approvedVersion} · not finalized, payslips not issued`, tone:'info' };
  if(r.status==='pending') return { text:`Version ${P.latest(r).v} awaiting approval · figures may change`, tone:'pending' };
  if(r.status==='returned') return { text:`Version ${P.latest(r).v} was sent back · figures will change`, tone:'danger' };
  return { text:`Version ${r.revisionOf} sent back · version ${r.revisionOf+1} in preparation`, tone:'danger' };
}
function reportLines(r){ if(r.year) return annualLines(r); if(r.status==='draft'){ const s = P.versionOf(r, r.revisionOf); return s ? s.lines : []; } return P.linesOf(r); }
function payLines(parts, total){
  const bars = parts.filter(p=>p.amount>0).length>1 && total>0;
  return `<ul class="pr-lines">${parts.map(p=>{
    const pct = bars ? Math.round((p.amount/total)*100) : null;
    const width = bars ? Math.max(0, Math.min(100, (p.amount/total)*100)).toFixed(1) : 0;
    return `<li><div class="pr-line-top"><span>${esc(p.label)}</span><span class="tnum">${inr(p.amount)}${pct!=null?` <span class="pr-pct">${pct}%</span>`:''}</span></div>${bars?`<span class="pr-track" aria-hidden="true"><span style="width:${width}%"></span></span>`:''}</li>`;
  }).join('')}</ul>`;
}
function PayrollComposition(lines, t){
  const earn = [{ label:'Basic', amount:t.basic }, { label:'Other earnings', amount:t.gross - t.basic - t.adjEarn }];
  if(t.adjEarn) earn.push({ label:'Bonuses and allowances', amount:t.adjEarn });
  const ded = [{ label:'Provident fund', amount:t.pf }, { label:'ESI', amount:t.esi }, { label:'TDS', amount:t.tds }, { label:'Loss of pay', amount:t.lop }];
  if(t.adjDed) ded.push({ label:'Other deductions', amount:t.adjDed });
  const er = [{ label:'Provident fund', amount:t.erPf }, { label:'ESI', amount:t.erEsi }];
  return `<div class="pr-compose">
    <section class="pay-cmp"><header class="pr-col-h"><h3>Earnings</h3><span class="tnum">${inr(t.gross)}</span></header>${payLines(earn.filter(p=>p.amount), t.gross)}</section>
    <section class="pay-cmp"><header class="pr-col-h"><h3>Employee deductions</h3><span class="tnum">${inr(t.deductions)}</span></header>${payLines(ded, t.deductions)}</section>
    <section class="pay-cmp"><header class="pr-col-h"><span class="pr-h-row"><h3>Employer contributions</h3>${qmark('Paid by the employer on top of gross pay. Not part of net pay.')}</span><span class="tnum">${inr(t.employer)}</span></header>${payLines(er, t.employer)}</section>
  </div>`;
}
function deptRows(lines){
  const map = new Map();
  (lines||[]).forEach(l=>{
    const g = map.get(l.dept) || { dept:l.dept, n:0, gross:0, net:0 };
    g.n++; g.gross+=l.gross; g.net+=l.net; map.set(l.dept, g);
  });
  return [...map.values()].sort((a,b)=>b.net-a.net);
}
function vPayReports(){
  if(!can('reports')) return denied('Payroll reports', 'Employees can open their own payslips.');
  const r = reportRun();
  const headActions = actingAs();
  if(!r) return `<div class="page">${pageHead('Payroll reports','Figures from submitted and finalized pay runs.', headActions)}<section class="card">${emptyState('No submitted pay runs','Reports use submitted versions. Submit a pay run first.', '<a class="btn btn-sm" href="#/payroll">Open pay runs</a>', 'neutral')}</section></div>`;
  S.ui.pay.reportRun = r.id;
  if(!r.year) S.ui.pay.monthlyRun=r.id;
  const tab = PAY_REPORT_TABS.some(([k])=>k===S.ui.pay.reportTab) ? S.ui.pay.reportTab : 'overview';
  const src = reportSource(r);
  const lines = reportLines(r);
  return `<div class="page pr-page">
    ${pageHead('Payroll reports', 'Figures come from the submitted versions of each run. Drafts are left out.', headActions+(tab==='register'&&lines.length?btn('Export CSV',{ act:'payExport', a:r.id, icon:'download' }):''))}
    <div class="pr-context">
      ${seg('Report period','ui.pay.reportMode',[{v:'monthly',l:'Monthly'},{v:'annual',l:'Annual'}],r.year?'annual':'monthly')}
      <label class="pr-run" for="pay-report-run"><span class="pr-run-l">${r.year?'Calendar year':'Pay run'}</span>
        ${paySelect('pay-report-run','ui.pay.reportRun',r.id,r.year
          ? annualReports().map(x=>[x.id,x.year])
          : reportRuns().map(x=>[x.id,runTitle(x),x.status]))}
      </label>
      <span class="pay-src">${r.year?badge("Annual",src.tone):badge(P.STATUS[r.status][0], P.STATUS[r.status][1])}<span class="small muted">${esc(src.text)}</span></span>
    </div>
    <div class="pr-tabs" id="pr-tabs" role="tablist" aria-label="Payroll reports">${PAY_REPORT_TABS.map(([k,l])=>`<button type="button" role="tab" id="pr-tab-${k}" aria-selected="${tab===k}" aria-controls="pr-panel" tabindex="${tab===k?0:-1}" data-act="setModel" data-a="ui.pay.reportTab" data-b="${k}">${esc(l)}</button>`).join('')}</div>
    <div id="pr-panel" class="pr-sheet" role="tabpanel" aria-labelledby="pr-tab-${tab}" tabindex="0">${payReportBody(r, lines, tab)}</div>
  </div>`;
}
function payReportBody(r, lines, tab){
  const t = P.totals(lines);
  if(r.year) t.count = new Set(lines.map(l=>l.id)).size;
  const s = r.year ? null : r.status==='draft' ? P.versionOf(r, r.revisionOf) : (r.approvedVersion ? P.versionOf(r, r.approvedVersion) : P.latest(r));
  if(tab==='overview'){
    return `${ledger(t, r.year ? reportSource(r).text : r.status==='finalized' ? `Payslips issued. Salary transfers happen outside APTCORE.` : `Not finalized. These figures can still change.`)}${t.count?PayrollComposition(lines, t):''}
      ${s && s.excluded.length?`<section class="pr-except"><h2>Employees not included <span class="pr-count tnum">${s.excluded.length}</span></h2><ul class="pr-except-list">${s.excluded.map(e=>`<li><span class="medium">${esc(e.name)}</span><span class="pr-dash" aria-hidden="true">—</span><span class="pr-reason">${esc(e.reason)}</span></li>`).join('')}</ul></section>`:''}`;
  }
  if(tab==='register'){
    if(!lines.length) return emptyState('No lines','This version has no employees.','', 'neutral');
    const tid='pay-register', useDt=window.DT&&DT.configs[tid];
    const sorted=lines.slice().sort((a,b)=>a.name.localeCompare(b.name));
    const heads=useDt?DT.th(tid,'employee','Employee')+DT.th(tid,'dept','Department')+DT.th(tid,'gross','Gross','num')+DT.th(tid,'basic','Basic','num')+DT.th(tid,'pf','PF','num')+DT.th(tid,'esi','ESI','num')+DT.th(tid,'tds','TDS','num')+DT.th(tid,'lop','Loss of pay','num')+DT.th(tid,'other','Other deductions','num')+DT.th(tid,'deductions','Deductions','num')+DT.th(tid,'net','Net pay','num')
      :'<th scope="col">Employee</th><th scope="col">Department</th><th scope="col" class="num">Gross</th><th scope="col" class="num">Basic</th><th scope="col" class="num">PF</th><th scope="col" class="num">ESI</th><th scope="col" class="num">TDS</th><th scope="col" class="num">Loss of pay</th><th scope="col" class="num">Other deductions</th><th scope="col" class="num">Deductions</th><th scope="col" class="num">Net pay</th>';
    const body=sorted.map(l=>{
      const cells={
        employee:`<td data-col="employee"><span class="medium">${esc(l.name)}</span>${l.exception?`<div class="xs pay-warn">${esc(l.exception)}</div>`:''}<div class="xs muted">${esc(l.id)}</div></td>`,
        dept:`<td data-col="dept">${esc(l.dept)}</td>`,
        gross:`<td data-col="gross" class="num tnum">${inr(l.gross)}</td>`,
        basic:`<td data-col="basic" class="num tnum">${inr(l.basic)}</td>`,
        pf:`<td data-col="pf" class="num tnum">${inr(l.pf)}</td>`,
        esi:`<td data-col="esi" class="num tnum">${inr(l.esi)}</td>`,
        tds:`<td data-col="tds" class="num tnum">${inr(l.tds)}</td>`,
        lop:`<td data-col="lop" class="num tnum">${inr(l.lop)}</td>`,
        other:`<td data-col="other" class="num tnum">${inr(l.adjDed||0)}</td>`,
        deductions:`<td data-col="deductions" class="num tnum">${inr(l.deductions)}</td>`,
        net:`<td data-col="net" class="num tnum medium">${inr(l.net)}</td>`
      };
      if(!useDt) return `<tr>${Object.values(cells).join('')}</tr>`;
      const rsv=DT.resolve(tid); return `<tr>${rsv.layout.order.map(id=>rsv.layout.visible[id]===false?'':(cells[id]||'')).join('')}</tr>`;
    }).join('');
    const footCells={ employee:'', dept:'', gross:inr(t.gross), basic:inr(t.basic), pf:inr(t.pf), esi:inr(t.esi), tds:inr(t.tds), lop:inr(t.lop), other:inr(t.adjDed), deductions:inr(t.deductions), net:inr(t.net) };
    const foot=useDt?(function(){
      const rsv=DT.resolve(tid); const vis=rsv.layout.order.filter(id=>rsv.layout.visible[id]!==false);
      const labelSpan=Math.min(2, vis.filter(id=>id==='employee'||id==='dept').length)||1;
      return `<tr><td class="medium" colspan="${labelSpan}">Total</td>${vis.filter(id=>id!=='employee'&&id!=='dept').map(id=>`<td class="num tnum" data-col="${id}">${footCells[id]||''}</td>`).join('')}</tr>`;
    })():`<tr><td class="medium" colspan="2">Total</td><td class="num tnum">${inr(t.gross)}</td><td class="num tnum">${inr(t.basic)}</td><td class="num tnum">${inr(t.pf)}</td><td class="num tnum">${inr(t.esi)}</td><td class="num tnum">${inr(t.tds)}</td><td class="num tnum">${inr(t.lop)}</td><td class="num tnum">${inr(t.adjDed)}</td><td class="num tnum">${inr(t.deductions)}</td><td class="num tnum">${inr(t.net)}</td></tr>`;
    return `${useDt?`<div style="padding:0 0 8px">${DT.toolbar(tid)}</div>`:''}${useDt?DT.wrapOpen(tid):'<div class="tbl-wrap"><table class="tbl">'}${`<caption class="sr-only">Salary register for ${esc(runTitle(r))}</caption><thead><tr>${heads}</tr></thead><tbody>${body}</tbody><tfoot>${foot}</tfoot>`}${useDt?DT.wrapClose():'</table></div>'}`;
  }
  if(tab==='statutory'){
    const rows = [
      ['Provident fund, employee', t.pf], ['Provident fund, employer', t.erPf],
      ['ESI, employee', t.esi], ['ESI, employer', t.erEsi], ['TDS', t.tds]
    ];
    return `<p class="pr-note">Amounts calculated on this run. Filing and deposit stay “Not recorded” because APTCORE doesn’t track them.</p>
      <div class="tbl-wrap"><table class="tbl"><caption class="sr-only">Statutory amounts for ${esc(runTitle(r))}</caption><thead><tr><th scope="col">Component</th><th scope="col" class="num">Calculated</th><th scope="col">Filing</th><th scope="col">Deposit</th></tr></thead><tbody>
      ${rows.map(x=>`<tr><td class="medium">${esc(x[0])}</td><td class="num tnum">${inr(x[1])}</td><td class="muted">Not recorded</td><td class="muted">Not recorded</td></tr>`).join('')}
      </tbody><tfoot><tr><td class="medium">Total statutory</td><td class="num tnum">${inr(t.pf+t.erPf+t.esi+t.erEsi+t.tds)}</td><td></td><td></td></tr></tfoot></table></div>`;
  }
  if(tab==='departments'){
    const rows = deptRows(lines);
    if(!rows.length) return emptyState('No department totals','This version has no employees.','', 'neutral');
    const sumNet = rows.reduce((a,x)=>a+x.net, 0);
    return `<div class="pr-lead"><h2>Net pay by department</h2><ol class="pr-rank">${rows.map(x=>{
        const pct = sumNet>0 ? (x.net/sumNet)*100 : 0;
        return `<li><span class="pr-rank-lab"><span class="medium">${esc(x.dept)}</span><span class="xs muted">${plural(x.n,'employee')}</span></span><span class="pr-track" aria-hidden="true"><span style="width:${pct.toFixed(1)}%"></span></span><span class="pr-rank-amt tnum">${inr(x.net)} <span class="pr-pct">${Math.round(pct)}%</span></span></li>`;
      }).join('')}</ol></div>
      <div class="tbl-wrap"><table class="tbl"><caption class="sr-only">Payroll by department</caption><thead><tr><th scope="col">Department</th><th scope="col" class="num">Employees</th><th scope="col" class="num">Gross</th><th scope="col" class="num">Net pay</th><th scope="col" class="num">Share of net</th></tr></thead><tbody>
      ${rows.map(x=>`<tr><td class="medium">${esc(x.dept)}</td><td class="num tnum">${x.n}</td><td class="num tnum">${inr(x.gross)}</td><td class="num tnum medium">${inr(x.net)}</td><td class="num tnum">${sumNet>0?Math.round(x.net/sumNet*100):0}%</td></tr>`).join('')}
      </tbody></table></div>`;
  }
  const trendRuns = r.year ? r.runs : pdb().runs;
  const fin = trendRuns.filter(x=>x.status==='finalized').sort((a,b)=>a.month.localeCompare(b.month) || a.group.localeCompare(b.group));
  const months = [...new Set(fin.map(x=>x.month))];
  const byMonth = months.map(m=>{ const rs = fin.filter(x=>x.month===m); return { m, runs:rs, net:rs.reduce((a,x)=>a+P.totals(P.linesOf(x)).net, 0), n:rs.reduce((a,x)=>a+P.linesOf(x).length, 0) }; });
  const max = Math.max(1, ...byMonth.map(x=>x.net));
  return `${byMonth.length>=2?`<div class="pr-lead"><h2>Net pay by month, finalized runs</h2><ol class="pr-rank">${byMonth.map(x=>`<li><span class="pr-rank-lab"><span class="medium">${esc(P.monthLabel(x.m))}</span><span class="xs muted">${x.runs.map(y=>esc(groupName(y.group))).join(' + ')} · ${plural(x.n,'employee')}</span></span><span class="pr-track" aria-hidden="true"><span style="width:${(x.net/max*100).toFixed(1)}%"></span></span><span class="pr-rank-amt tnum">${inr(x.net)}</span></li>`).join('')}</ol></div>`:'<p class="pr-empty">Trends need at least two months of finalized payroll.</p>'}
    <p class="pr-note">Only finalized runs count, so a month is never counted twice or before its figures are locked.</p>
    <div class="tbl-wrap"><table class="tbl"><caption class="sr-only">Pay runs over time</caption><thead><tr><th scope="col">Period</th><th scope="col">Group</th><th scope="col">Stage</th><th scope="col" class="num">Net pay</th><th scope="col">In trend</th></tr></thead><tbody>
    ${trendRuns.slice().sort((a,b)=>a.month.localeCompare(b.month) || a.group.localeCompare(b.group)).map(x=>{ const ln = reportLines(x), inn = x.status==='finalized'; return `<tr><td>${esc(x.label)}</td><td>${esc(groupName(x.group))}</td><td>${payBadge(x.status)}</td><td class="num tnum">${ln.length?inr(P.totals(ln).net):'<span class="muted">—</span>'}</td><td>${inn?'Yes':'No'}</td></tr>`; }).join('')}
    </tbody><tfoot><tr><td class="medium" colspan="3">Finalized total</td><td class="num tnum medium">${inr(byMonth.reduce((a,x)=>a+x.net,0))}</td><td></td></tr></tfoot></table></div>`;
}

/* ---------- activity ---------- */
const PAY_LOG_TYPES = [['all','All activity'],['runs','Drafts and revisions'],['changes','Salary changes'],['decisions','Submissions and decisions'],['final','Finalization and payslips'],['settings','Settings']];
function logType(a){
  if(/Draft|Revision/.test(a)) return 'runs';
  if(/Salary change/.test(a)) return 'changes';
  if(/Submitted|Resubmitted|Approved|Sent back/.test(a)) return 'decisions';
  if(/Finalized|Payslip/.test(a)) return 'final';
  if(/Setting|Report/.test(a)) return 'settings';
  return 'all';
}
function vPayActivity(){
  if(!can('view')) return denied('Payroll activity');
  const db = pdb(), f = S.ui.pay;
  const check = P.verifyLog(db);
  const list = (db.log||[]).filter(e=>(!f.lr || f.lr==='all' || e.run===f.lr) && (!f.lp || f.lp==='all' || e.who===f.lp) && (!f.lt || f.lt==='all' || logType(e.action)===f.lt)).slice().reverse();
  const runs = [...new Set((db.log||[]).map(e=>e.run).filter(Boolean))];
  const people = [...new Set((db.log||[]).map(e=>e.who))];
  return `<div class="page">
    ${pageHead('Payroll activity', 'Every change to pay runs, payslips and settings, in order. Entries can’t be edited.', actingAs())}
    ${check.ok ? `<p class="pay-integrity">${ic('shield',16,2)}<span><b>Log verified.</b> ${plural(check.count,'entry','entries')}, each linked to the one before. None were changed after recording.</span></p>`
      : alertBox('danger','alert', `<b>Entry ${check.brokenAt} doesn’t match its record</b><span>The activity log was changed outside APTCORE. Treat entries from #${check.brokenAt} on as unreliable and contact your administrator.</span>`)}
    <section class="card">
      <div class="toolbar" style="padding-top:16px">
        ${paySelect('pay-lr','ui.pay.lr', f.lr||'all', [['all','All pay runs'], ...runs.map(id=>{ const r = P.run(db,id); return [id, r?runTitle(r):id]; })], { aria:'Pay run', style:'width:auto' })}
        ${paySelect('pay-lp','ui.pay.lp', f.lp||'all', [['all','Everyone'], ...people.map(id=>[id, who(id)])], { aria:'Person', style:'width:auto' })}
        ${paySelect('pay-lt','ui.pay.lt', f.lt||'all', PAY_LOG_TYPES, { aria:'Activity type', style:'width:auto' })}
        <span class="xs muted" aria-live="polite">${plural(list.length,'entry','entries')}</span>
      </div>
      ${list.length?(function(){
        const tid='pay-activity', useDt=window.DT&&DT.configs[tid];
        const heads=useDt?DT.th(tid,'when','When')+DT.th(tid,'who','Who')+DT.th(tid,'action','Action')+DT.th(tid,'run','Pay run')+DT.th(tid,'details','Details')
          :'<th scope="col">When</th><th scope="col">Who</th><th scope="col">Action</th><th scope="col">Pay run</th><th scope="col">Details</th>';
        const body=list.map(e=>{ const r=e.run&&P.run(db,e.run);
          const cells={
            when:td('When', `<span class="small tnum">${fmtDT(e.at)}</span><div class="xs muted">#${e.seq}</div>`, 'pay-rt-main'),
            who:td('Who', `<span class="small">${esc(who(e.who))}</span>`),
            action:td('Action', `<span class="small medium">${esc(e.action)}${e.v?' · v'+e.v:''}</span>`),
            run:td('Pay run', r?`<a class="small" href="${runHref(r.id, e.v>1&&/Resubmitted/.test(e.action)?'compare':'history')}">${esc(runTitle(r))}</a>`:e.run?`<span class="small muted">${esc(e.run)} · deleted</span>`:'<span class="small muted">—</span>'),
            details:td('Details', `<span class="small pay-detail">${esc(e.note||'')}</span>`)
          };
          if(!useDt) return `<tr>${Object.values(cells).join('')}</tr>`;
          const rsv=DT.resolve(tid); return `<tr>${rsv.layout.order.map(id=>rsv.layout.visible[id]===false?'':(cells[id]||'').replace(/^<td/, `<td data-col="${id}"`)).join('')}</tr>`;
        }).join('');
        return `${useDt?`<div style="padding:0 20px">${DT.toolbar(tid)}</div>`:''}${useDt?DT.wrapOpen(tid,'pay-rt'):'<div class="tbl-wrap"><table class="tbl pay-rt">'}${`<caption class="sr-only">Payroll activity</caption><thead><tr>${heads}</tr></thead><tbody>${body}</tbody>`}${useDt?DT.wrapClose():'</table></div>'}`;
      })() : emptyState('No activity matches', 'Try another pay run, person or type.', '', 'neutral')}
    </section>
  </div>`;
}

/* ---------- settings ---------- */
function vPaySettings(){
  if(!can('view')) return denied('Payroll settings');
  const db = pdb(), edit = can('settings');
  const month = '2026-11';
  const approvers = db.users.filter(u=>P.can(u,'review'));
  const hist = ((db.settings||{}).history||[]).slice().reverse();
  const setRow = key => {
    const rule = P.SETTING_RULES[key];
    const cur = P.settingAt(db, key, month);
    const upcoming = ((db.settings||{}).history||[]).filter(h=>h.key===key && h.effectiveFrom>month).sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom));
    return `<li class="pay-set"><div class="grow col gap4"><span class="medium">${esc(rule.label)}</span><span class="small"><span class="tnum">${cur}</span> ${esc(rule.unit)}</span>${upcoming.map(u=>`<span class="xs pay-rev">Changes to ${u.to} from ${esc(P.monthLabel(u.effectiveFrom))}</span>`).join('')}</div>${edit?btn('Change',{ act:'paySetOpen', a:key, cls:'btn-sm', aria:'Change '+rule.label }):''}</li>`;
  };
  return `<div class="page pay-narrow">
    ${pageHead('Payroll settings', edit?'Changes are dated and recorded. Finalized runs keep the settings they used.':'You can view these settings. Payroll makers change them.', actingAs())}
    <section class="card"><div class="card-head"><h2 class="card-title">Approval</h2></div><div class="card-body col gap12">
      <p class="small" style="margin:0">Maker–Checker is required. The person who prepares a run can’t approve it, and each submitted version needs a decision before it can be finalized.</p>
      ${kv([['Approvers', approvers.map(u=>esc(u.name)).join(', ')], ['Assigned by', 'The maker, when submitting']])}
      <ul class="pay-sets">${setRow('approvalLeadDays')}</ul>
    </div></section>
    <section class="card"><div class="card-head"><h2 class="card-title">Calculation defaults</h2></div><div class="card-body"><ul class="pay-sets">${setRow('defaultWorkingDays')}${setRow('unusualPct')}</ul></div></section>
    <section class="card"><div class="card-head"><h2 class="card-title">Employee groups</h2></div><div class="card-body">
      <ul class="pay-sets">${db.groups.map(g=>`<li class="pay-set"><div class="grow col gap4"><span class="medium">${esc(g.name)}</span><span class="small muted">${plural(db.employees.filter(e=>e.group===g.id).length,'employee')} · one pay run per month · pay date defaults to the last day of the month</span></div></li>`).join('')}</ul>
    </div></section>
    <section class="card"><div class="card-head"><h2 class="card-title">Salary and statutory rules</h2>${badge(P.CALC_VERSION,'neutral','nodot')}</div><div class="card-body col gap12">
      <ul class="pay-rules">
        <li><span class="medium">Loss of pay</span><span class="small muted">Monthly gross ÷ working days × loss-of-pay days</span></li>
        <li><span class="medium">Provident fund</span><span class="small muted">12% of basic, capped at ₹15,000 basic. Employer matches.</span></li>
        <li><span class="medium">ESI</span><span class="small muted">0.75% employee and 3.25% employer when gross after loss of pay is ₹21,000 or less</span></li>
        <li><span class="medium">TDS</span><span class="small muted">Fixed monthly amount from the salary structure</span></li>
        <li><span class="medium">One-off changes</span><span class="small muted">Added to gross or deductions. Don’t change PF, ESI or TDS.</span></li>
      </ul>
      <p class="xs muted" style="margin:0">These rules can’t be edited in APTCORE yet. Changing them needs the payroll owner’s approval.</p>
    </div></section>
    <section class="card"><div class="card-head"><h2 class="card-title">Change history</h2></div>
      ${hist.length?`<div class="tbl-wrap"><table class="tbl pay-rt"><thead><tr><th scope="col">Setting</th><th scope="col">Change</th><th scope="col">Effective from</th><th scope="col">Reason</th><th scope="col">Changed by</th></tr></thead><tbody>${hist.map(h=>`<tr>${td('Setting', `<span class="medium">${esc(P.SETTING_RULES[h.key].label)}</span>`, 'pay-rt-main')}${td('Change', `<span class="tnum">${h.from} → ${h.to}</span>`)}${td('Effective from', esc(P.monthLabel(h.effectiveFrom)))}${td('Reason', `<span class="small">${esc(h.reason)}</span>`)}${td('Changed by', `<span class="small">${esc(who(h.by))}</span><div class="xs muted">${fmtDT(h.at)}</div>`)}</tr>`).join('')}</tbody></table></div>`
        : '<div class="card-body"><p class="small muted" style="margin:0">No changes yet.</p></div>'}
    </section>
  </div>`;
}
function mPaySetting(m){
  const rule = P.SETTING_RULES[m.key];
  return `${head('Change '+esc(rule.label.toLowerCase()), 'Recorded in the change history')}
    <div class="modal-body">
      <div class="form-grid">
        ${field('New value', inp('pay-sv','ui.modal.value', m.value, { type:'number', min:rule.min, max:rule.max, attrs:'data-num inputmode="numeric"' }), { for:'pay-sv', req:true, help:`${rule.unit} · ${rule.min}–${rule.max}` })}
        ${field('Effective from', paySelect('pay-sf','ui.modal.from', m.from, payMonths().filter(x=>x>='2026-11').map(x=>[x, P.monthLabel(x)])), { for:'pay-sf', req:true, help:'Runs already submitted keep their values.' })}
      </div>
      ${field('Reason', ta('pay-sr','ui.modal.reason', m.reason||'', { rows:2, ph:'Agreed with the finance controller on 15 Nov.', err:m.err }), { for:'pay-sr', req:true, err:m.err||'' })}
    </div>
    <div class="modal-foot">${btn('Cancel',{ act:'closeModal' })}<span class="grow"></span>${btn('Save change',{ act:'paySetSave', cls:'btn-primary' })}</div>`;
}
function mPayAdj(m){
  const emp = P.employee(pdb(), m.emp);
  const f = m.f, e = m.errs||{};
  return `${head('Add a salary change', esc(emp?emp.name:''))}
    <div class="modal-body">
      <fieldset class="fieldset"><legend>Type</legend><div class="radio-cards">
        ${[['bonus','Bonus','Adds to gross pay'],['allowance','Allowance','Adds to gross pay'],['deduction','Deduction','Recovers an amount']].map(([v,l,h])=>`<label class="radio-card"><input type="radio" name="pay-ak" value="${v}" data-model="ui.modal.f.kind" ${f.kind===v?'checked':''}><span class="col gap4"><span class="medium">${l}</span><span class="xs muted">${h}</span></span></label>`).join('')}
      </div></fieldset>
      <div class="form-grid">
        ${field('Description', inp('pay-al','ui.modal.f.label', f.label, { ph:'Q3 performance bonus', err:e.label }), { for:'pay-al', req:true, err:e.label||'' })}
        ${field('Amount (₹)', inp('pay-aa','ui.modal.f.amount', f.amount, { type:'number', min:1, step:1, err:e.amount, attrs:'data-num inputmode="numeric"' }), { for:'pay-aa', req:true, err:e.amount||'' })}
      </div>
      ${field('Reason', ta('pay-ar','ui.modal.f.reason', f.reason, { rows:2, ph:'Approved in the Q3 review on 4 Nov.', err:e.reason }), { for:'pay-ar', req:true, err:e.reason||'', help:'The approver sees this reason.' })}
      ${e.form?alertBox('danger','alert', esc(e.form)):''}
    </div>
    <div class="modal-foot">${btn('Cancel',{ act:'closeModal' })}<span class="grow"></span>${btn('Add change',{ act:'payAdjSave', cls:'btn-primary' })}</div>`;
}
function mPayReturn(m){
  const r = P.run(pdb(), m.id);
  return `${head('Send back for correction', r?esc(runTitle(r))+' · version '+P.latest(r).v:'')}
    <div class="modal-body">
      ${field('What needs fixing', ta('pay-reason','ui.modal.reason', m.reason||'', { rows:4, ph:'Ganesh took 1 day of unpaid leave on 6 Nov. Attendance still shows 0.', err:m.err }), { for:'pay-reason', req:true, err:m.err||'', help:'The maker sees this. Name the employee and the figure.' })}
      <p class="xs muted" style="margin:0">Version ${r?P.latest(r).v:''} is kept as submitted. The maker corrects it in a new version.</p>
    </div>
    <div class="modal-foot">${btn('Cancel',{ act:'closeModal' })}<span class="grow"></span>${btn('Send back',{ act:'payReturnSave', cls:'btn-danger-solid' })}</div>`;
}

function mPayPeriod(m){
  const r = P.run(pdb(), m.id), db = pdb();
  if(!r) return '';
  const dup = P.duplicateRuns(db, m.month, m.group).filter(x=>x.id!==r.id);
  const same = m.month===r.month && m.group===r.group;
  const keepsAdj = m.group===r.group && Object.keys(r.draft.adj||{}).length;
  return `${head(m.groupOnly?'Change employee group?':'Change month or group', esc(r.id)+' · draft')}
    <div class="modal-body col gap12">
      ${m.groupOnly ? `<p>Change <b>${esc(groupName(r.group))}</b> to <b>${esc(groupName(m.group))}</b> for ${esc(r.label)}?</p>` : `
      ${field('Payroll month', paySelect('pay-cm','ui.modal.month', m.month, payMonths().map(x=>[x, P.monthLabel(x)])), { for:'pay-cm', req:true })}
      ${field('Employee group', paySelect('pay-cg','ui.modal.group', m.group, P.runGroups(db).map(g=>[g.id, g.name])), { for:'pay-cg', req:true })}`}
      ${dup.length ? alertBox('danger','alert', `<b>${esc(P.monthLabel(m.month))} · ${esc(groupName(dup[0].group))} already has a pay run.</b><span>${esc(dup[0].id)} is ${esc(P.STATUS[dup[0].status][0].toLowerCase())}. Open it instead, or choose another month.</span><div><a class="btn btn-xs" href="${runHref(dup[0].id)}">Open ${esc(dup[0].id)}</a></div>`)
        : same ? '' : m.group!==r.group ? alertBox('warning','alert', `<b>This will reset the draft.</b><span>Employees will be selected again for the new group. Manual selections, exclusions, attendance overrides and one-off salary changes will be cleared.</span><span>The run ID will change. Working days will reset to the monthly default and the pay date to ${fmtD(P.monthEnd(m.month))}.</span>`)
        : alertBox('info','info', `<span>This draft gets a new run ID. Working days reset to the monthly default and the pay date to ${fmtD(P.monthEnd(m.month))}. Attendance overrides are cleared.${keepsAdj?' One-off salary changes are kept.':''}</span>`)}
      ${m.err?`<p class="err" role="alert">${esc(m.err)}</p>`:''}
    </div>
    <div class="modal-foot">${btn('Cancel',{ act:'closeModal' })}<span class="grow"></span>${btn(m.groupOnly?'Change group':'Change period',{ act:'payPeriodSave', cls:'btn-primary', disabled: !!(dup.length||same) })}</div>`;
}

/* ---------- actions ---------- */
function curRun(){ return P.run(pdb(), S.ui.pay.cur); }
ACT.payExpandActions = () => { S.ui.pay.showAllActions=!S.ui.pay.showAllActions; render(); };
ACT.payClear = () => { Object.assign(S.ui.pay, { period:'all', q:'', group:'all', status:'all' }); render(); };
ACT.payCreate = () => {
  const f = newForm(); f.tried = true;
  const dim = P.daysInMonth(f.month);
  if(!Number.isInteger(+f.wd) || +f.wd<1 || +f.wd>dim || !f.pd || f.pd<f.month+'-01'){ render(); const el = document.querySelector('.pay-form [aria-invalid="true"]'); if(el) el.focus(); return; }
  let r;
  if(payTry(()=>{ r = P.createRun(pdb(), me(), { month:f.month, group:f.group, workingDays:+f.wd, payDate:f.pd }); })){
    S.ui.pay.newf = null;
    toast('Draft created · '+r.id, 'success');
    go(runHref(r.id));
  }
};
ACT.payLopEdit = id => {
  S.ui.pay.lopEdit = S.ui.pay.lopEdit || {};
  S.ui.pay.lopEdit[id] = true;
  render();
  const el = document.getElementById('pay-lop-'+id); if(el) el.focus();
};
ACT.payStep = n => {
  const r = curRun(); if(!r) return;
  S.ui.pay.focus = null; S.ui.pay.subErr = '';
  if(payTry(()=>P.setStep(pdb(), me(), r.id, n))){ render(); window.scrollTo(0,0); const h = document.querySelector('.pay-step-h h2'); if(h){ h.setAttribute('tabindex','-1'); h.focus({ preventScroll:true }); } }
};
ACT.payFix = (step, emp) => {
  const r = curRun(); if(!r) return;
  if(!payTry(()=>P.setStep(pdb(), me(), r.id, step))) return;
  if(+step===2 && emp){
    resetRoster();
    S.ui.pay.rosterPage = Math.floor(rosterView(r).filtered.findIndex(x=>x.emp.id===emp)/10)+1;
  }
  S.ui.pay.focus = emp || null;
  render();
  const row = emp && document.getElementById('pay-row-'+emp);
  if(row){ row.scrollIntoView({ block:'center' }); const f = row.querySelector('input:not([disabled]),button'); if(f) f.focus({ preventScroll:true }); }
  else window.scrollTo(0,0);
};
ACT.payRosterTab = name => { S.ui.pay.rosterTab=name; S.ui.pay.rosterPage=1; render(); };
ACT.payRosterReset = () => { resetRoster(); render(); };
ACT.payRosterPage = n => { S.ui.pay.rosterPage=+n; render(); document.querySelector('.roster-tabs')?.scrollIntoView({block:'nearest'}); };
ACT.paySelectEligible = on => {
  const r=curRun(); if(!r) return;
  const rows=rosterView(r).rows.filter(bulkEligible);
  payTry(()=>rows.forEach(x=>P.setSelected(pdb(),me(),r.id,x.emp.id,on==='1')));
  render();
};
ACT.payAdjOpen = emp => { openModal({ type:'payadj', emp, f:{ kind:'bonus', label:'', amount:'', reason:'' }, errs:{} }); };
ACT.payAdjSave = () => {
  const m = S.ui.modal, r = curRun(); if(!m || !r) return;
  const f = m.f, e = {};
  if(!String(f.label||'').trim()) e.label = 'Enter a description.';
  if(!(Math.round(+f.amount)>0)) e.amount = 'Enter an amount greater than zero.';
  if(String(f.reason||'').trim().length<5) e.reason = 'Enter the reason for this change.';
  m.errs = e;
  if(Object.keys(e).length){ render(); const el = document.querySelector('.modal [aria-invalid="true"]'); if(el) el.focus(); return; }
  try{ P.addAdjustment(pdb(), me(), r.id, m.emp, f); }
  catch(err){ if(err.code){ m.errs = { form:err.message }; render(); return; } throw err; }
  S.ui.modal = null; toast('Salary change added','success'); render();
};
ACT.payAdjRemove = (emp, id) => {
  const r = curRun(); if(!r) return;
  const a = (r.draft.adj[emp]||[]).find(x=>x.id===id); if(!a) return;
  confirmBox('Remove “'+a.label+'”?', `${esc(inr(a.amount))} for ${esc(P.employee(pdb(),emp).name)} will be removed from this draft. The removal is recorded in the activity log.`, 'Remove change', 'danger', () => {
    payTry(()=>P.removeAdjustment(pdb(), me(), r.id, emp, id));
  });
};
ACT.payPeriodOpen = id => { const r = P.run(pdb(), id); if(r) openModal({ type:'payperiod', id, month:r.month, group:r.group, err:'' }); };
ACT.payPeriodSave = () => {
  const m = S.ui.modal; if(!m || m.type!=='payperiod') return;
  let r;
  try{ r = P.changePeriod(pdb(), me(), m.id, { month:m.month, group:m.group }); }
  catch(e){ if(e.code){ m.err = e.message; render(); return; } throw e; }
  S.ui.modal = null; S.ui.pay.cur = r.id;
  resetRoster();
  Object.assign(S.ui.pay, { ack:false, focus:null, lopEdit:{} });
  toast('Now '+runTitle(r)+' · check working days and pay date', 'success');
  go(runHref(r.id));
};
ACT.payDelete = id => {
  const r = P.run(pdb(), id); if(!r) return;
  confirmBox('Delete draft '+r.id+'?', `${esc(runTitle(r))} and its selections will be removed. This can’t be undone.`, 'Delete draft', 'danger', () => {
    if(payTry(()=>P.deleteDraft(pdb(), me(), id))){ toast('Draft deleted','info'); go('#/payroll'); }
  });
};
ACT.paySubmit = id => {
  const r = P.run(pdb(), id); if(!r) return;
  const db = pdb(), v = P.validate(db, r), f = S.ui.pay;
  if(v.critical.length){ toast(`Fix ${plural(v.critical.length,'critical error')} before submitting.`, 'warning'); ACT.payStep(5); return; }
  if(v.warnings.length && !f.ack){ f.subErr = 'ack'; render(); const el = document.getElementById('pay-ack'); if(el) el.focus(); return; }
  if(!f.rev){ toast('Choose an approver.','warning'); return; }
  const nextV = r.versions.length+1;
  const due = P.dueDate(db,r);
  const summary = `<span class="pay-confirm">
    <span class="pay-confirm-total">${esc(r.label)} · Net payroll<strong class="tnum">${esc(inr(v.totals.net))}</strong></span>
    <span class="pay-confirm-meta">
      <span>Employee group</span><b>${esc(groupName(r.group))}</b>
      <span>Employees included</span><b>${v.totals.count}</b>
      <span>Approver</span><b>${esc(who(f.rev))}</b>
      <span>Approval due</span><b>${due?fmtD(due):'—'}</b>
    </span>
    <span class="pay-confirm-check">${ic('checkCircle',17,2)}All blocking checks passed</span>
    ${v.warnings.length?`<span class="pay-confirm-check">${ic('checkCircle',17,2)}${plural(v.warnings.length,'warning')} acknowledged</span>`:''}
    <span class="pay-confirm-lock">${ic('lock',18,2)}<span><b>Version ${nextV} will be locked</b>You can’t edit this version after submitting.</span></span>
    <span class="pay-confirm-note">${ic('info',16)}Submitting for approval doesn’t transfer salaries.</span>
  </span>`;
  confirmBox(`Submit version ${nextV} for approval?`, summary, 'Submit for approval', 'info', () => {
    if(payTry(()=>P.submit(db, me(), id, { reviewer:f.rev, comment:f.note, ackWarnings:!!f.ack }))){
      Object.assign(S.ui.pay, { ack:false, note:'', rev:'', subErr:'', tab:'summary', viewV:'' });
      toast(`Version ${nextV} submitted · with ${who(r.reviewer)}`, 'success');
    }
  });
};
ACT.payApprove = (id, v) => {
  const r = P.run(pdb(), id); if(!r) return;
  const s = P.latest(r);
  confirmBox(`Approve version ${s.v}?`, `${esc(runTitle(r))} · ${plural(s.totals.count,'employee')} · net ${esc(inr(s.totals.net))}.<br>A payroll maker can then finalize it. Approving doesn’t pay anyone.`, 'Approve', 'info', () => {
    if(payTry(()=>P.approve(pdb(), me(), id, v))){ S.ui.pay.viewV = ''; toast('Version '+s.v+' approved','success'); }
  });
};
ACT.payReturnOpen = id => openModal({ type:'payreturn', id, reason:'', err:'' });
ACT.payReturnSave = () => {
  const m = S.ui.modal; if(!m) return;
  const r = P.run(pdb(), m.id); if(!r) return;
  const why = String(m.reason||'').trim();
  if(why.length<10){ m.err = 'Explain what needs fixing (at least 10 characters).'; render(); const el = document.getElementById('pay-reason'); if(el) el.focus(); return; }
  try{ P.sendBack(pdb(), me(), m.id, P.latest(r).v, why); }
  catch(e){ if(e.code){ m.err = e.message; render(); return; } throw e; }
  S.ui.modal = null; S.ui.pay.viewV = '';
  toast('Sent back to '+who(P.latest(r).submittedBy), 'warning');
  render();
};
ACT.payRevise = id => {
  const r = P.run(pdb(), id); if(!r) return;
  const s = P.latest(r);
  confirmBox(`Start version ${s.v+1}?`, `You’ll correct a copy of version ${s.v}. Version ${s.v} and its return reason stay in the history unchanged.`, 'Start version '+(s.v+1), 'info', () => {
    if(payTry(()=>P.startRevision(pdb(), me(), id))) toast('Version '+(s.v+1)+' started','success');
  });
};
ACT.payFinalize = id => {
  const r = P.run(pdb(), id); if(!r) return;
  if(!S.ui.pay.finAck){ S.ui.pay.finErr = true; render(); return; }
  const s = P.versionOf(r, r.approvedVersion);
  confirmBox('Finalize and lock '+runTitle(r)+'?', `Version ${s.v} figures will be locked and ${plural(s.lines.length,'payslip')} issued. This can’t be undone.<br>Finalizing doesn’t transfer salary. Your bank transfer happens outside APTCORE.`, 'Finalize and lock', 'info', () => {
    if(payTry(()=>P.finalize(pdb(), me(), id, { confirm:true }))){ S.ui.pay.finAck = false; S.ui.pay.finErr = false; toast('Payroll finalized · '+plural(s.lines.length,'payslip')+' issued','success'); }
  });
};
function lastPayslipEmail(ps){
  return P.payslipEvents(pdb(),ps.id).filter(e=>e.type==='email-demo').pop();
}
ACT.payslipEmail = id => {
  if(!can('payslips.all')) return;
  payTry(()=>{
    const ps=P.getPayslip(pdb(),me(),id);
    openModal({type:'payemail',id,to:P.employee(pdb(),ps.empId)?.email||'',
      message:'Hello '+ps.line.name+',\n\nPlease find your payslip for '+ps.label+' attached.\n\nPayroll team'});
  });
};
function mPayEmail(m){
  const ps=P.getPayslip(pdb(),me(),m.id), last=lastPayslipEmail(ps);
  return `${head('Email payslip',esc(ps.line.name+' / '+ps.empId+' / '+ps.label))}
    <div class="modal-body">
      ${field('Employee email',inp('ps-to','ui.modal.to',m.to,{type:'email',req:true,err:m.err}),{for:'ps-to',req:true,err:m.err,help:'Verify the employee?s address before sharing their payslip.'})}
      ${field('Subject',`<input class="input" id="ps-subject" readonly value="Payslip for ${esc(ps.label)}">`,{for:'ps-subject'})}
      ${field('Message',ta('ps-message','ui.modal.message',m.message,{rows:6}),{for:'ps-message'})}
      <div class="row gap8"><span class="small grow">${esc(ps.id)}.pdf</span>${btn('Download PDF',{act:'payslipDownload',a:ps.id,cls:'btn-xs',icon:'download'})}</div>
      ${last?`<p class="small muted">Last simulated email on ${fmtDT(last.at)} by ${esc(who(last.by))}</p>`:''}
      <p class="small muted">This demo doesn?t deliver email. To send the payslip, download the draft and open it in a compatible mail app.</p>
    </div>
    <div class="modal-foot" style="flex-wrap:wrap">${btn('Cancel',{act:'closeModal'})}<span class="grow"></span>
      ${btn('Download draft (.eml)',{act:'payslipDraft'})}
      ${btn(last?'Simulate resend':'Simulate send',{act:'payslipSend',icon:'send',cls:'btn-primary'})}</div>`;
}
function payslipEmailFile(ps,to,message){
  const encode = bytes => btoa(Array.from(bytes,b=>String.fromCharCode(b)).join('')).replace(/.{76}/g,'$&\r\n');
  const boundary='=_payslip_attachment';
  return ['X-Unsent: 1','To: '+to,'Subject: Payslip for '+ps.label,'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="'+boundary+'"','','--'+boundary,
    'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',
    encode(new TextEncoder().encode(message)),'--'+boundary,'Content-Type: application/pdf',
    'Content-Disposition: attachment; filename="'+ps.id+'.pdf"','Content-Transfer-Encoding: base64','',
    encode(pdfDoc([payslipPdfOps(ps)])),'--'+boundary+'--',''].join('\r\n');
}
function preparePayslipEmail(draft){
  const m=S.ui.modal;
  if(m?.type!=='payemail'||!can('payslips.all')) return;
  const to=m.to.trim();
  if(!/^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(to)||to.length>254){
    m.err='Enter one valid employee email address.';
    render(); document.getElementById('ps-to')?.focus(); return;
  }
  if(!payTry(()=>{
    const ps=P.getPayslip(pdb(),me(),m.id);
    if(draft) payDownload(ps.id+'.eml','message/rfc822',payslipEmailFile(ps,to,m.message));
    P.recordPayslipEvent(pdb(),me(),ps.id,draft?'email-draft':'email-demo');
  })) return;
  S.ui.modal=null;
  toast(draft?'Email draft downloaded':'Email simulated. No email was sent.','success');
  render();
}
ACT.payslipDraft = () => preparePayslipEmail(true);
ACT.payslipSend = () => preparePayslipEmail(false);
ACT.payslipOpen = id => {
  if(!payTry(()=>{ const ps = P.getPayslip(pdb(), me(), id); if(me().empId===ps.empId) P.recordPayslipEvent(pdb(), me(), id, 'viewed'); })) return;
  openModal({ type:'payslip', id });
};
ACT.payslipDownload = id => {
  let ps;
  if(!payTry(()=>{ ps = P.getPayslip(pdb(), me(), id); P.recordPayslipEvent(pdb(), me(), id, 'downloaded'); })) return;
  payDownload(ps.id+'.pdf', 'application/pdf', pdfDoc([payslipPdfOps(ps)]));
  toast('Payslip downloaded as PDF','success'); render();
};
ACT.payslipBulk = runId => {
  const list = P.listPayslips(pdb(), me()).filter(ps=>ps.runId===runId);
  if(!list.length) return;
  if(!payTry(()=>P.recordBulkDownload(pdb(), me(), runId, list.length))) return;
  payDownload('Payslips-'+runId+'.pdf', 'application/pdf', pdfDoc(list.map(payslipPdfOps)));
  toast(plural(list.length,'payslip')+' downloaded in one PDF','success'); render();
};
ACT.payExport = runId => {
  const r = P.run(pdb(), runId) || annualReports().find(x=>x.id===runId); if(!r || !can('reports')) return;
  const lines = reportLines(r);
  const cols = ['id','name','dept','gross','basic','pf','esi','tds','lop','adjDed','deductions','net'];
  const head = ['Employee ID','Name','Department','Gross','Basic','PF','ESI','TDS','Loss of pay','Other deductions','Deductions','Net pay'];
  const csv = [head, ...lines.map(l=>cols.map(c=>l[c]==null?0:l[c]))].map(row=>row.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\r\n');
  P.appendLog(pdb(), me(), { action:'Report exported', run:r.id, note:'Salary register CSV · '+reportSource(r).text });
  payDownload('Salary-register-'+r.id+'.csv', 'text/csv', csv);
  toast('Salary register exported','success'); render();
};
ACT.paySetOpen = key => {
  const month = '2026-12';
  openModal({ type:'paysetting', key, value:P.settingAt(pdb(), key, month), from:month, reason:'', err:'' });
};
ACT.paySetSave = () => {
  const m = S.ui.modal; if(!m) return;
  try{ P.updateSetting(pdb(), me(), m.key, m.value, { effectiveFrom:m.from, reason:m.reason }); }
  catch(e){ if(e.code){ m.err = e.message; render(); return; } throw e; }
  S.ui.modal = null; toast('Setting changed from '+P.monthLabel(m.from),'success'); render();
};

/* ---------- shell wiring ---------- */
function payNavChildren(){
  if(!S || !S.data || !S.data.payroll) return [];
  if(!can('view')) return [['payroll-payslips','My payslips','file']];
  return [
    ['payroll','Overview','cash','payAttention'],
    ['payroll-approvals','Approvals','shield','payInbox'],
    ['payroll-payslips','Payslips','file'],
    ['payroll-reports','Reports','pie'],
    ['payroll-activity','Activity','clock'],
    ['payroll-settings','Settings','settings']
  ];
}
function wirePayrollNav(){
  const sec = NAV_SECTIONS.find(s=>s.id==='performance');
  const item = sec && sec.items.find(i=>i.nest==='payroll' || i.l==='Payroll');
  if(!item) return;
  delete item.k;
  Object.assign(item, { l:'Payroll', i:'cash', nest:'payroll' });
  Object.defineProperty(item, 'children', { get:payNavChildren, configurable:true, enumerable:true });
}
function ensurePayroll(){
  if(!S.data.payroll || S.data.payroll.v!==4) S.data.payroll = P.seed();
  P.seal(S.data.payroll);
  S.settings.payroll = S.settings.payroll || {};
  if(!P.user(S.data.payroll, S.settings.payroll.actor)) S.settings.payroll = { actor:'u-ganesh' };
  const base = { q:'', group:'all', status:'all', reportTab:'overview', reportRun:'', tab:'summary', viewV:'', eq:'', psq:'', psRun:'', lr:'all', lp:'all', lt:'all', cur:'', focus:null, rev:'', note:'', ack:false, finAck:false, newf:null, in:{}, lopEdit:{} };
  S.ui.pay = Object.assign(base, S.ui.pay||{});
  S.ui.nestsOpen = S.ui.nestsOpen || {};
  if(S.ui.nestsOpen.payroll==null) S.ui.nestsOpen.payroll = true;
}
const origFreshState = freshState;
freshState = function(){
  const s = origFreshState();
  s.data.payroll = P.seed();
  s.settings.payroll = { actor:'u-ganesh' };
  s.ui.pay = null;
  s.ui.nestsOpen.payroll = true;
  return s;
};
const origC = C;
C = function(){
  const c = origC();
  if(S.data.payroll){ c.payAttention = myQueue().length; c.payInbox = inboxRuns().length; }
  return c;
};
const origHooks = modelHooks;
modelHooks = function(path, val){
  origHooks(path, val);
  if(path==='ui.pay.reportMode'){
    const current=reportRun();
    if(current){
      const year=current.year||current.month.slice(0,4);
      const runs=reportRuns().filter(x=>x.month.startsWith(year));
      const previous=runs.find(x=>x.id===S.ui.pay.monthlyRun);
      S.ui.pay.reportRun=val==='annual'?'annual-'+year:(previous||runs.find(x=>x.status==='finalized')||runs[0]).id;
    }
  }
  const db = S.data.payroll, r = S.ui.pay && P.run(db, S.ui.pay.cur);
  if(['ui.pay.eq','ui.pay.rosterDept','ui.pay.rosterType','ui.pay.rosterStatus'].includes(path)) S.ui.pay.rosterPage=1;
  if(path==='ui.pay.proposedGroup' && P.periodChangeable(r) && val!==r.group){
    openModal({ type:'payperiod', id:r.id, month:r.month, group:val, groupOnly:true, err:'' });
  }
  if(path.startsWith('ui.pay.in.') && r){
    const [, , , kind, emp] = path.split('.');
    const actor = me();
    payTry(()=>{
      if(kind==='wd') P.setBasics(db, actor, r.id, { workingDays:val });
      else if(kind==='pd') P.setBasics(db, actor, r.id, { payDate:val });
      else if(kind==='sel') P.setSelected(db, actor, r.id, emp, !!val);
      else if(kind==='lop') P.setLop(db, actor, r.id, emp, val);
      else if(kind==='why') P.setLopReason(db, actor, r.id, emp, val);
    });
  }
  if(path==='ui.pay.newf.group' || path==='ui.pay.newf.month'){
    const f = S.ui.pay.newf;
    if(path==='ui.pay.newf.group') f.month = nextOpenMonth(val);
    f.wd = P.settingAt(db, 'defaultWorkingDays', f.month); f.pd = P.monthEnd(f.month); f.tried = false;
  }
  if(path==='ui.pay.ack') S.ui.pay.subErr = '';
  if(path==='ui.pay.finAck') S.ui.pay.finErr = false;
  if(path==='settings.payroll.actor'){
    const u = P.user(db, val);
    if(S.ui.pay._actor===val) return;
    S.ui.pay._actor = val;
    Object.assign(S.ui.pay, { rev:'', ack:false, finAck:false, finErr:false, viewV:'' });
    toast('Acting as '+u.name+' · '+u.roles.map(x=>P.ROLE_LABEL[x]).join(' & '),'info');
  }
};
const origCmdItems = cmdItems;
cmdItems = function(){
  const items = origCmdItems();
  items.push(
    { sec:'Go to', id:'go-payroll', label:'Payroll', icon:'cash', kw:'pay run salary', run:()=>go('#/payroll') },
    { sec:'Go to', id:'go-payroll-approvals', label:'Payroll approvals', icon:'shield', kw:'approve checker inbox', run:()=>go('#/payroll-approvals') },
    { sec:'Go to', id:'go-payroll-payslips', label:'Payslips', icon:'file', kw:'payslip download', run:()=>go('#/payroll-payslips') },
    { sec:'Go to', id:'go-payroll-reports', label:'Payroll reports', icon:'pie', kw:'statutory register trends', run:()=>go('#/payroll-reports') },
    { sec:'Go to', id:'go-payroll-activity', label:'Payroll activity', icon:'clock', kw:'audit history log', run:()=>go('#/payroll-activity') }
  );
  if(S.data.payroll && can('prepare')) items.push({ sec:'Actions', id:'new-pay-run', label:'Create payroll', icon:'plus', kw:'new pay run', run:()=>go('#/payroll-new') });
  return items;
};
const origOnRoute = onRoute;
onRoute = function(){
  const before = ROUTE && ROUTE.params && ROUTE.params.id;
  origOnRoute();
  if(ROUTE.path==='payroll-run'){
    const p = ROUTE.params;
    if(p.id!==before){ Object.assign(S.ui.pay, { viewV:'', focus:null, ack:false, note:'', rev:'', subErr:'', finAck:false, finErr:false, eq:'' }); }
    S.ui.pay.tab = PAY_RUN_TABS.some(([k])=>k===p.tab) ? p.tab : (p.id!==before ? 'summary' : S.ui.pay.tab);
    render();
  }
};

/* Arrow keys move between tabs in both tab lists. */
document.addEventListener('keydown', e => {
  const tab = e.target.closest && e.target.closest('#pr-tabs [role="tab"], #pay-tabs [role="tab"]');
  if(!tab || !['ArrowRight','ArrowLeft','Home','End'].includes(e.key)) return;
  const tabs = [...tab.parentElement.querySelectorAll('[role="tab"]')];
  const i = tabs.indexOf(tab);
  const n = e.key==='ArrowRight' ? (i+1)%tabs.length : e.key==='ArrowLeft' ? (i-1+tabs.length)%tabs.length : e.key==='Home' ? 0 : tabs.length-1;
  e.preventDefault();
  const id = tabs[n].id;
  ACT.setModel(tabs[n].getAttribute('data-a'), tabs[n].getAttribute('data-b'));
  const el = document.getElementById(id);
  if(el){ el.focus(); el.scrollIntoView({ block:'nearest', inline:'nearest' }); }
});

ensurePayroll();
wirePayrollNav();
Object.assign(META, {
  payroll:['Payroll','Overview'], 'payroll-new':['Payroll','Create payroll'], 'payroll-run':['Payroll','Pay run'],
  'payroll-approvals':['Payroll','Approvals'], 'payroll-payslips':['Payroll','Payslips'], 'payroll-reports':['Payroll','Reports'],
  'payroll-activity':['Payroll','Activity'], 'payroll-settings':['Payroll','Settings']
});
Object.assign(VIEWS, {
  payroll:vPayroll, 'payroll-new':vPayNew, 'payroll-run':vPayRun, 'payroll-approvals':vPayApprovals,
  'payroll-payslips':vPayPayslips, 'payroll-reports':vPayReports, 'payroll-activity':vPayActivity, 'payroll-settings':vPaySettings
});
Object.assign(MODALS, { payemail:mPayEmail, payslip:mPayslip, paysetting:mPaySetting, payadj:mPayAdj, payreturn:mPayReturn, payperiod:mPayPeriod });
Object.assign(MODAL_SIZE, { payemail:'', payslip:'lg', payadj:'', paysetting:'', payreturn:'', payperiod:'' });
if((location.hash||'').indexOf('#/payroll')===0) onRoute();
else render();
