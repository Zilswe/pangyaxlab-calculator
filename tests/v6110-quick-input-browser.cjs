const assert = require('node:assert/strict');
const {chromium, webkit} = require('playwright');

const engine = process.argv[2] || 'chromium';
const origin = process.env.TEST_URL || 'http://127.0.0.1:3550/v5/';
const full = process.env.FULL_IMAGE;
const partial = process.env.PARTIAL_IMAGE;
const fields = ['club','shot','ps','clubDistance','distance','height','wind','angle'];

(async () => {
  const browser = engine === 'webkit'
    ? await webkit.launch()
    : await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  try {
    const context = await browser.newContext({viewport:{width:430,height:932},isMobile:true,hasTouch:true});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror',error => errors.push(error.message));
    const $ = id => page.locator('#'+id);
    const snapshot = () => Promise.all(fields.map(id => $(id).inputValue()));
    const inputOCRDone = () => page.waitForFunction(() =>
      Number(JSON.parse(document.getElementById('photo-shot-mode').dataset.timing || '{}').ocrDone) > 0,
      undefined, {timeout:120000});
    const hasCards = () => page.locator('#spin-cards article').nth(1).waitFor({timeout:45000});
    await page.addInitScript(() => {
      localStorage.setItem('pangyaxlab.v5.clubSet.v1',JSON.stringify({'1W':{base:320,card:8,ps1:10,ps2:20,maxSpin:21}}));
      localStorage.setItem('pangyaxlab.v5.smartInputHistory.v1',JSON.stringify({
        version:1,entries:[{field:'distance',value:123.45,count:3,time:1}],pairs:[]
      }));
    });
    await page.goto(origin);
    await page.locator('#inputs[data-v5-ready]').waitFor({state:'attached'});
    assert.equal(await page.title(),'PangyaXlab V6.1.10');
    assert.equal(await $('shot-input-details').getAttribute('open'),null);
    assert.equal(await $('clipboard-paste').isHidden(),true);
    assert.equal(await $('tilt-paste').isHidden(),true);
    assert.equal(await page.evaluate(() => {
      const drawer = document.querySelector('#shot-input-details');
      return Boolean(drawer.compareDocumentPosition(document.querySelector('#shot-summary')) & Node.DOCUMENT_POSITION_FOLLOWING);
    }),true);

    await $('photo').setInputFiles(full);
    await inputOCRDone();
    await hasCards();
    const complete = await snapshot();
    assert.deepEqual(complete.slice(0,7),['1W','tomahawk','1','338','225.48','-79.53','7']);
    assert.equal(await $('shot-input-details').getAttribute('open'),null);
    assert.equal(await page.locator('#inputs [aria-invalid=true]').count(),0);
    assert.match(await $('quick-shot').textContent(),/1W.*Tomahawk.*PS1.*338y.*225\.48y.*-79\.53m.*7m.*°/);

    await $('photo').setInputFiles(full);
    await inputOCRDone();
    await hasCards();
    const stats = JSON.parse(await $('photo-shot-mode').getAttribute('data-ocr-stats'));
    assert.equal(stats.recognitions,0);
    assert.ok(stats.hits > 0);

    await $('photo').setInputFiles(partial);
    await inputOCRDone();
    assert.notEqual(await $('shot-input-details').getAttribute('open'),null);
    const review = await page.locator('#inputs [aria-invalid=true]').evaluateAll(nodes => nodes.map(node => node.id));
    assert.ok(review.includes('height'),review.join(','));
    const partialValues = await snapshot();
    assert.deepEqual(review,fields.filter((id,i) => !partialValues[i].trim()));
    assert.equal(await page.locator('#spin-cards article').count(),0);
    if (process.env.EVIDENCE_DIR) await page.screenshot({path:process.env.EVIDENCE_DIR+'/'+engine+'-ocr-review.png'});
    const defaults = {club:'1W',shot:'tomahawk',ps:'1',clubDistance:'338',distance:'197.06',height:'-4.87',wind:'1',angle:'77'};
    for (const id of review) {
      if (['club','shot','ps','wind'].includes(id)) await $(id).selectOption(defaults[id]);
      else { await $(id).fill(defaults[id]); await $(id).press('Tab'); }
    }
    assert.equal(await page.locator('#inputs [aria-invalid=true]').count(),0);
    await hasCards();
    const corrected = await snapshot();
    await $('fold-shot-inputs').click();
    assert.equal(await $('shot-input-details').getAttribute('open'),null);
    assert.deepEqual(await snapshot(),corrected);

    await page.evaluate(() => localStorage.removeItem('pangyaxlab.v5.lastInput.v1'));
    await page.reload();
    await page.locator('#inputs[data-v5-ready]').waitFor({state:'attached'});
    await page.locator('#shot-input-details > summary').click();
    await $('club').selectOption('2W');
    await $('club').selectOption('1W');
    await $('shot').selectOption('tomahawk');
    await $('ps').selectOption('2');
    await $('ps').selectOption('1');
    for (const [id,value] of [['clubDistance','338'],['distance','236.30'],['height','8.62'],['angle','168.2']]) {
      await $(id).fill(value);
      await $(id).press('Tab');
    }
    await $('height-sign').click();
    assert.equal(await $('height').inputValue(),'-8.62');
    await $('wind').selectOption('4');
    await hasCards();
    assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('pangyaxlab.v5.smartInputHistory.v1')).entries.some(entry => entry.value === 123.45)));
    const manual = await snapshot();
    await $('fold-shot-inputs').click();
    assert.deepEqual(await snapshot(),manual);

    await $('final-slope-angle').fill('0.4306738445792824');
    await $('final-slope-angle').press('Tab');
    await $('angle').evaluate(node => node.dispatchEvent(new Event('input')));
    const preserved = await $('final-slope-angle').getAttribute('data-precise-angle');
    await $('final-slope-confirm').click();
    assert.equal(await $('final-slope-angle').getAttribute('data-precise-angle'),preserved);
    await page.waitForFunction(() => [...document.querySelectorAll('#spin-cards [data-card-tilt]')]
      .filter(node => node.textContent.includes('Final Aim')).length===2);
    await $('final-slope-flat').click();
    assert.equal(await $('final-slope-angle').inputValue(),'0.00');
    assert.equal(await $('final-slope-angle').getAttribute('data-precise-angle'),'0');
    assert.equal(await page.locator('#spin-cards [data-card-tilt]').filter({hasText:'พื้นราบ'}).count(),2);
    const cardBottom = await page.locator('#spin-cards').evaluate(node => node.getBoundingClientRect().bottom + scrollY);
    assert.ok(cardBottom <= 932,cardBottom);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);

    await page.evaluate(() => Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      read:async()=>{ throw new DOMException('denied','NotAllowedError'); }
    }}));
    await $('clipboard-image').click();
    assert.equal(await $('clipboard-paste').isVisible(),true);
    await $('photo').setInputFiles(full);
    assert.equal(await $('clipboard-paste').isHidden(),true);
    assert.equal(await $('clipboard-status').textContent(),'');
    await inputOCRDone();
    await hasCards();
    assert.equal(await $('shot-input-details').getAttribute('open'),null);
    if (process.env.EVIDENCE_DIR) await page.screenshot({path:process.env.EVIDENCE_DIR+'/'+engine+'-quick-input.png'});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,complete,review,manual,cacheHits:stats.hits,cardBottom}));
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error);process.exitCode=1;});
