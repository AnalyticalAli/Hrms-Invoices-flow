/**
 * Pass 2: invoiceDoc, designer logo UI, generate snapshot, edit, email/RBAC, persistence.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'index.html');
let html = fs.readFileSync(file, 'utf8');
const m2 = '/* APTCORE-INVOICE-IMPROVEMENTS-P2 */';
if (html.includes(m2)) {
  console.log('Pass 2 already applied');
  process.exit(0);
}

function mustReplace(label, from, to) {
  if (!html.includes(from)) {
    console.error('FAILED:', label);
    console.error('Looking for first 120 chars:', from.slice(0, 120));
    process.exit(1);
  }
  html = html.replace(from, to);
  console.log('OK:', label);
}

/* ---------- invoiceDoc: use template snapshot ---------- */
const oldDoc = `function invoiceDoc(x){
  /* x: { number, entity, client, consultant, per, invDate, due, po, hours, rate, tax, adj, total, placement } */
  const E = ENTITIES[x.entity];
  return \`<div class="doc \${x.entity}"><span class="doc-band"></span>
    <div class="doc-head"><div class="col gap4"><span class="doc-logo"><span class="lm">\${E.mark}</span>\${esc(E.name)}</span><span class="dk" style="text-transform:none;letter-spacing:0">\${esc(E.from)}</span></div><div class="col" style="align-items:flex-end;gap:2px;position:relative"><h3>INVOICE</h3><span class="strong">\${esc(x.number)}</span></div></div>
    <div class="row" style="justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
      <div class="col gap4"><span class="dk">Bill to</span><span class="strong">\${esc(x.client.name)}</span><span>\${esc(x.client.address||'')}</span><span>\${esc((x.client.recipients.find(r=>r.primary)||{}).email||'')}</span></div>
      <div class="col gap4" style="min-width:180px"><span class="row" style="justify-content:space-between;gap:12px"><span class="dk">Invoice date</span><span>\${fmtD(x.invDate)}</span></span><span class="row" style="justify-content:space-between;gap:12px"><span class="dk">Due date</span><span class="strong">\${fmtD(x.due)}</span></span><span class="row" style="justify-content:space-between;gap:12px"><span class="dk">Terms</span><span>\${esc(x.termsText||termsText(x.client))}</span></span>\${x.po?\`<span class="row" style="justify-content:space-between;gap:12px"><span class="dk">PO</span><span>\${esc(x.po)}</span></span>\`:''}</div>
    </div>
    <table><thead><tr><th>Description</th><th style="text-align:right">Hours</th><th style="text-align:right">Rate</th><th style="text-align:right">Amount</th></tr></thead><tbody>
      <tr><td><b>\${esc(x.consultant)}</b><br><span style="color:#667085">Professional services · \${esc(x.per.label)} (\${fmtDs(x.per.start)} – \${fmtD(x.per.end)})</span></td><td style="text-align:right">\${(+x.hours).toFixed(2)}</td><td style="text-align:right">\${money(x.rate)}</td><td style="text-align:right">\${money(r2(x.hours*x.rate))}</td></tr>
      \${+x.tax?\`<tr><td>Tax</td><td></td><td></td><td style="text-align:right">\${money(x.tax)}</td></tr>\`:''}
      \${+x.adj?\`<tr><td>Adjustment\${x.adjNote?' — '+esc(x.adjNote):''}</td><td></td><td></td><td style="text-align:right">\${money(x.adj)}</td></tr>\`:''}
    </tbody></table>
    <div class="row" style="justify-content:flex-end"><div class="col" style="min-width:220px"><span class="sumline total"><span>Total due</span><span>\${money(x.total)}</span></span></div></div>
    <p style="color:#667085;margin:14px 0 0;font-size:11.5px">Timesheet proof pages are appended to the PDF. Please quote the invoice number with your remittance.</p>
    <span class="watermark">Prototype preview · not a real invoice</span></div>\`;
}`;

