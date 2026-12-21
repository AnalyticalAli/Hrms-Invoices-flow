/**
 * Pass 3: fix library syntax, tbAction extensions, edit modal, email RBAC, persistence hooks.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'index.html');
let html = fs.readFileSync(file, 'utf8');
const m3 = '/* APTCORE-INVOICE-IMPROVEMENTS-P3 */';
if (html.includes(m3)) {
  console.log('Pass 3 already applied');
  process.exit(0);
}

function mustReplace(label, from, to) {
  if (!html.includes(from)) {
    console.error('FAILED:', label);
    console.error(from.slice(0, 160));
    process.exit(1);
  }
  html = html.replace(from, to);
  console.log('OK:', label);
}

/* Fix library ternary close: `}; -> `; */
mustReplace(
  'library syntax',
  `</div>\`};`,
  `</div>\`;`
);

/* ---------- tbAction: save-config fields, delete, logo, cancel, dup, persist ---------- */
mustReplace(
  'save-config handler',
  `else if(cmd==='save-config'){if(TB.role==='HR'&&!TB.perms.customize){toast('Template customization access is disabled for HR','warning');return;}const c=tbConfig(t);const get=id=>document.getElementById('tb-'+id);const val=(id,old)=>get(id)?.value??old;t.name=String(val('cfg-name',t.name)).trim()||t.name;c.invoiceLabel=val('cfg-label',c.invoiceLabel);c.companyName=val('cfg-company',c.companyName);c.logoText=val('cfg-logo',c.logoText);c.companyEmail=val('cfg-email',c.companyEmail);c.companyPhone=val('cfg-phone',c.companyPhone);c.invoicePrefix=val('cfg-prefix',c.invoicePrefix);c.paymentTerms=val('cfg-terms',c.paymentTerms);c.currency=val('cfg-currency',c.currency);c.accent=get('cfg-accent')?.value||c.accent;c.notes=get('cfg-notes')?.value??c.notes;c.footer=get('cfg-footer')?.value??c.footer;for(const k of ['showConsultant','showPO','showServicePeriod','showTax','showSignature']){const el=document.querySelector(\`[data-tbconfig="\${k}"]\`);if(el)c[k]=el.checked;}toast('Template settings saved in this prototype','success');}`,
  `else if(cmd==='save-config'){if(TB.role==='HR'&&!TB.perms.customize){toast('Template customization access is disabled for HR','warning');return;}const c=tbConfig(t);const get=id=>document.getElementById('tb-'+id);const val=(id,old)=>get(id)?.value??old;t.name=String(val('cfg-name',t.name)).trim()||t.name;c.invoiceLabel=val('cfg-label',c.invoiceLabel);c.companyName=val('cfg-company',c.companyName);c.companyAddress=val('cfg-address',c.companyAddress||'');c.logoText=val('cfg-logo',c.logoText);c.companyEmail=val('cfg-email',c.companyEmail);c.companyPhone=val('cfg-phone',c.companyPhone);c.invoicePrefix=val('cfg-prefix',c.invoicePrefix);c.paymentTerms=val('cfg-terms',c.paymentTerms);c.currency=val('cfg-currency',c.currency);c.accent=get('cfg-accent')?.value||c.accent;c.notes=get('cfg-notes')?.value??c.notes;c.footer=get('cfg-footer')?.value??c.footer;c.paymentInstructions=get('cfg-payinst')?.value??c.paymentInstructions;const ek=val('cfg-entity',t.entityKey||'');if(ek && TB.templates.some(x=>x.id!==t.id && x.entityKey===ek && x.status==='Published')){toast('Another published template is already linked to that entity. Archive or unlink it first.','warning');}t.entityKey=ek||null;t.entity=ek?(ENTITIES[ek]?.short+' entity'):(t.entity||'Unassigned');for(const k of ['showConsultant','showPO','showServicePeriod','showTax','showSignature']){const el=document.querySelector(\`[data-tbconfig="\${k}"]\`);if(el)c[k]=el.checked;}saveTB();toast('Template settings saved — live invoices keep prior snapshots','success');}`
);

