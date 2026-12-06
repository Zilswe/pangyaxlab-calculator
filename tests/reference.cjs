const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [], external = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', req => {
      if (!req.url().startsWith('http://127.0.0.1:3004/') && !req.url().startsWith('blob:') && !req.url().startsWith('data:')) external.push(req.url());
    });
    await page.goto(process.env.APP_URL || 'http://127.0.0.1:3004/');
    await page.locator('#capture-file').setInputFiles(path.join(__dirname, 'fixtures/pangyaxlab-power-shot-reference.png'));
    await page.waitForFunction(() => document.querySelector('#capture-status').textContent.includes('พร้อมกำหนดกรอบ'));
    await page.locator('#roi-preset').click();
    await page.locator('#capture-read').click();
    await page.getByText('อ่านเสร็จแล้ว ตรวจสอบค่าทุกช่องก่อนนำไปใช้').waitFor({ timeout: 120000 });
    const expected = {
      'สนาม': 'Blue Lagoon', 'หมายเลขหลุม': '2', 'Par': '3', 'ระยะหลุม (y)': '224.42',
      'ความสูง (m)': '-3.41', 'ประเภทไม้': '1W', 'ระยะไม้ (y)': '267',
      'แรงลม': '1', 'มุมเล็งปัจจุบัน': 'ตรงพิน', 'สปินที่ใช้': '0', 'เคิร์ฟที่ใช้': '0', 'สถานะ Power Shot': '1PS',
    };
    for (const [label, value] of Object.entries(expected)) {
      const actual = await page.getByLabel('ค่า OCR ' + label).inputValue();
      assert.equal(actual, value, label);
    }
    const arrow = await page.getByLabel('ค่า OCR ทิศทางลม').inputValue();
    assert.match(arrow, /มุมภาพ .*ยังไม่ปรับเทียบทิศลม/);
    const priorWindAngle = await page.locator('[name=angle]').inputValue();
    assert.equal(await page.locator('#wind-image-angle').textContent(), '75.0°');
    assert.equal(await page.locator('#wind-engine-toward').textContent(), '285.0°');
    assert.equal(await page.locator('#wind-engine-from').textContent(), '105.0°');
    assert.equal(await page.locator('#wind-engine-active').textContent(), '205.0°');
    await page.locator('#shot-form [name=actualAim]').fill('1');
    await page.locator('#capture-apply').click();
    for (const [field, value] of Object.entries({ distance: '224.42', elevation: '-3.41', range: '257', wind: '1', powerShot: '0', spin: '0', curve: '0' })) {
      assert.equal(await page.locator('#calculator [name=' + field + ']').inputValue(), value, field);
    }
    await page.locator('#calculator [name=powerShot]').selectOption('10');
    await page.getByLabel('ค่า OCR สถานะ Power Shot').fill('PS');
    await page.locator('#capture-apply').click();
    assert.equal(await page.locator('#calculator [name=powerShot]').inputValue(), '10');
    assert.equal(await page.locator('#calculator [name=range]').inputValue(), '257');
    assert.equal(await page.locator('[name=angle]').inputValue(), priorWindAngle);
    await page.locator('#angle-plus').click();
    assert.equal(await page.locator('#wind-engine-active').textContent(), '205.1°');
    assert.equal(await page.locator('#shot-form [name=actualAim]').inputValue(), '0');
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log('PASS reference screenshot: 12 OCR fields; manual mode/range preserved; straight aim; unresolved wind angle preserved');
    await context.close();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