const newDoc = `${m2}
function invoiceDoc(x){
  /* x: { number, entity, client, consultant, per, invDate, due, po, hours, rate, tax, adj, total, templateSnap? } */
  const E = ENTITIES[x.entity] || { mark:x.entity||'?', name:'', from:'' };
  const snap = x.templateSnap || (x.invoice ? invTemplateSnap(x.invoice) : tbSnapForEntity(x.entity));
  const c = (snap && snap.config) || {};
  const accent = c.accent || (x.entity==='TS' ? '#C2570C' : 'var(--primary)');
  const company = c.companyName || E.name;
  const email = c.companyEmail || E.from;
  const heading = c.invoiceLabel || 'INVOICE';
  const logo = c.logoUrl
    ? \`<img class="lm-img" src="\${c.logoUrl}" alt="">\`
    : \`<span class="lm" style="background:\${esc(c.accent||'')||undefined}">\${esc(c.logoText||E.mark)}</span>\`;
  const showPO = c.showPO !== false && x.po;
  const showConsultant = c.showConsultant !== false;
  const showPeriod = c.showServicePeriod !== false;
  const showTax = c.showTax !== false && +x.tax;
  const terms = x.termsText || (c.paymentTerms || termsText(x.client));
  const descBits = [];
  if(showPeriod && x.per) descBits.push(\`\${esc(x.per.label)} (\${fmtDs(x.per.start)} – \${fmtD(x.per.end)})\`);
  const descSub = descBits.length ? descBits.join(' · ') : 'Professional services';
  return \`<div class="doc \${esc(x.entity||'')}" style="--doc-accent:\${esc(String(accent).startsWith('var')? '#1677d2' : accent)}"><span class="doc-band branded" style="background:\${esc(String(accent).startsWith('var')?'':accent)||undefined}"></span>
    <div class="doc-head"><div class="col gap4"><span class="doc-logo">\${logo}\${esc(company)}</span><span class="dk" style="text-transform:none;letter-spacing:0">\${esc(email)}\${c.companyPhone?' · '+esc(c.companyPhone):''}</span>\${c.companyAddress?\`<span class="dk" style="text-transform:none;letter-spacing:0">\${esc(c.companyAddress)}</span>\`:''}</div><div class="col" style="align-items:flex-end;gap:2px;position:relative"><h3 style="color:\${esc(String(accent).startsWith('var')?'':accent)||'inherit'}">\${esc(heading)}</h3><span class="strong">\${esc(x.number)}</span></div></div>
    <div class="row" style="justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
      <div class="col gap4"><span class="dk">Bill to</span><span class="strong">\${esc(x.client.name)}</span><span>\${esc(x.client.address||'')}</span><span>\${esc((x.client.recipients.find(r=>r.primary)||{}).email||'')}</span></div>
      <div class="col gap4" style="min-width:180px"><span class="row" style="justify-content:space-between;gap:12px"><span class="dk">Invoice date</span><span>\${fmtD(x.invDate)}</span></span><span class="row" style="justify-content:space-between;gap:12px"><span class="dk">Due date</span><span class="strong">\${fmtD(x.due)}</span></span><span class="row" style="justify-content:space-between;gap:12px"><span class="dk">Terms</span><span>\${esc(terms)}</span></span>\${showPO?\`<span class="row" style="justify-content:space-between;gap:12px"><span class="dk">PO</span><span>\${esc(x.po)}</span></span>\`:''}\${showConsultant?\`<span class="row" style="justify-content:space-between;gap:12px"><span class="dk">Consultant</span><span>\${esc(x.consultant)}</span></span>\`:''}</div>
    </div>
    <table><thead><tr><th>Description</th><th style="text-align:right">Hours</th><th style="text-align:right">Rate</th><th style="text-align:right">Amount</th></tr></thead><tbody>
      <tr><td><b>\${showConsultant?esc(x.consultant):'Professional services'}</b><br><span style="color:#667085">\${showConsultant?'Professional services · ':''}\${descSub}</span></td><td style="text-align:right">\${(+x.hours||0).toFixed(2)}</td><td style="text-align:right">\${money(x.rate)}</td><td style="text-align:right">\${money(r2((+x.hours||0)*(+x.rate||0)))}</td></tr>
      \${showTax?\`<tr><td>Tax</td><td></td><td></td><td style="text-align:right">\${money(x.tax)}</td></tr>\`:''}
      \${+x.adj?\`<tr><td>Adjustment\${x.adjNote?' — '+esc(x.adjNote):''}</td><td></td><td></td><td style="text-align:right">\${money(x.adj)}</td></tr>\`:''}
    </tbody></table>
    <div class="row" style="justify-content:flex-end"><div class="col" style="min-width:220px"><span class="sumline total"><span>Total due</span><span>\${money(x.total)}</span></span></div></div>
    <div class="doc-foot-notes">
      \${c.paymentInstructions?\`<div><b>Payment instructions</b><br>\${esc(c.paymentInstructions)}</div>\`:''}
      \${c.notes?\`<div style="margin-top:6px">\${esc(c.notes)}</div>\`:''}
      <div style="margin-top:6px">\${esc(c.footer||'Timesheet proof pages are appended to the PDF. Please quote the invoice number with your remittance.')}</div>
    </div>
    \${c.showSignature?\`<div class="doc-sign"><div><span>Authorized signature</span><div>__________________</div></div></div>\`:''}
    <span class="watermark">Prototype preview · not a real invoice\${snap.templateName?' · '+esc(snap.templateName)+' v'+(snap.version||1):''}</span></div>\`;
}`;

