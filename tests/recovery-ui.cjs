const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,webkit}=require('playwright');
const kind=process.argv[2]||'chromium',engine=kind==='webkit'?webkit:chromium;
const references=JSON.parse(fs.readFileSync('tests/fixtures/recovery/repaired-copy-references.json'));
(async()=>{
 const browser=await engine.launch(kind==='chromium'?{executablePath:'/usr/bin/chromium',args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:430,height:932},isMobile:true,hasTouch:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const profiles=JSON.stringify({'1W':{base:320,card:8,ps1:10,ps2:20,maxSpin:21},'2W':{base:300,card:8,ps1:10,ps2:20,maxSpin:21},'3W':{base:280,card:8,ps1:10,ps2:20,maxSpin:21}});
  await page.addInitScript(({profiles})=>{
   if(sessionStorage.getItem('recovery-seeded'))return;
   localStorage.setItem('pangyaxlab.v5.clubSet.v1',profiles);
   localStorage.setItem('recovery.history-sentinel','unchanged');
   localStorage.setItem('pangyaxlab.v5.lastInput.v1',JSON.stringify({version:1,rangeSource:'profile',manual:[],checks:{'allow-estimates':true},values:{club:'1W',shot:'tomahawk',ps:'1',spin:'',clubDistance:'338',distance:'220',height:'0',wind:'3',angle:'120',slope:'0',lie:'100',actualSpin:'',resolution:'1'}}));
   sessionStorage.setItem('recovery-seeded','1');
  },{profiles});
  const ready=()=>page.locator('#inputs[data-v5-ready]').waitFor({timeout:120000});
  const technical=()=>page.locator('#technical').textContent().then(JSON.parse);
  await page.goto(process.env.TEST_URL||'http://127.0.0.1:3497/v5/');await ready();
  let r=await technical();assert.equal(r.status,'Recovered');assert.equal(r.recovery.cell,'Index!K3');
  const reference=references.rows.find(r=>r.model==='1-9-head'&&r.input.distance===220&&r.input.height===0&&r.input.wind===3);
  for(const key of ['caliper','percent','spin','pbScreen','aimScreen'])assert.ok(Math.abs(r[key]-reference.expected[key])<1e-8,key);
  assert.equal(r.hwi,null);assert.equal(r.aimPb.game.status,'unverified');assert.equal(r.actualSpinLimit,21);
  assert.match(await page.locator('#result').textContent(),/Recovered.*320-8.*Index!K3/);
  await page.fill('#angle','60');r=await technical();assert.equal(r.status,'Unverified');assert.equal(r.model,'1-9-tail');
  await page.fill('#angle','240');r=await technical();assert.equal(r.status,'Recovered');
  await page.selectOption('#ps','2');r=await technical();assert.equal(r.status,'Unverified');assert.equal(r.model,'9-9-head');
  await page.fill('#clubDistance','338');r=await technical();assert.equal(r.status,'Estimated');assert.equal(r.spinGroup,7);
  assert.deepEqual(r.anchorModels.map(r=>r.model),['double-toma-head','9-9-head']);assert.ok(r.spin<=21);
  await page.locator('#advanced > summary').tap();
  await page.locator('#club-set > summary').tap();
  await page.locator('#allow-estimates').uncheck();r=await technical();assert.equal(r.status,'Unsupported');
  await page.locator('#allow-estimates').check();assert.equal((await technical()).status,'Estimated');
  await page.reload();await ready();assert.equal((await technical()).status,'Estimated');
  assert.equal(await page.locator('#clubDistance').inputValue(),'338');
  assert.equal(await page.evaluate(()=>localStorage.getItem('pangyaxlab.v5.clubSet.v1')),profiles);
  assert.equal(await page.evaluate(()=>localStorage.getItem('recovery.history-sentinel')),'unchanged');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log(kind+': recovery matches repaired workbook, Exact precedence, PS2 estimate, labels, cap21, units warning, estimate OFF, reload and storage preservation passed (430x932 emulation)');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
