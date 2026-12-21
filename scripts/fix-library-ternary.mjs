import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html');
let html = fs.readFileSync(file, 'utf8');

const bad = `</div>\`;
 function tbDesignerBody`;
const good = `</div>\`}\`;
 function tbDesignerBody`;

if (!html.includes("tb-empty")) {
  console.error('tb-empty missing');
  process.exit(1);
}

if (html.includes(bad)) {
  html = html.replace(bad, good);
  console.log('fixed empty-state close via designer boundary');
} else {
  // try generic: empty create template button close
  const needle = "${tbButton('Create template','create','btn btn-primary')}</div></div>`;";
  const fixed = "${tbButton('Create template','create','btn btn-primary')}</div></div>`}`;";
  if (!html.includes(needle)) {
    const idx = html.indexOf('tb-empty');
    console.log(html.slice(idx, idx + 450));
    process.exit(1);
  }
  html = html.replace(needle, fixed);
  console.log('fixed empty-state close via needle');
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
  console.error(lines.slice(Math.max(0, line - 2), line + 5).map((l, i) => `${line - 1 + i}| ${l.slice(0, 200)}`).join('\n'));
  process.exit(1);
}
