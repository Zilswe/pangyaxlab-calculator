const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require('playwright');
const engine=process.argv[2]==='webkit'?webkit:chromium;
const fixture=process.argv[3];
(async()=>{
  const browser=await engine.launch(engine===chromium?{executablePath:'/usr/bin/chromium',args:['--no-sandbox']}:{});
  try {
    const page=await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:3472/pangyaxlab-calculator/v5/');
    const ready=()=>page.locator('#inputs[data-v5-ready]').waitFor({timeout:120000});
    const value=id=>page.locator('#'+id).inputValue();
    const select=(id,selection)=>page.selectOption('#'+id,selection);
    const fill=(id,value)=>page.fill('#'+id,value);
    const status=()=>page.locator('#club-distance-status').textContent();
    const advanced=async()=>{
      await page.locator('#advanced > summary').tap();
      await page.locator('#club-set > summary').tap();
    };
    const save=async (club,base,card,ps1,ps2)=>{
      await select('profile-club',club);
      for(const [key,entry] of Object.entries({base,card,ps1,ps2})) await fill('profile-'+key,entry);
      await page.locator('#save-profile').tap();
    };
    await ready();
    assert.equal(await page.title(),'PangyaXlab V5.6');
    assert.equal(await value('clubDistance'),'');
    assert.match(await status(),/ยังไม่มีระยะ/);
    await advanced();
    await save('1W','298','2','18','28');
    assert.equal(await value('clubDistance'),'300');
    await select('ps','1');
    assert.equal(await value('clubDistance'),'318');
    await select('ps','2');
    assert.equal(await value('clubDistance'),'328');
    await save('2W','277','3','','');
    assert.equal(await value('clubDistance'),'328');
    await select('club','2W');
    assert.equal(await value('clubDistance'),'');
    assert.match(await status(),/ยังไม่มีโบนัส PS/);
    await select('ps','0');
    assert.equal(await value('clubDistance'),'280');
    await select('club','3W');
    assert.equal(await value('clubDistance'),'');
    assert.match(await status(),/ยังไม่มีระยะ/);
    await save('3W','258','2','18','28');
    await select('ps','1');
    assert.equal(await value('clubDistance'),'278');
    await fill('clubDistance','279');
    assert.match(await status(),/กรอกเอง/);
    await page.reload();
    await ready();
    assert.equal(await value('clubDistance'),'279');
    await select('ps','2');
    assert.equal(await value('clubDistance'),'288');
    await page.reload();
    await ready();
    assert.equal(await value('clubDistance'),'288');
    await select('ps','1');
    await select('shot','tomahawk');
    for(const [id,val] of Object.entries({distance:'216.43',height:'+3.1',angle:'134.2',slope:'0'})) await fill(id,val);
    await select('wind','5');
    await select('lie','98');
    if (!(await page.locator('#spin').isVisible())) await page.locator('#advanced > summary').tap();
    await select('spin','7');
    assert.equal(await page.locator('#caliper').textContent(),'211.59y');
    assert.equal(await page.locator('#power').textContent(),'76.10%');
    assert.equal(await page.locator('#spinOutput').textContent(),'6.920');
    await select('actualSpin','7');
    assert.match(await page.locator('#result').textContent(),/Unsupported.*Spin/);
    await select('actualSpin','');
    await fill('height','20.01');
    assert.match(await page.locator('#result').textContent(),/ความสูง/);
    if(fixture) {
      await select('club','1W');
      if (!(await page.locator('#profile-club').isVisible())) {
        if (!(await page.locator('#club-set').isVisible())) await page.locator('#advanced > summary').tap();
        await page.locator('#club-set > summary').tap();
      }
      await save('1W','310','2','18','28');
      await page.locator('#photo').setInputFiles(fixture);
      await page.waitForFunction(()=>document.querySelector('#ocr').textContent.split(' · ').length>=5,{}, {timeout:240000});
      assert.equal(await value('club'),'1W');
      assert.equal(await value('clubDistance'),'300');
      assert.equal(await value('angle'),'288');
      assert.match(await status(),/จากภาพ/);
      await page.reload();
      await ready();
      assert.equal(await value('clubDistance'),'300');
      await select('ps','1');
      assert.equal(await value('clubDistance'),'330');
    }
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'club and PS switches, profile save, manual and profile restore, uphill and spin checks'+(fixture?', OCR precedence':'')+' passed');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
