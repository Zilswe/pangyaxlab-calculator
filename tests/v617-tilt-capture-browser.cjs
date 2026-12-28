const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,webkit}=require('playwright');
const kind=process.argv[2]||'chromium';
const files={
  tilted:process.env.TILT_1482,
  nonGame:process.env.TILT_1483,
  nearFlat:process.env.TILT_FLAT,
  obscured:process.env.TILT_0678,
};
for (const path of Object.values(files)) assert.ok(path && fs.existsSync(path),'Original tilt regression fixture required');

(async()=>{
  const browser=await (kind==='webkit'?webkit:chromium).launch(kind==='chromium'
    ? {executablePath:'/usr/bin/chromium',args:['--no-sandbox']}: {});
  try {
    const page=await browser.newPage({viewport:{width:430,height:932},isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      localStorage.setItem('pangyaxlab.v5.clubSet.v1',JSON.stringify(
        {'1W':{base:320,card:8,ps1:10,ps2:20,maxSpin:21},'2W':{base:300,card:8,ps1:10,ps2:20,maxSpin:21}}));
    });
    await page.goto(process.env.TEST_URL||'http://127.0.0.1:3538/v5/',{waitUntil:'domcontentloaded'});
    await page.locator('#inputs[data-v5-ready]').waitFor({timeout:120000});
    const $=id=>page.locator('#'+id);
    const mode=id=>page.selectOption('#engine-mode',id);
    await page.locator('#calculation-settings > summary').click();
    await mode('physics');
    await page.selectOption('#shot','tomahawk');
    assert.equal(await $('ps').inputValue(),'1');
    for (const [id,val] of [['distance','218.5'],['height','-6'],['angle','170']]) {
      await $(id).fill(val);
      await $(id).press('Tab');
    }
    await page.selectOption('#wind','4');
    await page.locator('#calculation-settings > summary').click();
    await page.locator('#spin-cards [data-tilt-spin]').first().waitFor({timeout:90000});
    const shotIds=['club','shot','ps','clubDistance','distance','height','wind','angle','actualSpin','lie','engine-mode'];
    const original=await Promise.all(shotIds.map(id=>$(id).inputValue()));
    const before=await $('technical').textContent();
    const intact=async()=>{
      assert.deepEqual(await Promise.all(shotIds.map(id=>$(id).inputValue())),original);
      assert.equal(await $('technical').textContent(),before);
    };
    const state=kind=>page.waitForFunction(kind=>document.getElementById('ball-tilt-status').dataset.readState===kind,kind,{timeout:90000});
    const estimate=page.locator('#spin-cards [data-card-tilt]').first();
    await page.locator('#tilt-capture > summary').click();
    await $('tilt-photo').setInputFiles(files.tilted);
    await state('image');
    const tilt=await $('final-slope-angle').evaluate(el=>({shown:el.value,angle:Number(el.dataset.preciseAngle)}));
    assert.match(tilt.shown,/^\d+\.\d{2}$/);
    assert.ok(tilt.angle>2.5&&tilt.angle<5.5);
    assert.equal(tilt.shown,tilt.angle.toFixed(2));
    assert.match(await estimate.textContent(),/Experimental.*ซ้าย.*Final/);
    assert.equal(await $('ball-tilt-crop').evaluate(el=>el.naturalWidth),159);
    await intact();

    const bytes=fs.readFileSync(files.nearFlat).toString('base64');
    await page.evaluate(encoded=>{
      const blob=new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],{type:'image/png'});
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{read:async()=>[{types:['image/png'],getType:async()=>blob}]}});
    },bytes);
    await $('tilt-clipboard').click();
    await page.waitForFunction(()=>document.getElementById('tilt-clipboard-status').textContent.includes('รับภาพ'));
    await state('image');
    assert.ok(Math.abs(Number(await $('final-slope-angle').inputValue()))<=.1);
    await intact();

    // A line beside competing lie text must not become an off-axis false reading.
    await $('tilt-photo').setInputFiles(files.obscured);
    await page.waitForFunction(()=>Boolean(document.getElementById('ball-tilt-status').dataset.readState));
    assert.equal(await $('ball-tilt-status').getAttribute('data-read-state'),'failed',
      await $('ball-tilt-status').textContent());
    assert.equal(await $('final-slope-angle').inputValue(),'');
    await intact();

    const failedImage=fs.readFileSync(files.nonGame).toString('base64');
    await page.evaluate(encoded=>{
      const data=new DataTransfer();
      const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
      data.items.add(new File([bytes],'nongame.png',{type:'image/png'}));
      document.getElementById('tilt-paste').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,cancelable:true}));
    },failedImage);
    await page.waitForFunction(()=>document.getElementById('ball-tilt-status').textContent.includes('BALL_HUD_LAYOUT'));
    assert.equal(await $('final-slope-angle').inputValue(),'');
    assert.match(await $('tilt-image-warning').textContent(),/อ่านเส้นเขียวไม่ได้/);
    assert.equal(await estimate.isHidden(),true);
    await intact();

    await $('final-slope-angle').fill('-2.73');
    assert.match(await estimate.textContent(),/ซ้ายต่ำ.*ขวา/);
    await page.selectOption('#club','2W');
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('#spin-cards [data-card-tilt]')).some(el=>!el.hidden&&el.textContent.includes('Unsupported')));
    assert.equal(await $('clubDistance').inputValue(),'318');
    await page.locator('#calculation-settings > summary').click();
    await $('slope').fill('0.1');
    assert.match(await $('final-slope-result').textContent(),/ชดเชยซ้ำ/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    console.log(kind+' PASS 430×932: native crop; isolated File, Clipboard and Paste; stale clearing; automatic Spin cards; range and Slope');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
