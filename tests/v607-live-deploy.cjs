// Live deployment/binding parity, plus independent workbook checks when available.
// All browser storage is synthetic and isolated; never attach a personal session.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium,webkit,request}=require('playwright');
const kind=process.argv[2]||'chromium',engine=kind==='webkit'?webkit:chromium;
const url=process.env.TEST_URL||'https://zilswe.github.io/pangyaxlab-calculator/v5/';
const source='c3d5175e0ec739a1aa7568817d21d0d02a3ead23';
const read=n=>JSON.parse(fs.readFileSync(n));
(async()=>{
 const {evaluateClubShot}=await import(pathToFileURL(path.resolve('docs/wind-reader/v5/club-engine.mjs')));
 const {excelWind}=await import(pathToFileURL(path.resolve('docs/wind-reader/v5/shot-selection.mjs')));
 const models=['models','extra-models','1w-toma-s7'].flatMap(n=>read('docs/wind-reader/v5/'+n+'.json'));
 const original=read('tests/fixtures/v607/recalculated-workbooks.json').rows;
 const repaired=read('tests/fixtures/recovery/repaired-copy-references.json').rows;
 const browser=await engine.launch(kind==='chromium'?{executablePath:'/usr/bin/chromium',args:['--no-sandbox']}:{});
 let relay;
 try{
  const page=await browser.newPage({viewport:{width:430,height:932},isMobile:true,hasTouch:true});
  // Some Cloud Chromium installations lack the already system-trusted proxy
  // root in NSS. Optional process-only Node/API transport still validates TLS
  // (NODE_EXTRA_CA_CERTS), returns real public bytes, and never edits NSS or
  // disables certificate validation. WebKit is tested directly without this.
  const apiTransport=kind==='chromium'&&process.env.QA_API_TRANSPORT==='1';
  if(apiTransport){
   const address=process.env.HTTPS_PROXY||process.env.https_proxy;assert.ok(address,'Cloud API relay requires its HTTPS proxy');
   const proxy=new URL(address);
   relay=await request.newContext({ignoreHTTPSErrors:false,proxy:{server:proxy.origin,
    ...(proxy.username?{username:decodeURIComponent(proxy.username),password:decodeURIComponent(proxy.password)}:{})}});
   await page.route('https://zilswe.github.io/**',async route=>{
    const response=await relay.get(route.request().url());await route.fulfill({response});
   });
  }
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const profiles=JSON.stringify(Object.fromEntries([['1W',320],['2W',300],['3W',280]].map(([c,base])=>[c,{base,card:8,ps1:10,ps2:20,maxSpin:21}])));
  await page.addInitScript(({profiles})=>{
   if(sessionStorage.getItem('deploy-seeded'))return;
   localStorage.setItem('pangyaxlab.v5.clubSet.v1',profiles);
   localStorage.setItem('deploy.history-sentinel','SYNTHETIC, NOT A REAL SHOT');
   localStorage.setItem('pangyaxlab.v5.lastInput.v1',JSON.stringify({version:1,rangeSource:'profile',manual:[],checks:{'allow-estimates':true},values:{club:'1W',shot:'dunk',ps:'0',spin:'',clubDistance:'320',distance:'220',height:'0',wind:'3',angle:'60',slope:'0',lie:'100',actualSpin:'',resolution:'1'}}));
   sessionStorage.setItem('deploy-seeded','1');
  },{profiles});
  const response=await page.goto(url);assert.equal(response.status(),200);
  await page.locator('#inputs[data-v5-ready]').waitFor({timeout:120000});
  await page.waitForFunction(()=>document.querySelector('#build-id').textContent.includes('c3d5175e0ec7'));
  assert.equal(await page.title(),'PangyaXlab V6.0.7');
  const marker=await page.evaluate(async()=>{const r=await fetch(new URL('build-info.json',document.baseURI),{cache:'no-store'});return r.json();});
  assert.equal(marker.commit,source);assert.equal(marker.version,'6.0.7');
  assert.equal(await page.locator('#clipboard-image').isVisible(),true);
  assert.equal(await page.locator('#photo').count(),1);assert.equal(await page.locator('#final-slope-angle').count(),1);
  const libraryBefore=await page.evaluate(async()=>{
   const {openSpecialShots}=await import(new URL('../v4/special-shot-store.mjs',document.baseURI).href);
   const db=await openSpecialShots();
   await new Promise((resolve,reject)=>{const tx=db.transaction('shots','readwrite');for(let i=1;i<=3;i++)tx.objectStore('shots').add({id:'qa-synthetic-'+i,fingerprint:'qa-synthetic-'+i,result:'unconfirmed',note:'SYNTHETIC STORAGE TEST; NEVER TRAIN',qaFixture:true});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
   const rows=await new Promise((resolve,reject)=>{const q=db.transaction('shots').objectStore('shots').getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});db.close();return JSON.stringify(rows);
  });
  const cases=[];let sourceParityChecks=0,workbookChecks=0,maxSourceDifference=0,maxWorkbookDifference=0;
  const fields=['caliper','percent','spin','pbScreen','aimScreen','hwi'];
  for(const [club,base]of [['1W',320],['2W',300],['3W',280]])for(const shot of ['dunk','tomahawk','spike'])for(const ps of [0,1,2])for(const angle of [60,90,120]){
   await page.selectOption('#club',club);await page.selectOption('#shot',shot);await page.selectOption('#ps',String(ps));await page.fill('#angle',String(angle));
   const range=base+[0,18,28][ps];assert.equal(await page.locator('#clubDistance').inputValue(),String(range));
   const input={distance:220,height:0,wind:3,slope:0,lie:100,screenMultiplier:1,maxSpin:21};
   const expected=evaluateClubShot(models,{club,shot,ps,spin:null,distance:range},angle,input,true);
   const actual=JSON.parse(await page.locator('#technical').textContent());assert.equal(actual.status,expected.status,[club,shot,ps,angle].join('/'));
   if(expected.status==='Unsupported'){
    assert.ok(actual.reason);assert.equal(await page.locator('#metrics').isVisible(),false);assert.equal(actual.caliper,undefined);
   }else{
    assert.equal(actual.model,expected.model);assert.ok(actual.spin>=0&&actual.spin<=21);assert.equal(await page.locator('#metrics').isVisible(),true);
    for(const k of fields){if(Number.isFinite(expected[k])){const d=Math.abs(actual[k]-expected[k]);assert.ok(d<1e-7*Math.max(1,Math.abs(expected[k])),k);maxSourceDifference=Math.max(maxSourceDifference,d);sourceParityChecks++;}else assert.equal(actual[k],expected[k]);}
    const sourceAngle=excelWind(angle).angle;
    const ref=(actual.status==='Recovered'?repaired:original).find(r=>r.model===actual.model&&r.input.angle===sourceAngle&&r.input.distance===220&&r.input.height===0&&r.input.wind===3);
    assert.ok(ref,'Missing independent workbook reference '+actual.model);
    for(const k of fields)if(Number.isFinite(ref.expected[k])){const d=Math.abs(actual[k]-ref.expected[k]);assert.ok(d<1e-7*Math.max(1,Math.abs(ref.expected[k])),k);maxWorkbookDifference=Math.max(maxWorkbookDifference,d);workbookChecks++;}
   }
   cases.push({club,shot,ps,range,angle,status:actual.status,model:actual.model,reason:actual.reason,caliper:actual.caliper,power:actual.percent,spin:actual.spin,pb:actual.pbScreen,aim:actual.aimScreen,hwi:actual.hwi});
  }
  await page.selectOption('#club','1W');await page.selectOption('#shot','dunk');await page.selectOption('#ps','0');await page.fill('#angle','60');
  await page.reload();await page.locator('#inputs[data-v5-ready]').waitFor();
  assert.equal(await page.locator('#clubDistance').inputValue(),'320');
  assert.equal(await page.evaluate(()=>localStorage.getItem('pangyaxlab.v5.clubSet.v1')),profiles);
  assert.equal(await page.evaluate(()=>localStorage.getItem('deploy.history-sentinel')),'SYNTHETIC, NOT A REAL SHOT');
  const libraryAfter=await page.evaluate(async()=>{
   const {openSpecialShots}=await import(new URL('../v4/special-shot-store.mjs',document.baseURI).href);const db=await openSpecialShots();
   const rows=await new Promise((resolve,reject)=>{const q=db.transaction('shots').objectStore('shots').getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});db.close();return JSON.stringify(rows);
  });assert.equal(libraryAfter,libraryBefore);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);
  const result={browser:kind,url,source,buildId:marker.buildId,transport:apiTransport?'Real HTTPS resources relayed by TLS-validating API fetch with process-scoped system proxy CA; Chromium native TLS trust not tested':'Direct HTTPS with certificate validation',viewport:'430x932 emulation; not physical iPhone',cases:cases.length,calculated:cases.filter(r=>r.status!=='Unsupported').length,recovered:cases.filter(r=>r.status==='Recovered').length,expectedUnsupported:cases.filter(r=>r.status==='Unsupported').length,sourceParityChecks,workbookChecks,maxSourceDifference,maxWorkbookDifference,isolatedSyntheticStoragePreserved:true,details:cases};
  if(process.env.RESULT_FILE)fs.writeFileSync(process.env.RESULT_FILE,JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({...result,details:undefined}));
 }finally{await relay?.dispose();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