mustReplace('invoiceDoc', oldDoc, newDoc);

/* ---------- batchStep4 + draftFor preview: pass templateSnap ---------- */
mustReplace(
  'batch preview invoiceDoc call',
  `\${invoiceDoc({ number, entity:d.entity, client:d.client, consultant:consOf(p).name, per:d.per, invDate:d.invDate, due:d.due, po:d.po, hours:d.hours, rate:d.rate, tax:d.tax, adj:d.adj, adjNote:d.adjNote, total:d.total, termsText:d.terms.text })}`,
  `\${invoiceDoc({ number, entity:d.entity, client:d.client, consultant:consOf(p).name, per:d.per, invDate:d.invDate, due:d.due, po:d.po, hours:d.hours, rate:d.rate, tax:d.tax, adj:d.adj, adjNote:d.adjNote, total:d.total, termsText:d.terms.text, templateSnap:tbSnapForEntity(d.entity) })}`
);

mustReplace(
  'mPreview invoiceDoc',
  `\${invoiceDoc({ number:invNo(i), entity:i.entity, client:cl(i.client), consultant:consOf(p).name, per:pe(i.period), invDate:i.invDate, due:i.due, po:i.po, hours:i.hours, rate:i.rate, tax:i.tax, adj:i.adj, adjNote:i.adjNote, total:invTotal(i), termsText:invTerms(i).text })}`,
  `\${invoiceDoc({ number:invNo(i), entity:i.entity, client:cl(i.client), consultant:consOf(p).name, per:pe(i.period), invDate:i.invDate, due:i.due, po:i.po, hours:i.hours, rate:i.rate, tax:i.tax, adj:i.adj, adjNote:i.adjNote, total:invTotal(i), termsText:invTerms(i).text, templateSnap:invTemplateSnap(i), invoice:i })}`
);

/* ---------- generate: snapshot + RBAC ---------- */
mustReplace(
  'ACT.generate start',
  `ACT.generate = mode => {
  const b = S.ui.batch, pls = selPls(); S.ui.form.tryGenerate = true;
  const prepared = pls.map(p=>({ p, d:draftFor(p), st:reviewStats(p.id) }));
  if(prepared.some(({p})=>!(+p.pay>0))){ toast(PAY_ERR,'danger'); render(); return; }`,
  `ACT.generate = mode => {
  if(!canPerm('create')){ toast('Invoice creation is disabled for this role. Ask Super Admin to enable it.','warning'); return; }
  if(!canPerm('select')){ /* selection locked — force placement defaults */ Object.keys(S.ui.batch.tmpl||{}).forEach(k=>{ const p=pl(k); if(p) S.ui.batch.tmpl[k]=p.entity; }); }
  const b = S.ui.batch, pls = selPls(); S.ui.form.tryGenerate = true;
  const prepared = pls.map(p=>({ p, d:draftFor(p), st:reviewStats(p.id) }));
  if(prepared.some(({p})=>!(+p.pay>0))){ toast(PAY_ERR,'danger'); render(); return; }`
);

