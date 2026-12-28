const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {chromium, webkit} = require('playwright');

const image = process.env.IMG1810;
assert.ok(image, 'IMG1810 must point to the original user-supplied PNG');
assert.equal(createHash('sha256').update(readFileSync(image)).digest('hex'),
  'f37de8542b77edf6dad32a9c9b7744349dde77ce688f6a842ff1775fe699da1f');

(async () => {
  const engine = process.argv[2] || 'chromium';
  const browser = engine === 'webkit'
    ? await webkit.launch()
    : await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  try {
    const page = await browser.newPage({viewport:{width:430,height:932},isMobile:true,hasTouch:true});
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:3553/candidate/v5/');
    await page.locator('#inputs[data-v5-ready]').waitFor({state:'attached'});
    for (let pass=0;pass<2;pass++) {
      await page.locator('#photo').setInputFiles(image);
      await page.waitForFunction(() => {
        const mode=document.getElementById('photo-shot-mode');
        return JSON.parse(mode.dataset.timing||'{}').ocrDone &&
          ['image','failed'].includes(document.getElementById('ball-tilt-status').dataset.readState);
      },undefined,{timeout:120000});
      const sample = await page.evaluate(() => {
        const get=id=>document.getElementById(id);
        return {
          values:['club','clubDistance','shot','ps','distance','height','wind'].map(id=>get(id).value),
          power:get('photo-shot-mode').textContent,
          angle:Number(get('angle').value),
          tilt:Number(get('final-slope-angle').dataset.preciseAngle),
          stats:JSON.parse(get('photo-shot-mode').dataset.ocrStats),
        };
      });
      assert.deepEqual(sample.values,['1W','320','dunk','0','260.42','2.39','1']);
      assert.match(sample.power,/แถบน้ำเงิน/);
      // Native blue-mask axis check on the supplied arrow measured 177.67–177.78°.
      assert.ok(Math.abs(sample.angle-177.7)<0.8, 'Dial bearing '+sample.angle);
      assert.ok(sample.tilt>-.65&&sample.tilt<-.20, 'Green line fit '+sample.tilt);
      if (pass===1) {
        assert.ok(sample.stats.hits>0);
        assert.equal(sample.stats.recognitions,0);
      }
      console.log(JSON.stringify({engine,pass,...sample}));
    }
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
