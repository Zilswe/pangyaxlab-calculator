const assert = require('node:assert/strict');
const { readFile, writeFile } = require('node:fs/promises');
const { chromium, webkit, devices } = require('playwright');

async function verify() {
  const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
  const chromiumArgs = ['--no-sandbox'];
  if (process.env.WIND_TEST_PROXY_SPKI) chromiumArgs.push(
    '--ignore-certificate-errors-spki-list=' + process.env.WIND_TEST_PROXY_SPKI,
  );
  const browser = await engine.launch(engine === chromium ? { executablePath: '/usr/bin/chromium', args: chromiumArgs } : {});
  try {
    const page = await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const url = new URL('dashboard.html', process.env.TEST_URL || 'http://127.0.0.1:3000/').href;
    assert.equal((await page.goto(url + '?case=bonus-2796-315-7')).status(), 200);
    assert.equal(await page.locator('#fixture').inputValue(), 'bonus-2796-315-7');
    await page.locator('#overlay').waitFor();
    await page.locator('#real').getByText('Missing Fixtures').first().waitFor();
    assert.equal(await page.locator('#real tbody tr').count(), 4);
    await page.locator('#run').click();
    await page.locator('#progress[data-state=complete]').waitFor({ timeout: 360_000 });
    await page.getByText('200 ภาพ · ผ่าน', { exact: false }).waitFor();
    const download = page.waitForEvent('download');
    await page.locator('#export').click();
    const result = JSON.parse(await readFile(await (await download).path(), 'utf8'));
    if (process.env.RESULT_FILE) await writeFile(process.env.RESULT_FILE, JSON.stringify(result, null, 2));
    assert.equal(result.rows.length, 200);
    assert.equal(result.rows.filter(row => row.pipelineError).length, 0);
    assert.equal(result.kind, 'synthetic-validation');
    assert.ok(!('realBaselines' in result));
    assert.equal(result.variations.bonus.total, 8);
    assert.equal(result.groups.normal.total, 64);
    assert.equal(result.groups.normal.passed, 64);
    assert.equal(result.occlusion.total, 32);
    assert.equal(result.occlusion.severeErrors, 0);
    assert.equal(result.variations['bonus-heavy'].passed, 8);
    assert.ok(result.variations['bonus-light'].passed > 0);
    const originalRegression = result.rows.find(row => row.id === 'bonus-2796-315-7');
    assert.equal(originalRegression.prediction, null);
    assert.match(originalRegression.reason, /^ARROW_/);
    assert.equal(result.rows.filter(row => row.reversal).length, 0);
    assert.equal(result.groups.adverse.total, 120);
    assert.equal(result.groups.control.total, 16);
    assert.ok(result.groups.normal.locateRate >= .99);
    assert.ok(result.groups.normal.mae <= 1);
    assert.ok(result.groups.normal.p95 <= 2);
    assert.equal(result.groups.normal.reversals, 0);
    assert.equal(result.meetsNormalTarget, true);
    const failures = page.locator('#failures button');
    if (await failures.count()) {
      await failures.first().click();
      await page.locator('#detail').getByText(/อ้างอิง/).waitFor();
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ engine: engine.name(), groups: result.groups, bonus: result.variations.bonus, occlusion: result.occlusion }, null, 2));
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