mustReplace(
  'ACT.generate invoice object',
  `const i = { id:uid('I'), client:d.client.id, placement:p.id, period:b.period, seq:d.seq, hours:d.hours, tsHours:d.hours, rate:p.bill, tax:+d.tax||0, adj:+d.adj||0, adjNote:d.adjNote||'', po:d.po||'',
      status: mode==='draft' ? 'draft' : 'awaiting', entity:d.entity, invDate:d.invDate, due:d.due, terms:d.terms.text, termsDays:d.terms.days, termsSource:d.terms.source, approval:null, lateTsReason:'',
      dates:{ ts:(S.data.timesheets[p.id+'|'+b.period]||{}).received || TODAY, gen:TODAY }, payments:[], payout:null, emails:[], edits:st.edits, editNote:(b.editNote||{})[p.id]||'', correction:null,
      override: d.entity!==p.entity ? { from:p.entity, to:d.entity, reason:'Template changed at batch creation', date:TODAY } : null, log:[] };
    log(i, \`Generated from batch \${bId} (\${plural((b.files[p.id]||[]).length,'file')}, \${hrs(d.hours)} confirmed by HR)\`);`,
  `const snap = tbSnapForEntity(d.entity);
    const i = { id:uid('I'), client:d.client.id, placement:p.id, period:b.period, seq:d.seq, hours:d.hours, tsHours:d.hours, rate:p.bill, tax:+d.tax||0, adj:+d.adj||0, adjNote:d.adjNote||'', po:d.po||'',
      status: mode==='draft' ? 'draft' : 'awaiting', entity:d.entity, invDate:d.invDate, due:d.due, terms:d.terms.text, termsDays:d.terms.days, termsSource:d.terms.source, approval:null, lateTsReason:'',
      dates:{ ts:(S.data.timesheets[p.id+'|'+b.period]||{}).received || TODAY, gen:TODAY }, payments:[], payout:null, emails:[], edits:st.edits, editNote:(b.editNote||{})[p.id]||'', correction:null,
      templateSnap:snap, templateId:snap.templateId, templateVersion:snap.version,
      override: d.entity!==p.entity ? { from:p.entity, to:d.entity, reason:'Template changed at batch creation', date:TODAY } : null, log:[] };
    log(i, \`Generated from batch \${bId} (\${plural((b.files[p.id]||[]).length,'file')}, \${hrs(d.hours)} confirmed by HR)\`);
    if(snap.templateName) log(i, \`Template snapshot: \${snap.templateName} v\${snap.version} (edits to the live template will not change this invoice)\`);`
);

/* ---------- invMenu: Edit ---------- */
mustReplace(
  'invMenu edit',
  `function invMenu(i){
  const sent = i.status==='sent';
  return [
    { label:'View details & timeline', icon:'eye', act:'openInv', a:i.id },
    { label:'Preview invoice + timesheet proof', icon:'file', act:'openPreview', a:i.id },
    { label:'Verification details', icon:'shield', act:'openAudit', a:i.id },
    '-',
    { label: sent ? 'Resend invoice' : 'Send invoice', icon:'send', act:'openEmail', a:i.id, disabled: !(i.status==='verified'||sent), tip: !(i.status==='verified'||sent)?'Available after verification':'' },`,
  `function invEditable(i){ return ['draft','awaiting','correction'].includes(i.status); }
function invMenu(i){
  const sent = i.status==='sent';
  return [
    { label:'View details & timeline', icon:'eye', act:'openInv', a:i.id },
    { label:'Edit invoice…', icon:'edit', act:'openEditInvoice', a:i.id, disabled:!invEditable(i), tip: invEditable(i)?'':'Financial fields lock after verification. Use verification fixes before then.' },
    { label:'Preview invoice + timesheet proof', icon:'file', act:'openPreview', a:i.id },
    { label:'Verification details', icon:'shield', act:'openAudit', a:i.id },
    '-',
    { label: sent ? 'Resend invoice' : 'Send invoice', icon:'send', act:'openEmail', a:i.id, disabled: !(i.status==='verified'||sent) || !canPerm('send'), tip: !canPerm('send')?'Send permission disabled for this role':(!(i.status==='verified'||sent)?'Available after verification':'') },`
);

