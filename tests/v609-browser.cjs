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
    const lie = () => page.evaluate(() => ['lie','lieValue'].map(id => document.getElementById(id).value));
    const setLie = async () => {
      await page.selectOption('#lie','custom');
      await page.fill('#lieValue','93');
      assert.deepEqual(await lie(),['custom','93']);
    };
    await setLie();
    await page.reload();
    await page.locator('#inputs[data-v5-ready]').waitFor({timeout: 180000});
    assert.deepEqual(await lie(),['custom','93']);
    await page.selectOption('#club','2W');
    assert.deepEqual(await lie(),['custom','93']);
    await page.selectOption('#club','1W');
    await page.selectOption('#shot','dunk');
    await page.selectOption('#ps','0');
    await page.fill('#clubDistance','320');
    await page.fill('#distance','225.48');
    await page.fill('#height','-79.53');
    await page.selectOption('#wind','3');
    await page.fill('#angle','137.3');
    await page.fill('#slope','0');
    await page.selectOption('#engine-mode','physics');
    assert.ok(await page.locator('#physics-panel').isVisible());
    const exact = await page.locator('#technical').textContent();
    await page.locator('#physics-run').tap();
    assert.match(await page.locator('#physics-status').textContent(), /Simulated \/ Experimental/);
    assert.match(await page.locator('#physics-output').textContent(), /Actual Spin/);
    assert.equal(await page.locator('#technical').textContent(),exact);
    await page.selectOption('#engine-mode','excel');
    assert.ok(await page.locator('#physics-panel').isHidden());
    await page.selectOption('#engine-mode','physics');
    await page.fill('#angle','137.4');
    assert.ok(await page.locator('#physics-output').isHidden());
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
    await page.locator('#photo').setInputFiles({
      name:'file.png',mimeType:'image/png', buffer:Buffer.from(await page.evaluate(async () => Array.from(new Uint8Array(await window.testCapture.arrayBuffer()))))
    });
    assert.deepEqual(await lie(),['100','100']);
    await setLie();
    await page.locator('#clipboard-image').tap();
    await page.waitForFunction(() => document.querySelector('#capture-preview').naturalWidth === 320);
    assert.equal(await page.locator('#capture-preview').isVisible(), true);
    assert.equal(await page.evaluate(() => window.captureEvents[1].type), 'image/png');
    assert.deepEqual(await lie(),['100','100']);
    await setLie();
    await page.evaluate(() => {navigator.clipboard.read = async () => {throw new DOMException('denied', 'NotAllowedError');};});
    await page.locator('#clipboard-image').tap();
    await page.waitForFunction(() => !document.querySelector('#clipboard-paste').hidden);
    assert.match(await page.locator('#clipboard-status').textContent(), /อนุญาต/);
    assert.deepEqual(await lie(),['custom','93']);
    await page.evaluate(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([window.testCapture], 'pasted.png', {type: 'image/png'}));
      document.querySelector('#clipboard-paste').dispatchEvent(new ClipboardEvent('paste', {
        clipboardData: transfer, bubbles: true, cancelable: true
      }));
    });
    await page.waitForFunction(() => window.captureEvents.length === 3);
    assert.deepEqual(await lie(),['100','100']);
    await setLie();
    await page.evaluate(() => {navigator.clipboard.read = async () => [];});
    await page.locator('#clipboard-image').tap();
    await page.waitForFunction(() => document.querySelector('#clipboard-status').textContent.includes('ไม่พบภาพ'));
    assert.equal(await page.evaluate(() => window.captureEvents.length), 3);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.deepEqual(await lie(),['custom','93']);
    console.log(engine.name() + ': simulation displays separately from Exact; file/clipboard/paste reset Lie; reload, club change and unsuccessful imports preserve Lie; mobile overflow check PASS');
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
