import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
const code = scripts.join('\n;\n');
try {
  new vm.Script(code, { filename: 'index.html' });
  console.log('Syntax OK. Script chars:', code.length);
} catch (e) {
  console.error('SYNTAX ERROR:', e.message);
  process.exit(1);
}

const checks = [
  'tbSnapForEntity', 'invTemplateSnap', 'invEditable', 'canPerm', 'mEditInv',
  'ACT.saveEditInvoice', 'ACT.tbLogoPick', 'sanitizeSvg', 'loadTB', 'saveTB',
  'templateSnap:snap', 'Payment reminder (manual)', 'editinv:mEditInv',
  'tbDesignerBody', 'remove-logo', 'paymentInstructions', 'EMAIL_ATTACH_MAX',
  'invExtraLines', 'invExtraSubtotal', 'ACT.invAddExtraLine', 'Add service line'
];
let fail = 0;
for (const c of checks) {
  const ok = html.includes(c);
  console.log(ok ? '✓' : '✗', c);
  if (!ok) fail++;
}

// Structure: designer helper before assign
const iDes = html.indexOf('function tbDesignerBody');
const iAssign = html.indexOf("if(TB.tab==='assign')");
const iLib = html.indexOf("if(TB.tab==='library')");
console.log('order library < designerHelper < assign:', iLib < iDes && iDes < iAssign);

process.exit(fail ? 1 : 0);