mustReplace(
  'invMenu payment rbac',
  `{ label:'Record client payment', icon:'inn', act:'openPayment', a:i.id, disabled: !(sent && balance(i)>0), tip: !sent?'Available after the invoice is sent':'' },`,
  `{ label:'Record client payment', icon:'inn', act:'openPayment', a:i.id, disabled: !(sent && balance(i)>0) || !canPerm('payments'), tip: !canPerm('payments')?'Payment recording disabled for this role':(!sent?'Available after the invoice is sent':'') },`
);

/* ---------- Designer: logo upload UI + payment instructions + cancel ---------- */
mustReplace(
  'designer identity fields',
  `\${tbField('Template name','cfg-name',t.name)}\${tbField('Invoice heading','cfg-label',c.invoiceLabel)}\${tbField('Company / entity name','cfg-company',c.companyName)}\${tbField('Logo text / initials','cfg-logo',c.logoText)}\${tbField('Billing email','cfg-email',c.companyEmail,'email')}\${tbField('Contact phone','cfg-phone',c.companyPhone)}<div class="tb-field"><label for="tb-cfg-accent">Brand accent colour</label><div class="is-color-row"><input id="tb-cfg-accent" data-tbconfig="accent" type="color" value="\${tbEsc(c.accent)}"><span>Use your entity's invoice brand colour</span></div></div>\${tbField('Invoice number prefix','cfg-prefix',c.invoicePrefix)}`,
  `\${tbField('Template name','cfg-name',t.name)}\${tbField('Invoice heading','cfg-label',c.invoiceLabel)}\${tbField('Company / entity name','cfg-company',c.companyName)}\${tbField('Company address','cfg-address',c.companyAddress||'')}\${tbField('Logo text / initials','cfg-logo',c.logoText)}\${tbField('Billing email','cfg-email',c.companyEmail,'email')}\${tbField('Contact phone','cfg-phone',c.companyPhone)}<div class="tb-field is-span-2"><label>Company logo</label><div class="is-logo-upload"><div class="preview-row">\${c.logoUrl?\`<img class="is-logo-img" src="\${c.logoUrl}" alt="Logo preview"><span class="tb-muted">\${tbEsc(c.logoName||'Uploaded logo')}</span>\`:\`<div class="is-logo" style="background:\${tbEsc(c.accent)}">\${tbEsc((c.logoText||'A').slice(0,1).toUpperCase())}</div><span class="tb-muted">Initials fallback · PNG, JPG, WebP or SVG · max 350 KB</span>\`}</div><div class="tb-toolbar">\${locked?'':\`<button type="button" class="btn btn-sm" data-act="tbLogoPick">\${c.logoUrl?'Replace logo':'Upload logo'}</button>\${c.logoUrl?tbButton('Remove logo','remove-logo','btn btn-sm'):''}\`}<input type="file" id="tb-logo-file" hidden accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"></div><div id="tb-logo-err" class="err" hidden></div></div></div><div class="tb-field"><label for="tb-cfg-accent">Brand accent colour</label><div class="is-color-row"><input id="tb-cfg-accent" data-tbconfig="accent" type="color" value="\${tbEsc(c.accent)}"><span>Used on the live invoice band and headings</span></div></div>\${tbField('Invoice number prefix','cfg-prefix',c.invoicePrefix)}\${tbField('Linked entity','cfg-entity',t.entityKey||'', 'select', '<option value="">Unassigned</option>'+Object.values(ENTITIES).map(E=>\`<option value="\${E.id}" \${t.entityKey===E.id?'selected':''}>\${tbEsc(E.short)} (\${E.id})</option>\`).join(''))}`
);

