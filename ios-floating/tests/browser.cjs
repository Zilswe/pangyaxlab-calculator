const { chromium, webkit, devices } = require('playwright');
const assert = require('node:assert/strict');

async function run() {
  const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
  const browser = await engine.launch(engine === chromium ? { executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] } : {});
  try {
    for (const [name, config] of [['PC', {viewport:{width:1024,height:768}}], ['iPhone', devices['iPhone 13']]]) {
      const context = await browser.newContext(config);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(process.env.APP_URL || 'http://127.0.0.1:3000/preview.html');
      const panel = page.locator('#xlab-floating-host .panel');
      await panel.waitFor();
      await page.locator('[data-action=calculate]').click();
      assert.match(await page.locator('.result').textContent(), /Power.*281y/);
      await page.locator('[name=power]').selectOption('1');
      await page.locator('[data-action=calculate]').click();
      assert.match(await page.locator('.result').textContent(), /299y/);
      await page.locator('[name=shot]').selectOption('cobra');
      await page.locator('[data-action=calculate]').click();
      assert.match(await page.locator('.result').textContent(), /ยังไม่รองรับ/);
      await page.locator('summary').click();
      assert.equal(await page.locator('.wheel text').count(), 12);
      await page.locator('[data-action=copy]').click();
      assert.equal(await page.locator('[name=angle]').inputValue(), '45.0');
      await page.locator('[data-action=min]').click();
      assert.equal(await page.locator('.body').isVisible(), false);
      await page.locator('[data-action=min]').click();
      assert.equal(await page.locator('.body').isVisible(), true);
      const before = await panel.boundingBox();
      const bar = await page.locator('.bar').boundingBox();
      if (engine === chromium && config.hasTouch) {
        const cdp = await context.newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x:bar.x+30,y:bar.y+15}]});
        await cdp.send('Input.dispatchTouchEvent', {type:'touchMove',touchPoints:[{x:bar.x+85,y:bar.y+55}]});
        await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
      } else {
        await page.mouse.move(bar.x + 30, bar.y + 15); await page.mouse.down();
        await page.mouse.move(bar.x + 85, bar.y + 55, { steps: 5 }); await page.mouse.up();
      }
      const after = await panel.boundingBox();
      assert.ok(after.x > before.x && after.y > before.y, 'panel should move');
      await page.locator('#game').click({position:{x:2,y:2}, timeout:4000});
      assert.equal(await page.locator('#count').textContent(),'1');
      await page.setViewportSize({width:844,height:390});
      assert.ok(await panel.evaluate(el => { const r = el.getBoundingClientRect(); return r.right <= innerWidth + 1 && r.bottom > 0; }));
      await page.reload();
      assert.equal(await page.locator('[name=power]').inputValue(), '1');
      assert.equal(await page.locator('[name=angle]').inputValue(), '45.0');
      await page.locator('[data-action=close]').click();
      assert.equal(await page.locator('#xlab-floating-host').count(),0);
      assert.deepEqual(errors,[]);
      console.log('PASS',engine.name(),name,'calculate, angles, drag, outside click, rotate, persistence, close');
      await context.close();
    }
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
