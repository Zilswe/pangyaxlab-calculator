const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { chromium, webkit, devices } = require('playwright');

async function run() {
  const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
  const args = ['--no-sandbox'];
  if (process.env.WIND_TEST_PROXY_SPKI) args.push('--ignore-certificate-errors-spki-list=' + process.env.WIND_TEST_PROXY_SPKI);
  const browser = await engine.launch(engine === chromium ? { executablePath: '/usr/bin/chromium', args } : {});
  try {
    const page = await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const requests = [];
    page.on('request', request => requests.push(request));
    const url = new URL('dashboard.html#real-section', process.env.TEST_URL || 'http://127.0.0.1:3000/').href;
    assert.equal((await page.goto(url)).status(), 200);
    await page.locator('#real').getByText('Missing Fixtures').first().waitFor();
    assert.equal(await page.locator('#real').getByText('Missing Fixtures').count(), 4);
    const buffers = await page.evaluate(async () => {
      const { drawFixture, validationCases } = await import('./validation-fixtures.mjs');
      const fixture = validationCases();
      const canvas = document.createElement('canvas');
      return [fixture.find(row => row.width === 2796 && row.group === 'normal' && row.angle === 105),
        fixture.find(row => row.id === 'bonus-2796-315-7')].map(row => {
        drawFixture(canvas, row);
        return canvas.toDataURL('image/png').split(',')[1];
      });
    });
    // Generated blobs exercise the upload flow only; they are not part of the real-fixture evidence.
    const upload = page.locator('#real-files');
    await upload.setInputFiles([...buffers.map((data, index) => ({
      name: `Synthetic-upload-${index + 1}.png`, mimeType: 'image/png', buffer: Buffer.from(data, 'base64'),
    })), { name: 'Broken.png', mimeType: 'image/png', buffer: Buffer.from('invalid') }]);
    await page.locator('#real-progress').getByText('ประมวลผล 3 ไฟล์').waitFor();
    const cards = page.locator('.real-card');
    await cards.nth(0).getByText('Returned Angle', { exact: true }).waitFor();
    assert.equal(await cards.nth(0).locator('img').count(), 2);
    await cards.nth(1).getByText('Abstained', { exact: true }).waitFor();
    await cards.nth(1).getByText(/Unable to determine angle.*(?:ARROW_|HUD_)/).waitFor();
    assert.ok(await cards.nth(1).locator('img').count() >= 1);
    await cards.nth(2).getByText('Failed', { exact: true }).waitFor();

    await cards.nth(0).locator('select').selectOption('Real-01');
    await cards.nth(0).getByText('108.7°', { exact: true }).waitFor();
    assert.equal(await cards.nth(1).locator('option[value=Real-01]').evaluate(option => option.disabled), true);
    await cards.nth(0).getByText('Unverified', { exact: true }).waitFor();
    await cards.nth(0).locator('summary').click();
    await cards.nth(0).locator('input[type=number]').fill('105');
    await cards.nth(0).locator('input[type=text]').fill('Known geometry of the generated test image');
    assert.equal(await cards.nth(0).getByText('Angular Error', { exact: true }).count(), 0);
    await cards.nth(0).locator('input[type=checkbox]').check();
    await cards.nth(0).getByText(/Verified ·/).waitFor();
    await cards.nth(0).getByText('Angular Error', { exact: true }).waitFor();

    if (process.env.WIND_SCREENSHOT) {
      await upload.setInputFiles(process.env.WIND_SCREENSHOT);
      await page.locator('#real-progress').getByText('ประมวลผล 4 ไฟล์').waitFor();
      await cards.nth(3).getByText('Returned Angle', { exact: true }).waitFor();
      await cards.nth(3).getByText('Unverified', { exact: true }).waitFor();
      assert.equal(await cards.nth(3).locator('select').inputValue(), '');
    }

    const download = page.waitForEvent('download');
    await page.locator('#real-export').click();
    const report = JSON.parse(await readFile(await (await download).path(), 'utf8'));
    assert.equal(report.kind, 'real-screenshot-regression');
    assert.equal(report.rows[0].caseId, 'Real-01');
    assert.ok(report.rows[0].angularError <= 1);
    assert.ok(report.rows[0].regressionDifference >= 3);
    assert.equal(report.rows[1].currentAngle, null);
    assert.match(report.rows[1].reason, /^(ARROW_|HUD_)/);
    assert.equal(report.rows[2].detectionStatus, 'Failed');
    if (process.env.WIND_SCREENSHOT) console.log('Historical screenshot:', JSON.stringify(report.rows[3]));
    assert.equal(report.baselineCases.filter(row => row.fixtureStatus === 'Missing Fixtures').length, 3);
    assert.equal(JSON.stringify(report).includes('data:image'), false);
    assert.deepEqual(requests.filter(request => !['GET', 'HEAD'].includes(request.method())), []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine.name()} · Real upload/dashboard · iPhone viewport simulation`);
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
