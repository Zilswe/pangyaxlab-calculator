const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    const page=await browser.newPage(devices['iPhone 15 Pro Max']);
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
    await page.locator('#advanced summary').first().click();
    await field('aimSide').selectOption('left');
    for(const [key,value] of Object.entries({normal:280,distance:224.42,elevation:-3.41,wind:1,manual:75.8}))
      await field(key).fill(String(value));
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
    await page.locator('#shot-record [name=missSide]').fill('-1.2');
    await page.locator('#shot-record [name=missDepth]').fill('0.3');
    await page.locator('#shot-record button[type=submit]').click();
    await page.locator('#shot-record').waitFor({state:'hidden'});
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('pangyaxlab.windReader.shotLearning.v1')).shots.at(-1));
    assert.equal(saved.training.side,-1.2);
    assert.equal(saved.training.depth,.3);
    assert.equal(saved.training.confirmed,false);
    assert.equal(saved.outcome,'left');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS',process.env.BROWSER,'mobile calibration and shot recording');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
