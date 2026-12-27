const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const kind=process.argv[2]||'chromium';
(async()=>{
 const browser=await (kind==='webkit'?webkit:chromium).launch(kind==='chromium'?{executablePath:'/usr/bin/chromium',args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:430,height:932},hasTouch:true,isMobile:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   if(sessionStorage.getItem('hybrid-seeded'))return;
   localStorage.setItem('pangyaxlab.v5.clubSet.v1',JSON.stringify(Object.fromEntries(['1W','2W','3W'].map((club,i)=>[club,{base:320-i*20,card:8,ps1:10,ps2:20,maxSpin:21}]))));
   localStorage.setItem('hybrid-synthetic-history-sentinel','KEEP');sessionStorage.setItem('hybrid-seeded','1');
  });
  await page.goto(process.env.TEST_URL||'http://127.0.0.1:3521/v5/');
  await page.locator('#inputs[data-v5-ready]').waitFor({timeout:120000});
  await page.selectOption('#club','1W');await page.selectOption('#shot','dunk');await page.selectOption('#ps','0');
  for(const [id,value]of Object.entries({distance:'220',height:'0',angle:'60',slope:'0'}))await page.fill('#'+id,value);
  await page.selectOption('#wind','3');await page.selectOption('#lie','100');
  const original=await page.locator('#technical').textContent();
  await page.selectOption('#engine-mode','hybrid');
  assert.match(await page.locator('#hybrid-status').textContent(),/Excel/);
  assert.equal(await page.locator('#technical').textContent(),original);
  assert.equal(await page.locator('#physics-output').isHidden(),true);
  assert.equal(await page.locator('#metrics').isVisible(),true);
  for(const [club,range]of [['1W',320],['2W',300],['3W',280]]){
   await page.selectOption('#club',club);
   await page.fill('#distance','225.48');await page.fill('#height','-79.53');await page.fill('#angle','137.3');
   assert.equal(await page.locator('#clubDistance').inputValue(),String(range));
   const caseExcel=await page.locator('#technical').textContent();
   await page.waitForFunction(()=>document.querySelector('#hybrid-status').textContent.includes('Chronicle 1 Chaos'),null,{timeout:30000});
   assert.match(await page.locator('#hybrid-status').textContent(),/Physics \/ Experimental/);
   assert.match(await page.locator('#hybrid-status').textContent(),/ผู้ใช้รายงาน/);
   assert.match(await page.locator('#physics-output').textContent(),/Aim Yards/);
   assert.match(await page.locator('#physics-output').textContent(),/แหล่งแบบจำลอง SuperSS-Dev/);
   const spin=Number((await page.locator('#physics-output').textContent()).match(/Actual Spin (\d+)(?:\n|$)/m)[1]);
   assert.ok(spin>=0&&spin<=21);
   assert.equal(await page.locator('#technical').textContent(),caseExcel);
   await page.selectOption('#engine-mode','excel');
   assert.equal(await page.locator('#technical').textContent(),caseExcel);
   assert.equal(await page.locator('#metrics').isVisible(),true);
   await page.selectOption('#engine-mode','hybrid');
  }
  await page.selectOption('#club','1W');await page.fill('#distance','220');await page.fill('#height','0');await page.fill('#angle','60');
  await page.selectOption('#shot','tomahawk');
  assert.equal(await page.locator('#ps').inputValue(),'0');
  await page.waitForFunction(()=>document.querySelector('#hybrid-status').textContent.includes('Physics'),null,{timeout:30000});
  assert.equal(await page.locator('#physics-output').isVisible(),true);
  assert.equal(await page.locator('#metrics').isHidden(),true);
  assert.match(await page.locator('#physics-output').textContent(),/Actual Spin/);
  const raw=JSON.parse(await page.locator('#technical').textContent());assert.equal(raw.status,'Unsupported');
  for(const [club,base]of [['1W',320],['2W',300],['3W',280]]){
   await page.selectOption('#club',club);
   for(const [ps,offset]of [['0',0],['1',18],['2',28]]){
    await page.selectOption('#ps',ps);assert.equal(await page.locator('#clubDistance').inputValue(),String(base+offset));
   }
  }
  await page.selectOption('#engine-mode','excel');
  assert.equal(await page.locator('#physics-panel').isHidden(),true);
  await page.selectOption('#shot','dunk');await page.selectOption('#ps','0');
  await page.selectOption('#engine-mode','hybrid');
  const exact=await page.locator('#technical').textContent();
  assert.match(await page.locator('#hybrid-status').textContent(),/Excel/);
  assert.equal(await page.locator('#technical').textContent(),exact);
  await page.reload();await page.locator('#inputs[data-v5-ready]').waitFor({timeout:120000});
  assert.equal(await page.evaluate(()=>localStorage.getItem('hybrid-synthetic-history-sentinel')),'KEEP');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log(kind+': Hybrid Exact preservation, automatic source-backed Physics fallback, no unit mixing, Normal special-shot selection, profile bonuses, reload and mobile overflow PASS');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
