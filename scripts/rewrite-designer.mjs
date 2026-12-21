import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html');
let html = fs.readFileSync(file, 'utf8');

const start = html.indexOf(" if(TB.tab==='designer') { const c=tbConfig(t); body=");
const end = html.indexOf("\n if(TB.tab==='assign')", start);
if (start < 0 || end < 0) {
  console.error('bounds', start, end);
  process.exit(1);
}

const helper = `
function tbDesignerBody(t, locked){
  const c = tbConfig(t);
  const entityOpts = '<option value="">Unassigned</option>' + Object.values(ENTITIES).map(E =>
    '<option value="'+E.id+'" '+(t.entityKey===E.id?'selected':'')+'>'+tbEsc(E.short)+' ('+E.id+')</option>'
  ).join('');
  const logoPreview = c.logoUrl
    ? '<img class="is-logo-img" src="'+c.logoUrl+'" alt="Logo preview"><span class="tb-muted">'+tbEsc(c.logoName||'Uploaded logo')+'</span>'
    : '<div class="is-logo" style="background:'+tbEsc(c.accent)+'">'+tbEsc((c.logoText||'A').slice(0,1).toUpperCase())+'</div><span class="tb-muted">Initials fallback · PNG, JPG, WebP or SVG · max 350 KB</span>';
  const logoActions = locked ? '' : (
    '<button type="button" class="btn btn-sm" data-act="tbLogoPick">'+(c.logoUrl?'Replace logo':'Upload logo')+'</button>' +
    (c.logoUrl ? tbButton('Remove logo','remove-logo','btn btn-sm') : '')
  );
  const toggles = [['showConsultant','Show consultant name'],['showPO','Show purchase order reference'],['showServicePeriod','Show service period'],['showTax','Show tax breakdown'],['showSignature','Show authorized signature']]
    .map(([k,label]) => '<label class="is-toggle"><span>'+label+'</span><input type="checkbox" data-tbconfig="'+k+'" '+(c[k]?'checked':'')+'></label>').join('');
  return ''+
    '<div class="is-editor-head"><div><div class="eyebrow">Template editor / '+tbEsc(t.name)+'</div>'+
    '<h2 class="card-title">Customize invoice template</h2>'+
    '<p class="card-sub">Edit the invoice using familiar form controls and see the document preview update. No drag-and-drop canvas.</p></div>'+
    '<div class="tb-toolbar">'+tbButton('Cancel','cancel-edit','btn btn-sm')+tbButton('Refresh preview','refresh-preview','btn btn-sm')+tbButton('Save template changes','save-config','btn btn-primary')+'</div></div>'+
    (locked ? '<div class="tb-notice tb-danger" style="margin-bottom:12px">Template customization access is disabled for HR. You can still preview and use approved templates if invoice creation and template selection are permitted.</div>' : '')+
    '<div class="is-workspace"><section class="is-form-panel">'+
    '<div class="is-section-title"><span>01</span><div><strong>Template identity</strong><small>Name, branding and invoice heading</small></div></div>'+
    '<div class="is-form-grid">'+
      tbField('Template name','cfg-name',t.name)+
      tbField('Invoice heading','cfg-label',c.invoiceLabel)+
      tbField('Company / entity name','cfg-company',c.companyName)+
      tbField('Company address','cfg-address',c.companyAddress||'')+
      tbField('Logo text / initials','cfg-logo',c.logoText)+
      tbField('Billing email','cfg-email',c.companyEmail,'email')+
      tbField('Contact phone','cfg-phone',c.companyPhone)+
      '<div class="tb-field is-span-2"><label>Company logo</label><div class="is-logo-upload"><div class="preview-row">'+logoPreview+'</div>'+
      '<div class="tb-toolbar">'+logoActions+'<input type="file" id="tb-logo-file" hidden accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"></div>'+
      '<div id="tb-logo-err" class="err" hidden></div></div></div>'+
      '<div class="tb-field"><label for="tb-cfg-accent">Brand accent colour</label><div class="is-color-row"><input id="tb-cfg-accent" data-tbconfig="accent" type="color" value="'+tbEsc(c.accent)+'"><span>Used on the live invoice band and headings</span></div></div>'+
      tbField('Invoice number prefix','cfg-prefix',c.invoicePrefix)+
      tbField('Linked entity','cfg-entity',t.entityKey||'','select',entityOpts)+
    '</div>'+
    '<div class="is-section-title"><span>02</span><div><strong>Invoice content</strong><small>Choose the business details shown</small></div></div>'+
    '<div class="is-toggle-list">'+toggles+'</div>'+
    '<div class="is-section-title"><span>03</span><div><strong>Payment &amp; footer</strong><small>Terms and notes displayed at the bottom</small></div></div>'+
    '<div class="is-form-grid">'+
      tbField('Payment terms','cfg-terms',c.paymentTerms)+
      tbField('Currency','cfg-currency',c.currency,'select',tbSelectOptions(['USD','INR','GBP','EUR','CAD','AUD'],c.currency))+
      '<div class="tb-field is-span-2"><label for="tb-cfg-payinst">Payment instructions</label><textarea id="tb-cfg-payinst" data-tbconfig="paymentInstructions">'+tbEsc(c.paymentInstructions||'')+'</textarea></div>'+
      '<div class="tb-field is-span-2"><label for="tb-cfg-notes">Invoice notes</label><textarea id="tb-cfg-notes" data-tbconfig="notes">'+tbEsc(c.notes)+'</textarea></div>'+
      '<div class="tb-field is-span-2"><label for="tb-cfg-footer">Footer message</label><textarea id="tb-cfg-footer" data-tbconfig="footer">'+tbEsc(c.footer)+'</textarea></div>'+
    '</div>'+
    '<div class="tb-notice">Published branding applies to <b>new</b> invoices via a snapshot at generation. Previously issued invoices keep the version they were created with.</div>'+
    '</section><section class="is-preview-panel">'+
    '<div class="is-preview-top"><div><strong>Live document preview</strong><small>A4 · Portrait · Sample staffing invoice</small></div><span class="tb-status">'+tbEsc(t.status)+'</span></div>'+
    '<div class="is-preview-scroll"><div id="is-preview-document">'+tbPreview(t)+'</div></div>'+
    '<div class="is-preview-actions"><span class="tb-muted">Preview only · no invoice is sent</span>'+tbButton('Publish version','publish','btn btn-primary btn-sm')+'</div>'+
    '</section></div>';
}
`;

const replacement = helper + `\n if(TB.tab==='designer') { body=tbDesignerBody(t, locked); }`;

html = html.slice(0, start) + replacement + html.slice(end);
fs.writeFileSync(file, html);

const scripts = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
try {
  new vm.Script(scripts.join('\n;\n'), { filename: 'index.html' });
  console.log('Syntax OK');
} catch (e) {
  console.error('Still broken:', e.message);
  const m = /index\.html:(\d+)/.exec(String(e.stack));
  const line = m ? +m[1] : 0;
  const lines = scripts.join('\n;\n').split(/\n/);
  console.error(lines.slice(Math.max(0, line - 3), line + 4).map((l, i) => `${line - 2 + i}| ${l.slice(0, 220)}`).join('\n'));
  process.exit(1);
}
