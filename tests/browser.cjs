const assert = require('node:assert/strict');
const { chromium, devices, webkit } = require('playwright');

async function main() {
  const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
  const browser = await engine.launch({
    executablePath: process.env.BROWSER_EXECUTABLE,
    args: engine === chromium ? ['--no-sandbox'] : [],
  });
  try {
    const phone = devices['iPhone 13'];
    const context = await browser.newContext(phone);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(process.env.APP_URL || 'http://127.0.0.1:3000/');
    await page.getByText('103.58%').waitFor();
    assert.equal(await page.locator('#shot-power').textContent(), '266.21 y');
    assert.equal(await page.locator('#correction').textContent(), '7.95 PB');
    assert.match(await page.locator('#direction').textContent(), /เล็งซ้าย/);
    assert.ok(await page.locator('#diagnostic').isVisible());

    const dial = page.locator('#dial');
    await dial.scrollIntoViewIfNeeded();
    const bounds = await dial.boundingBox();
    assert.ok(bounds);
    const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    const radius = bounds.width * 0.35;
    const pointerAt = degrees => {
      const angle = degrees * Math.PI / 180;
      return {
        x: center.x - radius * Math.sin(angle),
        y: center.y - radius * Math.cos(angle),
      };
    };

    if (engine === chromium) {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pointerAt(0)] });
      for (const degrees of [45, 90, 135, 180, 225, 270, 315, 355, 5]) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pointerAt(degrees)] });
        await page.waitForFunction(expected =>
          Math.abs(Number(document.querySelector('[name=angle]').value) - expected) <= 1, degrees,
        { timeout: 2000 }).catch(() => assert.fail(
          `หน้าปัดไม่อัปเดตเป็น ${degrees}°`));
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.mouse.move(center.x, center.y - radius);
      await page.mouse.down();
      for (const degrees of [45, 90, 135, 180, 225, 270, 315, 355, 5]) {
        const point = pointerAt(degrees);
        await page.mouse.move(point.x, point.y);
        await page.waitForFunction(expected =>
          Math.abs(Number(document.querySelector('[name=angle]').value) - expected) <= 1, degrees,
        { timeout: 2000 }).catch(() => assert.fail(
          `หน้าปัดไม่อัปเดตเป็น ${degrees}°`));
      }
      await page.mouse.up();
    }

    await page.locator('summary').click();
    await page.locator('[name=character]').fill('Kooh ทดลอง');
    await page.reload();
    assert.equal(await page.locator('[name=character]').inputValue(), 'Kooh ทดลอง');
    await page.locator('#preset').tap();
    assert.equal(await page.locator('[name=character]').inputValue(), 'Kooh');
    await page.locator('[name=distance]').fill('210');
    await page.getByRole('button', { name: 'คำนวณจุดตกแรก' }).tap();
    await page.getByText('อยู่ในระยะ', { exact: true }).waitFor();
    assert.equal(await page.locator('#diagnostic').isVisible(), false);

    for (const viewport of [{ width: 320, height: 568 }, phone.viewport, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      assert.ok(await page.evaluate(() =>
        document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      assert.ok(await page.locator('#trajectory').isVisible());
    }
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine.name()} — Test Case 001, ลาก 360°, บันทึกโปรไฟล์, คำนวณซ้ำ, iPhone แนวตั้งและแนวนอน`);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
