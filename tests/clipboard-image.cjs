const assert = require('node:assert/strict');
const {webkit, chromium} = require('playwright');
const engine = process.argv[2] === 'chromium' ? chromium : webkit;
(async () => {
  const browser = await engine.launch(engine === chromium
    ? {executablePath: '/usr/bin/chromium', args: ['--no-sandbox']} : {});
  try {
    const page = await browser.newPage({viewport: {width: 430, height: 932}, hasTouch: true, isMobile: true});
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:3487/v5/');
    await page.locator('#inputs[data-v5-ready]').waitFor({timeout: 180000});
    await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 320; canvas.height = 150;
      const context = canvas.getContext('2d');
      context.fillStyle = '#176798'; context.fillRect(0, 0, 320, 150);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      window.testCapture = blob;
      window.captureEvents = [];
      document.querySelector('#photo').addEventListener('change', event => {
        const file = event.target.files[0];
        if (file) window.captureEvents.push({name: file.name, type: file.type, size: file.size});
      }, true);
      Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {
        read: async () => [{types: ['image/png'], getType: async () => blob}]
      }});
    });
    await page.locator('#clipboard-image').tap();
    await page.waitForFunction(() => document.querySelector('#capture-preview').naturalWidth === 320);
    assert.equal(await page.locator('#capture-preview').isVisible(), true);
    assert.equal(await page.evaluate(() => window.captureEvents[0].type), 'image/png');
    await page.evaluate(() => {navigator.clipboard.read = async () => {throw new DOMException('denied', 'NotAllowedError');};});
    await page.locator('#clipboard-image').tap();
    await page.waitForFunction(() => !document.querySelector('#clipboard-paste').hidden);
    assert.match(await page.locator('#clipboard-status').textContent(), /อนุญาต/);
    await page.evaluate(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([window.testCapture], 'pasted.png', {type: 'image/png'}));
      document.querySelector('#clipboard-paste').dispatchEvent(new ClipboardEvent('paste', {
        clipboardData: transfer, bubbles: true, cancelable: true
      }));
    });
    await page.waitForFunction(() => window.captureEvents.length === 2);
    await page.evaluate(() => {navigator.clipboard.read = async () => [];});
    await page.locator('#clipboard-image').tap();
    await page.waitForFunction(() => document.querySelector('#clipboard-status').textContent.includes('ไม่พบภาพ'));
    assert.equal(await page.evaluate(() => window.captureEvents.length), 2);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    console.log(engine.name() + ': simulated PNG read + preview, existing import event, permission denial, paste fallback, empty clipboard PASS');
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
