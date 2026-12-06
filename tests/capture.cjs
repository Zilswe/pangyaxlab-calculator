const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    const errors = [];
    const external = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:3004/') && !request.url().startsWith('blob:') && !request.url().startsWith('data:')) external.push(request.url()); });
    await page.goto('http://127.0.0.1:3004/');
    await page.getByText('103.58%').waitFor();
    const png = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 500; c.height = 120;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'white'; ctx.fillRect(0, 0, 500, 120);
      ctx.fillStyle = 'black'; ctx.font = 'bold 72px Arial'; ctx.fillText('224.42', 20, 90);
      return c.toDataURL('image/png').split(',')[1];
    });
    await page.locator('#capture-file').setInputFiles({ name: 'synthetic.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await page.locator('#capture-field').selectOption('distance');
    for (const [key, val] of Object.entries({x:0,y:0,w:100,h:100})) await page.locator('#roi-' + key).fill(String(val));
    await page.locator('#roi-save').click();
    await page.locator('#capture-read').click();
    await page.getByText('อ่านเสร็จแล้ว ตรวจสอบค่าทุกช่องก่อนนำไปใช้').waitFor({ timeout: 60000 });
    const text = await page.getByLabel('ค่า OCR ระยะหลุม (y)').inputValue();
    assert.equal(text, '224.42');
    assert.equal(await page.locator('[name=distance]').inputValue(), '230.83');
    await page.locator('#capture-apply').click();
    assert.equal(await page.locator('[name=distance]').inputValue(), '224.42');
    await page.getByLabel('ค่า OCR ระยะหลุม (y)').fill('nonsense');
    await page.locator('#capture-apply').click();
    assert.equal(await page.locator('[name=distance]').inputValue(), '224.42');
    await page.getByLabel('ค่า OCR ระยะไม้ (y)').fill('267y');
    await page.getByLabel('ค่า OCR สถานะ Power Shot').fill('1 PS');
    await page.locator('#capture-apply').click();
    assert.equal(await page.locator('[name=range]').inputValue(), '257');
    assert.equal(await page.locator('[name=powerShot]').inputValue(), '10');
    await page.getByLabel('ค่า OCR ระยะไม้ (y)').fill('257y');
    await page.getByLabel('ค่า OCR สถานะ Power Shot').fill('PS');
    await page.locator('#capture-apply').click();
    assert.equal(await page.locator('[name=range]').inputValue(), '257');
    assert.equal(await page.locator('[name=powerShot]').inputValue(), '0');
    await page.getByLabel('ค่า OCR ระยะไม้ (y)').fill('267y');
    await page.getByLabel('ค่า OCR สถานะ Power Shot').fill('unreadable');
    await page.locator('#capture-apply').click();
    assert.equal(await page.locator('[name=range]').inputValue(), '257');
    assert.equal(await page.locator('[name=powerShot]').inputValue(), '0');
    const powerImage = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 600; c.height = 240;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'white'; ctx.fillRect(0, 0, 600, 240);
      ctx.fillStyle = 'black'; ctx.font = 'bold 72px Arial';
      ctx.fillText('267y', 20, 90); ctx.fillText('1PS', 20, 210);
      return c.toDataURL('image/png').split(',')[1];
    });
    await page.locator('#capture-file').setInputFiles({ name: 'synthetic-power.png', mimeType: 'image/png', buffer: Buffer.from(powerImage, 'base64') });
    for (const [name, y] of [['range', 0], ['powerShot', 50]]) {
      await page.locator('#capture-field').selectOption(name);
      for (const [key, val] of Object.entries({ x: 0, y, w: 100, h: 50 })) await page.locator('#roi-' + key).fill(String(val));
      await page.locator('#roi-save').click();
    }
    await page.locator('#capture-read').click();
    await page.getByText('อ่านเสร็จแล้ว ตรวจสอบค่าทุกช่องก่อนนำไปใช้').waitFor({ timeout: 60000 });
    assert.equal((await page.getByLabel('ค่า OCR ระยะไม้ (y)').inputValue()).toLowerCase(), '267y');
    assert.match((await page.getByLabel('ค่า OCR สถานะ Power Shot').inputValue()).replace(/\s/g, ''), /^1PS$/i);
    await page.locator('#capture-apply').click();
    assert.equal(await page.locator('[name=range]').inputValue(), '257');
    assert.equal(await page.locator('[name=powerShot]').inputValue(), '10');
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log('PASS synthetic OCR, ROI, confirmation, input validation and local-only requests');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
