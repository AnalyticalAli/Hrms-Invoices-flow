/**
 * One-shot applicator for APTCORE invoice improvement Phases 1–4.
 * Run: node scripts/apply-invoice-improvements.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'index.html');
let html = fs.readFileSync(file, 'utf8');
const marker = '/* APTCORE-INVOICE-IMPROVEMENTS-APPLIED */';
if (html.includes(marker)) {
  console.log('Already applied — skipping.');
  process.exit(0);
}

function mustReplace(label, from, to) {
  if (!html.includes(from)) {
    console.error('FAILED replace:', label);
    process.exit(1);
  }
  html = html.replace(from, to);
  console.log('OK:', label);
}

/* ---------- CSS ---------- */
mustReplace(
  'doc branded CSS',
  `.doc.TS .lm{background:#C2570C} .doc.AP .lm{background:var(--primary)}
.doc h3{font-size:20px;letter-spacing:.06em;font-weight:700;text-align:right}`,
  `.doc.TS .lm{background:#C2570C} .doc.AP .lm{background:var(--primary)}
.doc-logo .lm-img{width:26px;height:26px;border-radius:6px;object-fit:contain;display:block;background:#fff;border:1px solid #EEF0F3}
.doc-logo .lm-img.lg{width:36px;height:36px}
.doc .doc-band.branded{background:var(--doc-accent)!important;transform:none!important;width:auto!important;height:6px!important;left:0!important;right:0!important;top:0!important}
.doc h3{font-size:20px;letter-spacing:.06em;font-weight:700;text-align:right}
.doc-foot-notes{margin:14px 0 0;font-size:11.5px;color:#667085;line-height:1.45}
.doc-sign{margin-top:18px;display:flex;justify-content:flex-end}
.doc-sign span{display:block;font-size:10px;color:#667085;margin-bottom:18px}
.is-logo-img{width:35px;height:35px;border-radius:8px;object-fit:contain;background:#fff;border:1px solid #edf0f3;display:block}
.is-logo-upload{display:flex;flex-direction:column;gap:8px;padding:10px;border:1px dashed var(--border-2);border-radius:10px;background:var(--surface-2)}
.is-logo-upload .preview-row{display:flex;align-items:center;gap:10px}
.is-logo-upload .err{color:var(--danger);font-size:12px}
.tb-empty{padding:28px;text-align:center;border:1px dashed var(--border-2);border-radius:12px;background:var(--surface-2)}
.tb-empty h3{margin:0 0 6px;font-size:15px}
.tb-empty p{margin:0;color:var(--muted);font-size:13px}`
);

/* ---------- ENTITIES: link published TB templates ---------- */
mustReplace(
  'ENTITIES link fields',
  `const ENTITIES = {
  TS:{ id:'TS', name:'TalentSync Solutions LLC', short:'TalentSync', from:'invoice@talentsync.com', mark:'TS', template:'TalentSync — Classic header, itemised timesheet' },
  AP:{ id:'AP', name:'APT IT Professional Services, Inc.', short:'APT IT', from:'invoice@aptit.com', mark:'AP', template:'APT IT — Blue corner banner, minimal grid' }
};`,
  `const ENTITIES = {
  TS:{ id:'TS', name:'TalentSync Solutions LLC', short:'TalentSync', from:'invoice@talentsync.com', mark:'TS', template:'TalentSync — Classic header, itemised timesheet', templateId:'tpl-talent' },
  AP:{ id:'AP', name:'APT IT Professional Services, Inc.', short:'APT IT', from:'invoice@aptit.com', mark:'AP', template:'APT IT — Blue corner banner, minimal grid', templateId:'tpl-aptit' }
};`
);

/* ---------- Seed: fix auto reminder fiction (I-10) ---------- */
html = html.replaceAll(
  'Payment reminder (auto, 5 days before due)',
  'Payment reminder (manual)'
);
html = html.replaceAll(
  'Payment reminder (auto, due date)',
  'Payment reminder (manual)'
);
console.log('OK: seed reminder labels');