mustReplace(
  'publish saveTB',
  `else if(cmd==='publish'){if(TB.role==='HR'&&!TB.perms.customize){toast('Only authorized users can publish templates','warning');return;}const nm=document.getElementById('tb-pub-name')?.value;if(nm)t.name=nm.trim()||t.name;t.version=(t.version||1)+1;t.status='Published';TB.history.unshift({templateId:t.id,version:t.version,name:t.name,status:'Published',date:new Date().toLocaleString(),notes:'Published snapshot',elements:JSON.parse(JSON.stringify(t.elements))});toast('Template version published in this prototype','success');}`,
  `else if(cmd==='publish'){if(TB.role==='HR'&&!TB.perms.customize){toast('Only authorized users can publish templates','warning');return;}const nm=document.getElementById('tb-pub-name')?.value;if(nm)t.name=nm.trim()||t.name;t.version=(t.version||1)+1;t.status='Published';const cfg=JSON.parse(JSON.stringify(tbConfig(t)));TB.history.unshift({templateId:t.id,version:t.version,name:t.name,status:'Published',date:new Date().toLocaleString(),notes:'Published snapshot',elements:JSON.parse(JSON.stringify(t.elements)),config:cfg});saveTB();toast('Template version published. New invoices will use this branding.','success');}`
);

mustReplace(
  'create saveTB',
  `else if(cmd==='create'){if(TB.role==='HR'&&!TB.perms.customize){toast('Template customization access is disabled for HR','warning');return;}tbCheckpoint();const id='tpl-'+Date.now();TB.templates.push({id,name:'New invoice template',entity:'All entities',status:'Draft',version:1,description:'Custom template',assign:'Unassigned',elements:[{id:'n-'+Date.now(),type:'text',x:48,y:48,w:350,h:42,text:'YOUR COMPANY NAME',size:22,bold:true,color:'#263b50'},{id:'n2-'+Date.now(),type:'text',x:48,y:130,w:500,h:80,text:'Invoice to: {{client_name}}\\nInvoice number: {{invoice_number}}',size:13,bold:false,color:'#333333'}]});TB.selected=id;TB.tab='designer';TB.selectedEl='';}`,
  `else if(cmd==='create'){if(TB.role==='HR'&&!TB.perms.customize){toast('Template customization access is disabled for HR','warning');return;}tbCheckpoint();const id='tpl-'+Date.now();const neu={id,name:'New invoice template',entityKey:null,entity:'Unassigned',status:'Draft',version:1,description:'Custom template',assign:'Unassigned',elements:[{id:'n-'+Date.now(),type:'text',x:48,y:48,w:350,h:42,text:'YOUR COMPANY NAME',size:22,bold:true,color:'#263b50'},{id:'n2-'+Date.now(),type:'text',x:48,y:130,w:500,h:80,text:'Invoice to: {{client_name}}\\nInvoice number: {{invoice_number}}',size:13,bold:false,color:'#333333'}]};tbConfig(neu);TB.templates.push(neu);TB.selected=id;TB.tab='designer';TB.selectedEl='';saveTB();}`
);

/* Insert new commands before render() at end of tbAction */
mustReplace(
  'tbAction new cmds + save',
  `else if(cmd==='save-permissions'){toast('HR permission settings saved in this prototype','success');}
 render();
};`,
  `else if(cmd==='save-permissions'){saveTB();toast('HR permission settings saved — create/send/payment gates now follow these toggles','success');}
 else if(cmd==='cancel-edit'){TB.tab='library';toast('Changes discarded if not saved','info');}
 else if(cmd==='remove-logo'){const c=tbConfig(t);c.logoUrl='';c.logoName='';c.logoMime='';saveTB();toast('Logo removed','info');}
 else if(cmd==='dup'){if(TB.role==='HR'&&!TB.perms.customize){toast('Template customization access is disabled for HR','warning');return;}const src=TB.templates.find(x=>x.id===arg)||t;tbCheckpoint();const copy=JSON.parse(JSON.stringify(src));copy.id='tpl-'+Date.now();copy.name=src.name+' copy';copy.status='Draft';copy.version=1;copy.entityKey=null;copy.entity='Unassigned';copy.elements=(copy.elements||[]).map(e=>({...e,id:'e-'+Date.now()+'-'+Math.random().toString(36).slice(2,6)}));TB.templates.push(copy);TB.selected=copy.id;TB.tab='designer';saveTB();}
 else if(cmd==='delete'){if(TB.role==='HR'&&!TB.perms.customize){toast('Template management access is disabled for HR','warning');return;}const x=TB.templates.find(x=>x.id===arg);if(!x)return;if(TB.templates.length<=1){toast('Keep at least one template in the library.','warning');return;}confirmBox('Delete '+x.name+'?','This removes the template from the library. Invoices already generated keep their branding snapshot.','Delete template','danger',()=>{TB.templates=TB.templates.filter(y=>y.id!==x.id);TB.history=TB.history.filter(h=>h.templateId!==x.id);if(TB.selected===x.id)TB.selected=TB.templates[0]?.id||'';TB.tab='library';saveTB();toast('Template deleted','info');});return;}
 ${m3}
 render(); saveTB();
};`
);

