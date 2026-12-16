const { chromium, webkit, devices } = require('playwright');
const assert = require('node:assert/strict');

async function run() {
  const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
  const browser = await engine.launch(engine === chromium ? { executablePath:'/usr/bin/chromium', args:['--no-sandbox'] } : {});
  try {
    const page = await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(60000);
    const id = name => page.locator('#' + name);
    const field = name => page.locator('#shot [name=' + name + ']');
    const upload = file => id('photo').setInputFiles(file);
    const submit = async target => {
      await id('calculate').tap();
      await id(target).waitFor();
      return id(target).innerText();
    };
    await page.goto(new URL('v4/',process.env.TEST_URL || 'http://127.0.0.1:3000/').href);
    await upload({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('invalid')});
    await field('fallbackAngle').waitFor();
    await id('apply-dial').tap();
    await field('fallbackAngle').fill('128.6');
    assert.equal(await field('manual').inputValue(),'128.6');
    assert.equal(await id('dial-slider').inputValue(),'128.6');
    assert.match(await id('converted').innerText(),/128\.6°.*51\.4° VB/);
    await id('dial-plus').tap();
    await id('apply-dial').tap();
    assert.equal(await field('fallbackAngle').inputValue(),'129.6');
    assert.match(await id('converted').innerText(),/129\.6°.*50\.4° VB/);
    await page.reload();
    await id('advanced').locator('summary').first().tap();
    await field('club').selectOption('3W');
    await field('mode').selectOption('normal');
    for (const [key,value] of Object.entries({distance:'181.14',elevation:'-0.30',wind:'4',manual:'128.6'}))
      await field(key).fill(value);
    const direct = await submit('screenshot-result');
    assert.match(direct,/210\.67y/);
    await field('normal').fill('252');
    assert.equal(await id('calculate').isDisabled(),true);
    assert.match(await id('result-status').innerText(),/Unsupported.*252y/);
    assert.equal(await id('screenshot-result').textContent(),'');
    await field('club').selectOption('1W');
    await field('club').selectOption('3W');
    assert.equal(await field('normal').inputValue(),'240');
    assert.equal(await submit('screenshot-result'),direct);
    await page.reload();
    if (process.env.OCR_ICE_SPA) {
      await upload(process.env.OCR_ICE_SPA);
      await id('club-distance-status').filter({hasText:/Detected 291y/}).waitFor({state:'attached'});
      if (await id('confirm-distance').isVisible()) await id('confirm-distance').tap();
      const inputs = {distance:'231.68',elevation:'-7.53',wind:'6',club:'1W',normal:'291',mode:'normal'};
      for (const [name,value] of Object.entries(inputs)) assert.equal(await field(name).inputValue(),value);
      const angle = (await id('converted').innerText()).match(/หน้าปัด ([\d.]+)°/)[1];
      await id('advanced').locator('summary').first().tap();
      const snapshot = await submit('adaptive-candidates');
      assert.match(snapshot,/286.*Spin 11[\s\S]*302.*Spin 10/);
      await id('apply-upgrade').tap();
      await field('club').selectOption('3W');
      await field('club').selectOption('1W');
      assert.equal(await field('normal').inputValue(),'291');
      assert.equal(await submit('adaptive-candidates'),snapshot);
      await page.reload();
      assert.equal(await field('distance').inputValue(),'');
      await id('advanced').locator('summary').first().tap();
      await field('club').selectOption('1W');
      assert.equal(await field('normal').inputValue(),'291');
      await field('mode').selectOption('normal');
      for (const name of ['distance','elevation','wind']) await field(name).fill(inputs[name]);
      await field('manual').fill(angle);
      assert.equal(await submit('adaptive-candidates'),snapshot);
      console.log('IMG_0678.PNG: OCR, saved profile and manual replay identical at',angle);
    } else console.log('MISSING_REAL_FIXTURE IMG_0678.PNG');
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name());
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
