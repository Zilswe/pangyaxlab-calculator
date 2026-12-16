const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    for(const device of [devices['iPhone 15 Pro Max'],{viewport:{width:1366,height:768}}]){
      const page=await browser.newPage(device);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(new URL('v4/',process.env.TEST_URL).href);
      const f=k=>page.locator('#shot [name='+k+']');
      const result=page.locator('#screenshot-result');
      const read=async pattern=>{
        await result.filter({hasText:pattern}).waitFor();
        return result.innerText();
      };
      await f('club').selectOption('1W');
      await f('mode').selectOption('normal');
      await page.locator('#advanced > summary').first().click();
      for(const [k,v] of Object.entries({normal:292,distance:281,elevation:-1.33,wind:4,manual:156.5}))await f(k).fill(String(v));
      await f('shot').selectOption('toma');
      assert.equal(await f('mode').inputValue(),'power');
      const first=await read(/Caliper 282\.40y/);
      await f('normal').fill('293');
      await read(/Caliper 282\.52y/);
      await f('normal').fill('292');
      assert.equal(await read(/Caliper 282\.40y/),first);
      for(const [key,v] of Object.entries({normal:302,distance:226.18,elevation:-2.5,wind:1,manual:75.8}))
        await f(key).fill(String(v));
      const blocked=page.locator('#result-status').filter({hasText:/Tomahawk VF .*320y .*Spin 7 .*221.74y .*INDEX -45/});
      await blocked.waitFor();
      assert.ok(await result.isHidden());
      const alternatives=page.locator('#tomahawk-alternatives');
      await alternatives.getByRole('button',{name:/ใช้ 2W 246y/}).click();
      await read(/Caliper 220\.40y/);
      assert.equal(await f('club').inputValue(),'2W');
      assert.equal(await f('normal').inputValue(),'246');
      assert.equal(await f('cardYards').inputValue(),'0');
      assert.equal(await f('spinChoice').inputValue(),'7');
      assert.ok(await alternatives.isHidden());
      await f('club').selectOption('1W');
      await f('normal').fill('302');
      await f('cardYards').fill('8');
      await f('distance').fill('258');
      await read(/Caliper 256.00y/);
      await f('distance').fill('226.18');
      await blocked.waitFor();
      assert.ok(await result.isHidden());
      for(const [key,v] of Object.entries({normal:292,distance:281,elevation:-1.33,wind:4,manual:156.5}))
        await f(key).fill(String(v));
      await f('shot').selectOption('spike');
      await read(/Caliper 270\.40y/);
      await f('spinChoice').fill('31');
      assert.ok(await result.isHidden());
      await f('club').selectOption('3W');
      await f('normal').fill('252');
      await f('distance').fill('197.80');
      await f('shot').selectOption('dunk');
      assert.ok(await page.locator('#calculate').isDisabled());
      await f('spinChoice').fill('20');
      await read(/Caliper 224\.00y/);
      await f('club').selectOption('6I');
      await f('distance').fill('35');
      await read(/Caliper 38\.33y/);
      await page.locator('#compare-all summary').click();
      await page.waitForFunction(()=>document.querySelectorAll('#comparison-grid article').length===8);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await f('normal').fill('151');
      await page.locator('#result-status').filter({hasText:/Unsupported/}).waitFor();
      assert.ok(await result.isHidden());
      assert.deepEqual(errors,[]);
      console.log('PASS',process.env.BROWSER,page.viewportSize());
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