/* Logo pick action + file change */
mustReplace(
  'file change handler for logo',
  `if(el.type==='file' && el.dataset.vd){ vdAccept(el.files && el.files[0], el.dataset.vd); el.value = ''; return; }`,
  `if(el.type==='file' && el.dataset.vd){ vdAccept(el.files && el.files[0], el.dataset.vd); el.value = ''; return; }
  if(el.id==='tb-logo-file'){ const t=tbCurrent(); const errEl=document.getElementById('tb-logo-err'); const file=el.files&&el.files[0]; el.value=''; if(!t||!file) return; Promise.resolve(tbAcceptLogo(file,t)).then(res=>{ if(!res.ok){ if(errEl){ errEl.hidden=false; errEl.textContent=res.err; } toast(res.err,'danger'); return; } if(errEl){ errEl.hidden=true; errEl.textContent=''; } saveTB(); toast('Logo uploaded','success'); render(); }); return; }`
);

mustReplace(
  'ACT click wiring note - add tbLogoPick near ACT.tbAction is enough via ACT map',
  `ACT.resetData = () => confirmBox('Reset prototype data?', 'All in-session changes are discarded and the original sample data is restored.', 'Reset data', 'danger', () => { try{ sessionStorage.removeItem(STORE_KEY); }catch(e){} S = freshState(); go('#/overview'); toast('Sample data restored','info'); });`,
  `ACT.tbLogoPick = () => { if(TB.role==='HR'&&!TB.perms.customize){ toast('Template customization access is disabled for HR','warning'); return; } const inp=document.getElementById('tb-logo-file'); if(inp) inp.click(); };
ACT.openEditInvoice = id => {
  const i = iv(id); if(!i) return;
  if(!invEditable(i)){ toast('This invoice is locked. Edit financial fields only while Draft, Awaiting verification, or Returned.','info'); return; }
  openModal({ type:'editinv', id, f:{ hours:i.hours, rate:i.rate, po:i.po||'', tax:i.tax||0, adj:i.adj||0, adjNote:i.adjNote||'', tried:false } });
};
ACT.saveEditInvoice = () => {
  const m = S.ui.modal, f = m.f, i = iv(m.id); if(!i || !invEditable(i)){ toast('Invoice is no longer editable.','danger'); return; }
  f.tried = true;
  const hours = +f.hours, rate = +f.rate, tax = +f.tax||0, adj = +f.adj||0;
  const c = cl(i.client);
  const poBad = c.po==='required' && !(f.po||'').trim();
  const adjBad = !!adj && !(f.adjNote||'').trim();
  if(!(hours>=0) || !(rate>=0) || poBad || adjBad){ render(); toast('Check the highlighted fields.','danger'); return; }
  const changes = [];
  if(+i.hours !== hours){ changes.push(\`hours \${i.hours}→\${hours}\`); i.hours = hours; }
  if(+i.rate !== rate){ changes.push(\`rate \${money(i.rate)}→\${money(rate)}\`); i.rate = rate; }
  if((i.po||'') !== (f.po||'').trim()){ changes.push('PO updated'); i.po = (f.po||'').trim(); }
  if(+i.tax !== tax){ changes.push('tax updated'); i.tax = tax; }
  if(+i.adj !== adj || (i.adjNote||'') !== (f.adjNote||'').trim()){ changes.push('adjustment updated'); i.adj = adj; i.adjNote = (f.adjNote||'').trim(); }
  if(changes.length) log(i, 'Invoice edited — '+changes.join(', '));
  S.ui.modal = null; toast(changes.length ? invNo(i)+' updated' : 'No changes'); render();
};
ACT.resetData = () => confirmBox('Reset prototype data?', 'All in-session changes are discarded and the original sample data is restored.', 'Reset data', 'danger', () => { try{ sessionStorage.removeItem(STORE_KEY); sessionStorage.removeItem(TB_STORE_KEY); }catch(e){} S = freshState(); loadTB(); go('#/overview'); toast('Sample data restored','info'); });`
);

