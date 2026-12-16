const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=process.env.BROWSER==='webkit'?await webkit.launch():
    await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    const page=await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(new URL('v4/',process.env.TEST_URL).href);
    // Isolated synthetic fixture. Leave the eighth observation to the actual
    // shot form so the test covers the post-save update without a reload.
    const actualAim=await page.evaluate(async()=>{
      const {createShotLearning}=await import('./shot-learning.mjs');
      const {manualWind}=await import('./integration.mjs');
      const {calculateC}=await import('./c-engine.mjs');
      const input={club:'1W',normal:302,shot:'dunk',mode:'normal',distance:219.50,elevation:-6.25,wind:6};
      const wind=manualWind(68);
      const aim=calculateC({...input,speed:6,angle:wind.angle,windAdjustment:.04}).aim;
      const rows=Array.from({length:8},(_,i)=>({
        id:'fixture-'+i,at:new Date(Date.UTC(2026,0,1,0,i)).toISOString(),input,wind,
        actual:{club:'1W',normal:302,aim,side:'right',spin:10,windDial:68,caliper:null,power:null,lateral:null},
        predicted:null,equipment:null,outcome:'holed',
        training:{context:null,settings:{powerBonus:10,card:8},confirmed:i<7,depth:null,side:null},
        recording:{build:null,success:1,failure:0,inputSources:Object.fromEntries(
          ['club','normal','mode','distance','elevation','wind','windAngle'].map(k=>[k,'Manual']))},
      }));
      createShotLearning(()=>localStorage).import(rows);
      return aim;
    });
    await page.reload();
    const control=page.getByRole('switch',{name:'Experimental Adaptive Aim'});
    const switchState=page.locator('#adaptive-wind-switch-state');
    const label=page.locator('#adaptive-wind-label');
    const progress=page.locator('#adaptive-wind-progress');
    assert.ok(await control.isVisible());
    assert.equal(await page.locator('#advanced').evaluate(el=>el.open),false);
    assert.ok(await control.evaluate(el=>el.closest('#adaptive-wind-summary')!==null));
    assert.ok((await control.boundingBox()).y>=(await progress.boundingBox()).y);
    assert.equal(await switchState.innerText(),'OFF');
    await control.check();
    assert.equal(await switchState.innerText(),'ON');
    await label.filter({hasText:/เลือก C Engine/}).waitFor();
    await control.uncheck();
    assert.equal(await switchState.innerText(),'OFF');
    const field=name=>page.locator(`#shot [name=${name}]`);
    await field('club').selectOption('1W');
    await field('mode').selectOption('normal');
    const advanced=page.locator('#advanced > summary');
    await advanced.click();
    for(const [name,value] of Object.entries({normal:302,distance:219.5,elevation:-6.25,wind:6,spinChoice:10,manual:68}))
      await field(name).fill(String(value));
    await field('aimSide').selectOption('right');
    await page.locator('#aim-engine').selectOption('c');
    await label.filter({hasText:/OFF · Original · ฝึก 5\/5 · ทดสอบ 2\/3 · ขาด 1/}).waitFor();
    await page.locator('#adaptive-wind > summary').click();
    await page.locator('#adaptive-wind-exclusions').getByText(/ยังไม่ยืนยันเงื่อนไขช็อต · 1/).waitFor();
    await advanced.click();
    await control.check();
    assert.equal(await switchState.innerText(),'ON');
    assert.equal(await page.locator('#advanced').evaluate(el=>el.open),false);
    await label.filter({hasText:/กำลังทดสอบ · Original/}).waitFor();
    assert.equal(await page.locator('#adaptive-wind-progress').evaluate(el=>el.value),7);
    const baseline=await page.locator('#screenshot-result').innerText();
    await page.locator('#quick-shot [data-outcome=holed]').click();
    const record=page.locator('#shot-record');
    await record.locator('[name=aim]').fill(String(actualAim));
    await record.locator('[name=spin]').fill('10');
    await record.locator('[name=side]').selectOption('right');
    await page.locator('#record-advanced > summary').click();
    await record.locator('[name=actualWindDial]').fill('68');
    await record.locator('[name=trainingConfirmed]').check();
    await record.locator('[type=submit]').click();
    await label.filter({hasText:/ผ่านเกณฑ์ · Adaptive · ฝึก 5\/5 · ทดสอบ 3\/3 · ขาด 0/}).waitFor();
    assert.equal(await page.locator('#adaptive-wind-progress').evaluate(el=>el.value),8);
    const adjusted=await page.locator('#screenshot-result').innerText();
    assert.notEqual(baseline,adjusted);
    assert.match(adjusted,new RegExp(`Aim ${actualAim.toFixed(2).replace('.','\\.')}°`));
    await advanced.click();
    await page.locator('#adaptive-wind-status').filter({hasText:/MAE ก่อน .* หลัง/}).waitFor();
    await advanced.click();
    await control.uncheck();
    assert.equal(await switchState.innerText(),'OFF');
    await label.filter({hasText:/OFF · Original/}).waitFor();
    assert.equal(await page.locator('#screenshot-result').innerText(),baseline);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS',process.env.BROWSER,'real-time progress, exclusions, MAE, and automatic formula selection');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
