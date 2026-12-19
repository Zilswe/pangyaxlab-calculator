const { chromium, webkit, devices }=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const engine=process.argv[2]==='webkit'?webkit:chromium;
 const b=await engine.launch(engine===chromium?{executablePath:'/usr/bin/chromium',args:['--no-sandbox']}: {});
 try{
  const p=await b.newPage(devices['iPhone 15 Pro Max']);
  await p.goto(process.env.TEST_URL || 'http://127.0.0.1:3472/pangyaxlab-calculator/v5/');
  await p.locator('#inputs[data-v5-ready]').waitFor();
  assert.equal(await p.title(),'PangyaXlab V5.4');
  for(const [id,value] of Object.entries({distance:'236',height:'-7',angle:'75.8',clubDistance:'280',slope:'-0.15'}))await p.fill('#'+id,value);
  await p.selectOption('#wind','2');
  assert.equal(await p.locator('#spinOutput').innerText(),'10');
  await p.selectOption('#actualSpin','30');
  assert.equal(await p.locator('#caliper').innerText(),'253.56y');
  assert.equal(await p.locator('#spinOutput').innerText(),'30');
  await p.reload();
  await p.locator('#inputs[data-v5-ready]').waitFor();
  assert.equal(await p.locator('#actualSpin').inputValue(),'30');
  assert.equal(await p.locator('#spinOutput').innerText(),'30');
  await p.selectOption('#actualSpin','11');
  assert.match(await p.locator('#result').innerText(),/Unsupported/);
  assert.equal(await p.locator('#metrics').isVisible(),false);
  await p.selectOption('#actualSpin','');
  for(const [id,value] of Object.entries({distance:'224.42',height:'-3.41',angle:'80.9',clubDistance:'300',slope:'0'}))await p.fill('#'+id,value);
  await p.selectOption('#wind','4');
  assert.equal(await p.locator('#caliper').innerText(),'257.50y');
  assert.equal(await p.locator('#hwiOutput').innerText(),'143.461');
  assert.match(await p.locator('#metrics-note').innerText(),/Spin จำนวนเต็ม: Unsupported/);
  const technical = JSON.parse(await p.locator('#technical').textContent());
  assert.deepEqual(technical.spinSolver.phaseChecks.map(check=>check.requested),[10,11]);
  assert.ok(technical.spinSolver.phaseChecks.every(check=>Math.abs(check.powerResidual)>.04));
  for (const spin of ['10','11']) {
    await p.selectOption('#actualSpin',spin);
    assert.match(await p.locator('#result').innerText(),/Unsupported/);
    assert.equal(await p.locator('#metrics').isVisible(),false);
  }
  await p.selectOption('#actualSpin','');
  await p.fill('#clubDistance','310');
  assert.match(await p.locator('#result').innerText(),/ประมาณในช่วง/);
  await p.fill('#clubDistance','358');
  assert.match(await p.locator('#result').innerText(),/ความไม่แน่นอนสูง/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),430);
  console.log(engine.name(),'Native Spin 10/30, unsupported Spin, reload, exact HWI and estimate labels passed');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