/* Edit modal + register in MODALS */
mustReplace(
  'MODALS registry',
  `const MODALS = { audit:mAudit, email:mEmail, payment:mPayment, payout:mPayout, override:mOverride, onboard:mOnboard, preview:mPreview, rule:mRule, notes:mNotes, reminder:mReminder, employer:mEmployer, approval:mApproval, progress:mProgress, vdview:mVdView };`,
  `function mEditInv(m){
  const i = iv(m.id); if(!i) return '';
  const f = m.f, c = cl(i.client), p = pl(i.placement), t = f.tried;
  const poReq = c.po==='required', poErr = t && poReq && !(f.po||'').trim();
  const adjErr = t && +f.adj && !(f.adjNote||'').trim();
  const hoursErr = t && !(+f.hours>=0);
  const rateErr = t && !(+f.rate>=0);
  const total = r2((+f.hours||0)*(+f.rate||0) + (+f.tax||0) + (+f.adj||0));
  return \`\${head('Edit invoice', esc(invNo(i))+' · '+esc(c.name)+' · '+WF[i.status][0])}
  <div class="modal-body">
    \${formLegend()}
    \${alertBox('info','edit','<span>Editable while <b>Draft</b>, <b>Awaiting verification</b>, or <b>Returned</b>. Template branding stays on the invoice snapshot; use Template Builder to change future invoices.</span>')}
    <div class="form-grid">
      \${field('Billable hours', inp('ei-h','ui.modal.f.hours',f.hours,{type:'number',step:'0.25',min:0,live:'change',err:hoursErr}), { for:'ei-h', req:true, err:hoursErr?'Enter hours.':'', help:'Timesheet hours on file: '+hrs(i.tsHours) })}
      \${field('Bill rate ($/hr)', inp('ei-r','ui.modal.f.rate',f.rate,{type:'number',step:'0.01',min:0,live:'change',err:rateErr}), { for:'ei-r', req:true, err:rateErr?'Enter a rate.':'', help:'Placement bill rate: '+(p.bill!=null?money(p.bill)+'/hr':'missing') })}
      \${field('PO number', inp('ei-po','ui.modal.f.po',f.po,{err:poErr,live:'change'}), { for:'ei-po', req:poReq, err:poErr?'This client requires a PO number.':'' })}
      \${field('Tax ($)', inp('ei-tax','ui.modal.f.tax',f.tax,{type:'number',step:'0.01',live:'change',attrs:'data-num'}), { for:'ei-tax' })}
      \${field('Adjustment ($)', inp('ei-adj','ui.modal.f.adj',f.adj,{type:'number',step:'0.01',live:'change',attrs:'data-num'}), { for:'ei-adj', help:'Negative for credits' })}
      \${+f.adj?field('Adjustment reason', inp('ei-adjn','ui.modal.f.adjNote',f.adjNote,{err:adjErr,live:'change'}), { for:'ei-adjn', req:true, err:adjErr?'Explain the adjustment.':'' }):''}
    </div>
    <div class="box soft"><div class="sumline total"><span>Calculated total</span><span class="tnum">\${money(total)}</span></div></div>
  </div>
  <div class="modal-foot"><span class="grow"></span>\${btn('Cancel',{act:'closeModal'})}\${btn('Save changes',{act:'saveEditInvoice',cls:'btn-primary',icon:'check'})}</div>\`;
}
const MODALS = { audit:mAudit, email:mEmail, payment:mPayment, payout:mPayout, override:mOverride, onboard:mOnboard, preview:mPreview, rule:mRule, notes:mNotes, reminder:mReminder, employer:mEmployer, approval:mApproval, progress:mProgress, vdview:mVdView, editinv:mEditInv };`
);

