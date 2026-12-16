const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const {observations}=await import('./adaptive-aim-fixtures.mjs');
  const rows=observations();
  const browser=process.env.BROWSER==='webkit'?await webkit.launch():
    await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    const page=await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(new URL('v4/',process.env.TEST_URL).href);
    await page.evaluate(rows=>localStorage.setItem('pangyaxlab.windReader.shotLearning.v1',
      JSON.stringify({profiles:{},shots:rows})),rows.slice(0,13));
    await page.reload();
    const field=name=>page.locator(`#shot [name=${name}]`);
    const advanced=page.locator('#advanced > summary');
    const modelDetails=page.locator('#adaptive-wind > summary');
    const toggle=page.getByRole('switch',{name:'Experimental Adaptive Aim'});
    const evidence=page.locator('#adaptive-wind-status');
    const output=page.locator('#screenshot-result');
    const record=page.locator('#shot-record');
    const setup=async ()=>{
      assert.equal(await page.locator('#advanced').evaluate(el=>el.open),false);
      await advanced.click();
      await modelDetails.click();
      for(const [key,v] of Object.entries({club:'1W',mode:'normal',normal:302,
        distance:219.50,elevation:-6.25,wind:7,manual:102.7,aimSide:'right'})){
        if (['club','mode','aimSide'].includes(key)) await field(key).selectOption(v);
        else await field(key).fill(String(v));
      }
      await output.waitFor();
    };
    await setup();
    const original=await output.innerText();
    assert.match(original,/Final Aim 1\.79°/);
    await evidence.filter({hasText:/ช็อตตรงโปรไฟล์ 13 · ฝึก 0 · ทดสอบอิสระ 0/}).waitFor();
    await page.locator('#quick-shot [data-outcome=holed]').click();
    assert.equal(await record.locator('[name=spin]').inputValue(),'10');
    assert.equal(await record.locator('[name=actualWindDial]').inputValue(),'102.7');
    await record.locator('[name=aim]').fill(String(rows.at(-1).actual.aim));
    await record.locator('[type=submit]').click();
    await evidence.filter({hasText:/สูตรที่ใช้ Adaptive[\s\S]*ฝึก 10 · ทดสอบอิสระ 4[\s\S]*MAE ชุดทดสอบ Original .* → Adaptive/}).waitFor();
    const adjusted=await output.innerText();
    assert.notEqual(adjusted,original);
    assert.equal(adjusted.split('\n')[0],original.split('\n')[0]); // Caliper and Power.
    await field('wind').fill('7.1');
    await evidence.filter({hasText:/สูตรที่ใช้ Adaptive/}).waitFor();
    assert.notEqual(await output.innerText(),original);
    await field('wind').fill('1');
    await evidence.filter({hasText:/สูตรที่ใช้ Original/}).waitFor();
    await page.reload();
    await setup();
    await evidence.filter({hasText:/สูตรที่ใช้ Adaptive[\s\S]*ช็อตตรงโปรไฟล์ 14/}).waitFor();
    assert.equal(await output.innerText(),adjusted);
    await toggle.uncheck();
    await evidence.filter({hasText:/OFF · สูตรที่ใช้ Original/}).waitFor();
    assert.equal(await output.innerText(),original);
    const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('pangyaxlab.windReader.shotLearning.v1')).shots);
    assert.equal(stored.length,14);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS',process.env.BROWSER,'trained and validated after save, new conditions, fallback, reload and history');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
