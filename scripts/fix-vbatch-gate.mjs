import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html');
let html = fs.readFileSync(file, 'utf8');

const re = /function vBatch\(\)\{\s*if\(!canPerm\('create'\)\)\{[\s\S]*?\n  \}\n\n  const b = S\.ui\.batch;/;
if (!re.test(html)) {
  console.error('vBatch gate block not found');
  process.exit(1);
}

const fixed = `function vBatch(){
  if(!canPerm('create')){
    return '<div class="page">'+pageHead('Create invoice batch','Invoice creation is disabled for the current role.')+
      '<section class="card">'+alertBox('danger','lock','<b>Permission required.</b><span>Super Admin must enable <b>Create invoices</b> under Invoice templates → Roles &amp; permissions.</span><div>'+btn('Open permissions',{act:'go',a:'#/templates',cls:'btn-sm btn-primary'})+'</div>')+'</section></div>';
  }

  const b = S.ui.batch;`;

html = html.replace(re, fixed);

/* Also ensure archive confirm saves TB */
html = html.replace(
  `confirmBox('Archive '+x.name+'?','The template can no longer be assigned to new invoices. Invoices already issued keep their version.','Archive template','danger',()=>{x.status='Archived';if(TB.selected===x.id)TB.tab='library';});return;}`,
  `confirmBox('Archive '+x.name+'?','The template can no longer be assigned to new invoices. Invoices already issued keep their version.','Archive template','danger',()=>{x.status='Archived';if(TB.selected===x.id)TB.tab='library';saveTB();});return;}`
);

/* Fix openPayment if double-gated somehow — leave as is */

fs.writeFileSync(file, html);

const scripts = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
try {
  new vm.Script(scripts.join('\n;\n'), { filename: 'index.html' });
  console.log('Syntax OK after vBatch fix');
} catch (e) {
  console.error('Still broken:', e.message);
  process.exit(1);
}
