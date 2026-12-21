import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html');
const html = fs.readFileSync(file, 'utf8');
const start = html.indexOf("if(TB.tab==='designer')");
const end = html.indexOf("\n if(TB.tab==='assign')", start);
const chunk = html.slice(start, end);
console.log('chunk length', chunk.length);

// Find all ${ and } that might be unbalanced in template
// Simpler: write chunk to temp and try to parse as function body
const code = `function tbEsc(x){return x}\nfunction tbField(){return ''}\nfunction tbButton(){return ''}\nfunction tbSelectOptions(){return ''}\nfunction tbPreview(){return ''}\nfunction tbConfig(t){return t.config||{}}\nconst TB={role:'',perms:{},tab:'designer'}\nconst ENTITIES={}\nconst t={name:'',entityKey:'',status:''}\nconst locked=false\n` + chunk + `\n;`;
import('vm').then(vm => {
  try {
    new vm.Script(code, { filename: 'designer.js' });
    console.log('designer chunk OK alone');
  } catch (e) {
    console.error(e.message);
    const m = /designer\.js:(\d+)/.exec(String(e.stack));
    const line = m ? +m[1] : 0;
    const lines = code.split(/\n/);
    // show the long designer body with markers for ${
    const bodyLine = lines.find(l => l.includes("body=`"));
    if (!bodyLine) return;
    let depth = 0;
    let inTpl = false;
    let i = bodyLine.indexOf('body=`') + 6;
    const problems = [];
    while (i < bodyLine.length) {
      const ch = bodyLine[i];
      if (ch === '`' && bodyLine[i-1] !== '\\\\') {
        // nested template?
      }
      if (ch === '$' && bodyLine[i+1] === '{') {
        depth++;
        i += 2;
        continue;
      }
      if (ch === '}' && depth) {
        depth--;
        i++;
        continue;
      }
      i++;
    }
    console.log('final ${ depth', depth);
    // Find position of unclosed
    depth = 0;
    i = bodyLine.indexOf('body=`') + 6;
    let lastOpen = -1;
    while (i < bodyLine.length) {
      if (bodyLine[i] === '$' && bodyLine[i+1] === '{') {
        depth++;
        lastOpen = i;
        i += 2;
        continue;
      }
      if (bodyLine[i] === '}' && depth) {
        depth--;
        i++;
        continue;
      }
      // end of outer template
      if (bodyLine[i] === '`' && depth === 0) break;
      i++;
    }
    console.log('depth at end scan', depth, 'lastOpen snippet:', bodyLine.slice(lastOpen, lastOpen + 120));
  }
});