mustReplace(
  'designer payment fields',
  `\${tbField('Payment terms','cfg-terms',c.paymentTerms)}\${tbField('Currency','cfg-currency',c.currency,'select',tbSelectOptions(['USD','INR','GBP','EUR','CAD','AUD'],c.currency))}<div class="tb-field is-span-2"><label for="tb-cfg-notes">Invoice notes</label><textarea id="tb-cfg-notes" data-tbconfig="notes">\${tbEsc(c.notes)}</textarea></div><div class="tb-field is-span-2"><label for="tb-cfg-footer">Footer message</label><textarea id="tb-cfg-footer" data-tbconfig="footer">\${tbEsc(c.footer)}</textarea></div></div><div class="tb-notice">Template settings are stored in this browser prototype only. Actual invoice values, taxes and line items must come from approved billing data.</div></section>`,
  `\${tbField('Payment terms','cfg-terms',c.paymentTerms)}\${tbField('Currency','cfg-currency',c.currency,'select',tbSelectOptions(['USD','INR','GBP','EUR','CAD','AUD'],c.currency))}<div class="tb-field is-span-2"><label for="tb-cfg-payinst">Payment instructions</label><textarea id="tb-cfg-payinst" data-tbconfig="paymentInstructions">\${tbEsc(c.paymentInstructions||'')}</textarea></div><div class="tb-field is-span-2"><label for="tb-cfg-notes">Invoice notes</label><textarea id="tb-cfg-notes" data-tbconfig="notes">\${tbEsc(c.notes)}</textarea></div><div class="tb-field is-span-2"><label for="tb-cfg-footer">Footer message</label><textarea id="tb-cfg-footer" data-tbconfig="footer">\${tbEsc(c.footer)}</textarea></div></div><div class="tb-notice">Published branding applies to <b>new</b> invoices via a snapshot at generation. Previously issued invoices keep the version they were created with.</div></section>`
);

mustReplace(
  'designer toolbar cancel',
  `\${tbButton('Back to library','tab:library','btn btn-sm')}\${tbButton('Refresh preview','refresh-preview','btn btn-sm')}\${tbButton('Save template changes','save-config','btn btn-primary')}`,
  `\${tbButton('Cancel','cancel-edit','btn btn-sm')}\${tbButton('Refresh preview','refresh-preview','btn btn-sm')}\${tbButton('Save template changes','save-config','btn btn-primary')}`
);

/* ---------- Library: delete + empty state + notice ---------- */
mustReplace(
  'library notice + empty',
  `<div class="tb-notice" style="margin-bottom:14px">Template changes are prototype-only. Publishing creates a version snapshot; it does not change issued invoices or send anything externally.</div><div class="tb-template-grid">\${TB.templates.map(x=>`,
  `<div class="tb-notice" style="margin-bottom:14px">Published templates drive live invoice branding. Editing a template does <b>not</b> rewrite already generated invoices — each invoice stores a snapshot.</div>\${TB.templates.length?\`<div class="tb-template-grid">\${TB.templates.map(x=>`
);

/* Close the library map and add empty state — find the end of template grid */
mustReplace(
  'library card actions delete',
  `\${tbButton('Edit design','designer:'+x.id,'btn btn-sm')}\${tbButton('Rename','rename:'+x.id,'btn btn-sm')}\${tbButton('Archive','archive:'+x.id,'btn btn-sm')}</div></article>\`).join('')}</div>\`;`,
  `\${tbButton('Edit design','designer:'+x.id,'btn btn-sm')}\${tbButton('Rename','rename:'+x.id,'btn btn-sm')}\${tbButton('Duplicate','dup:'+x.id,'btn btn-sm')}\${x.status!=='Archived'?tbButton('Archive','archive:'+x.id,'btn btn-sm'):''}\${tbButton('Delete','delete:'+x.id,'btn btn-sm')}</div></article>\`).join('')}</div>\`:\`<div class="tb-empty"><h3>No invoice templates yet</h3><p>Create a template to define branding, heading and field visibility for generated invoices.</p><div style="margin-top:12px">\${tbButton('Create template','create','btn btn-primary')}</div></div>\`};`
);

fs.writeFileSync(file, html);
console.log('Pass 2a written', html.length);
