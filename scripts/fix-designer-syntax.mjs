import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html');
let html = fs.readFileSync(file, 'utf8');

/* Replace Linked entity tbField — remove nested template literal */
{
  const re = /\$\{tbField\('Linked entity','cfg-entity',t\.entityKey\|\|'',\s*'select',\s*'[\s\S]*?\.join\(''\)\)\}/;
  if (!re.test(html)) {
    console.error('linked entity not found');
    process.exit(1);
  }
  html = html.replace(
    re,
    "${tbField('Linked entity','cfg-entity',t.entityKey||'','select','<option value=\"\">Unassigned</option>'+Object.values(ENTITIES).map(function(E){return '<option value=\"'+E.id+'\" '+(t.entityKey===E.id?'selected':'')+'>'+tbEsc(E.short)+' ('+E.id+')</option>';}).join(''))}"
  );
  console.log('fixed linked entity');
}

/* Replace logo upload block between label Company logo and Brand accent colour */
{
  const start = html.indexOf('<div class="tb-field is-span-2"><label>Company logo</label>');
  const end = html.indexOf('<div class="tb-field"><label for="tb-cfg-accent">Brand accent colour</label>', start);
  if (start < 0 || end < 0) {
    console.error('logo bounds not found', start, end);
    process.exit(1);
  }
  const block =
    '<div class="tb-field is-span-2"><label>Company logo</label><div class="is-logo-upload"><div class="preview-row">' +
    "${c.logoUrl?('<img class=\"is-logo-img\" src=\"'+c.logoUrl+'\" alt=\"Logo preview\"><span class=\"tb-muted\">'+tbEsc(c.logoName||'Uploaded logo')+'</span>'):('<div class=\"is-logo\" style=\"background:'+tbEsc(c.accent)+'\">'+tbEsc((c.logoText||'A').slice(0,1).toUpperCase())+'</div><span class=\"tb-muted\">Initials fallback · PNG, JPG, WebP or SVG · max 350 KB</span>')}" +
    '</div><div class="tb-toolbar">' +
    "${locked?'':('<button type=\"button\" class=\"btn btn-sm\" data-act=\"tbLogoPick\">'+(c.logoUrl?'Replace logo':'Upload logo')+'</button>'+(c.logoUrl?tbButton('Remove logo','remove-logo','btn btn-sm'):''))}" +
    '<input type="file" id="tb-logo-file" hidden accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"></div><div id="tb-logo-err" class="err" hidden></div></div></div>';
  html = html.slice(0, start) + block + html.slice(end);
  console.log('fixed logo block');
}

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
  console.error(lines.slice(Math.max(0, line - 2), line + 2).map((l, i) => `${line - 1 + i}| ${l.slice(0, 240)}`).join('\n'));
  process.exit(1);
}
