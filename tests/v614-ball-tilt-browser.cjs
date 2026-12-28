const assert = require('node:assert/strict');
const {chromium,webkit} = require('playwright');
const kind = process.argv[2] || 'chromium';

(async () => {
  const engine = kind === 'webkit' ? webkit : chromium;
  const browser = await engine.launch(kind === 'webkit' ? {} : {executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    const page = await browser.newPage({viewport:{width:430,height:932},isMobile:true,hasTouch:true});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(process.env.TEST_URL ?? 'http://127.0.0.1:3534/v5/',{waitUntil:'domcontentloaded',timeout:120000});
    const ready = async () => page.locator('#inputs[data-v5-ready]').waitFor({timeout:120000});
    await ready();
    await page.locator('#calculation-settings > summary').click();
    const field = id => page.locator('#'+id);
    const tilt = field('final-slope-angle');
    const text = id => field(id).textContent();
    const set = async values => {
      for (const [id,value] of Object.entries(values)) await field(id).fill(value);
    };
    const angle = value => Math.abs(Math.atan2(value,100)*180/Math.PI).toFixed(4)+'°';

    // Portrait input cannot contain the supported landscape ball HUD.
    const png = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 128;
      return canvas.toDataURL('image/png');
    });
    const synthetic = {name:'portrait.png',mimeType:'image/png',buffer:Buffer.from(png.split(',')[1],'base64')};
    await field('photo').setInputFiles(synthetic);
    await page.waitForFunction(()=>document.querySelector('#ball-tilt-status').dataset.readState==='failed');
    assert.equal(await tilt.inputValue(),'');
    assert.match(await text('final-slope-result'),/อ่านมุมจากภาพไม่ได้/);
    await page.selectOption('#club','1W');
    await set({clubDistance:'300',distance:'100'});
    await page.locator('#ball-tilt-details > summary').click();
    await set({'final-slope-power':'100','final-slope-current':'2'});
    for (const [degrees,correction] of [[0,0],[5,-4.65],[-5,4.65],[10,-9.30],[-10,9.30]]) {
      await tilt.fill(String(degrees));
      assert.match(await text('tilt-yards'),new RegExp(Math.abs(correction).toFixed(2)+'y'));
      assert.ok((await text('tilt-aim')).includes(angle(correction)));
      assert.ok((await text('tilt-final-aim')).includes(angle(2+correction)));
      if (correction) assert.match(await text('tilt-yards'),correction<0?/ซ้าย/:/ขวา/);
    }
    await field('final-slope-sign').click();
    assert.equal(Number(await tilt.inputValue()),10);
    await field('final-slope-left').click();
    await field('final-slope-more').click();
    assert.equal(Number(await tilt.inputValue()),-10.1);
    await field('final-slope-less').click();
    await field('final-slope-right').click();
    assert.equal(Number(await tilt.inputValue()),10);
    await field('final-slope-current-sign').click();
    assert.equal(await field('final-slope-current').inputValue(),'-2');
    await field('final-slope-reset').click();
    assert.equal(await tilt.inputValue(),'');
    assert.match(await text('tilt-final-yards'),/2.00y.*ซ้าย/);
    await set({'final-slope-angle':'5',slope:'1'});
    assert.match(await text('final-slope-result'),/ชดเชยซ้ำ/);
    assert.equal(await text('tilt-yards'),'—');
    await set({slope:'0'});
    await page.selectOption('#shot','tomahawk');
    assert.equal(await field('ps').inputValue(),'1');
    assert.match(await text('final-slope-result'),/ไม่มีสูตรองศาลูกเอียง/);
    await page.selectOption('#ps','2');
    await page.selectOption('#club','2W');
    assert.equal(await field('ps').inputValue(),'2');
    await page.selectOption('#shot','spike');
    await page.selectOption('#ps','2');
    assert.match(await text('final-slope-result'),/^Unsupported/);
    await set({'final-slope-measured':'0.45'});
    assert.match(await text('final-slope-result'),/^Manual/);
    assert.equal(await text('tilt-yards'),'0.45y ← ซ้าย');
    assert.equal(await text('tilt-final-yards'),'2.45y ← ซ้าย');
    await page.selectOption('#shot','dunk');
    assert.equal(await field('ps').inputValue(),'0');
    assert.equal(await field('final-slope-measured').inputValue(),'');
    await page.selectOption('#club','SW');
    await set({'final-slope-angle':'-5','final-slope-measured':'0.45'});
    assert.equal(await text('tilt-yards'),'0.45y ขวา →');
    assert.equal(await text('tilt-final-yards'),'1.55y ← ซ้าย');
    assert.equal(await text('tilt-final-aim'),angle(1.55)+' ← ซ้าย');
    await field('final-slope-sign').click();
    assert.equal(await text('tilt-yards'),'0.45y ← ซ้าย');
    await set({slope:'1'});
    assert.equal(await field('final-slope-measured').inputValue(),'');
    assert.match(await text('final-slope-result'),/ชดเชยซ้ำ/);
    await set({slope:'0','final-slope-angle':'5'});

    await page.selectOption('#club','1W');
    await set({'final-slope-power':'','final-slope-current':'',clubDistance:'320',distance:'210',height:'-70',angle:'130'});
    await page.selectOption('#wind','5');
    for (const engine of ['excel','hybrid']) {
      await page.selectOption('#engine-mode',engine);
      await page.waitForFunction(()=>document.querySelector('#tilt-yards').textContent.includes('y'));
      assert.equal(await text('tilt-final-aim'),'—');
      assert.match(await text('final-slope-result'),/Aim Excel/);
    }
    await page.selectOption('#engine-mode','physics');
    await tilt.focus();
    await page.waitForFunction(()=>document.querySelector('#final-slope-result').textContent.includes('Physics Experimental'),null,{timeout:45000});
    assert.match(await text('tilt-final-aim'),/°/);
    const physics = await text('physics-output');
    await tilt.fill('-5');
    assert.equal(await text('physics-output'),physics);
    await page.locator('#physics-panel > summary').click();
    await field('physics-slope').fill('1');
    await field('physics-slope-confirmed').check();
    await page.waitForFunction(()=>document.querySelector('#final-slope-result').textContent.includes('ชดเชยซ้ำ'),null,{timeout:45000});
    assert.equal(await text('tilt-yards'),'—');

    // Exercise each ingress while stale angle, PS and Lie are present.
    for (const ingress of ['file','clipboard','paste']) {
      await page.selectOption('#club','1W');
      await page.selectOption('#shot','spike');
      await page.selectOption('#ps','2');
      await page.selectOption('#lie','custom');
      await set({lieValue:'93','final-slope-angle':'12','final-slope-current':'4'});
      await set({'final-slope-measured':'0.5'});
      if (ingress === 'file') await field('photo').setInputFiles(synthetic);
      if (ingress === 'clipboard') {
        await page.evaluate(async url=>{
          const blob=await (await fetch(url)).blob();
          Object.defineProperty(navigator,'clipboard',{configurable:true,value:{read:async()=>[{types:['image/png'],getType:async()=>blob}]}});
        },png);
        await field('clipboard-image').click();
      }
      if (ingress === 'paste') {
        await page.evaluate(async url=>{
          const blob=await (await fetch(url)).blob();
          const data=new DataTransfer();
          data.items.add(new File([blob],'portrait.png',{type:'image/png'}));
          document.querySelector('#clipboard-paste').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,cancelable:true}));
        },png);
      }
      await page.waitForFunction(()=>{
        const value=id=>document.getElementById(id).value;
        return value('shot')==='dunk' && value('ps')==='0' && value('lie')==='100' && value('lieValue')==='100' &&
          value('final-slope-angle')==='' && value('final-slope-current')==='' &&
          value('final-slope-measured')==='' &&
          document.getElementById('ball-tilt-status').dataset.readState==='failed';
      },null,{timeout:15000});
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    console.log(kind+' PASS 430×932: manual, signed controls, OCR failure, Excel/Hybrid/Physics, reset and ingress');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
