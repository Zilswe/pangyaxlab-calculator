const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    for (const surface of ['window', 'monitor']) {
      const context = await browser.newContext();
      await context.addInitScript(surface => {
        navigator.mediaDevices.getDisplayMedia = async () => {
          const canvas = document.createElement('canvas');
          canvas.width = 500; canvas.height = 120;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = 'white'; ctx.fillRect(0, 0, 500, 120);
          ctx.fillStyle = 'black'; ctx.font = 'bold 72px Arial'; ctx.fillText('224.42', 20, 90);
          const stream = canvas.captureStream(5);
          const track = stream.getVideoTracks()[0];
          const getSettings = track.getSettings.bind(track);
          track.getSettings = () => ({ ...getSettings(), displaySurface: surface });
          window.testTrack = track;
          return stream;
        };
      }, surface);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('http://127.0.0.1:3004/');
      await page.locator('#capture-field').selectOption('distance');
      for (const [key, value] of Object.entries({ x: 0, y: 0, w: 100, h: 100 })) await page.locator('#roi-' + key).fill(String(value));
      await page.locator('#roi-save').click();
      await page.locator('#live-start').click();
      if (surface === 'monitor') {
        await page.getByText('โปรดเลือกแชร์หน้าต่างเกมเท่านั้น').waitFor();
        assert.equal(await page.evaluate(() => window.testTrack.readyState), 'ended');
      } else {
        await page.getByText('อ่านเสร็จแล้ว ตรวจสอบค่าทุกช่องก่อนนำไปใช้').waitFor({ timeout: 60000 });
        assert.equal(await page.getByLabel('ค่า OCR ระยะหลุม (y)').inputValue(), '224.42');
        assert.equal(await page.locator('[name=distance]').inputValue(), '230.83');
        await page.locator('#live-stop').click();
        assert.equal(await page.evaluate(() => window.testTrack.readyState), 'ended');
        assert.equal(await page.locator('#live-start').isEnabled(), true);
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
    console.log('PASS simulated window sharing, frame OCR, no automatic overwrite, stop and monitor rejection');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
