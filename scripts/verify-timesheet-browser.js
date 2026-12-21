// Optional browser QA. Run with Playwright available on NODE_PATH and a local static server.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const T = require('./timesheet-core');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const root = process.env.HRMS_URL || 'http://127.0.0.1:8765/';
    const page = await browser.newPage({ viewport: { width: 1440, height: 920 }, acceptDownloads: true });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const open = route => page.evaluate(r => go('#/' + r), route);
    const click = (name, scope = page) => scope.getByRole('button', { name, exact: true }).click();
    const role = name => page.getByLabel('Prototype role').selectOption(name);
    const dialog = () => page.getByRole('dialog');
    const visible = locator => locator.waitFor({ state: 'visible' });
    const day = T.today(), start = T.week(day), saturday = T.plus(start, -2);
    const dateLabel = d => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(T.utc(d));
    const screenshots = process.env.HRMS_SCREENSHOTS;
    const shot = name => screenshots && page.screenshot({ path: path.join(screenshots, name), fullPage: true, animations: 'disabled' });
    const snapshotFinance = () => page.evaluate(() => ({
      payroll: JSON.stringify(S.data.payroll), invoices: JSON.stringify(S.data.invoices), ts: JSON.stringify(S.data.timesheets),
      employees: JSON.stringify(S.data.payroll.employees), placements: JSON.stringify(S.data.placements)
    }));
    await page.goto(root + '#/employee-time', { waitUntil: 'domcontentloaded' });
    await visible(page.getByRole('heading', { name: 'Weekly timesheet', exact: true }));
    const finance = await snapshotFinance();
    await shot('aptcore-timesheet-weekly.png');
    await click('Copy previous week');
    await click('Copy as draft', page.getByRole('alertdialog'));
    await visible(page.getByRole('rowheader', { name: 'Monthly reporting', exact: true }));
    await click('Copy previous week');
    await click('Copy as draft', page.getByRole('alertdialog'));
    await visible(page.getByText(/Nothing copied/));

    await click('Add project / task');
    await page.locator('#ts-entry-project').selectOption('internal');
    await page.locator('#ts-entry-task').selectOption('training');
    await click('Add row', dialog());
    await visible(page.getByRole('rowheader', { name: /Training/ }));
    await click('Add time entry');
    assert.equal(await page.evaluate(() => document.querySelector('.app').inert), true);
    await page.locator('#ts-entry-search').fill('internal');
    assert.ok((await page.locator('#ts-entry-project option').allTextContents()).some(t => t.includes('Internal')));
    await page.locator('#ts-entry-project').selectOption('internal');
    await page.locator('#ts-entry-task').selectOption('training');
    await page.locator('#ts-entry-hours').fill('1');
    await page.locator('#ts-entry-minutes').fill('65');
    await click('Save Entry', dialog());
    await visible(page.getByText('Use whole hours and minutes between 0 and 59.'));
    await page.locator('#ts-entry-minutes').fill('0');
    await page.locator('#ts-entry-description').fill('Browser QA: course A');
    await click('Save & Add Another', dialog());
    assert.equal(await page.locator('#ts-entry-task').inputValue(), 'training');
    assert.equal(await page.locator('#ts-entry-hours').inputValue(), '');
    await page.locator('#ts-entry-minutes').fill('45');
    await page.locator('#ts-entry-description').fill('Browser QA: course B');
    await click('Save Entry', dialog());
    await dialog().waitFor({ state: 'hidden' });
    const reconcile = page.locator(`#ts-cell-${day}-ops-recon`);
    await reconcile.fill('3:15');
    await reconcile.press('Enter');
    await reconcile.press('Alt+ArrowDown');
    assert.notEqual(await page.evaluate(() => document.activeElement?.id), await reconcile.getAttribute('id'));
    await click('Daily');
    await visible(page.getByText('3h 15m', { exact: true }));
    await visible(page.getByText('Browser QA: course A', { exact: true }));
    await visible(page.getByText('Browser QA: course B', { exact: true }));
    await click('Delete Planning & meetings entry');
    await click('Delete entry', page.getByRole('alertdialog'));
    await page.getByText('Weekly planning.', { exact: true }).waitFor({ state: 'hidden' });
    await click('Save draft');
    console.log('Employee entry: add, inline keyboard edit, daily view and delete passed.');

    // Saving a failed change must not mutate the underlying draft.
    await click('Edit Reconciliation');
    await page.locator('#ts-entry-hours').fill('4');
    await page.evaluate(() => { window.qaWrite = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('test quota'); }; });
    await click('Save Entry', dialog());
    await visible(dialog().getByRole('alert'));
    assert.equal(await page.locator('#ts-entry-hours').inputValue(), '4');
    await page.evaluate(() => { Storage.prototype.setItem = window.qaWrite; });
    await click('Save Entry', dialog());
    await dialog().waitFor({ state: 'hidden' });

    await page.locator('#ts-jump').fill(saturday);
    await click('Copy previous day');
    await click('Copy as draft', page.getByRole('alertdialog'));
    await visible(page.getByText('Matched ledger transactions.', { exact: true }));
    await click('Copy previous day');
    await click('Copy as draft', page.getByRole('alertdialog'));
    await visible(page.getByText(/Nothing copied/));
    await click('This week');
    await click('Review & Submit');
    await click('Submit selected days', dialog());
    await visible(page.getByText('Pending Approval', { exact: true }).last());
    await open('employee-time-approvals');
    await visible(page.getByText('You don’t have access to this workspace'));
    await role('manager');
    await page.locator('#ts-queue-search').fill('E-1114');
    await visible(page.getByRole('button', { name: `Review Jabez Livingstone for ${dateLabel(day)}`, exact: true }));
    await click(`Review Jabez Livingstone for ${dateLabel(day)}`);
    await click('Return for Correction', dialog());
    await click('Return submission', dialog());
    await visible(page.getByText(/Explain what the employee needs to correct/));
    await page.locator('#ts-return-reason').fill('Training: add the course title for both entries.');
    await click('Return submission', dialog());
    await visible(page.getByText('Training: add the course title for both entries.').first());
    await click('Close panel');
    await open('employee-time');
    await role('employee');
    await visible(page.getByText('Training: add the course title for both entries.').first());
    await page.getByRole('button', { name: 'Edit Training', exact: true }).first().click();
    await page.locator('#ts-entry-description').fill('Browser QA: course A, accessibility training');
    await click('Save Entry', dialog());
    await click('Review & Submit');
    await click('Submit selected days', dialog());
    await open('employee-time-approvals');
    await role('manager');
    await click(`Review Jabez Livingstone for ${dateLabel(day)}`);
    await visible(dialog().getByText('Resubmitted', { exact: true }));
    assert.equal(await page.getByRole('heading', { name: 'Jabez Livingstone', exact: true }).count(), 1);
    await click('Approve', dialog());
    await click('Clear filters');
    await shot('aptcore-timesheet-approvals.png');
    await page.locator('#ts-queue-status').selectOption('');
    await click('Next', page.locator('.pager'));
    await visible(page.getByText('Page 2 of 2', { exact: true }));
    await click('Clear filters');
    await page.locator('#ts-queue-exception').selectOption('bulk');
    await page.getByRole('checkbox', { name: 'Select all eligible submissions on this page' }).check();
    assert.match(await page.locator('.ts-bulk strong').textContent(), /\b(?:10|11|12) selected/);
    await click('Approve selected', page.locator('.ts-bulk'));
    await click('Approve selected', page.getByRole('alertdialog'));
    await visible(page.getByRole('status').getByText(/submissions approved/));
    console.log('Manager: return, resubmission, individual approval, pagination and bulk approval passed.');

    await open('employee-time-reports');
    await visible(page.getByText('You don’t have access to this workspace'));
    await role('hr');
    await page.locator('#ts-report-dept').selectOption('Finance');
    await page.locator('#ts-report-search').fill('Jabez');
    await shot('aptcore-timesheet-reports.png');
    await click('View details for Jabez Livingstone');
    await visible(dialog().getByRole('region', { name: 'Monthly timesheet calendar' }));
    await click('Close panel');
    const readDownload = async label => {
      const event = page.waitForEvent('download');
      await click(label);
      const file = await event, stream = await file.createReadStream();
      const blocks = [];
      for await (const chunk of stream) blocks.push(chunk);
      return { name: file.suggestedFilename(), text: Buffer.concat(blocks).toString('utf8') };
    };
    const csv = await readDownload('CSV');
    assert.match(csv.name, /\.csv$/);
    assert.match(csv.text, /Jabez Livingstone/);
    assert.doesNotMatch(csv.text, /Abraham|Kavya/);
    const excel = await readDownload('Excel');
    assert.match(excel.name, /\.xml$/);
    assert.match(excel.text, /ss:Type="Number"/);
    assert.match(excel.text, /Jabez Livingstone/);
    await page.evaluate(() => { window.print = () => { window.qaPrint = document.querySelector('#ts-print')?.innerText; }; });
    await click('Print / PDF');
    assert.match(await page.evaluate(() => window.qaPrint), /Jabez Livingstone/);
    console.log('HR: employee report, calendar and filtered CSV/Excel/print passed.');

    // Finance data is neither overwritten nor sourced from internal employee time.
    for (const [route, heading] of [['timesheets', 'Consultant timesheets'], ['invoices', 'Invoices & payments'], ['payroll', 'Payroll']]) {
      await open(route);
      await visible(page.getByRole('heading', { name: heading, exact: true }));
    }
    assert.deepEqual(await snapshotFinance(), finance);
    await open('module?name=Timesheets');
    await visible(page.getByRole('heading', { name: 'My Timesheets', exact: true }));
    await role('unassigned');
    await visible(page.getByText('No assigned tasks', { exact: true }));
    await role('employee');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await visible(page.locator('.ts-daybody > .ts-entry-list').getByText('Browser QA: course A, accessibility training'));

    await page.setViewportSize({ width: 390, height: 844 });
    await shot('aptcore-timesheet-mobile.png');
    await page.setViewportSize({ width: 320, height: 720 });
    for (const [route, actor] of [['employee-time', 'employee'], ['employee-time-approvals', 'manager'], ['employee-time-reports', 'hr']]) {
      await open(route);
      await role(actor);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(overflow, false, `${route} has page-level horizontal overflow`);
    }
    assert.deepEqual(errors, [], 'Browser page errors');
    console.log('Browser journeys passed: time entry, storage recovery, copy, submission, correction, approval, report, export, reload, mobile and finance routes.');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
