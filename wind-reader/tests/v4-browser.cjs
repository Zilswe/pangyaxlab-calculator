const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require('playwright');

async function verify() {
  const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
  const args = ['--no-sandbox'];
  if (process.env.WIND_TEST_PROXY_SPKI) args.push('--ignore-certificate-errors-spki-list=' + process.env.WIND_TEST_PROXY_SPKI);
  const browser = await engine.launch(engine === chromium ? { executablePath: '/usr/bin/chromium', args } : {});
  try {
    const page = await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors = [];
    const outbound = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (!['GET', 'HEAD'].includes(request.method())) outbound.push(request.url()); });
    const target = new URL('v4/', process.env.TEST_URL || 'http://127.0.0.1:3000/').href;
    assert.equal((await page.goto(target)).status(), 200);
    const upload = page.locator('#photo');
    const status = page.locator('#photo-status');
    const output = page.locator('#screenshot-result');
    const button = page.getByRole('button', { name: 'คำนวณ', exact: true });
    const image = async id => {
      const base64 = await page.evaluate(async id => {
        const { drawFixture, validationCases } = await import('../validation-fixtures.mjs');
        const fixture = validationCases().find(row => row.id === id);
        const canvas = document.createElement('canvas');
        drawFixture(canvas, fixture);
        if (fixture.width === 1895) {
          const ctx = canvas.getContext('2d');
          ctx.textBaseline = 'alphabetic';
          const box = (color, x, y, width, height) => {
            ctx.fillStyle = color;
            ctx.fillRect(x, y, width, height);
          };
          box('#208750', 0, 750, 110, 135);
          box('#208750', 1790, 967, 105, 55);
          box('#1d4686', 875, 80, 220, 100);
          box('#d2dbdc', 530, 873, 900, 10);
          box('#246482', 530, 885, 910, 17);
          ctx.font = 'bold 27px sans-serif';
          ctx.fillStyle = '#fff';
          ctx.fillText('280y', 23, 791);
          ctx.fillText('-3.65m', 962, 119);
          ctx.font = 'bold 29px sans-serif';
          ctx.fillText('1W', 22, 872);
          ctx.font = 'bold 23px sans-serif';
          ctx.fillText('5m', 1835, 993);
          ctx.font = 'bold 30px sans-serif';
          ctx.fillStyle = '#e00025';
          ctx.fillText('227.73y', 890, 156);
        }
        return canvas.toDataURL().split(',')[1];
      }, id);
      return { name: id + '.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
    };
    await upload.setInputFiles(await image('standard-1895-105-7'));
    await status.getByText(/อ่านหัว–ท้าย/).waitFor({ timeout: 30000 }).catch(async error => {
      throw new Error([await status.innerText(), await page.locator("#candidate-list").textContent(), ...errors].join(" | "), { cause: error });
    });
    assert.match(await page.locator('#axis-status').innerText(), /TO \+ Aligned.*ยังไม่ยืนยัน/);
    assert.equal(await page.locator('#advanced').getAttribute('open'), null);
    await page.locator('#converted').getByText(/Excel .* VB/).waitFor();
    await page.locator('#ocr-distance:is([data-state=pending],[data-state=detected])').waitFor({ timeout: 60_000 });
    assert.equal(await button.isDisabled(), true);
    if (await page.locator('#confirm-distance').isVisible()) await page.locator('#confirm-distance').click();
    await page.locator('#upgrade-caption').getByText(/280y.*289y/).waitFor();
    assert.equal(await page.locator('#shot [name=normal]').inputValue(), '');
    await page.locator('#use-observed-normal').click();
    await page.locator('#result-status').getByText('พร้อมคำนวณ').waitFor({ timeout: 60_000 });
    for (const [name, value] of Object.entries({ club: '1W', mode: 'normal', distance: '227.73', elevation: '-3.65', normal: '280', wind: '5', manual: '' })) {
      assert.equal(await page.locator(`#shot [name=${name}]`).inputValue(), value, name);
    }
    await button.click();
    await output.getByText(/Caliper .*Power/s).waitFor();
    const result = await output.innerText();
    assert.match(result, /Spin \d+/);
    assert.doesNotMatch(result, /PB|Side Distance/);
    assert.match(result, /Aim/);
    assert.match(await page.locator('#result-status').innerText(), /แกนมุมภาพยังไม่ยืนยัน/);

    assert.match(await page.locator('#normal-used').innerText(), /1W.*280y.*Excel-verified/);
    await page.locator('#advanced > summary').click();
    await page.locator('#ocr-attempts figcaption').first().getByText(/X \d+, Y \d+.*px/).waitFor();
    await page.locator('#ocr-attempts img[alt="ภาพกรอบจากต้นฉบับ"]').first().waitFor();
    await page.locator('#ocr-diagnostic-verdict').getByText(/227\.73/).waitFor();
    for (const [name, value] of Object.entries({ distance: '224.42', elevation: '-3.41', wind: '4', normal: '287', manual: '208.4' })) {
      await page.locator(`#shot [name=${name}]`).fill(value);
    }
    assert.match(await page.locator('#normal-used').innerText(), /1W.*287y.*Experimental.*286y.*302y/);
    await page.locator('#normal-mismatch').getByText(/280y.*287y/).waitFor();
    assert.match(await page.locator('#converted').innerText(), /208\.4°.*28\.4° VB/);
    await button.click();
    await page.locator('#result-status').getByText(/Spin ของชุดอ้างอิงต่างกัน/).waitFor();
    assert.equal(await output.isHidden(), true);
    await page.locator('#shot [name=distance]').fill('288');
    await page.locator('#reach-warning').getByText(/เกินระยะ Normal/).waitFor();
    await page.locator('#shot [name=distance]').fill('260');
    await page.locator('#shot [name=normal]').fill('280');
    await button.click();
    await page.locator('#reach-warning').getByText(/นอกช่วงที่สูตรรองรับ/).waitFor();

    await upload.setInputFiles(await image('bonus-2796-315-7'));
    await status.getByText(/Unable to determine angle/).waitFor();
    assert.equal(await button.isDisabled(), true);
    assert.equal(await output.isHidden(), true);
    assert.equal(await page.locator('#shot [name=fallbackAngle]').isVisible(), true);

    await page.locator('#dial-minus').tap();
    await page.locator('#dial-reading').getByText(/359°.*1° VF/).waitFor();
    await page.locator('#dial-plus').tap();
    await page.locator('#dial-reading').getByText(/0°.*0° VF/).waitFor();
    await page.locator('#apply-dial').tap();
    await page.locator('#converted').getByText(/มุมกรอกเอง.*0\.0°/).waitFor();
    await page.locator('#wind-quick').getByRole('button', { name: '1', exact: true }).tap();
    assert.equal(await page.locator('#shot [name=wind]').inputValue(), '1');
    assert.equal(await page.locator('#ocr-wind').getAttribute('data-source'), 'manual');

    if (process.env.WIND_SCREENSHOT) {
      await upload.setInputFiles(process.env.WIND_SCREENSHOT);
      await status.getByText(/อ่านหัว–ท้าย.*75\.[01]°/).waitFor();
      await page.locator('#dial-original:not([hidden])').waitFor({ state: 'attached' });
      await page.locator('#result-status').getByText(/Power Shot ยังไม่รองรับ/).waitFor();
      assert.equal(await button.isDisabled(), true);
      assert.equal(await output.isHidden(), true);
      await page.locator('#manual-crop summary').tap();
      const source = page.locator('#crop-source');
      await source.waitFor();
      const { width, height } = await source.boundingBox();
      await source.tap({ position: { x: width * .956, y: height * .882 } });
      await page.locator('#crop-guide').waitFor();
      const guideWidth = (await page.locator('#crop-guide').boundingBox()).width;
      await page.locator('#crop-radius').press('ArrowRight');
      assert.ok((await page.locator('#crop-guide').boundingBox()).width > guideWidth);
      await page.locator('#read-crop').tap();
      await status.getByText(/จากกรอบที่เลือก.*7[45]\./).waitFor();
      await page.locator('#converted').getByText(/จากกรอบที่เลือก.*VF/).waitFor();
      await page.locator('#crop-result').waitFor();
      await source.tap({ position: { x: width * .1, y: height * .35 } });
      await page.locator('#read-crop').tap();
      await status.getByText(/Unable to determine angle/).waitFor();
      assert.match(await page.locator('#converted').innerText(), /หน้าปัด —/);
      await upload.setInputFiles(await image('bonus-2796-315-7'));
      await status.getByText(/Unable to determine angle/).waitFor();
      assert.match(await page.locator('#converted').innerText(), /หน้าปัด —/);
      assert.equal(await page.locator('#read-crop').isDisabled(), true);
      await page.locator('#retained-inputs').getByText(/คงค่าที่กรอกไว้ก่อนเปลี่ยนภาพ/).waitFor();
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({ width: 852, height: 393 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    assert.deepEqual(outbound, []);
    console.log(`PASS ${engine.name()} · iPhone simulation · Screenshot-only Dunk calculation and Power Shot gate\n${result}`);
  } finally {
    await browser.close();
  }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
