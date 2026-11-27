/* Smoke tests for APTCORE Data Table prefs + configs (Node, no DOM). */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'scripts', 'data-table.js'), 'utf8');

const store = {};
const sandbox = {
  window: null,
  globalThis: null,
  sessionStorage: {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  },
  document: {
    addEventListener() {},
    querySelectorAll() { return []; }
  },
  CSS: { escape: s => String(s).replace(/"/g, '\\"') },
  console
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.runInNewContext(src, sandbox);

const DT = sandbox.DT;
let fails = 0;
function assert(cond, msg) {
  if (!cond) { fails++; console.error('FAIL:', msg); }
  else console.log('ok:', msg);
}

assert(!!DT, 'DT global exists');
assert(!!DT.configs.invoices, 'invoices config registered');
assert(!!DT.configs.placements, 'placements config registered');
assert(!!DT.configs['pay-runs'], 'pay-runs config registered');
assert(!!DT.configs.calendars, 'calendars config registered');

const inv = DT.resolve('invoices');
assert(inv && inv.layout.order.includes('invoiceNumber'), 'invoice layout has invoiceNumber');
assert(inv.layout.visible.invoiceNumber === true, 'invoice number visible');
assert(inv.layout.visible.actions === true, 'actions locked visible');
assert(inv.views.some(v => v.id === 'overdue'), 'overdue system view');

/* Hide a non-locked column and persist */
DT.ui.draft = {
  tableId: 'invoices',
  order: inv.layout.order.slice(),
  visible: Object.assign({}, inv.layout.visible, { entity: false }),
  widths: {},
  pins: Object.assign({}, inv.layout.pins)
};
DT.applyDraft('invoices');
const after = DT.resolve('invoices');
assert(after.layout.visible.entity === false, 'entity hidden after apply');
assert(after.layout.visible.invoiceNumber === true, 'locked col still visible');

/* Reset restores */
DT.resetCols('invoices');
const reset = DT.resolve('invoices');
assert(reset.layout.visible.entity !== false, 'entity visible after reset');

/* Placements default hides cost columns */
const pl = DT.resolve('placements');
assert(pl.layout.visible.perDiem === false, 'per diem hidden by default');
assert(pl.layout.visible.applicant === true, 'applicant locked visible');

/* Saved view */
sandbox.prompt = () => 'Finance focus';
DT.createView('placements');
const pl2 = DT.resolve('placements');
assert(pl2.views.some(v => !v.system && v.label === 'Finance focus'), 'personal view created');

/* Invalid prefs fallback */
store[DT.STORE] = JSON.stringify({ v: 1, byActor: { anon: { invoices: { layout: { order: ['nope'], visible: { nope: true } } } } } });
const safe = DT.resolve('invoices');
assert(safe.layout.order.includes('invoiceNumber'), 'invalid prefs fall back to known columns');

/* Calendars has 10 columns matching fixed tbody */
assert(DT.configs.calendars.columns.length === 10, 'calendars has 10 columns');

if (fails) {
  console.error('\n' + fails + ' failure(s)');
  process.exit(1);
}
console.log('\nAll data-table smoke checks passed.');