/* Email: RBAC + attachment size notice + branding in preview */
mustReplace(
  'sendEmail RBAC',
  `ACT.sendEmail = () => {
  const m = S.ui.modal, f = m.f, i = iv(m.id);
  if(f.type==='reminder' && (i.status!=='sent' || balance(i)<=0)){`,
  `ACT.sendEmail = () => {
  const m = S.ui.modal, f = m.f, i = iv(m.id);
  if(!canPerm('send')){ toast('Sending invoices is disabled for this role.','warning'); return; }
  const attachBytes = 420 * 1024; /* simulated compiled PDF */
  if(attachBytes > EMAIL_ATTACH_MAX){ toast('Attachment exceeds the 25 MB limit.','danger'); return; }
  if(f.type==='reminder' && (i.status!=='sent' || balance(i)<=0)){`
);

mustReplace(
  'savePayment RBAC',
  `ACT.savePayment = () => {
  const m = S.ui.modal, f = m.f, i = iv(m.id), bal = balance(i), amt = r2(+f.amount);
  f.tried = true;`,
  `ACT.savePayment = () => {
  if(!canPerm('payments')){ toast('Recording payments is disabled for this role.','warning'); return; }
  const m = S.ui.modal, f = m.f, i = iv(m.id), bal = balance(i), amt = r2(+f.amount);
  f.tried = true;`
);

mustReplace(
  'bulkSend RBAC',
  `ACT.bulkSendNow = ids => {
  ids = ids.filter(id=>iv(id) && iv(id).status==='verified'); if(!ids.length) return;`,
  `ACT.bulkSendNow = ids => {
  if(!canPerm('send')){ toast('Sending invoices is disabled for this role.','warning'); return; }
  ids = ids.filter(id=>iv(id) && iv(id).status==='verified'); if(!ids.length) return;`
);

mustReplace(
  'openEmail RBAC',
  `ACT.openEmail = (id, type) => { const i = iv(id); const t = type==='reminder' && i.status==='sent' && balance(i)>0 ? 'reminder' : 'invoice';
  openModal({ type:'email', id, f:Object.assign({ type:t, from:i.entity, to:{}, extra:'', cc:'', bcc:'accounts@'+ENTITIES[i.entity].from.split('@')[1], phase:'form', failedOnce:false, tried:false }, emailDefaults(i,t), emailAddrDefaults(i,t)) }); };`,
  `ACT.openEmail = (id, type) => { const i = iv(id); if(!canPerm('send')){ toast('Sending invoices is disabled for this role.','warning'); return; } const t = type==='reminder' && i.status==='sent' && balance(i)>0 ? 'reminder' : 'invoice';
  openModal({ type:'email', id, f:Object.assign({ type:t, from:i.entity, to:{}, extra:'', cc:'', bcc:'accounts@'+ENTITIES[i.entity].from.split('@')[1], phase:'form', failedOnce:false, tried:false }, emailDefaults(i,t), emailAddrDefaults(i,t)) }); };`
);

mustReplace(
  'openPayment RBAC',
  `ACT.openPayment = id => {`,
  `ACT.openPayment = id => { if(!canPerm('payments')){ toast('Recording payments is disabled for this role.','warning'); return; }`
);

/* Need to find actual openPayment - might already have body on same line */
const openPayIdx = html.indexOf('ACT.openPayment');
console.log('openPayment snippet:', html.slice(openPayIdx, openPayIdx + 200));

/* Email attachment help text */
mustReplace(
  'email attach limit copy',
  `Invoice + \${f.type==='reminder'?'payment summary':'2 timesheet proof pages'} · ~420 KB · compiled on send (simulated) · limit 25 MB`,
  `Invoice + \${f.type==='reminder'?'payment summary':'2 timesheet proof pages'} · ~420 KB · compiled on send (simulated) · limit 25 MB (enforced)`
);

