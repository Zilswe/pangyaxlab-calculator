const assert = require('node:assert/strict');
const {chromium,webkit} = require('playwright');

const kind = process.argv[2] || 'chromium';
(async () => {
  const browser = await (kind === 'webkit' ? webkit : chromium).launch(kind === 'chromium'
    ? {executablePath:'/usr/bin/chromium',args:['--no-sandbox']} : {});
  try {
    const page = await browser.newPage({viewport:{width:430,height:932},hasTouch:true,isMobile:true});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      if (sessionStorage.getItem('compact-seeded')) return;
      localStorage.setItem('pangyaxlab.v5.clubSet.v1',JSON.stringify({
        '1W':{base:320,card:8,ps1:10,ps2:20,maxSpin:21},
      }));
      sessionStorage.setItem('compact-seeded','1');
    });
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:3535/v5/',{waitUntil:'domcontentloaded',timeout:120000});
    const ready = () => page.locator('#inputs[data-v5-ready]').waitFor({timeout:120000});
    const field = id => page.locator('#'+id);
    const outer = field('calculation-settings');
    const toggle = () => outer.locator(':scope > summary').click();
    const cards = page.locator('#spin-cards article');
    const waitCards = () => cards.nth(1).waitFor({timeout:45000});
    const text = id => field(id).textContent();
    const put = async (id,value) => field(id).fill(value);
    await ready();
    assert.equal(await page.title(),'PangyaXlab V6.1.5');
    assert.equal(await outer.getAttribute('open'),null);
    assert.match(await outer.locator(':scope > summary').textContent(),/รายละเอียดการคำนวณและตั้งค่าขั้นสูง/);
    for (const id of ['engine-mode','profile-choices','result','excel-raw','spin-details','physics-panel',
      'aim-calibration-toggle','real-shot-panel','advanced','ocr','technical']){
      assert.equal(await outer.locator('#'+id).count(),1,id);
      assert.equal(await field(id).isHidden(),true,id);
    }
    for (const id of ['photo','club','shot','distance','height','wind','angle','shot-summary','ball-tilt-card','shot-reliability']) {
      assert.equal(await field(id).isVisible(),true,id);
    }
    assert.equal(await field('engine-mode').inputValue(),'hybrid');
    assert.equal(await field('actualSpin').inputValue(),'');
    assert.equal(await field('clubDistance').inputValue(),'320');

    await put('distance','210');await field('distance').press('Tab');
    await put('height','-70');
    await put('angle','130');await field('angle').press('Tab');
    await page.selectOption('#wind','5');
    await waitCards();
    assert.equal(await outer.getAttribute('open'),null);
    const compactTop=await field('shot-summary').evaluate(el=>el.getBoundingClientRect().top+scrollY);
    assert.ok(compactTop<440, `shot summary top ${compactTop}`);
    const settled = await text('technical');
    const visible = await text('spin-cards');

    await toggle();
    await page.locator('#spin-details > summary').click();
    assert.match(await text('precision-output'),/Quantized Solver · Experimental/);
    await toggle();
    assert.equal(await field('precision-output').isHidden(),true);
    assert.equal(await text('technical'),settled);
    assert.equal(await text('spin-cards'),visible);
    await toggle();
    assert.equal(await field('spin-details').getAttribute('open'),'');
    assert.match(await text('precision-output'),/Quantized Solver · Experimental/);
    await toggle();

    await page.selectOption('#wind','4');
    await page.waitForFunction(previous=>{
      const current=document.getElementById('technical').textContent;
      return current && current!==previous;
    },settled);
    await waitCards();
    assert.notEqual(await text('spin-cards'),visible);
    assert.equal(await outer.getAttribute('open'),null);

    // Test the moved controls through real input events and restore.
    await toggle();
    await page.selectOption('#lie','custom');
    await put('lieValue','93');
    await put('slope','0.1');
    await page.selectOption('#actualSpin','10');
    await field('slope').press('Tab');
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('pangyaxlab.v5.lastInput.v1')).values);
    assert.deepEqual([saved.lie,saved.lieValue,saved.slope,saved.actualSpin],['custom','93','0.1','10']);
    await page.reload({waitUntil:'domcontentloaded'});
    await ready();
    assert.equal(await outer.getAttribute('open'),null);
    assert.deepEqual(await Promise.all(['lie','lieValue','slope','actualSpin'].map(id=>field(id).inputValue())),['custom','93','0.1','10']);
    assert.equal(await field('clubDistance').inputValue(),'320');
    await field('distance').focus();
    assert.match(await text('distanceMenu'),/210/);

    // Existing shot presets and both local readers remain active with details closed.
    await page.selectOption('#shot','spike');
    assert.equal(await field('ps').inputValue(),'1');
    assert.equal(await field('clubDistance').inputValue(),'338');
    await page.selectOption('#ps','2');
    assert.equal(await field('clubDistance').inputValue(),'348');
    await put('final-slope-angle','5');
    await field('photo').setInputFiles(process.env.V615_REAL_IMAGE);
    await page.waitForFunction(()=>document.getElementById('ball-tilt-status').dataset.readState==='image');
    assert.ok(Math.abs(Number(await field('final-slope-angle').inputValue())-4.2142)<1);
    await page.waitForFunction(()=>document.getElementById('distance').value==='197.06',null,{timeout:120000});
    assert.deepEqual(await Promise.all(['shot','ps','lie','lieValue'].map(id=>field(id).inputValue())),['dunk','0','100','100']);
    assert.equal(await outer.getAttribute('open'),null);
    assert.equal(await field('ocr').isHidden(),true);

    // Manual signed geometry stays on the main card even when details are folded.
    await page.selectOption('#club','1W');
    await put('clubDistance','300');
    await put('distance','100');
    await toggle();
    await put('slope','0');
    await toggle();
    await page.locator('#ball-tilt-details > summary').click();
    await put('final-slope-power','100');
    await page.locator('#ball-tilt-details > summary').click();
    await put('final-slope-angle','5');
    await put('final-slope-current','2');
    assert.match(await text('tilt-yards'),/4\.65y.*ซ้าย/);
    assert.match(await text('tilt-final-aim'),/1\.5180°.*ซ้าย/);
    await field('final-slope-sign').click();
    assert.match(await text('tilt-yards'),/4\.65y.*ขวา/);
    assert.match(await text('tilt-final-yards'),/6\.65y.*ขวา/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    console.log(kind+' PASS 430×932; shot summary top '+Math.round(compactTop)+'px; collapsed recalculation, preserved state, profile/history, OCR and Ball Tilt');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
