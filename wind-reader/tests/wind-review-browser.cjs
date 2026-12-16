const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require('playwright');

(async () => {
  const fixture = process.env.OCR_ICE_SPA;
  assert.ok(fixture, 'Point OCR_ICE_SPA to the original IMG_0678.PNG');
  const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
  const browser = await engine.launch(engine === chromium ? { executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] } : {});
  try {
    const page = await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // Keep real pixels for digit OCR. Control only the full-label worker output
    // to exercise the reported first-pass-empty / later-score-66 situation.
    await page.route('**/ocr-assets/tesseract.min.js', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: await response.text() + `
        ;(function () {
          const create = globalThis.Tesseract.createWorker;
          globalThis.Tesseract.createWorker = async function (...args) {
            const worker = await create.apply(this, args);
            const parameters = worker.setParameters;
            const recognize = worker.recognize;
            let alphabet, passes = 0;
            worker.setParameters = async function (options) {
              alphabet = options.tessedit_char_whitelist;
              return parameters.call(this, options);
            };
            worker.recognize = async function (...args) {
              if (alphabet === '0123456789mM') {
                return { data: ++passes === 5 ? { text: '6m', confidence: 66 } : { text: '', confidence: 0 } };
              }
              return recognize.apply(this, args);
            };
            return worker;
          };
        })();` });
    });
    await page.goto(new URL('v4/', process.env.TEST_URL || 'http://127.0.0.1:3000/').href);
    await page.locator('#photo').setInputFiles(fixture);
    await page.locator('#confirm-wind').getByText(/ยืนยัน 6m จากภาพ/).waitFor({ timeout: 120000 });
    assert.equal(await page.locator('#shot [name=wind]').inputValue(), '');
    await page.locator('#advanced > summary').click();
    await page.locator('#ocr-file-id').getByText(/56e7df1977ede5d9e42b32c45153b87bfc948f5f572bf11696b55d173fd8ee43/).waitFor();
    await page.locator('#ocr-diagnostic-field').selectOption('wind');
    await page.locator('#ocr-attempts figcaption').getByText(/Raw: 6m.*66\/100/).waitFor();
    await page.locator('#ocr-attempts figcaption').getByText(/Raw: 6 · Candidate: 6.*แยกตัวเลข/).waitFor();
    const diagnostic = await page.locator('#ocr-attempts').innerText();
    console.log(engine.name(), diagnostic.split('\n').filter(row => /RGBA SHA|แยกตัวเลข/.test(row)));
    await page.locator('#confirm-wind').tap();
    assert.equal(await page.locator('#shot [name=wind]').inputValue(), '6');
    assert.equal(await page.locator('#ocr-wind').getAttribute('data-source'), 'ocr');
    assert.equal(await page.locator('#ocr-wind').getAttribute('data-state'), 'detected');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
