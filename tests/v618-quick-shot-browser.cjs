const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,webkit}=require('playwright');
const kind=process.argv[2]||'chromium';
const root=process.env.V618_FIXTURES;
const evidence=process.env.V618_EVIDENCE;
const red=root+'/chronicle/IMG_1058.PNG', blue=root+'/chronicle/IMG_1063.PNG';
const desktop=root+'/pangyaxlab-power-shot-reference.png';
const tilt=process.env.V618_TILT;

(async()=>{
  const browser=await (kind==='webkit'?webkit:chromium).launch(kind==='chromium'
    ? {executablePath:'/usr/bin/chromium',args:['--no-sandbox']}: {});
  try{
    const measurements=[];
    async function mount(port,stage){
      const page=await browser.newPage({viewport:{width:430,height:932},isMobile:true,hasTouch:true});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(()=>{
        const NativeWorker=window.Worker;
        window.physicsCount=0;
        window.Worker=class extends NativeWorker {
          constructor(url, options){
            super(url,options);
            if(String(url).includes('physics-worker.mjs'))window.physicsCount++;
          }
        };
        localStorage.setItem('pangyaxlab.v5.clubSet.v1',JSON.stringify(Object.fromEntries(
          ['1W','2W','3W'].map((club,i)=>[club,{base:320-20*i,card:8,ps1:10,ps2:20,maxSpin:21}]))));
      });
      await page.goto('http://127.0.0.1:'+port+'/v5/',{waitUntil:'domcontentloaded',timeout:90000});
      await page.locator('#inputs[data-v5-ready]').waitFor({state:'attached',timeout:120000});
      return {page,errors,stage};
    }
    async function pixel({page,stage},file,variant='original'){
      const input=fs.readFileSync(file).toString('base64');
      return page.evaluate(async({input,stage,variant})=>{
        const root='/wind-reader/';
        const {loadScreenshot}=await import(root+'image-loader.mjs');
        const {readBallTilt}=await import(root+'v5/ball-tilt.mjs');
        const {hudLayout,detectMainPowerBar}=await import(root+'v4/shot-hud.mjs');
        const capture=stage==='after'?await import(root+'v5/capture-frame.mjs'):null;
        let file=new File([Uint8Array.from(atob(input),c=>c.charCodeAt(0))],'fixture.png',{type:'image/png'});
        if(variant!=='original'){
          const {image,dispose}=await loadScreenshot(file,()=>{});
          const add=variant==='right'?180:160;
          const wave=Object.assign(document.createElement('canvas'),{width:image.naturalWidth+add,height:image.naturalHeight});
          const ctx=wave.getContext('2d');
          ctx.fillStyle='#09090b'; ctx.fillRect(0,0,wave.width,wave.height);
          const x=variant==='right'?0:add;
          ctx.drawImage(image,x,0);
          // Supplemental stress image, derived from the original game screenshot.
          ctx.fillStyle='#ddcfff';
          const layout=hudLayout(image.naturalWidth,image.naturalHeight);
          const [left,top,right,bottom]=layout.gauge;
          ctx.fillRect(x+image.naturalWidth*(left+(right-left)*.28),top*image.naturalHeight,
            image.naturalWidth*(right-left)*.055,(bottom-top)*image.naturalHeight);
          file=new File([await new Promise(r=>wave.toBlob(r))],'sidebar.png',{type:'image/png'});
          dispose();
        }
        const start=performance.now();
        const decoded=await (capture?.captureFrame??loadScreenshot)(file,()=>{});
        const ready=performance.now();
        const image=decoded.image;
        let power;
        if(capture) power=capture.readMainPower(image);
        else {
          const canvas=Object.assign(document.createElement('canvas'),{width:Math.min(960,image.naturalWidth)});
          canvas.height=Math.round(canvas.width*image.naturalHeight/image.naturalWidth);
          const ctx=canvas.getContext('2d');
          ctx.drawImage(image,0,0,canvas.width,canvas.height);
          power=detectMainPowerBar(ctx.getImageData(0,0,canvas.width,canvas.height));
        }
        const readPower=performance.now();
        const ball=await readBallTilt(file,capture?.captureFrame);
        const done=performance.now();
        decoded.dispose();
        return {mode:power.mode,angle:ball.angle,confidence:ball.confidence,reason:ball.reason,
          decode_ms:ready-start,power_ms:readPower-ready,tilt_ms:done-readPower,joint_ms:done-ready};
      },{input,stage,variant});
    }
    async function stage({page,stage}){
      const $=id=>page.locator('#'+id);
      await page.evaluate(()=>{
        const source=document.getElementById('photo'), marks={};
        window.captureMarks=marks;
        source.addEventListener('change',()=>{marks.start=performance.now();},true);
        for(const [label,target] of [
          ['power',document.getElementById('photo-shot-mode')],
          ['tilt',document.getElementById('ball-tilt-status')],
          ['windAngle',document.getElementById('angle-status')],
          ['text',document.getElementById('ocr')],
          ['cards',document.getElementById('spin-cards')],
        ]){
          new MutationObserver(()=>{
            if(!marks.start)return;
            if(label==='cards'&&!target.children.length)return;
            if(label==='text'){
              for (const field of ['club','distance','elevation','wind','range']) {
                if(target.textContent.includes(field+':')||target.textContent.includes(field+'：')) marks[field]??=performance.now()-marks.start;
              }
              if(!target.textContent.includes('range'))return;
            }
            if(label==='tilt'&&!target.dataset.readState)return;
            if(label==='power'&&target.textContent.startsWith('กำลัง'))return;
            if(label==='windAngle'&&target.textContent.startsWith('กำลัง'))return;
            marks[label]??=performance.now()-marks.start;
          }).observe(target,{subtree:true,characterData:true,childList:true,attributes:true});
        }
      });
      await $('photo').setInputFiles(red);
      await page.waitForFunction(()=>document.getElementById('ocr').textContent.includes('range'),null,{timeout:120000});
      await page.waitForFunction(()=>document.getElementById('angle').value!=='',null,{timeout:90000});
      await page.waitForFunction(()=>document.getElementById('spin-cards').children.length>0,null,{timeout:90000}).catch(()=>{});
      const value=async id=>$(id).inputValue();
      const fieldStats=await Promise.all(['distance','height','wind','angle','club','shot','ps','clubDistance'].map(value));
      measurements.push({stage,fixture:'1058 main upload',fields:fieldStats,times:await page.evaluate(()=>window.captureMarks),
        ocr:await $('ocr').textContent(),timings:await $('photo-shot-mode').getAttribute('data-timing')});
      if(stage==='after'){
        assert.deepEqual(fieldStats.slice(0,3),['225.48','-79.53','7']);
        assert.deepEqual(fieldStats.slice(4),['1W','tomahawk','1','338']);
      }
      if(stage==='after')await page.locator('#shot-input-details > summary').click();
      await page.locator('#calculation-settings > summary').click();
      await page.selectOption('#engine-mode','physics');
      await page.selectOption('#club','1W');
      await page.selectOption('#shot','tomahawk');
      for(const [id,value] of [['distance','229.12'],['height','-8.44'],['angle','118.2']]){
        await $(id).fill(value);
        await $(id).press('Tab');
      }
      await page.selectOption('#wind','2');
      await $('final-slope-angle').fill('0.43');
      await page.locator('#calculation-settings > summary').click();
      if(stage==='after')await page.locator('#shot-input-details > summary').click();
      await page.locator('#spin-cards article').nth(1).waitFor({timeout:120000});
      await page.evaluate(()=>scrollTo(0,0));
      await page.screenshot({path:evidence+'/'+kind+'-'+stage+'.png'});
      if(stage==='before')return;
      const cards=page.locator('#spin-cards article');
      assert.equal(await cards.count(),2);
      for(const card of await cards.all()){
        assert.match(await card.textContent(),/Caliper.*Wind Aim.*Ball Tilt.*Final Aim/s);
        const box=await card.boundingBox();
        assert.ok(box.y+box.height<=932);
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      const before=await cards.first().locator('.quick-caliper').textContent();
      const engine=await $('physics-status').textContent();
      const workers=await page.evaluate(()=>window.physicsCount);
      await $('final-slope-angle').fill('-0.25');
      assert.equal(await page.evaluate(()=>window.physicsCount),workers);
      assert.equal(await cards.first().locator('.quick-caliper').textContent(),before);
      assert.equal(await $('physics-status').textContent(),engine);
      const snapshot=await Promise.all(['club','shot','ps','clubDistance','distance','height','wind','angle'].map(value));
      await page.locator('#quick-capture > summary').click();
      await $('tilt-photo').setInputFiles(tilt);
      await page.waitForFunction(()=>document.getElementById('ball-tilt-status').dataset.stage==='post-wind');
      assert.deepEqual(await Promise.all(['club','shot','ps','clubDistance','distance','height','wind','angle'].map(value)),snapshot);
      await page.locator('#shot-input-details > summary').click();
      await page.selectOption('#club','3W');
      await page.selectOption('#ps','2');
      assert.equal(await value('clubDistance'),'308');
      await page.selectOption('#ps','1');
      assert.equal(await value('clubDistance'),'298');
      for(const [id,val] of [['distance','146.32'],['height','+3.47'],['angle','109.1']]){
        await $(id).fill(val);
        await $(id).press('Tab');
      }
      await page.selectOption('#wind','7');
      await $('final-slope-angle').fill('0.40');
      await page.waitForFunction(()=>document.querySelector('#spin-cards [data-card-tilt]')?.textContent.includes('Unsupported'),null,{timeout:120000});
      assert.match(await $('quick-shot').textContent(),/3W.*Tomahawk.*PS1.*298y/);
      console.log(kind+' confirmed manual Case B at +3.47m / saved 3W 298y; no unsupported tilt estimate');

      const file=fs.readFileSync(blue).toString('base64');
      await page.evaluate(encoded=>{
        const blob=new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],{type:'image/png'});
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:{read:async()=>[{types:['image/png'],getType:async()=>blob}]}});
      },file);
      await $('clipboard-image').click();
      await page.waitForFunction(()=>document.getElementById('photo-shot-mode').textContent.includes('แถบน้ำเงิน'));
      assert.equal(await value('ps'),'0');
      assert.equal(await $('capture-preview-panel').getAttribute('open'),null);
      await $('photo').setInputFiles(red);
      // Newer invalid paste wins over the previous original.
      await page.evaluate(async()=>{
        const canvas=Object.assign(document.createElement('canvas'),{width:96,height:150});
        const blob=await new Promise(resolve=>canvas.toBlob(resolve));
        const clipboardData=new DataTransfer();
        clipboardData.items.add(new File([blob],'portrait.png',{type:'image/png'}));
        document.getElementById('clipboard-paste').dispatchEvent(new ClipboardEvent('paste',{clipboardData,cancelable:true}));
      });
      await page.waitForFunction(()=>document.getElementById('photo-shot-mode').textContent.includes('อ่านแถบ Power ไม่ได้'));
      assert.deepEqual(await Promise.all(['shot','ps','club','final-slope-angle'].map(value)),['','','','']);
      assert.equal(await cards.count(),0);
      await page.selectOption('#shot','tomahawk');
      await page.selectOption('#ps','2');
      assert.equal(await value('ps'),'2');
    }
    for(const [port,stageName] of (process.env.V618_ONLY==='after'?[[3541,'after']]:[[3540,'before'],[3541,'after']])){
      const mounted=await mount(port,stageName);
      for(const [file,expected] of [[red,'power'],[blue,'normal'],[desktop,'power']]){
        for(const variant of file===desktop||process.env.V618_ONLY==='after'?['original']:['original','left','right']){
          const result=await pixel(mounted,file,variant);
          const row={stage:stageName,fixture:file.split('/').at(-1),variant,...result};
          measurements.push(row);
          console.log(JSON.stringify(row));
          if(stageName==='after') assert.equal(result.mode,expected);
        }
      }
      await stage(mounted);
      console.log(JSON.stringify(measurements.at(-1)));
      assert.deepEqual(mounted.errors,[]);
      await mounted.page.close();
    }
    fs.writeFileSync(evidence+'/'+kind+'.json',JSON.stringify(measurements,null,2));
    console.log(kind+' PASS V6.1.8 capture, tilt-only update, no-guess gate and 430×932 layout');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
