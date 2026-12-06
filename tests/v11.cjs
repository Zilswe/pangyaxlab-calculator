const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    for (const [name, options] of [['PC', { viewport: { width: 1440, height: 900 } }], ['iPhone', devices['iPhone 13']], ['iPad', devices['iPad (gen 7)']]]) {
      const context = await browser.newContext(options);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(process.env.APP_URL || 'http://127.0.0.1:3002/');
      await page.getByText('103.58%').waitFor();
      await page.locator('[name=distance]').fill('210');
      await page.getByText('อยู่ในระยะ', { exact: true }).waitFor();
      await page.locator('[name=powerShot]').selectOption('10');
      await page.waitForTimeout(300);
      assert.notEqual(await page.locator('#percent').textContent(), '—');
      await page.locator('[name=angle]').fill('359.9');
      await page.locator('#angle-plus').click();
      assert.equal(await page.locator('[name=angle]').inputValue(), '0.0');
      await page.locator('#angle-minus').click();
      assert.equal(await page.locator('[name=angle]').inputValue(), '359.9');
      const dial = page.locator('#dial');
      await dial.scrollIntoViewIfNeeded();
      const rect = await dial.boundingBox();
      const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2, radius = rect.width * .35;
      await page.mouse.move(cx, cy - radius);
      await page.mouse.down();
      const radians = 45.3 * Math.PI / 180;
      await page.mouse.move(cx - radius * Math.sin(radians), cy - radius * Math.cos(radians));
      await page.mouse.up();
      assert.ok(Math.abs(Number(await page.locator('[name=angle]').inputValue()) - 45.3) <= 0.2);
      await page.locator('[name=actualPower]').fill('200');
      await page.locator('[name=actualAim]').fill('-0.59');
      await page.locator('[name=actualLandingZ]').fill('208');
      await page.locator('[name=actualReference]').selectOption('hole-plane');
      await page.locator('[name=outcome]').selectOption('hole');
      await page.getByRole('button', { name: 'บันทึกช็อต' }).click();
      await page.getByText('บันทึกช็อตแล้ว').waitFor();
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pangyaxlab.shots.v1')));
      assert.equal(saved.length, 1);
      assert.equal(saved[0].actualLandingZ, 208);
      assert.equal(saved[0].input.powerShot, 10);
      assert.ok(Number.isFinite(saved[0].predictedLandingZ));
      assert.match(await page.locator('#history').textContent(), /ลงหลุม/);
      await page.reload();
      assert.match(await page.locator('#history').textContent(), /208.00 y/);
      const download = page.waitForEvent('download');
      await page.locator('#export').click();
      const file = await download;
      assert.equal(file.suggestedFilename(), 'pangyaxlab-shots.json');
      const text = await (await file.createReadStream()).toArray();
      const exported = Buffer.concat(text).toString();
      assert.equal(JSON.parse(exported).shots.length, 1);
      await page.locator('#import').setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer: Buffer.from(exported) });
      await page.getByText('นำเข้า 0 ช็อตแล้ว').waitFor();
      await page.locator('#import').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
      await page.getByText(/นำเข้าไม่สำเร็จ/).waitFor();
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pangyaxlab.shots.v1')).length), 1);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
      assert.deepEqual(errors, []);
      console.log('PASS', name, 'auto, wind, history, import/export, reload');
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
