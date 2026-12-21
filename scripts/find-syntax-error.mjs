import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html');
const html = fs.readFileSync(file, 'utf8');
const scripts = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
const code = scripts.join('\n;\n');
try {
  new vm.Script(code, { filename: 'index.html' });
  console.log('OK');
} catch (e) {
  console.error(e.message);
  const m = /index\.html:(\d+)/.exec(String(e.stack));
  const line = m ? +m[1] : 0;
  const lines = code.split(/\n/);
  console.error(lines.slice(Math.max(0, line - 6), line + 6).map((l, i) => `${line - 5 + i}| ${l}`).join('\n'));
}
