const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    const device=process.env.DESKTOP==='1' ? {viewport:{width:1366,height:768}} : devices['iPhone 15 Pro Max'];
    const page=await browser.newPage(device);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(new URL('v4/',process.env.TEST_URL).href);
    await page.evaluate(async()=>{
      const {solve,prepare}=await import('./unified.mjs');
      const {calibrationContext}=await import('./adaptive-calibration.mjs');
      const {manualWind}=await import('./integration.mjs');
      const input={club:'1W',normal:280,card:8,powerBonus:10,spin:null,mode:'normal',shot:'dunk',
        distance:224.42,elevation:-3.41,wind:1,aimSide:'left'};
      const wind=manualWind(75.8);
      const {result}=await solve(name=>fetch('./calculator-v1.5/'+name+'.json').then(r=>r.json()),null,input,wind);
      if(result.error)throw Error(result.error);
      const context=calibrationContext(prepare(input),wind,result);
      const shots=Array.from({length:7},(_,i)=>({
        id:'synthetic-'+i,at:new Date(Date.UTC(2025,0,i+1)).toISOString(),outcome:'holed',
        input,wind,predicted:{...result,aim:result.aim.aimDegrees,side:'left',anchorRange:null},
        actual:{...input,caliper:result.caliper+.4,spin:result.spin,aim:result.aim.aimDegrees+.02,
          power:result.percent+.125,side:'left',lateral:null},equipment:null,
        training:{context,confirmed:true,settings:{powerBonus:10,card:8},depth:null,side:null},
        recording:{success:1,failure:0,build:null,inputSources:Object.fromEntries(
          ['club','normal','mode','distance','elevation','wind','windAngle'].map(k=>[k,'Manual']))},
      }));
      localStorage.setItem('pangyaxlab.windReader.shotLearning.v1',JSON.stringify({profiles:{},shots}));
    });
    await page.reload();
    const field=k=>page.locator('#shot [name='+k+']');
    await field('club').selectOption('1W');
    await field('mode').selectOption('normal');
    const advanced=page.locator('#advanced');
    assert.equal(await advanced.evaluate(el=>el.open),false);
    assert.ok(await page.locator('#c-height').isHidden());
    await advanced.locator(':scope > summary').click();
    await field('aimSide').selectOption('left');
    for(const [key,value] of Object.entries({normal:280,distance:224.42,elevation:-3.41,wind:1,manual:75.8}))
      await field(key).fill(String(value));
    const baseline = page.locator('#screenshot-result');
    const negativeToggle = page.locator('#negative-height-enabled');
    const negativeResult = page.locator('#negative-height-result');
    await baseline.waitFor();
    const originalText = await baseline.innerText();
    for (const label of ['Caliper','Aim','ทิศเล็ง','Spin','Power']) assert.ok(originalText.includes(label));
    assert.doesNotMatch(originalText,/PB|Side Distance|C Base|C Final|Correction/);
    await page.locator('#excel-details').filter({hasText:/PB/}).waitFor();
    assert.equal(await negativeToggle.isChecked(),false);
    assert.equal(await negativeResult.isHidden(),true);
    await negativeToggle.check();
    await negativeResult.filter({hasText:/Correction -0\.18y/}).waitFor();
    assert.equal(await baseline.innerText(),originalText);
    for (const height of ['0','3.41']) {
      await field('elevation').fill(height);
      await baseline.waitFor();
      assert.ok(await negativeResult.isHidden());
    }
    await field('elevation').fill('-3.41');
    await negativeResult.waitFor();
    await negativeToggle.uncheck();
    assert.ok(await negativeResult.isHidden());
    assert.equal(await baseline.innerText(),originalText);
    await page.locator('#adaptive-calibration summary').first().click();
    const compare=page.locator('#adaptive-result');
    const toggle=page.locator('#adaptive-enabled');
    assert.equal(await toggle.isChecked(),false);
    await page.locator('#adaptive-status').filter({hasText:/7 รายการ/}).waitFor();
    await toggle.check();
    assert.equal(await compare.isHidden(),true);
    await page.locator('#adaptive-approve').click();
    await compare.waitFor();
    await page.locator('#adaptive-rollback').click();
    await compare.waitFor({state:'hidden'});
    await page.locator('#adaptive-approve').click();
    await compare.waitFor();
    await page.locator('#adaptive-reset').click();
    assert.equal(await toggle.isChecked(),false);
    assert.equal(await compare.isHidden(),true);
    assert.equal(await field('normal').inputValue(),'280');
    await page.locator('#quick-shot [data-outcome=left]').click();
    await page.locator('#landing-evidence > summary').click();
    await page.locator('#shot-record [name=sideGrids]').fill('-0.8');
    await page.locator('#shot-record [name=depthGrids]').fill('0.2');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64');
    await page.locator('#shot-record [name=replay]').setInputFiles({name:'replay.png',mimeType:'image/png',buffer:png});
    await page.locator('#shot-record button[type=submit]').click();
    await page.locator('#shot-record').waitFor({state:'hidden',timeout:8000}).catch(async error=>{
      const diagnostics=await page.locator('#shot-record').evaluate(form=>({
        invalid:[...form.querySelectorAll(':invalid')].map(field=>[field.name,field.validationMessage]),
        disabled:form.querySelector('button[type=submit]').disabled,
      }));
      throw Error(JSON.stringify(diagnostics)+' '+(await page.locator('#record-status').textContent())+' · '+error.message);
    });
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('pangyaxlab.windReader.shotLearning.v1')).shots.at(-1));
    assert.ok(Math.abs(saved.training.side + 1.2)<1e-10);
    assert.ok(Math.abs(saved.training.depth - .3)<1e-10);
    assert.equal(saved.landing.replay,true);
    const savedImage = await page.evaluate(async id => {
      const {replayImage}=await import('./replay-evidence.mjs');
      const blob=await replayImage(id);
      return blob?.type;
    },saved.id);
    assert.equal(savedImage,'image/png');
    assert.equal(saved.training.confirmed,false);
    assert.equal(saved.outcome,'left');
    await field('club').selectOption('2W');
    await field('normal').fill('282');
    await field('distance').fill('219.50');
    await field('elevation').fill('-6.25');
    await field('wind').fill('6');
    const engine=page.locator('#aim-engine');
    assert.equal(await engine.inputValue(),'excel');
    await engine.selectOption('c');
    await field('manual').fill('');
    const cResult=page.locator('#c-result');
    await cResult.filter({hasText:'ต้องมีมุมลม'}).waitFor();
    await field('manual').fill('90');
    await field('aimSide').selectOption('right');
    await page.locator('#c-height').fill('0.02');
    await cResult.filter({hasText:/Side Distance .*Aim .*ขวา/}).waitFor();
    const cText=await cResult.innerText();
    await advanced.locator(':scope > summary').click();
    assert.ok(await cResult.isHidden());
    assert.ok(await page.locator('#excel-details').isHidden());
    assert.ok(await page.locator('#c-height').isHidden());
    await baseline.filter({hasText:/Aim .*ขวา/}).waitFor();
    const cSummary=await baseline.innerText();
    assert.ok(cSummary.includes(cText.match(/Aim [\d.]+°/)[0]));
    for (const label of ['Caliper','Aim','ทิศเล็ง','Spin','Power']) assert.ok(cSummary.includes(label));
    assert.doesNotMatch(cSummary,/PB|Side Distance|C Base|C Final|Correction/);
    await page.locator('#quick-shot [data-outcome=holed]').click();
    await page.locator('#shot-record [name=aim]').fill('0.09');
    await page.locator('#shot-record [name=side]').selectOption('right');
    await page.locator('#shot-record [name=spin]').fill('10');
    await page.locator('#record-advanced > summary').click();
    await page.locator('#shot-record [name=actualWindDial]').fill('90');
    await page.locator('#observed-c').filter({hasText:/C ย้อนกลับ 0\.0383/}).waitFor();
    await page.locator('#shot-record button[type=submit]').click();
    await page.locator('#shot-record').waitFor({state:'hidden'});
    const cShot=await page.evaluate(()=>JSON.parse(localStorage.getItem('pangyaxlab.windReader.shotLearning.v1')).shots.at(-1));
    assert.equal(cShot.cEngine.height,.02);
    assert.equal(cShot.input.normal,282);
    assert.equal(cShot.actual.aim,.09);
    assert.equal(cShot.actual.spin,10);
    assert.equal(cShot.actual.windDial,90);
    assert.equal(cShot.training.context,null);
    await advanced.locator(':scope > summary').click();
    await page.locator('#c-height').fill('');
    await page.locator('#adaptive-wind > summary').click();
    const adaptiveWind=page.locator('#adaptive-wind-enabled');
    assert.equal(await adaptiveWind.isChecked(),false);
    await adaptiveWind.check();
    await page.locator('#adaptive-wind-status').filter({hasText:/ช็อตยืนยันยังไม่พอสำหรับฝึกและทดสอบ/}).waitFor();
    assert.match(await baseline.innerText(),/Aim .*ขวา/);
    await engine.selectOption('excel');
    assert.ok(await cResult.isHidden());
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS',process.env.BROWSER,page.viewportSize(),'calibration, C Engine and shot recording');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
