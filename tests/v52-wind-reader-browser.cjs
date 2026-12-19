const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { basename } = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const base = process.env.TEST_URL;
const files = process.argv.slice(2);
const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
assert.ok(base && files.length === 5, 'Provide TEST_URL and the Chronicle 1058/1063, Blue Lagoon, Ice Spa and Ice Cannon files in order');

async function main() {
  const browser = await engine.launch(engine === chromium
    ? { executablePath:'/usr/bin/chromium', args:['--no-sandbox'] } : {});
  try {
    const page = await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base);
    await page.locator('#inputs[data-v5-ready]').waitFor();
    const images = files.map(file => ({name:basename(file),bytes:readFileSync(file).toString('base64')}));
    const results = await page.evaluate(async images => {
      const { createRealAnalyzer } = await import('../real-regression.mjs');
      const normal = createRealAnalyzer({adaptive:true, gameHud:true});
      const patched = createRealAnalyzer({adaptive:true, gameHud:true, recoverRingArrow:true});
      const readings = [];
      for (const {name,bytes} of images) {
        const file = new File([Uint8Array.from(atob(bytes), char => char.charCodeAt(0))], name);
        for (const read of [normal,patched]) {
          const {currentAngle, reason, status} = await read(file);
          readings.push({name,angle:currentAngle ?? null, reason,status});
        }
      }
      return readings;
    }, images);
    const archived = [62.4,14.4,null,15,156.5];
    const difference = (a,b) => Math.abs((a-b+540)%360-180);
    for (let i=0; i<files.length; i++) {
      const [before,after] = results.slice(2*i,2*i+2);
      if (archived[i] === null) assert.equal(before.angle,null);
      else assert.ok(before.angle !== null && difference(before.angle,archived[i]) <= 2, JSON.stringify(before));
      assert.deepEqual(after,before);
    }
    // Simulate losing arrow pixels in the locator downsample only.
    // The ring and both native recrops still use the original Ice Spa file.
    const recovery = await page.evaluate(async ({name,bytes}) => {
      const { createRealAnalyzer } = await import('../real-regression.mjs');
      const options = {adaptive:true,gameHud:true};
      const file = new File([Uint8Array.from(atob(bytes), char => char.charCodeAt(0))], name);
      const original = await createRealAnalyzer(options)(file);
      const {bounds,width} = original;
      const ctxType = CanvasRenderingContext2D.prototype;
      const getPixels = ctxType.getImageData;
      let obscureNative = false;
      ctxType.getImageData = function (...args) {
        const pixels = getPixels.apply(this,args);
        const locator = pixels.width === 680;
        if (!locator && !obscureNative) return pixels;
        const scale = 680 / width;
        const x = locator ? (bounds.x + bounds.size / 2) * scale : pixels.width / 2;
        const y = locator ? (bounds.y + bounds.size / 2) * scale : pixels.height / 2;
        const radius = locator ? bounds.size * .37 * scale : pixels.width * .40;
        for (let j=Math.floor(y-radius); j<=y+radius; j++) for (let i=Math.floor(x-radius); i<=x+radius; i++) {
          if (Math.hypot(i-x,j-y)>radius) continue;
          const index = 4*(j*pixels.width+i);
          pixels.data.set([54,54,54],index);
        }
        return pixels;
      };
      try {
        const before = await createRealAnalyzer(options)(file);
        const read = createRealAnalyzer({...options,recoverRingArrow:true});
        const after = await read(file);
        obscureNative = true;
        const ambiguous = await read(file);
        return {before:before.reason, beforeCrop:Boolean(before.crop), source:after.arrowSource,
          bearing:after.currentAngle, original:original.currentAngle, ambiguous:ambiguous.currentAngle};
      } finally {
        ctxType.getImageData = getPixels;
      }
    }, images[3]);
    assert.equal(recovery.before,'HUD_ARROW');
    assert.equal(recovery.beforeCrop,true);
    assert.equal(recovery.source,'native-ring-recrop');
    assert.ok(difference(recovery.bearing,recovery.original) <= 0.5, JSON.stringify(recovery));
    assert.equal(recovery.ambiguous,undefined);
    const synthetic = await page.evaluate(async () => {
      const { detectWindArrow } = await import('../vision.mjs');
      const canvas = Object.assign(document.createElement('canvas'),{width:128,height:128});
      const ctx = canvas.getContext('2d');
      let maxError = 0;
      for (let angle=0; angle<360; angle++) {
        ctx.fillStyle='#342d50';
        ctx.fillRect(0,0,128,128);
        ctx.save();
        ctx.translate(64,64);
        ctx.rotate(angle*Math.PI/180);
        ctx.fillStyle='#166eae';
        ctx.beginPath();
        ctx.moveTo(0,-32);
        for (const [x,y] of [[-19,-4],[-8,-4],[-8,31],[8,31],[8,-4],[19,-4]]) ctx.lineTo(x,y);
        ctx.fill();
        ctx.restore();
        const reading = detectWindArrow(ctx.getImageData(0,0,128,128),{adaptive:true});
        if (reading.reason) throw new Error(angle+'°: '+reading.reason);
        maxError = Math.max(maxError,Math.abs((reading.degrees-angle+540)%360-180));
      }
      return maxError;
    });
    assert.ok(synthetic <= 3, String(synthetic));

    await page.fill('#angle','318');
    await page.reload();
    await page.locator('#inputs[data-v5-ready]').waitFor();
    assert.equal(await page.locator('#angle').inputValue(),'318');

    const upload = async file => {
      await page.locator('#photo').setInputFiles(file);
      await page.waitForFunction(() => /มุมจากภาพ/.test(document.querySelector('#angle-status').textContent));
      return Number(await page.locator('#angle').inputValue());
    };
    assert.ok(difference(await upload(files[0]),archived[0]) <= 2);
    await page.waitForFunction(() => document.querySelector('#ocr').textContent.split(' · ').length >= 5,{},{timeout:120000});
    for (const [id,value] of Object.entries({distance:'225.48',height:'-79.53',wind:'7',club:'1W',clubDistance:'320'})) {
      assert.equal(await page.locator('#'+id).inputValue(),value);
    }
    await page.locator('#photo').setInputFiles({name:'unreadable.png',mimeType:'image/png',buffer:Buffer.from('not an image')});
    await page.waitForFunction(() => /อ่านมุมไม่ได้/.test(document.querySelector('#angle-status').textContent));
    assert.equal(await page.locator('#angle').inputValue(),'');
    assert.equal(await page.locator('#wind-slider').inputValue(),'0');
    assert.equal(await page.locator('#dial-original').isVisible(),false);
    assert.equal(await page.locator('#metrics').isVisible(),false);

    assert.ok(difference(await upload(files[1]),archived[1]) <= 2);
    assert.ok(difference(await upload(files[3]),archived[3]) <= 2);
    await page.waitForFunction(() => document.querySelector('#ocr').textContent.split(' · ').length >= 5,{},{timeout:120000});
    for (const [id,value] of Object.entries({distance:'231.68',height:'-7.53',wind:'6',club:'1W',clubDistance:'291'})) {
      assert.equal(await page.locator('#'+id).inputValue(),value);
    }
    // A previous decode/worker may finish after the last upload. Its status
    // and OCR callbacks must leave the latest screenshot values untouched.
    assert.ok(difference(Number(await page.locator('#angle').inputValue()),archived[3]) <= 2);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({browser:engine.name(),realImages:files.length,angleChecks:360,maxSyntheticError:synthetic,
      uiUploads:4,ocrFields:10,recovery,results}));
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode=1; });
