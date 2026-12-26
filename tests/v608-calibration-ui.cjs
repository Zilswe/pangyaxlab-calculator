const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const {pathToFileURL}=require('node:url');
const {chromium,webkit}=require('playwright');
const kind=process.argv[2]||'chromium',engine=kind==='webkit'?webkit:chromium;
(async()=>{
 let envelope;
 if(process.env.REAL_CALIBRATION_CASE)envelope=JSON.parse(fs.readFileSync(process.env.REAL_CALIBRATION_CASE));
 else{
  // Explicit synthetic software fixture, never packaged as real gameplay data.
  const {evaluateClubShot}=await import(pathToFileURL(path.resolve('docs/wind-reader/v5/club-engine.mjs')));
  const models=['models','extra-models','1w-toma-s7'].flatMap(n=>JSON.parse(fs.readFileSync('docs/wind-reader/v5/'+n+'.json')));
  const context={course:'Synthetic QA',hole:'test',club:'1W',shot:'dunk',ps:0,normalRange:320,effectiveRange:320,distance:240.25,height:-2.25,wind:2,angle:45.5,lie:100,slope:0,screenMultiplier:1,spinRequest:null};
  const b=evaluateClubShot(models,{club:'1W',shot:'dunk',ps:0,distance:320,spin:null},context.angle,{...context,maxSpin:21},true);
  envelope={version:1,shots:[{id:'SYNTHETIC-QA',context,calculated:b,actual:{aim:b.aimScreen+.02,totalSideYards:.8},result:'holed',confirmed:true,provenance:'SYNTHETIC SOFTWARE TEST, NOT REAL GAMEPLAY'}]};
 }
 const row=envelope.shots[0];
 const browser=await engine.launch(kind==='chromium'?{executablePath:'/usr/bin/chromium',args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:430,height:932},isMobile:true,hasTouch:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const profile=JSON.stringify({'1W':{base:320,card:8,ps1:10,ps2:20,maxSpin:21}});
  await page.addInitScript(({profile})=>{if(sessionStorage.getItem('seed608'))return;localStorage.setItem('pangyaxlab.v5.clubSet.v1',profile);localStorage.setItem('legacy-shot-history-sentinel','KEEP');sessionStorage.setItem('seed608','1');},{profile});
  await page.goto(process.env.TEST_URL||'http://127.0.0.1:3508/v5/');const ready=()=>page.locator('#inputs[data-v5-ready]').waitFor({timeout:120000});await ready();
  assert.equal(await page.title(),'PangyaXlab V6.0.8');assert.match(await page.locator('h1').textContent(),/V6.0.8/);
  assert.equal(await page.locator('#aim-calibration-toggle').isChecked(),false);
  await page.locator('#real-shot-panel > summary').tap();
  const upload=()=>page.locator('#import-real-shots').setInputFiles({name:'private-calibration.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(envelope))});
  await upload();await page.waitForFunction(()=>document.querySelector('#real-shot-count').textContent.includes('1 รายการ'));
  await page.locator('#real-shot-list button').tap();
  const technical=()=>page.locator('#technical').textContent().then(JSON.parse);
  let r=await technical();assert.equal(r.aimCalibration.status,'off');
  const unchanged=Object.fromEntries(['caliper','percent','spin','pbScreen','hwi','aimScreen'].map(k=>[k,r[k]]));
  await page.locator('#aim-calibration-toggle').check();r=await technical();
  assert.equal(r.aimCalibration.status,'experimental');assert.equal(r.aimCalibration.final,row.actual.aim);assert.equal(r.aimCalibration.yards,row.actual.totalSideYards);
  assert.equal(await page.locator('#aim-final').textContent(),row.actual.aim.toFixed(3));
  assert.equal(await page.locator('#aim-yards').textContent(),row.actual.totalSideYards.toFixed(2)+'y');
  assert.match(await page.locator('#aim-yards-label').textContent(),/รวมจากพิน/);
  for(const [k,v]of Object.entries(unchanged))assert.equal(r[k],v,k+' changed by overlay');
  assert.equal(await page.locator('#aim-direction').textContent(),'ยังไม่ยืนยัน');
  await page.reload();await ready();r=await technical();assert.equal(r.aimCalibration.status,'experimental');
  assert.equal(await page.locator('#aim-calibration-toggle').isChecked(),true);
  await page.selectOption('#wind',String(row.context.wind+1));
  r=await technical();assert.notEqual(r.aimCalibration.status,'experimental');assert.equal(r.aimCalibration.correction,0);
  await page.locator('#real-shot-panel > summary').tap();await page.locator('#real-shot-list button').tap();
  await upload();await page.waitForFunction(()=>document.querySelector('#cal-storage-status').textContent.includes('ซ้ำ 1'));assert.match(await page.locator('#cal-storage-status').textContent(),/ซ้ำ 1/);
  assert.match(await page.locator('#real-shot-count').textContent(),/1 รายการ/);
  // Exercise the real save button with the same observation: no duplicate.
  await page.fill('#cal-actual-aim',String(row.actual.aim));await page.fill('#cal-actual-yards',String(row.actual.totalSideYards));
  await page.selectOption('#cal-result','holed');await page.locator('#cal-confirmed').check();
  await page.locator('#save-real-shot').tap();assert.match(await page.locator('#cal-storage-status').textContent(),/ข้อมูลซ้ำ/);
  const download=page.waitForEvent('download');await page.locator('#export-real-shots').tap();const file=await download;
  const exported=JSON.parse(fs.readFileSync(await file.path()));assert.equal(exported.shots.length,1);assert.equal(exported.shots[0].actual.totalSideYards,row.actual.totalSideYards);
  await page.locator('#aim-calibration-toggle').uncheck();r=await technical();assert.equal(r.aimCalibration.final,r.aimScreen);assert.equal(r.aimCalibration.yardsStatus,'Estimated');
  // Incomplete observations preserve known inputs, but cannot tune the model.
  await page.selectOption('#wind','');await page.selectOption('#cal-result','unconfirmed');await page.locator('#cal-confirmed').uncheck();
  await page.fill('#cal-note','SYNTHETIC incomplete QA observation, not confirmed gameplay');await page.locator('#save-real-shot').tap();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('pangyaxlab.v608.realShots.v1')).shots);
  assert.equal(saved.length,2);assert.equal(saved[1].context.wind,null);assert.equal(saved[1].context.distance,row.context.distance);assert.equal(saved[1].confirmed,false);assert.equal(saved[1].calculated.aimScreen,null);
  await page.locator('#photo').setInputFiles({name:'synthetic-state-reset.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK1sAAAAASUVORK5CYII=','base64')});
  assert.equal(await page.locator('#cal-course').inputValue(),'');assert.equal(await page.locator('#cal-hole').inputValue(),'');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('pangyaxlab.v608.realShots.v1')).shots.length),2);
  assert.equal(await page.evaluate(()=>localStorage.getItem('legacy-shot-history-sentinel')),'KEEP');
  assert.equal(await page.evaluate(()=>localStorage.getItem('pangyaxlab.v5.clubSet.v1')),profile);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log(kind+': import/save/dedup/export, exact-context ON/OFF/reload, total yards, original outputs, version, storage preservation and 430x932 layout passed; '+(process.env.REAL_CALIBRATION_CASE?'private user case':'synthetic fixture only'));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
