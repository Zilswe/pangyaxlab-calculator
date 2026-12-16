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
    const field=name=>page.locator(`#shot [name=${name}]`);
    const advanced=page.locator('#advanced > summary');
    const toggle=page.getByRole('switch',{name:'Experimental Adaptive Aim'});
    const value=page.locator('#one-shot-aim-values');
    const label=page.locator('#adaptive-wind-label');
    const record=page.locator('#shot-record');
    const save=async aim=>{
      await page.locator('#quick-shot [data-outcome=holed]').click();
      assert.equal(await record.locator('[name=spin]').inputValue(),'10');
      assert.equal(await record.locator('[name=side]').inputValue(),'right');
      assert.equal(await record.locator('[name=actualWindDial]').inputValue(),'102.7');
      assert.equal(await record.locator('[name=trainingConfirmed]').isChecked(),false);
      if (aim!==null) await record.locator('[name=aim]').fill(String(aim));
      await record.locator('[type=submit]').click();
      await record.waitFor({state:'hidden'});
    };
    const setup=async ()=>{
      await advanced.click();
      for(const [key,v] of Object.entries({club:'1W',mode:'normal',normal:302,
        distance:219.50,elevation:-6.25,wind:7,manual:102.7,aimSide:'right'})){
        if (['club','mode','aimSide'].includes(key)) await field(key).selectOption(v);
        else await field(key).fill(String(v));
      }
      assert.equal(await field('spinChoice').inputValue(),''); // Auto resolves to 10.
      await advanced.click();
      await value.filter({hasText:/Calculated Aim 1\.79°/}).waitFor();
    };
    assert.equal(await toggle.isChecked(),true);
    await setup();
    await save(null);
    await label.filter({hasText:/0 ช็อตตรงเงื่อนไข/}).waitFor();
    await advanced.click();
    await page.locator('#adaptive-wind > summary').click();
    await page.locator('#adaptive-wind-exclusions').getByText(/ขาด Actual Aim/).waitFor();
    await advanced.click();
    await save(1.95);
    await label.filter({hasText:/Calibrated 1 Shot · Adaptive · 1 ช็อตตรงเงื่อนไข/}).waitFor();
    await value.filter({hasText:/Correction \+0\.16° · Final Aim 1\.95°/}).waitFor();
    await page.locator('#screenshot-result').filter({hasText:/Aim 1\.95°.*Spin 10/}).waitFor();
    await page.reload();
    await setup();
    await label.filter({hasText:/Calibrated 1 Shot/}).waitFor();
    await toggle.uncheck();
    await label.filter({hasText:/OFF · Original/}).waitFor();
    await value.filter({hasText:/Final Aim 1\.79°/}).waitFor();
    await page.reload();
    assert.equal(await toggle.isChecked(),false);
    await setup();
    await toggle.check();
    await label.filter({hasText:/Calibrated 1 Shot/}).waitFor();
    await page.locator('#adaptive-wind-dismiss').click();
    await label.filter({hasText:/0 ช็อตตรงเงื่อนไข/}).waitFor();
    await value.filter({hasText:/Final Aim 1\.79°/}).waitFor();
    const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('pangyaxlab.windReader.shotLearning.v1')).shots);
    assert.equal(stored.length,2);
    assert.equal(stored[1].actual.windDial,102.7);
    assert.equal(stored[1].actual.spin,10);
    await page.reload();
    await setup();
    await label.filter({hasText:/0 ช็อตตรงเงื่อนไข/}).waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS',process.env.BROWSER,'one-shot save, Auto Spin, reload, OFF persistence, cancel and history');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
