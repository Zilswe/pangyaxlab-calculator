const { chromium, webkit, devices } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = process.env.BROWSER === 'webkit' ? await webkit.launch() :
    await chromium.launch({executablePath:'/usr/bin/chromium', args:['--no-sandbox']});
  try {
    const page = await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('v4/', process.env.TEST_URL).href);
    const field = name => page.locator(`#shot [name=${name}]`);
    const output = page.locator('#screenshot-result');
    const status = page.locator('#result-status');
    await page.locator('#advanced > summary').click();
    for (const [name, value] of Object.entries({
      club:'1W', mode:'normal', normal:280, distance:210, elevation:0,
      wind:1, manual:90, aimSide:'right',
    })) {
      if (['club', 'mode', 'aimSide'].includes(name)) await field(name).selectOption(value);
      else await field(name).fill(String(value));
    }
    const populated = /Caliper \d+\.\d{2}y · Power \d+\.\d{2}%[\s\S]*Final Aim \d+\.\d{2}° · ทิศเล็ง ขวา · Spin \d+/;
    await output.filter({hasText:populated}).waitFor();
    const lightWind = await output.innerText();
    assert.equal(await page.locator('#adaptive-wind-enabled').isChecked(),false);
    await field('wind').fill('9');
    await output.filter({hasNotText:lightWind,hasText:populated}).waitFor();
    const excel = await output.innerText();
    await page.locator('#aim-engine').selectOption('c');
    await status.filter({hasText:'Aim สำรองจาก Excel Engine (Original)'}).waitFor();
    assert.equal(await output.innerText(),excel);
    await field('manual').fill('360');
    await output.filter({hasText:/Final Aim 0\.00°/}).waitFor();
    assert.equal(await page.evaluate(() => {
      const history = localStorage.getItem('pangyaxlab.windReader.shotLearning.v1');
      return history ? JSON.parse(history).shots.length : 0;
    }),0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS',process.env.BROWSER,'original Aim, zero history, automatic updates and fallback');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
