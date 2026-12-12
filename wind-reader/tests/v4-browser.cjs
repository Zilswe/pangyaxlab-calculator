const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require('playwright');

async function verify() {
  const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
  const args = ['--no-sandbox'];
  if (process.env.WIND_TEST_PROXY_SPKI) args.push('--ignore-certificate-errors-spki-list=' + process.env.WIND_TEST_PROXY_SPKI);
  const browser = await engine.launch(engine === chromium ? { executablePath: '/usr/bin/chromium', args } : {});
  try {
    const page = await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors = [];
    const outbound = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (!['GET', 'HEAD'].includes(request.method())) outbound.push(request.url()); });
    const target = new URL('v4/', process.env.TEST_URL || 'http://127.0.0.1:3000/').href;
    assert.equal((await page.goto(target)).status(), 200);
    const upload = page.locator('#photo');
    const status = page.locator('#photo-status');
    const manual = page.locator('#manual-result');
    const fromPhoto = page.locator('#screenshot-result');
    const button = page.getByRole('button', { name: 'คำนวณเปรียบเทียบ' });
    const screenshot = id => page.evaluate(async id => {
      const { drawFixture, validationCases } = await import('../validation-fixtures.mjs');
      const fixture = validationCases().find(row => row.id === id);
      const canvas = document.createElement('canvas');
      drawFixture(canvas, fixture);
      return canvas.toDataURL().split(',')[1];
    }, id);
    const image = async id => ({
      name: id + '.png', mimeType: 'image/png', buffer: Buffer.from(await screenshot(id), 'base64'),
    });
    await upload.setInputFiles(await image('standard-2796-105-7'));
    await status.getByText(/อ่านหัว–ท้าย/).waitFor();
    assert.match(await page.locator('#converted').innerText(), /—/);
    assert.equal(await page.locator('#advanced').getAttribute('open'), null);
    await page.locator('#advanced summary').click();
    assert.equal(await page.locator('#meaning').count(), 0);
    await page.locator('#handedness').selectOption('aligned');
    await page.locator('#converted').getByText(/VB/).waitFor();
    await page.locator('[name=club]').selectOption('1W');
    await page.locator('[name=mode]').selectOption('normal');
    await page.locator('[name=shot]').selectOption('dunk');
    for (const [name, value] of Object.entries({ distance: '230.83', elevation: '-3.1', normal: '280', manual: '145.6' })) {
      await page.locator(`[name=${name}]`).fill(value);
    }
    await page.locator('#confirm-conditions').check();
    await button.click();
    await fromPhoto.getByText(/กรอกความเร็วลม/).waitFor();
    await page.locator('[name=wind]').fill('4');
    await manual.getByText(/Power 94.44%/).waitFor();
    await fromPhoto.getByText(/Power /).waitFor();
    const compare = { manual: await manual.innerText(), screenshot: await fromPhoto.innerText(),
      angle: await page.locator('#angle-difference').innerText(), delta: await page.locator('#differences').innerText() };
    assert.match(compare.delta, /ภาพลบ/);
    assert.notEqual(compare.manual, compare.screenshot);
    await upload.setInputFiles(await image('bonus-2796-315-7'));
    await status.getByText(/Unable to determine angle/).waitFor();
    assert.match(await page.locator('#raw').innerText(), /มุมบนภาพ —/);
    await button.click();
    await fromPhoto.getByText(/ไม่มีมุมลม/).waitFor();
    await manual.getByText(/Power 94.44%/).waitFor();
    assert.match(await page.locator('#angle-difference').innerText(), /—/);

    if (process.env.WIND_SCREENSHOT) {
      await upload.setInputFiles(process.env.WIND_SCREENSHOT);
      await status.getByText(/อ่านหัว–ท้าย/).waitFor();
      assert.match(await page.locator('#raw').innerText(), /75\.[01]°/);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({ width: 852, height: 393 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    assert.deepEqual(outbound, []);
    console.log(`PASS ${engine.name()} · iPhone simulation V4`, JSON.stringify(compare));
  } finally {
    await browser.close();
  }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