/* ---------- TB templates: entityKey + default config ---------- */
mustReplace(
  'TB template seed entityKey',
  `{id:'tpl-talent',name:'TalentSync',entity:'All entities',status:'Published',version:1,description:'Existing corporate invoice template',assign:'Entity default',elements:[`,
  `{id:'tpl-talent',name:'TalentSync',entityKey:'TS',entity:'TalentSync entity',status:'Published',version:1,description:'Existing corporate invoice template',assign:'Entity default',config:null,elements:[`
);
mustReplace(
  'TB aptit entityKey',
  `{id:'tpl-aptit',name:'Aptit',entity:'All entities',status:'Published',version:1,description:'Existing minimal invoice template',assign:'Client override available',elements:[`,
  `{id:'tpl-aptit',name:'Aptit',entityKey:'AP',entity:'APT IT entity',status:'Published',version:1,description:'Existing minimal invoice template',assign:'Client override available',config:null,elements:[`
);

/* ---------- Replace tbConfig through tbPreview with enhanced versions + helpers ---------- */
const oldTbBlockStart = `function tbConfig(t){
 if(!t.config)t.config={accent:t.name.toLowerCase().includes('aptit')?'#e66b45':t.name.toLowerCase().includes('talent')?'#1d4f91':'#1677d2',logoText:t.name,companyName:t.name+' Services',companyEmail:'billing@example.com',companyPhone:'+1 (555) 010-2040',invoiceLabel:'INVOICE',invoicePrefix:'INV',showConsultant:true,showPO:true,showServicePeriod:true,showTax:true,showSignature:true,footer:'Thank you for your business.',paymentTerms:'Net 30',currency:'USD',notes:'Please contact billing with any questions.'};
 return t.config;
}
function tbPreview(t){const c=tbConfig(t);const accent=tbEsc(c.accent);return \`<div class="is-doc" style="--is-accent:\${accent}"><div class="is-doc-head"><div class="is-company"><div class="is-logo" style="background:\${accent}">\${tbEsc((c.logoText||'A').slice(0,1).toUpperCase())}</div><div><strong>\${tbEsc(c.companyName||c.logoText||'Your Company')}</strong><small>\${tbEsc(c.companyEmail||'')}<br>\${tbEsc(c.companyPhone||'')}</small></div></div><div class="is-invno"><strong>\${tbEsc(c.invoiceLabel||'INVOICE')}</strong><small># \${tbEsc(c.invoicePrefix||'INV')}-202610-0082</small><small>Issue date · Oct 29, 2026</small><small>Due date · Nov 28, 2026</small></div></div><div class="is-billgrid"><div><label>BILLED TO</label><strong>Northstar Medical Group</strong><small>Accounts Payable<br>Hyderabad, India</small></div><div><label>INVOICE DETAILS</label><strong>Consultant placement services</strong><small>\${c.showServicePeriod?'Service period · Oct 1–31, 2026<br>':''}\${c.showPO?'PO reference · PO-APT-2048':''}</small>\${c.showConsultant?'<small>Consultant · Priya Sharma</small>':''}</div></div><table class="is-lines"><thead><tr><th>Description</th><th>Qty / Hours</th><th>Rate</th><th class="right">Amount</th></tr></thead><tbody><tr><td><strong>Placement services</strong><small>Approved consulting hours</small></td><td>160</td><td>$85.00</td><td class="right">$13,600.00</td></tr><tr><td><strong>Approved expenses</strong><small>Reimbursable expenses</small></td><td>1</td><td>$240.00</td><td class="right">$240.00</td></tr></tbody></table><div class="is-total"><div><span>Subtotal</span><b>$13,840.00</b>\${c.showTax?'<span>Tax (10%)</span><b>$1,384.00</b>':''}<span>Adjustments</span><b>$0.00</b><strong>Total due</strong><strong class="is-grand">$\${c.showTax?'15,224.00':'13,840.00'}</strong></div></div><div class="is-bottom"><div><strong>Payment terms</strong><small>\${tbEsc(c.paymentTerms||'Net 30')}</small><strong>Notes</strong><small>\${tbEsc(c.notes||'')}</small><small>\${tbEsc(c.footer||'')}</small></div>\${c.showSignature?'<div class="is-sign"><span>Authorized signature</span><b>__________________</b></div>':''}</div><div class="is-doc-foot">Preview sample · Values are illustrative and not connected to live billing data</div></div>\`}`;

