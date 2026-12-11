const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
  const browser = await engine.launch(engine === chromium ? { executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] } : {});
  try {
    const page = await browser.newPage();
    const exceptions = [], external = [];
    page.on('pageerror', error => exceptions.push(error.message));
    page.on('request', req => {
      if (!req.url().startsWith('http://127.0.0.1:3007/') && !req.url().startsWith('blob:') && !req.url().startsWith('data:')) external.push(req.url());
    });
    await page.goto('http://127.0.0.1:3007/capture-research/');
    await page.getByLabel('Distance (y)', { exact: true }).fill('200');
    await page.getByLabel('Ground (%)', { exact: true }).fill('100');
    await page.getByLabel('ที่มา Ground (%)').selectOption('assumption');
    await page.locator('#image').setInputFiles(path.join(__dirname, '../capture-research/fixtures/pangyaxlab-power-shot-reference.png'));
    await page.getByRole('button', { name: 'ทดลองอ่านภาพ' }).click();
    await page.getByText('อ่านภาพตัวอย่างเสร็จแล้ว ค่าในภาพไม่ถูกนำไปใช้โดยอัตโนมัติ').waitFor({ timeout: 60000 });
    const rows = await page.locator('#fields tr').allTextContents();
    console.log(rows.join('\n'));
    for (const [field, value] of [['Distance (y)', '224.42'], ['Elevation (m)', '-3.41'], ['Wind speed', '1'], ['Club', '1W'], ['Applied spin', '0'], ['Applied curve', '0']]) {
      const row = page.locator('#fields tr').filter({ hasText: field });
      assert.ok((await row.textContent()).includes(value), field);
    }
    assert.match((await page.locator('#fields tr').filter({hasText:'Wind angle'}).textContent()), /75.0° ภาพ/);
    assert.equal(await page.getByLabel('Distance (y)', { exact: true }).inputValue(), '200');
    assert.equal(await page.getByLabel('Ground (%)', { exact: true }).inputValue(), '100');
    assert.equal(await page.getByLabel('ที่มา Ground (%)').inputValue(), 'assumption');
    await page.getByRole('button', { name: 'คำนวณจากค่าที่ระบุเอง' }).click();
    assert.match(await page.locator('#calculation').textContent(), /ยังไม่ได้ระบุ/);
    await page.getByLabel('Elevation (m)', { exact: true }).fill('-3.41');
    await page.getByLabel('Wind speed', { exact: true }).fill('4');
    await page.getByLabel('Wind angle · Engine (°)', { exact: true }).fill('205');
    await page.getByLabel('Club', { exact: true }).selectOption('1W');
    await page.getByLabel('Power Shot', { exact: true }).selectOption('power');
    await page.getByLabel('Applied spin', { exact: true }).fill('0');
    await page.getByLabel('Applied curve', { exact: true }).fill('0');
    await page.getByRole('button', { name: 'คำนวณจากค่าที่ระบุเอง' }).click();
    assert.match(await page.locator('#calculation').textContent(), /%.*y/);
    assert.deepEqual(exceptions, []);
    assert.deepEqual(external, []);
    console.log('PASS', engine.name(), 'local-only OCR fixture and separated manual values');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
