const { chromium, webkit, devices } = require('playwright');
const assert = require('node:assert/strict');

async function verify(engine, options, profile) {
  const browser = await engine.launch(options);
  try {
    const page = await browser.newPage(profile);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:3012/');
    const field = name => page.locator('[name="' + name + '"]');
    assert.equal(await field('normal').inputValue(), '281');
    assert.equal(await field('power').inputValue(), '299');
    const range = page.locator('#direction');
    const windStatus = page.locator('#wind-status');
    await page.getByRole('button', { name: 'โหลดตัวอย่าง Excel' }).click();
    await page.getByText(/96.58%.*270.67y/).waitFor();
    await field('angle').fill('5.1');
    await page.getByText(/Spin ที่สูตรเลือก 10/).waitFor();
    await field('angle').fill('5.2');
    await page.getByText(/Spin ที่สูตรเลือก 11/).waitFor();
    await field('wind').fill('9');
    await field('angle').fill('90');
    await page.getByText(/98\.00%.*274\.56y/).waitFor();
    assert.match(await windStatus.innerText(), /ลมขวาง.*VF/);
    await page.getByText(/Spin ที่สูตรเลือก 11/).waitFor();
    assert.equal(await page.getByText(/จุดเล็งตามคอลัมน์ Excel/).count(), 0);
    await field('wind').fill('5');
    await range.fill('15.9');
    assert.equal(await field('angle').inputValue(), '15.9');
    assert.equal(await windStatus.innerText(), 'VF — ลมส่ง');
    await page.getByText(/5\.828 PB/).waitFor();
    await range.fill('164.1');
    assert.equal(await field('angle').inputValue(), '15.9');
    assert.equal(await windStatus.innerText(), 'VB — ลมต้าน');
    await page.getByText(/6\.242 PB/).waitFor();
    await field('windSide').selectOption('VF');
    assert.match(await windStatus.innerText(), /^VF — ลมส่ง .*VB — ลมต้าน/);
    await page.getByText(/5\.828 PB/).waitFor();
    assert.equal(await range.inputValue(), '164.1');
    await field('windSide').selectOption('');
    await field('angle').fill('90');
    await field('angle').fill('12.3');
    assert.equal(await range.inputValue(), '167.7');
    assert.equal(await windStatus.innerText(), 'VB — ลมต้าน');
    await field('angle').fill('');
    await page.getByText(/กรอกข้อมูลให้ครบ/).waitFor();
    await field('angle').fill('12.3');
    await field('normal').fill('281');
    await field('power').fill('299');
    await page.getByText(/ยังไม่มีสูตรที่ตรวจสอบแล้วสำหรับชุดระยะไม้/).waitFor();
    await field('shot').selectOption('toma');
    await page.getByRole('button', { name: 'โหลดตัวอย่าง Excel' }).click();
    await page.getByText(/81.47%.*243.37y/).waitFor();
    await field('angle').fill('15.9');
    await page.getByText(/3\.478 PB/).waitFor();
    await range.fill('164.1');
    await page.getByText(/3\.618 PB/).waitFor();
    await field('normal').fill('281');
    await field('power').fill('299');
    await page.getByText(/ยังไม่มีสูตรที่ตรวจสอบแล้วสำหรับชุดระยะไม้/).waitFor();

    const dial = page.locator('#dial');
    await dial.scrollIntoViewIfNeeded();
    const box = await dial.boundingBox();
    const x = box.x + box.width * 0.5;
    const y = box.y + box.height * 0.75;
    if (profile.hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    assert.ok(Math.abs(Number(await field('angle').inputValue())) < 1);
    assert.equal(await windStatus.innerText(), 'VB — ลมต้าน');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
    console.log('PASS', engine.name(), profile.isMobile ? 'mobile emulation' : 'desktop');
  } finally { await browser.close(); }
}

const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
verify(engine, engine === chromium ? { executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] } : {},
  process.env.DEVICE === 'desktop' ? { viewport: { width: 1280, height: 800 } } : devices['iPhone 15 Pro Max'])
  .catch(error => { console.error(error); process.exitCode = 1; });
