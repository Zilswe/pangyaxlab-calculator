const assert=require('node:assert/strict');const fs=require('node:fs');
const {chromium,webkit}=require('playwright');const kind=process.argv[2]||'chromium';
(async()=>{
 const browser=await(kind==='webkit'?webkit:chromium).launch(kind==='chromium'?{executablePath:'/usr/bin/chromium',args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:430,height:932},isMobile:true,hasTouch:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.TEST_URL||'http://127.0.0.1:3523/v5/',{waitUntil:'domcontentloaded',timeout:120000});await page.locator('#inputs[data-v5-ready]').waitFor({timeout:120000});
  const version = await page.locator('html').getAttribute('data-version');
  assert.equal(await page.title(),'PangyaXlab V'+version);
  if (process.env.EXPECTED_BUILD) {
    await page.waitForFunction(build => document.querySelector('#build-id').textContent.includes(build),process.env.EXPECTED_BUILD);
  }
  assert.equal(await page.locator('#engine-mode').inputValue(),'hybrid');
  assert.equal(await page.locator('#actualSpin').inputValue(),'');
  assert.equal(await page.locator('#inputs + #shot-summary').count(),1);
  for(const id of ['excel-raw','spin-details','physics-panel','advanced']) {
    assert.equal(await page.locator('#'+id).getAttribute('open'),null);
  }
  await page.locator('#calculation-settings > summary').click();
  await page.selectOption('#club','1W');await page.selectOption('#shot','dunk');await page.selectOption('#ps','0');
  for(const [id,v]of Object.entries({clubDistance:'320',distance:'210',height:'-70',angle:'130',slope:'0'}))await page.fill('#'+id,v);
  await page.selectOption('#wind','5');await page.selectOption('#lie','100');
  const raw=await page.locator('#technical').textContent();assert.equal(await page.locator('#excel-raw').getAttribute('open'),null);
  await page.selectOption('#engine-mode','hybrid');
  await page.waitForFunction(()=>document.querySelector('#hybrid-status').textContent.includes('Precision risk'),null,{timeout:30000});
  assert.match(await page.locator('#hybrid-status').textContent(),/Excel/);
  assert.equal(await page.locator('#physics-output').isHidden(),true);
  await page.locator('#spin-cards article').nth(1).waitFor({timeout:30000});
  assert.equal(await page.locator('#engine-mode').inputValue(),'hybrid');
  assert.equal(await page.locator('#physics-output').isHidden(),true);
  assert.equal(await page.locator('#precision-output').isHidden(),true);
  const cards=await page.locator('#spin-cards article').allTextContents();
  assert.deepEqual(cards.map(card=>Number(card.match(/^Spin (\d+)/)[1])),[Math.floor(JSON.parse(raw).spin),Math.ceil(JSON.parse(raw).spin)]);
  for(const card of cards) {
    assert.match(card,/Experimental.*Caliper \d+\.\dy.*Power \d+\.\d{2}%.*Aim .*Aim Yards /s);
  }
  const boxes=await Promise.all([0,1].map(i=>page.locator('#spin-cards article').nth(i).boundingBox()));
  assert.equal(boxes[0].y,boxes[1].y);
  assert.ok(boxes[1].x>boxes[0].x && boxes[0].y < 932);
  await page.fill('#angle','');
  assert.equal(await page.locator('#spin-cards article').count(),0);
  assert.match(await page.locator('#shot-summary-status').textContent(),/กรอกข้อมูลให้ครบ/);
  await page.fill('#angle','130');
  await page.locator('#spin-cards article').nth(1).waitFor({timeout:30000});
  await page.selectOption('#engine-mode','physics');
  await page.waitForFunction(()=>document.querySelector('#physics-status').textContent.includes('Simulated / Experimental'),null,{timeout:30000});
  assert.match(await page.locator('#precision-output').textContent(),/Spin \d+/);assert.match(await page.locator('#precision-output').textContent(),/ΔCaliper/);
  assert.match(await page.locator('#precision-output').textContent(),/สมการต้นทาง/);
  assert.match(await page.locator('#precision-output').textContent(),/Quantized Solver · Experimental/);
  assert.match(await page.locator('#precision-output').textContent(),/กรอก Caliper ทีละ 0.1y/);
  assert.match(await page.locator('#precision-output').textContent(),/ΔAim/);
  assert.match(await page.locator('#precision-output').textContent(),/ยังไม่ยืนยัน|unverified/);
  const actualSpin=Number((await page.locator('#physics-output').textContent()).match(/Actual Spin (\d+)\n/)[1]);
  assert.ok([Math.floor(JSON.parse(raw).spin),Math.ceil(JSON.parse(raw).spin)].includes(actualSpin));assert.match(await page.locator('#physics-output').textContent(),/Aim Yards/);
  assert.equal(await page.locator('#technical').textContent(),raw);
  await page.locator('#excel-raw > summary').tap();assert.equal(await page.locator('#metrics').isVisible(),true);
  assert.equal(await page.locator('#technical').textContent(),raw);
  await page.fill('#height','0');await page.selectOption('#engine-mode','hybrid');assert.match(await page.locator('#hybrid-status').textContent(),/Excel/);
  await page.locator('#advanced > summary').tap();
  await page.locator('#private-reference > summary').tap();
  const privateFixture={environment:{club:'1W',shot:'dunk',ps:0,range:320,distance:210,height:0,wind:5,angle:130,lie:100,slope:0,course:'Synthetic QA',hole:'test'},actual:{caliper:190,spin:10,aimDegrees:-.23,sideYards:-.84,power:null},provenance:'SYNTHETIC SOFTWARE TEST, NOT GAMEPLAY'};
  const beforePrivate=await page.locator('#technical').textContent();
  const upload=()=>page.locator('#private-reference-import').setInputFiles({name:'synthetic-reference.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(privateFixture))});
  await upload();await page.waitForFunction(()=>document.querySelector('#private-reference-status').textContent.includes('รวม 1'));
  assert.equal(await page.locator('#technical').textContent(),beforePrivate);
  assert.match(await page.locator('#private-reference-output').textContent(),/อ้างอิงส่วนตัว/);
  await upload();await page.waitForFunction(()=>document.querySelector('#private-reference-status').textContent.includes('เพิ่ม 0'));
  const pending=page.waitForEvent('download');await page.locator('#private-reference-export').tap();const download=await pending;
  const exported=JSON.parse(fs.readFileSync(await download.path()));assert.equal(exported.references.length,1);assert.equal(exported.references[0].actual.power,null);assert.equal(exported.references[0].units.aim,'game-degrees');
  await page.reload();await page.locator('#inputs[data-v5-ready]').waitFor({timeout:120000});
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('pangyaxlab.privateReferences.v1')).references.length),1);
  const files=['/workspace/xlab-test-fixtures/chronicle/IMG_1058.PNG','/workspace/xlab-test-fixtures/chronicle/IMG_1063.PNG',process.env.WIND_REFERENCE_IMAGE].filter(Boolean);
  const readings=await page.evaluate(async files=>{
   const {createRealAnalyzer}=await import('../real-regression.mjs');const {detectWindArrow}=await import('../vision.mjs');
   const read=createRealAnalyzer({adaptive:true,gameHud:true,recoverRingArrow:true});
   const real=[];
   for(const f of files){const file=new File([Uint8Array.from(atob(f.bytes),c=>c.charCodeAt(0))],f.name);const r=await read(file);real.push({name:f.name,angle:r.currentAngle??null,reason:r.reason??null,status:r.status,bounds:r.bounds??null});}
   let maxError=0,checks=0;
   for(const size of [128,256])for(const offset of [0,6])for(let angle=0;angle<360;angle+=size===128?1:5){
    const canvas=Object.assign(document.createElement('canvas'),{width:size,height:size}),ctx=canvas.getContext('2d');
    ctx.fillStyle='#342d50';ctx.fillRect(0,0,size,size);ctx.translate(size/2+offset,size/2-offset);ctx.rotate(angle*Math.PI/180);ctx.scale(size/128,size/128);
    ctx.fillStyle='#166eae';ctx.beginPath();ctx.moveTo(0,-32);for(const [x,y]of [[-19,-4],[-8,-4],[-8,31],[8,31],[8,-4],[19,-4]])ctx.lineTo(x,y);ctx.fill();
    const r=detectWindArrow(ctx.getImageData(0,0,size,size),{adaptive:true});if(r.reason)throw Error('Synthetic '+size+' '+angle+' '+r.reason);
    maxError=Math.max(maxError,Math.abs((r.degrees-angle+540)%360-180));checks++;
   }
   return {real,synthetic:{checks,maxError}};
  },files.map(p=>({name:p.split('/').pop(),bytes:fs.readFileSync(p).toString('base64')})));
  const expected=[62.4,14.4,288];readings.real.forEach((r,i)=>assert.ok(r.angle!=null&&Math.abs((r.angle-expected[i]+540)%360-180)<2,JSON.stringify(r)));
  assert.ok(readings.synthetic.maxError<=3);
  // Old manual approximate reference for IMG_1063 is not silently replaced by
  // the detector's archived result. Current-shot 179.5 has no source image.
  readings.referenceLimits={IMG_1063_manualApproxDegrees:7.72,manualDifference:Math.abs(readings.real[1].angle-7.72),currentShotSourceImageAvailable:false};
  fs.writeFileSync('/workspace/v611-evidence/'+kind+'-vision.json',JSON.stringify(readings,null,2));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);
  console.log(kind,JSON.stringify(readings));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
