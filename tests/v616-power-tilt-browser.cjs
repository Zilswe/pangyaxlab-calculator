const assert = require('node:assert/strict');
const fs = require('node:fs');
const {chromium,webkit} = require('playwright');
const kind=process.argv[2]||'chromium';
const evidence=JSON.parse(fs.readFileSync(process.env.V616_GAME_REFERENCE));
const example=evidence.cases.find(c=>c.ball_tilt?.displayed_degrees!=null && c.inputs.shot==='Tomahawk');

(async()=>{
  const browser=await(kind==='webkit'?webkit:chromium).launch(kind==='chromium'
    ? {executablePath:'/usr/bin/chromium',args:['--no-sandbox']}:{});
  try {
    const page=await browser.newPage({viewport:{width:430,height:932},isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      if (sessionStorage.getItem('v616-seed')) return;
      localStorage.setItem('pangyaxlab.v5.clubSet.v1',JSON.stringify({
        '1W':{base:320,card:8,ps1:10,ps2:20,maxSpin:21},
        '2W':{base:300,card:8,ps1:10,ps2:20,maxSpin:21},
      }));
      sessionStorage.setItem('v616-seed','1');
    });
    const ready=()=>page.locator('#inputs[data-v5-ready]').waitFor({timeout:120000});
    const field=id=>page.locator('#'+id);
    const value=id=>field(id).inputValue();
    const text=id=>field(id).textContent();
    const expectMode=label=>page.waitForFunction(label=>document.getElementById('photo-shot-mode').textContent.includes(label),label,{timeout:45000});
    await page.goto(process.env.TEST_URL||'http://127.0.0.1:3536/v5/',{waitUntil:'domcontentloaded',timeout:120000});
    await ready();
    assert.equal(await field('calculation-settings').getAttribute('open'),null);
    await field('photo').setInputFiles(process.env.POWER_RED_FILE);
    await expectMode('แถบแดง');
    assert.deepEqual(await Promise.all(['shot','ps','lie'].map(value)),['tomahawk','1','100']);
    await page.waitForFunction(()=>document.getElementById('clubDistance').value==='338',null,{timeout:120000});
    await page.selectOption('#ps','2');
    await page.selectOption('#club','2W');
    assert.equal(await value('clubDistance'),'328');
    assert.equal(await value('ps'),'2');
    await page.waitForFunction(()=>document.getElementById('ocr').textContent.includes('range'),null,{timeout:120000});
    assert.equal(await value('ps'),'2');
    assert.equal(await value('clubDistance'),'328');
    console.log(kind+' real red bar -> Tomahawk PS1; custom PS2/range retained');

    // Use the original blue fixture through a simulated Clipboard API.
    const blue=fs.readFileSync(process.env.POWER_BLUE_FILE).toString('base64');
    await page.evaluate(async encoded=>{
      const blob=new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],{type:'image/png'});
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{read:async()=>[{types:['image/png'],getType:async()=>blob}]}});
    },blue);
    await field('clipboard-image').click();
    await expectMode('แถบน้ำเงิน');
    assert.deepEqual(await Promise.all(['shot','ps','lie'].map(value)),['dunk','0','100']);
    await page.waitForFunction(()=>document.getElementById('clubDistance').value==='320',null,{timeout:120000});
    await page.waitForFunction(()=>document.getElementById('ball-tilt-status').dataset.readState==='image',null,{timeout:45000});
    const angle=await field('final-slope-angle').evaluate(el=>({shown:el.value,raw:Number(el.dataset.preciseAngle)}));
    assert.match(angle.shown,/^-?\d+\.\d{2}$/);
    assert.equal(angle.shown,angle.raw.toFixed(2));

    // Unreadable paste follows the same upload path and drops the old image angle.
    await page.selectOption('#shot','spike');
    await page.selectOption('#ps','2');
    await page.evaluate(async()=>{
      const c=document.createElement('canvas');c.width=64;c.height=128;
      const image=await new Promise(resolve=>c.toBlob(resolve));
      const transfer=new DataTransfer();
      transfer.items.add(new File([image],'portrait.png',{type:'image/png'}));
      document.getElementById('clipboard-paste').dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer,cancelable:true}));
    });
    await expectMode('อ่านสีแถบไม่ได้');
    assert.deepEqual(await Promise.all(['shot','ps','lie','final-slope-angle'].map(value)),['dunk','0','100','']);
    await page.reload({waitUntil:'domcontentloaded'});
    await ready();

    const i=example.inputs;
    await page.selectOption('#club',i.club);
    await page.selectOption('#shot','tomahawk');
    assert.equal(await value('ps'),'1');
    assert.equal(await value('clubDistance'),String(i.club_range_y));
    for (const [id,v] of [['distance',i.distance_y],['height',i.height_m],['angle',i.wind_dial_angle_deg]]) {
      await field(id).fill(String(v));
      await field(id).press('Tab');
    }
    await page.selectOption('#wind',String(i.wind_game_display_m));
    await field('final-slope-angle').fill(String(example.ball_tilt.displayed_degrees));
    await field('final-slope-angle').press('Tab');
    assert.equal(await value('final-slope-angle'),example.ball_tilt.displayed_degrees.toFixed(2));
    const technical=await text('technical');
    for (const shot of example.shots) {
      const ref=shot.recommendation_display;
      await page.getByRole('button',{name:'ใช้ Spin '+ref.spin+' กับลูกเอียง'}).click({timeout:45000});
      assert.equal(await value('final-slope-current'),'');
      assert.match(await text('final-slope-result'),new RegExp('Experimental.*Spin '+ref.spin));
      const context=await field('final-slope-result').evaluate(el=>JSON.parse(el.dataset.shotContext));
      const base=context.yards, correction=-example.ball_tilt.displayed_degrees*.93;
      const aim=Math.abs(Math.atan2(base+correction,i.distance_y)*180/Math.PI).toFixed(4);
      assert.equal(Number(Math.abs(base).toFixed(3)),ref.aim_yards);
      assert.equal(await text('tilt-yards'),'0.40y ← ซ้าย');
      assert.equal(await text('tilt-final-aim'),aim+'° ← ซ้าย');
      assert.equal(await text('tilt-final-yards'),Math.abs(base+correction).toFixed(2)+'y ← ซ้าย');
      assert.equal(await text('technical'),technical);
    }
    await field('final-slope-sign').click();
    assert.match(await text('tilt-yards'),/0.40y.*ขวา/);
    await page.locator('#calculation-settings > summary').click();
    await field('slope').fill('0.1');
    assert.match(await text('final-slope-result'),/ชดเชยซ้ำ/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    console.log(kind+' PASS 430×932: red, blue and unknown ingress; rounded OCR; both Spin cards and tilt guards');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
