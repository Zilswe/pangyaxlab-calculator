const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require('playwright');
const engine=process.argv[2]==='webkit'?webkit:chromium;
(async()=>{
 const browser=await engine.launch(engine===chromium?{executablePath:'/usr/bin/chromium',args:['--no-sandbox']}: {});
 try{
  const page=await browser.newPage(devices['iPhone 15 Pro Max']);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  // Isolate UI event handling from the large workbook datasets and asynchronous image recognition.
  await page.route(/\/(?:extra-)?models\.json$/,r=>r.fulfill({json:[]}));
  await page.route(/\/hud-capture\.mjs\?/,r=>r.fulfill({contentType:'text/javascript',body:
    "export async function inspectShotHud(file,onMode,onField){await new Promise(r=>setTimeout(r,150));onMode({mode:file.name.startsWith('normal')?'normal':'power'});for(const [field,value] of Object.entries({club:'1W',range:file.name.startsWith('normal')?300:318,distance:225.42,elevation:-3.41,wind:4}))onField(field,{value});}"}));
  await page.route(/\/real-regression\.mjs$/,r=>r.fulfill({contentType:'text/javascript',body:"export function createRealAnalyzer(){return async()=>({status:'Failed'});}"}));
  await page.route(/\/manual-wind-crop\.mjs$/,r=>r.fulfill({contentType:'text/javascript',body:"export function initWindCrop(){return async()=>{};}"}));
  await page.addInitScript(()=>{if(!sessionStorage.getItem('seeded')){localStorage.setItem('pangyaxlab.v5.smartInputHistory.v1',JSON.stringify({version:1,entries:[{field:'distance',value:224.42,count:1,time:1},{field:'height',value:-3.41,count:1,time:1}],pairs:[]}));sessionStorage.setItem('seeded','1');}});
  const url=process.env.TEST_URL||'http://127.0.0.1:3472/v5/';
  await page.goto(url);
  const ready=()=>page.locator('#inputs[data-v5-ready]').waitFor();
  await ready();
  const value=id=>page.locator('#'+id).inputValue();
  const select=(id,v)=>page.selectOption('#'+id,v);
  const fill=(id,v)=>page.fill('#'+id,v);
  await page.locator('#advanced > summary').tap();
  await page.locator('#club-set > summary').tap();
  for(const [club,base] of [['1W',300],['2W',280],['3W',260]]){
    await select('profile-club',club);
    for(const [k,v]of Object.entries({base,card:8,ps1:10,ps2:20}))await fill('profile-'+k,String(v));
    await page.locator('#save-profile').tap();
  }
  const saved=await page.evaluate(()=>localStorage.getItem('pangyaxlab.v5.clubSet.v1'));
  for(const [club,base] of [['1W',300],['2W',280],['3W',260]]){
    await select('club',club);
    await select('shot','dunk'); await select('ps','0'); assert.equal(await value('clubDistance'),String(base));
    for(const shot of ['tomahawk','spike','double-tomahawk','double-spike','cobra']){
      await select('ps','2'); await select('shot',shot);
      const expected=shot==='tomahawk'&&club!=='1W'?1:2;
      assert.equal(await value('ps'),String(expected)); assert.equal(await value('clubDistance'),String(base+(expected===1?18:28)));
      assert.equal(await value('spin'),'');
    }
    await select('ps','2');assert.equal(await value('clubDistance'),String(base+28));
  }
  await page.locator('#distance').tap();
  assert.equal(await page.locator('#distanceMenu').isVisible(),true);
  assert.equal(await page.locator('#distance').evaluate(e=>e===document.activeElement),true);
  assert.equal(await page.locator('#distance').getAttribute('list'),null);
  await page.keyboard.type('225.5');
  assert.equal(await value('distance'),'225.5');
  assert.equal(await page.locator('#distanceMenu').isVisible(),true);
  await page.locator('#distanceMenu button').filter({hasText:'224.42'}).tap();
  await page.waitForFunction(()=>document.querySelector('#distance').value==='224.42');
  assert.equal(await value('distance'),'224.42');
  await page.locator('#height').tap();
  assert.equal(await page.locator('#heightMenu').isVisible(),true);
  assert.equal(await page.locator('#height').evaluate(e=>e===document.activeElement),true);
  await page.keyboard.type('-2.4');
  assert.equal(await value('height'),'-2.4');
  assert.equal(await page.locator('#heightMenu').isVisible(),true);
  await page.locator('#heightMenu button').filter({hasText:'-3.41'}).tap();
  await page.waitForFunction(()=>document.querySelector('#height').value==='-3.41');
  assert.equal(await value('height'),'-3.41');
  for(const name of ['power.png','normal.png']){
    await select('club','1W');await select('shot','spike');await select('ps','2');
    await page.locator('#photo').setInputFiles({name,mimeType:'image/png',buffer:Buffer.from('test')});
    assert.equal(await value('shot'),'dunk'); assert.equal(await value('ps'),'0');
    await page.waitForFunction(()=>document.querySelector('#ocr').textContent.includes('wind:'));
    assert.equal(await value('shot'),'dunk'); assert.equal(await value('ps'),'0');
    assert.equal(await value('clubDistance'),'300');
  }
  await page.reload();await ready();
  assert.equal(await value('shot'),'dunk');assert.equal(await value('ps'),'0');
  assert.equal(await value('clubDistance'),'300');
  assert.equal(await page.evaluate(()=>localStorage.getItem('pangyaxlab.v5.clubSet.v1')),saved);
  assert.deepEqual(errors,[]);
  console.log(engine.name()+': PS defaults, 3 woods, history + focused input, image reset (mock OCR normal/power), restore and profile preservation passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
