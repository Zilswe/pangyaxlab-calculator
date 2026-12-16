const { chromium, webkit, devices } = require('playwright');
const assert = require('node:assert/strict');

async function run() {
  const engine=process.env.BROWSER==='webkit'?webkit:chromium;
  const browser=await engine.launch(engine===chromium?{executablePath:'/usr/bin/chromium',args:['--no-sandbox']}:{});
  try {
    const page=await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(60000);
    const id=name=>page.locator('#'+name);
    const field=name=>page.locator('#shot [name='+name+']');
    await page.goto(new URL('v4/',process.env.TEST_URL||'http://127.0.0.1:3000/').href);
    // Synthetic axis with no discernible head. Not an Ice Cannon fixture.
    const png=await page.evaluate(async()=>{
      const {validationCases,drawFixture}=await import('../validation-fixtures.mjs');
      const c=document.createElement('canvas'),f=validationCases().find(x=>x.id==='ring-only-1895-0-0');
      drawFixture(c,f);
      const ctx=c.getContext('2d');
      ctx.translate(f.hud.x,f.hud.y);
      ctx.rotate(-.6);
      ctx.fillStyle='#108add';
      ctx.fillRect(-45,-10,90,20);
      return c.toDataURL().split(',')[1];
    });
    await id('photo').setInputFiles({name:'axis.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await id('photo-status').filter({hasText:'HUD_ARROW'}).waitFor();
    assert.match(await id('converted').innerText(),/หน้าปัด —/);
    const choices=id('angle-review').locator('button');
    assert.equal(await choices.count(),2);
    await choices.first().tap();
    const angle=Number(await id('dial-slider').inputValue());
    assert.ok(Math.abs(angle%180-(90-.6*180/Math.PI))<2);
    await choices.last().tap();
    assert.ok(Math.abs(Math.abs(Number(await id('dial-slider').inputValue())-angle)-180)<.001);
    await field('fallbackAngle').fill('128.6');
    await id('dial-plus').tap();
    assert.equal(await field('manual').inputValue(),'129.6');
    await id('dial-slider').evaluate(el=>{ el.value='235.7';el.dispatchEvent(new Event('input',{bubbles:true})); });
    assert.equal(await field('fallbackAngle').inputValue(),'235.7');
    assert.match(await id('converted').innerText(),/55\.7° VB/);
    await id('photo').setInputFiles({name:'empty.png',mimeType:'image/png',buffer:Buffer.alloc(0)});
    await id('photo-status').filter({hasText:'Unable'}).waitFor();
    assert.equal(await choices.count(),0);
    assert.equal(await field('manual').inputValue(),'');
    assert.match(await id('converted').innerText(),/หน้าปัด —/);
    await page.reload();
    assert.match(await id('converted').innerText(),/หน้าปัด —/);
    await id('manual-wind-dial').locator('summary').tap();
    await id('dial-slider').evaluate(el=>{ el.value='128.6';el.dispatchEvent(new Event('input',{bubbles:true})); });
    await field('club').selectOption('3W');
    await field('mode').selectOption('normal');
    for (const [key,value] of Object.entries({normal:'252',distance:'181.14',elevation:'-0.30',wind:'4'}))
      await field(key).fill(value);
    assert.equal(await id('calculate').isDisabled(),true);
    assert.equal(await id('advanced').getAttribute('open'),null);
    assert.ok(await id('compare-woods').isHidden());
    await id('advanced').locator(':scope > summary').tap();
    async function compare(){
      await id('compare-woods').tap();
      await id('wood-results').locator('table').waitFor();
      return id('wood-results').innerText();
    }
    const text=await compare();
    assert.match(text,/211\.15\s+211\.06\s+-0\.09/);
    assert.match(text,/Spin\s+11\s+10\s+-1/);
    assert.equal(await compare(),text);
    for(const width of [320,375,430]){
      await page.setViewportSize({width,height:812});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
        document.querySelector('#wood-results').scrollWidth<=document.querySelector('#wood-results').clientWidth));
    }
    await field('club').selectOption('1W');
    assert.equal(await id('wood-results').textContent(),'');
    await field('club').selectOption('3W');
    await field('normal').fill('252');
    assert.equal(await compare(),text);
    if (process.env.OCR_ICE_CANNON) {
      await page.reload();
      await id('photo').setInputFiles(process.env.OCR_ICE_CANNON);
      await page.locator('#ocr-distance[data-state]:not([data-state=reading])').waitFor();
      if (await id('confirm-distance').isVisible()) await id('confirm-distance').tap();
      await id('club-distance-status').filter({hasText:/Detected|Failed/}).waitFor({state:'attached'});
      // This profile change requires explicit consent, never a relabelled manual entry.
      if (await id('use-observed-normal').isVisible()) await id('use-observed-normal').tap();
      const report={};
      for(const name of ['distance','elevation','wind','club','normal']) report[name]=await field(name).inputValue();
      console.log('Ice Cannon',report,await id('raw').textContent(),await id('candidate-list').textContent());
      assert.equal(Number(report.distance),197.8);
      assert.equal(Number(report.elevation),-1.33);
      assert.equal(report.wind,'4');
      assert.equal(report.club,'3W');
      assert.equal(report.normal,'252');
      // IMG_0836 shows a broad upper-left tail and a lower-right tip.
      // Check quadrant and conversion, not a predicted bearing as ground truth.
      const bearing=Number(await id('dial-slider').inputValue());
      assert.ok(bearing>135 && bearing<180);
      assert.match(await id('converted').innerText(),new RegExp((180-bearing).toFixed(1)+'° VB'));
      assert.ok(await id('calculate').isDisabled());
      const result=await compare();
      assert.match(result,/246y\s+262y/);
      assert.equal(await compare(),result);
      console.log(result);
    } else console.log('MISSING_REAL_FIXTURE Ice Cannon');
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),text);
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
