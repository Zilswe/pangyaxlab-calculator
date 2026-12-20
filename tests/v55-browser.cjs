const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
const { readFileSync }=require('node:fs');
const fixture=process.argv[3];
const engine=process.argv[2]==='webkit'?webkit:chromium;

(async()=>{
  const browser=await engine.launch(engine===chromium?{executablePath:'/usr/bin/chromium',args:['--no-sandbox']}: {});
  try {
    const p=await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    if(fixture) await p.route('**/ocr-assets/tesseract.min.js',async route=>{
      const response=await route.fetch();
      await route.fulfill({response,body:await response.text()+`
        ;(()=>{const make=Tesseract.createWorker;
          Tesseract.createWorker=async (...args)=>{
            const worker=await make(...args),set=worker.setParameters,recognize=worker.recognize;
            let chars='';
            worker.setParameters=async options=>{chars=options.tessedit_char_whitelist;return set.call(worker,options);};
            worker.recognize=async (...args)=>globalThis.v55SimulateHeightFailure && chars.includes('.') && chars.includes('+')
              ? {data:{text:'',confidence:0}} : recognize.apply(worker,args);
            return worker;
          };
        })();`});
    });
    await p.goto(process.env.TEST_URL || 'http://127.0.0.1:3472/pangyaxlab-calculator/v5/');
    const ready=()=>p.locator('#inputs[data-v5-ready]').waitFor();
    await ready();
    assert.equal(await p.title(),'PangyaXlab V5.5');
    for(const [id,value] of Object.entries({distance:'224.42',height:'+3.65',slope:'-0.25',angle:'80.9',clubDistance:'300'}))
      await p.fill('#'+id,value);
    await p.selectOption('#wind','4');
    assert.equal(await p.locator('#metrics').isVisible(),true);
    const read=async()=>JSON.parse(await p.locator('#technical').textContent());
    const uphill=(await read()).caliper;
    await p.locator('#height-sign').tap();
    assert.equal(await p.locator('#height').inputValue(),'-3.65');
    assert.notEqual((await read()).caliper,uphill);
    await p.fill('#slope','+0.25');
    await p.reload();
    await ready();
    assert.equal(await p.locator('#height').inputValue(),'-3.65');
    assert.equal(await p.locator('#slope').inputValue(),'+0.25');
    await p.fill('#height','0.00');
    await p.fill('#slope','0');
    assert.equal(await p.locator('#metrics').isVisible(),true);
    await p.locator('#advanced > summary').tap();
    const before=await read();
    await p.selectOption('#resolution','1.5');
    const after=await read();
    assert.equal(after.caliper,before.caliper);
    assert.ok(Math.abs(after.aimPb.reference.pb-before.aimPb.reference.pb)<1e-9);
    assert.ok(Math.abs(after.aimPb.workbook.pb-before.aimPb.workbook.pb*1.5)<1e-9);
    assert.equal(after.aimPb.game.compensationSide,null);
    assert.match(await p.locator('#metrics-note').textContent(),/ทิศเล็งในเกมยังไม่ยืนยัน/);
    for(const [width,height] of [[430,932],[932,430]]) {
      await p.setViewportSize({width,height});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
      assert.equal((await read()).aimPb.workbook.screenMultiplier,1.5);
    }
    await p.setViewportSize({width:430,height:932});
    if(fixture) {
      const upload=async()=>{
        await p.locator('#photo').setInputFiles(fixture);
        await p.waitForFunction(()=>document.querySelector('#ocr').textContent.split(' · ').length>=5,{}, {timeout:240000});
      };
      await upload();
      for(const [id,value] of Object.entries({angle:'288',distance:'227.73',height:'-3.65',wind:'2',club:'1W',clubDistance:'300'}))
        assert.equal(await p.locator('#'+id).inputValue(),value);
      await p.evaluate(()=>{globalThis.v55SimulateHeightFailure=true;});
      await p.locator('#photo').setInputFiles({name:'elevation-retry.png',mimeType:'image/png',buffer:readFileSync(fixture)});
      await p.waitForFunction(()=>/อ่านความสูงไม่ได้/.test(document.querySelector('#height-status').textContent),
        {},{timeout:240000});
      await p.waitForFunction(()=>document.querySelector('#angle').value==='288');
      assert.equal(await p.locator('#height').inputValue(),'');
      assert.match(await p.locator('#height-status').textContent(),/อ่านความสูงไม่ได้/);
      assert.equal(await p.locator('#angle').inputValue(),'288');
      assert.equal(await p.locator('#distance').inputValue(),'227.73');
      assert.equal(await p.locator('#metrics').isVisible(),false);
    }
    assert.deepEqual(errors,[]);
    console.log(engine.name(), 'signed inputs, restore, scale, both orientations'+(fixture?', original IMG_1301 and simulated elevation-only failure':'')+' passed');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