const newTbBlock = `${marker}
const TB_STORE_KEY = STORE_KEY + '-templates';
const LOGO_MAX_BYTES = 350 * 1024;
const LOGO_OK = ['image/png','image/jpeg','image/jpg','image/webp','image/svg+xml'];
const EMAIL_ATTACH_MAX = 25 * 1024 * 1024;
function tbDefaultConfig(t){
  const apt = (t.name||'').toLowerCase().includes('aptit') || t.entityKey==='AP';
  const tal = (t.name||'').toLowerCase().includes('talent') || t.entityKey==='TS';
  const E = t.entityKey && ENTITIES[t.entityKey];
  return {
    accent: apt ? '#1677d2' : tal ? '#C2570C' : '#1677d2',
    logoText: E ? E.mark : (t.name||'A').slice(0,2).toUpperCase(),
    logoUrl:'', logoName:'', logoMime:'',
    companyName: E ? E.name : (t.name||'Company')+' Services',
    companyAddress: E ? (E.id==='TS' ? 'TalentSync Solutions LLC, Austin, TX' : 'APT IT Professional Services, Inc., Dallas, TX') : '',
    companyEmail: E ? E.from : 'billing@example.com',
    companyPhone: '+1 (555) 010-2040',
    invoiceLabel: apt ? 'TAX INVOICE' : 'INVOICE',
    invoicePrefix: E && E.id==='TS' ? 'TS' : E && E.id==='AP' ? 'AP' : 'INV',
    showConsultant:true, showPO:true, showServicePeriod:true, showTax:true, showSignature:true,
    footer:'Thank you for your business.', paymentTerms:'Net 30', currency:'USD',
    notes:'Please quote the invoice number with your remittance.',
    paymentInstructions:'ACH / wire details are provided on the remittance advice.'
  };
}
function tbConfig(t){
  if(!t.config) t.config = tbDefaultConfig(t);
  else {
    const d = tbDefaultConfig(t);
    for(const k of Object.keys(d)) if(t.config[k]===undefined) t.config[k]=d[k];
  }
  return t.config;
}
function tbLogoMarkup(c, cls){
  if(c.logoUrl){
    const safe = c.logoMime==='image/svg+xml' ? 'is-logo-img' : 'is-logo-img';
    return \`<img class="\${cls||safe}" src="\${c.logoUrl}" alt="\${tbEsc(c.companyName||'Logo')}">\`;
  }
  const accent = tbEsc(c.accent||'#1677d2');
  const letter = tbEsc((c.logoText||'A').slice(0,1).toUpperCase());
  return \`<div class="is-logo" style="background:\${accent}">\${letter}</div>\`;
}
function sanitizeSvg(text){
  let s = String(text||'');
  s = s.replace(/<script[\\s\\S]*?<\\/script>/gi,'');
  s = s.replace(/\\son[a-z]+\\s*=\\s*("[^"]*"|'[^']*'|[^\\s>]+)/gi,'');
  s = s.replace(/javascript:/gi,'');
  s = s.replace(/<foreignObject[\\s\\S]*?<\\/foreignObject>/gi,'');
  s = s.replace(/xlink:href\\s*=\\s*("\\s*javascript:[^"]*"|'\\s*javascript:[^']*')/gi,'');
  return s;
}
function tbAcceptLogo(file, t){
  const c = tbConfig(t);
  if(!file) return { ok:false, err:'Choose an image file.' };
  const mime = (file.type||'').toLowerCase();
  const ext = (file.name||'').toLowerCase().match(/\\.([a-z0-9]+)$/);
  const okExt = ext && ['png','jpg','jpeg','webp','svg'].includes(ext[1]);
  if(!LOGO_OK.includes(mime) && !okExt) return { ok:false, err:'Use PNG, JPG, WebP or SVG.' };
  if(file.size > LOGO_MAX_BYTES) return { ok:false, err:'Logo must be 350 KB or smaller for prototype storage.' };
  return new Promise(resolve=>{
    const reader = new FileReader();
    reader.onerror = ()=>resolve({ ok:false, err:'Could not read that file.' });
    reader.onload = ()=>{
      let url = reader.result;
      if(mime==='image/svg+xml' || (ext && ext[1]==='svg')){
        try{
          const raw = atob(String(url).split(',')[1]||'');
          const clean = sanitizeSvg(raw);
          url = 'data:image/svg+xml;base64,'+btoa(clean);
        }catch(e){ return resolve({ ok:false, err:'SVG could not be sanitized safely.' }); }
      }
      if(String(url).length > LOGO_MAX_BYTES * 1.45) return resolve({ ok:false, err:'Encoded logo is too large for session storage.' });
      c.logoUrl = url; c.logoName = file.name; c.logoMime = mime || (ext?('image/'+ext[1]):'');
      resolve({ ok:true });
    };
    reader.readAsDataURL(file);
  });
}
function tbPublishedForEntity(entityId){
  return TB.templates.find(t=>t.entityKey===entityId && t.status==='Published')
    || TB.templates.find(t=>t.entityKey===entityId)
    || TB.templates.find(t=>t.id===(ENTITIES[entityId]||{}).templateId)
    || null;
}
function tbSnapForEntity(entityId){
  const t = tbPublishedForEntity(entityId);
  const E = ENTITIES[entityId] || {};
  if(!t){
    return { templateId:null, templateName:E.template||entityId, version:1, status:'Fallback', entityKey:entityId, config:{
      accent: entityId==='TS'?'#C2570C':'#1677d2', logoText:E.mark||entityId, logoUrl:'', companyName:E.name||'', companyAddress:'',
      companyEmail:E.from||'', companyPhone:'', invoiceLabel:'INVOICE', invoicePrefix:entityId||'INV',
      showConsultant:true, showPO:true, showServicePeriod:true, showTax:true, showSignature:false,
      footer:'Please quote the invoice number with your remittance.', paymentTerms:'', currency:'USD', notes:'', paymentInstructions:''
    }};
  }
  const c = tbConfig(t);
  return {
    templateId:t.id, templateName:t.name, version:t.version||1, status:t.status, entityKey:t.entityKey||entityId,
    config: JSON.parse(JSON.stringify({
      accent:c.accent, logoText:c.logoText, logoUrl:c.logoUrl||'', logoName:c.logoName||'', logoMime:c.logoMime||'',
      companyName:c.companyName, companyAddress:c.companyAddress||'', companyEmail:c.companyEmail, companyPhone:c.companyPhone,
      invoiceLabel:c.invoiceLabel, invoicePrefix:c.invoicePrefix,
      showConsultant:!!c.showConsultant, showPO:!!c.showPO, showServicePeriod:!!c.showServicePeriod, showTax:!!c.showTax, showSignature:!!c.showSignature,
      footer:c.footer||'', paymentTerms:c.paymentTerms||'', currency:c.currency||'USD', notes:c.notes||'', paymentInstructions:c.paymentInstructions||''
    }))
  };
}
function invTemplateSnap(i){
  if(i && i.templateSnap && i.templateSnap.config) return i.templateSnap;
  return tbSnapForEntity(i ? i.entity : 'TS');
}
function tbPreview(t){
  const c=tbConfig(t); const accent=tbEsc(c.accent);
  return \`<div class="is-doc" style="--is-accent:\${accent}"><div class="is-doc-head"><div class="is-company">\${tbLogoMarkup(c)}<div><strong>\${tbEsc(c.companyName||c.logoText||'Your Company')}</strong><small>\${tbEsc(c.companyAddress||'')}<br>\${tbEsc(c.companyEmail||'')}<br>\${tbEsc(c.companyPhone||'')}</small></div></div><div class="is-invno"><strong>\${tbEsc(c.invoiceLabel||'INVOICE')}</strong><small># \${tbEsc(c.invoicePrefix||'INV')}-202610-0082</small><small>Issue date · Oct 29, 2026</small><small>Due date · Nov 28, 2026</small></div></div><div class="is-billgrid"><div><label>BILLED TO</label><strong>Northstar Medical Group</strong><small>Accounts Payable<br>Hyderabad, India</small></div><div><label>INVOICE DETAILS</label><strong>Consultant placement services</strong><small>\${c.showServicePeriod?'Service period · Oct 1–31, 2026<br>':''}\${c.showPO?'PO reference · PO-APT-2048':''}</small>\${c.showConsultant?'<small>Consultant · Priya Sharma</small>':''}</div></div><table class="is-lines"><thead><tr><th>Description</th><th>Qty / Hours</th><th>Rate</th><th class="right">Amount</th></tr></thead><tbody><tr><td><strong>Placement services</strong><small>Approved consulting hours</small></td><td>160</td><td>$85.00</td><td class="right">$13,600.00</td></tr><tr><td><strong>Approved expenses</strong><small>Reimbursable expenses</small></td><td>1</td><td>$240.00</td><td class="right">$240.00</td></tr></tbody></table><div class="is-total"><div><span>Subtotal</span><b>$13,840.00</b>\${c.showTax?'<span>Tax (10%)</span><b>$1,384.00</b>':''}<span>Adjustments</span><b>$0.00</b><strong>Total due</strong><strong class="is-grand">$\${c.showTax?'15,224.00':'13,840.00'}</strong></div></div><div class="is-bottom"><div><strong>Payment terms</strong><small>\${tbEsc(c.paymentTerms||'Net 30')}</small>\${c.paymentInstructions?'<strong>Payment instructions</strong><small>'+tbEsc(c.paymentInstructions)+'</small>':''}<strong>Notes</strong><small>\${tbEsc(c.notes||'')}</small><small>\${tbEsc(c.footer||'')}</small></div>\${c.showSignature?'<div class="is-sign"><span>Authorized signature</span><b>__________________</b></div>':''}</div><div class="is-doc-foot">Preview sample · Live invoices use a snapshot of this template at generation</div></div>\`;
}
function saveTB(){
  try{
    const payload = { v:1, templates:TB.templates, history:TB.history, assignment:TB.assignment, perms:TB.perms, role:TB.role, selected:TB.selected, tab:TB.tab };
    sessionStorage.setItem(TB_STORE_KEY, JSON.stringify(payload));
  }catch(e){
    toast('Could not save templates — storage may be full. Remove large logos and try again.','warning');
  }
}
function loadTB(){
  try{
    const raw = sessionStorage.getItem(TB_STORE_KEY); if(!raw) return;
    const s = JSON.parse(raw); if(!s || !Array.isArray(s.templates) || !s.templates.length) return;
    TB.templates = s.templates; TB.history = s.history||[]; TB.assignment = Object.assign(TB.assignment, s.assignment||{});
    TB.perms = Object.assign(TB.perms, s.perms||{}); if(s.role) TB.role = s.role;
    if(s.selected && TB.templates.some(t=>t.id===s.selected)) TB.selected = s.selected;
    if(s.tab) TB.tab = s.tab;
    TB.templates.forEach(t=>tbConfig(t));
  }catch(e){ /* keep defaults */ }
}
function canPerm(key){
  if(TB.role==='Super Admin') return true;
  return !!TB.perms[key];
}`;

if (!html.includes(oldTbBlockStart)) {
  // Try a shorter unique anchor if exact match fails due to wrapping
  console.error('tbConfig/tbPreview block not found exactly — checking...');
  process.exit(1);
}
mustReplace('tbConfig+helpers', oldTbBlockStart, newTbBlock);

/* Fix STORE_KEY reference order: TB helpers reference STORE_KEY which is defined earlier — good.
   But we inserted TB_STORE_KEY = STORE_KEY + '-templates' AFTER TB object which is after STORE_KEY — good. */

fs.writeFileSync(file, html);
console.log('Pass 1 written. Bytes:', html.length);
