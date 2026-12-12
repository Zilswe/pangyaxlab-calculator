const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require('playwright');

async function run() {
  const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
  const browser = await engine.launch(engine === chromium ? { executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] } : {});
  try {
    const page = await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('v4/', process.env.TEST_URL || 'http://127.0.0.1:3000/').href);
    const mode = page.locator('[name=mode]');
    const shot = page.locator('[name=shot]');
    const file = page.locator('#photo');
    const range = page.locator('#displayed-distance');
    const ocr = page.locator('#club-distance-status');
    const state = page.locator('#mode-status');
    async function setFixture(kind, distance) {
      const base64 = await page.evaluate(({ kind, distance }) => {
        const canvas = document.createElement('canvas');
        canvas.width = 1895;
        canvas.height = 1067;
        const ctx = canvas.getContext('2d');
        function fill(color, x, y, width, height) {
          ctx.fillStyle = color;
          ctx.fillRect(x, y, width, height);
        }
        fill('#208750', 0, 0, 1895, 1067);
        fill('#d2dbdc', 530, 873, 900, 10);
        fill(kind === 'normal' ? '#246482' : '#9d4039', 530, 885, 910, 17);
        if (kind === 'power') {
          fill('#933e2b', 350, 824, 118, 30);
          fill('#b3bd42', 474, 824, 114, 30);
          fill('#306fad', 591, 824, 113, 30);
        }
        ctx.font = 'bold 27px sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(distance + 'y', 23, 791);
        return canvas.toDataURL().split(',')[1];
      }, { kind, distance });
      await file.setInputFiles({ name: kind + '-synthetic.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') });
    }
    await setFixture('normal', 285);
    await state.filter({ hasText: /ภาพ Normal/ }).waitFor();
    assert.equal(await mode.inputValue(), 'normal');
    assert.equal(await shot.inputValue(), 'dunk');
    await ocr.filter({ hasText: /285y/ }).waitFor({ timeout: 60_000 });
    assert.equal(await range.inputValue(), '285');

    await setFixture('power', 303);
    await state.filter({ hasText: /ภาพ Power Shot/ }).waitFor();
    assert.equal(await mode.inputValue(), 'power');
    assert.equal(await shot.inputValue(), '');
    assert.equal(await page.locator('#use-displayed-distance').isDisabled(), true);
    await ocr.filter({ hasText: /303y/ }).waitFor({ timeout: 60_000 });
    assert.equal(await range.inputValue(), '303');

    await setFixture('ambiguous', 291);
    await state.filter({ hasText: /ภาพ Unverified/ }).waitFor();
    assert.equal(await mode.inputValue(), '');
    await ocr.filter({ hasText: /291y/ }).waitFor({ timeout: 60_000 });
    if (process.env.WIND_SCREENSHOT) {
      await file.setInputFiles(process.env.WIND_SCREENSHOT);
      await state.filter({ hasText: /ภาพ Power Shot/ }).waitFor();
      await ocr.filter({ hasText: /267y/ }).waitFor({ timeout: 60_000 });
      console.log('Real historical Power Shot: Power Shot, OCR 267y');
    }
    await mode.selectOption('normal');
    await state.filter({ hasText: /เลือกเอง Normal/ }).waitFor();
    await shot.selectOption('dunk');
    await range.fill('276');
    await page.locator('#use-displayed-distance').click();
    assert.equal(await page.locator('[name=normal]').inputValue(), '276');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine.name()} · synthetic Normal / Power / Unverified and separate OCR · iPhone viewport`);
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
