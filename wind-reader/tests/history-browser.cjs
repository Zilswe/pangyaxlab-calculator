const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require('playwright');

async function run() {
  const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
  const args = ['--no-sandbox'];
  if (process.env.WIND_TEST_PROXY_SPKI) args.push('--ignore-certificate-errors-spki-list=' + process.env.WIND_TEST_PROXY_SPKI);
  const browser = await engine.launch(engine === chromium ? { executablePath: '/usr/bin/chromium', args } : {});
  try {
    const page = await browser.newPage(devices['iPhone 15 Pro Max']);
    const tables = [];
    page.on('request', request => {
      if (request.url().includes('/calculator-v1.5/') && request.url().endsWith('.json')) tables.push(request.url());
    });
    const target = new URL('v4/', process.env.TEST_URL || 'http://127.0.0.1:3000/').href;
    await page.goto(target);
    const field = name => page.locator(`#shot [name=${name}]`);
    const chips = name => page.locator('#recent-' + name).getByRole('button');
    const enter = async (name, value) => {
      await field(name).fill(value);
      await field(name).blur();
    };
    await page.locator('#advanced > summary').click();
    for (const [name, value] of Object.entries({ distance: '182', elevation: '2.2', wind: '4', manual: '10' })) {
      await enter(name, value);
    }
    await field('mode').selectOption('normal');
    await field('club').selectOption('2W');
    assert.equal(await field('normal').inputValue(), '260');
    await enter('normal', '261');
    await page.locator('#result-status').getByText(/Unsupported.*260y.*266y.*282y/).waitFor();
    assert.equal(await page.locator('#calculate').isDisabled(), true);
    await enter('normal', '260');
    await page.locator('#calculate').click();
    await page.locator('#screenshot-result').getByText(/Power 82\.59%/).waitFor();
    await field('club').selectOption('3W');
    assert.equal(await field('normal').inputValue(), '240');
    assert.deepEqual(await chips('normal').allTextContents(), []);
    await enter('normal', '241');
    await enter('normal', '240');
    await page.locator('#calculate').click();
    await page.locator('#screenshot-result').getByText(/Power 86\.93%/).waitFor();
    assert.ok(tables.length > 0 && tables.every(url => url.endsWith('/280-8-woods.json')));
    await field('club').selectOption('1W');
    assert.equal(await field('normal').inputValue(), '289');
    await enter('normal', '287');

    await page.reload();
    assert.equal(await field('distance').inputValue(), '');
    assert.equal(await field('club').inputValue(), '');
    assert.deepEqual(await chips('club').allTextContents(), ['1W', '3W', '2W']);
    assert.deepEqual(await chips('distance').allTextContents(), ['182']);
    assert.deepEqual(await chips('wind').allTextContents(), ['4']);
    assert.deepEqual(await chips('elevation').allTextContents(), ['2.2']);
    await chips('distance').getByText('182').tap();
    assert.equal(await field('distance').inputValue(), '182');
    assert.equal(await field('distance').evaluate(input => document.activeElement === input), false);
    await chips('club').getByText('2W').tap();
    assert.equal(await field('normal').inputValue(), '260');
    assert.deepEqual(await chips('normal').allTextContents(), ['260', '261']);
    await chips('club').getByText('3W').tap();
    assert.deepEqual(await chips('normal').allTextContents(), ['240', '241']);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.once('dialog', dialog => dialog.dismiss());
    await page.locator('#clear-history').tap();
    assert.equal(await chips('wind').count(), 1);
    await page.once('dialog', dialog => dialog.accept());
    await page.locator('#clear-history').tap();
    assert.equal(await field('normal').inputValue(), '240');
    await page.reload();
    assert.equal(await chips('club').count(), 0);
    assert.equal(await chips('distance').count(), 0);
    console.log(`PASS ${engine.name()} · 2W/3W workbook routing, history, reload, tap and clear`);
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