/* Email preview branding from template snap */
mustReplace(
  'email preview logo',
  `<div class="doc-logo \${f.from}" style="margin-bottom:14px"><span class="lm" style="width:26px;height:26px;border-radius:6px;display:grid;place-items:center;color:#fff;font-size:12px;font-weight:700;background:\${f.from==='TS'?'#C2570C':'var(--primary)'}">\${E.mark}</span><span style="font-weight:700">\${esc(E.name)}</span></div>`,
  `\${(()=>{ const snap=invTemplateSnap(Object.assign({},i,{entity:f.from})); const cfg=snap.config||{}; const accent=cfg.accent||(f.from==='TS'?'#C2570C':'#1677d2'); const mark=cfg.logoUrl?\`<img class="lm-img" src="\${cfg.logoUrl}" alt="" style="width:26px;height:26px">\`:\`<span class="lm" style="width:26px;height:26px;border-radius:6px;display:grid;place-items:center;color:#fff;font-size:12px;font-weight:700;background:\${esc(accent)}">\${esc(cfg.logoText||E.mark)}</span>\`; return \`<div class="doc-logo" style="margin-bottom:14px">\${mark}<span style="font-weight:700">\${esc(cfg.companyName||E.name)}</span></div>\`; })()}`
);

/* applyOverride: refresh template snap */
mustReplace(
  'applyOverride snap',
  `i.override = { from:i.entity, to:f.entity, reason:f.reason.trim(), date:TODAY }; log(i, \`Template overridden \${ENTITIES[i.entity].short} → \${ENTITIES[f.entity].short}: \${f.reason.trim()}\`); i.entity = f.entity;
    if(i.status==='verified'){ i.status = 'awaiting'; i.dates.ver = null; }`,
  `i.override = { from:i.entity, to:f.entity, reason:f.reason.trim(), date:TODAY }; log(i, \`Template overridden \${ENTITIES[i.entity].short} → \${ENTITIES[f.entity].short}: \${f.reason.trim()}\`); i.entity = f.entity;
    i.templateSnap = tbSnapForEntity(f.entity); i.templateId = i.templateSnap.templateId; i.templateVersion = i.templateSnap.version;
    log(i, \`Template snapshot refreshed to \${i.templateSnap.templateName} v\${i.templateSnap.version}\`);
    if(i.status==='verified'){ i.status = 'awaiting'; i.dates.ver = null; }`
);

/* loadTB after S=load(); seed snaps for existing invoices lacking them */
mustReplace(
  'init loadTB',
  `S = load();`,
  `S = load();
loadTB();
/* Backfill template snapshots for seed/legacy invoices so rendering stays stable */
(S.data.invoices||[]).forEach(i=>{ if(!i.templateSnap){ i.templateSnap = tbSnapForEntity(i.entity); i.templateId = i.templateSnap.templateId; i.templateVersion = i.templateSnap.version; } });`
);

/* resetDataNow also clear TB */
mustReplace(
  'resetDataNow TB',
  `ACT.resetDataNow = () => { try{ sessionStorage.removeItem(STORE_KEY); }catch(e){} S = freshState(); TASKS = []; renderIsland(); go('#/overview'); toast('Sample data restored','info'); render(); };`,
  `ACT.resetDataNow = () => { try{ sessionStorage.removeItem(STORE_KEY); sessionStorage.removeItem(TB_STORE_KEY); }catch(e){} S = freshState(); loadTB(); TASKS = []; renderIsland(); go('#/overview'); toast('Sample data restored','info'); render(); };`
);

/* Batch create gate banner */
mustReplace(
  'vBatch create gate - find pageHead Create',
  `function vBatch(){`,
  `function vBatch(){
  if(!canPerm('create')){
    return \`<div class="page">\${pageHead('Create invoice batch','Invoice creation is disabled for the current role.')}
      <section class="card">\${alertBox('danger','lock','<b>Permission required.</b><span>Super Admin must enable <b>Create invoices</b> under Invoice templates → Roles & permissions.</span><div>\${btn('Open permissions',{act:'go',a:'#/templates',cls:'btn-sm btn-primary'})}</div>')}</section></div>\`;
  }
`
);

/* Fix vBatch - need to check actual function start */
fs.writeFileSync(file, html);
console.log('Pass 3 written', html.length);
