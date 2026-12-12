const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require('playwright');

const server = process.env.TEST_URL || 'http://127.0.0.1:3000/';
const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
const jpeg = 'image/jpeg';
const png = 'image/png';

async function screenshot(page, mimeType, { transparent = false } = {}) {
  const base64 = await page.evaluate(({ mimeType, transparent }) => {
    const canvas = document.createElement('canvas');
    canvas.width = 3000;
    canvas.height = 2000;
    if (!transparent) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#196f34';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#1265b7';
      ctx.beginPath();
      ctx.moveTo(2810, 1743);
      ctx.lineTo(2935, 1760);
      ctx.lineTo(2810, 1777);
      ctx.closePath();
      ctx.fill();
    }
    return canvas.toDataURL(mimeType).split(',')[1];
  }, { mimeType, transparent });
  return { name: mimeType === jpeg ? 'synthetic.jpg' : 'synthetic.png', mimeType, buffer: Buffer.from(base64, 'base64') };
}

async function verify() {
  const browser = await engine.launch(engine === chromium ? { executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] } : {});
  try {
    const page = await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const response = await page.goto(server);
    assert.equal(response.status(), 200);
    await page.getByRole('heading', { name: /Wind Reader V2/ }).waitFor();
    const file = page.locator('#file');
    const state = page.locator('#status');
    const angle = page.locator('#angle');
    const crop = page.locator('#crop');
    const ready = () => page.locator('#status[data-state=ready]').waitFor();
    const nearEast = () => page.waitForFunction(() => {
      const bearing = Number.parseFloat(document.querySelector('#angle').textContent);
      return Math.abs(bearing - 90) < 1.5;
    });
    await file.setInputFiles(await screenshot(page, png));
    await ready();
    await nearEast();
    assert.equal(await page.locator('#preview').evaluate(canvas => canvas.width), 1200);
    assert.equal(await crop.evaluate(canvas => canvas.getContext('2d').getImageData(125, 125, 1, 1).data[3]), 255);

    await page.locator('#cx').fill('12');
    await angle.filter({ hasText: 'ทิศยังไม่แน่ชัด' }).waitFor();
    assert.match(await page.locator('#quality').innerText(), /ARROW_MASK/);
    const preview = page.locator('#preview');
    await preview.scrollIntoViewIfNeeded();
    const bounds = await preview.boundingBox();
    await page.touchscreen.tap(bounds.x + bounds.width * 0.956, bounds.y + bounds.height * 0.88);
    await nearEast();

    // The Photo Library route can supply an absent MIME type; the browser still decodes by content.
    const jpegShot = await screenshot(page, jpeg);
    await file.setInputFiles({ ...jpegShot, mimeType: '' });
    await ready();
    await nearEast();
    await page.evaluate(() => { URL.createObjectURL = () => { throw new Error('forced fallback'); }; });
    await file.setInputFiles(jpegShot);
    await ready();
    await nearEast();

    await file.setInputFiles({ name: 'broken.png', mimeType: png, buffer: Buffer.from('invalid image') });
    await state.filter({ hasText: /IMAGE_DECODE/ }).waitFor();
    assert.equal(await crop.isVisible(), false);
    assert.equal(await angle.innerText(), 'โหลดภาพไม่สำเร็จ');
    await file.setInputFiles({ name: 'empty.png', mimeType: png, buffer: Buffer.alloc(0) });
    await state.filter({ hasText: /EMPTY_FILE/ }).waitFor();
    await file.setInputFiles(await screenshot(page, png, { transparent: true }));
    await state.filter({ hasText: /CANVAS_EMPTY/ }).waitFor();

    if (process.env.WIND_SCREENSHOT) {
      await page.reload();
      await file.setInputFiles(process.env.WIND_SCREENSHOT);
      await ready();
      await page.locator('#legend').waitFor();
      const bearing = Number.parseFloat(await angle.innerText());
      // The manually identified tip in this image points upper-right at about 75° in image coordinates.
      assert.ok(Math.abs(bearing - 75) < 3, `unexpected tip bearing ${bearing}`);
      const orangeTail = await crop.evaluate(canvas => {
        const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
        return data.some((value, index) => index % 4 === 0 && index / 4 % canvas.width < canvas.width / 2 &&
          value === 255 && data[index + 1] === 163 && data[index + 2] === 56);
      });
      assert.ok(orangeTail, 'tail marker must be on the left of the crop');
      console.log(`Real fixture image angle: ${bearing.toFixed(1)}° · tail left / tip upper-right`);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine.name()} · iPhone viewport`);
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
