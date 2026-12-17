const assert = require('node:assert/strict');
const {mkdir,readFile,writeFile} = require('node:fs/promises');
const {basename,extname,join} = require('node:path');
const {chromium,webkit,devices} = require('playwright');

const originals = [
  ['chronicle-target',process.env.OCR_CHRONICLE_TARGET || join(__dirname,'fixtures/chronicle/IMG_1058.PNG'),{distance:225.48,elevation:-79.53,wind:7,club:'1W',range:320}],
  ['chronicle-alternate',process.env.OCR_CHRONICLE_ALTERNATE || join(__dirname,'fixtures/chronicle/IMG_1063.PNG'),{distance:214.32,elevation:-79.80,wind:1,club:'1W',range:302}],
  ['ice-spa-original',process.env.OCR_ICE_SPA,{distance:231.68,elevation:-7.53,wind:6,club:'1W',range:291}],
  ['historic-power-original',process.env.WIND_SCREENSHOT,{distance:224.42,elevation:-3.41,wind:1,club:'1W',range:267}],
];
const synthetic = [
  {name:'shifted-phone-power', expected:{distance:237.64,elevation:-85.42,wind:7,club:'1W',range:314}, size:1280, offset:22},
  {name:'shifted-phone-normal', expected:{distance:208.17,elevation:-64.28,wind:3,club:'1W',range:298}, size:2796, offset:-4},
];

async function run() {
  if (process.env.REQUIRE_CHRONICLE_FIXTURES === '1') {
    assert.ok(originals.slice(0,2).every(([,path]) => path), 'MISSING_REAL_FIXTURE: supply OCR_CHRONICLE_TARGET and OCR_CHRONICLE_ALTERNATE');
  }
  const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
  const browser = await engine.launch(engine === chromium ? {executablePath:'/usr/bin/chromium',args:['--no-sandbox']} : {});
  try {
    const page = await browser.newPage(devices['iPhone 15 Pro Max']);
    await page.goto(new URL('v4/',process.env.TEST_URL).href);
    const report = [];
    for (const fixture of [...originals.filter(([,filename]) => filename).map(([name,path,expected]) => ({name,path,expected})), ...synthetic]) {
      const bytes = fixture.path && (await readFile(fixture.path)).toString('base64');
      const result = await page.evaluate(async ({fixture,bytes}) => {
        const {inspectShotHud} = await import('./hud-capture.mjs');
        const {drawFixture,validationCases} = await import('../validation-fixtures.mjs');
        const {name,expected,size,offset} = fixture;
        let file;
        if (bytes) {
          file = new File([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],fixture.path.split('/').at(-1),
            {type:/\.jpe?g$/i.test(fixture.path) ? 'image/jpeg' : 'image/png'});
        } else {
          const canvas = document.createElement('canvas');
          const ratio = size/1280;
          const height = Math.round(590*ratio);
          const base = validationCases().find(row => row.id === 'standard-2796-45-3');
          drawFixture(canvas,{...base,width:size,height,hud:{x:1110*ratio,y:459*ratio,radius:73*ratio}});
          const ctx = canvas.getContext('2d');
          ctx.scale(ratio,ratio);
          ctx.textBaseline = 'alphabetic';
          const label = (value,x,y,font,color,align='left') => {
            ctx.font = 'bold '+font+'px sans-serif';
            ctx.textAlign = align;
            ctx.lineWidth = 2.8;
            ctx.lineJoin = 'round';
            ctx.strokeStyle = color === '#e51622' ? 'white' : '#171b24';
            ctx.strokeText(value,x,y);
            ctx.fillStyle = color;
            ctx.fillText(value,x,y);
          };
          ctx.fillStyle = '#143843';
          ctx.fillRect(555,33,280,82);
          ctx.fillStyle = '#c03932'; // coloured controls immediately below the distance row
          ctx.fillRect(540,98,145,43);
          ctx.fillStyle = '#1e4980';
          ctx.fillRect(699,98,135,43);
          ctx.fillStyle = '#bfecf2';
          ctx.fillRect(85,394,44,23);
          label(expected.range+'y',97,413,16,'#fff');
          label(expected.club,110,458,18,'#fff','center');
          label(expected.distance+'y',640+offset,93,25,'#e51622','center');
          label(expected.elevation+' m',655+offset,64,18,'#fff');
          label(expected.wind+'m',1130,513,24,'#83c7f5');
          const image = await new Promise(resolve => canvas.toBlob(resolve,size>1280?'image/jpeg':'image/png',.93));
          file = new File([image],name+(size>1280?'.jpg':'.png'),{type:image.type});
        }
        const results = {}, attempts = [];
        let mode;
        await inspectShotHud(file,row=>{mode=row;},(field,row)=>{results[field]=row;},()=>true, attempt=>attempts.push(attempt));
        return {mode,results,attempts};
      }, {fixture,bytes});
      const summary = Object.fromEntries(Object.entries(result.results).map(([key,row]) =>
        [key,{value:row.value,confidence:row.confidence ?? null,reason:row.reason,raw:row.raw ?? null}]));
      console.log(engine.name(), fixture.name, JSON.stringify(summary));
      if (process.env.OCR_DIAGNOSTICS) {
        const out = join(process.env.OCR_DIAGNOSTICS,engine.name(),fixture.name);
        await mkdir(out,{recursive:true});
        const attempts = [];
        for (const [i,{crop,originalCrop,...attempt}] of result.attempts.entries()) {
          const stem = String(i+1)+'-'+attempt.field;
          if (crop) await writeFile(join(out,stem+'-processed.png'),Buffer.from(crop.split(',')[1],'base64'));
          if (originalCrop) await writeFile(join(out,stem+'-source.png'),Buffer.from(originalCrop.split(',')[1],'base64'));
          attempts.push({...attempt,stem});
        }
        await writeFile(join(out,'results.json'),JSON.stringify({fixture:fixture.path ? basename(fixture.path,extname(fixture.path)) : fixture.name,
          expected:fixture.expected, results:summary, mode:result.mode,attempts},null,2));
      }
      for (const [field,expected] of Object.entries(fixture.expected)) {
        if (summary[field]?.value !== expected) report.push([fixture.name,field,expected,summary[field]]);
      }
    }
    for (const [name,filename] of originals.slice(0,2)) if (!filename) console.log('MISSING_REAL_FIXTURE',name);
    if (process.env.OCR_REPORT_ONLY !== '1') assert.deepEqual(report,[]);
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
