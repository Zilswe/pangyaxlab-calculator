const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const url = process.env.V5_PREVIEW_URL || 'http://127.0.0.1:3455/wind-reader/v5/';
const image = process.env.V5_REAL_FIXTURE ||
  join(__dirname, '../tests/fixtures/chronicle/IMG_1063.PNG');
const expected = process.env.V5_EXPECTED_FIELDS
  ? JSON.parse(process.env.V5_EXPECTED_FIELDS)
  : { distance:214.32, height:-79.8, wind:1, club:'1W', clubDistance:302 };

async function check(name, engine) {
  const executablePath = process.env.CHROMIUM_PATH || '/usr/bin/chromium';
  const browser = await engine.launch(name === 'chromium' ? { executablePath, args:['--no-sandbox'] } : {});
  try {
    const page = await browser.newPage({
      ...devices['iPhone 15 Pro Max'], viewport:{width:430,height:932},
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    await page.locator('#inputs[data-v5-ready="true"]').waitFor();
    await page.selectOption('#shot','double-tomahawk');
    await page.selectOption('#ps','1');
    for (const [id,value] of Object.entries({distance:'226.18',height:'-2.5',angle:'75.8'})) {
      await page.fill('#'+id,value);
      await page.locator('#'+id).dispatchEvent('change');
    }
    await page.selectOption('#wind','1');
    await page.waitForFunction(() => document.querySelector('#caliper').textContent === '223.22y');
    assert.equal(await page.locator('#power').textContent(),'68.03%');
    assert.equal(await page.locator('#metrics-note').isVisible(),true);
    const layout = await page.evaluate(() => ({
      width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,
      scrollHeight:document.documentElement.scrollHeight,
      columns:getComputedStyle(document.querySelector('#inputs')).gridTemplateColumns.split(' ').length,
      metricBottom:document.querySelector('#metrics').getBoundingClientRect().bottom,
    }));
    assert.equal(layout.width,430);
    assert.equal(layout.height,932);
    assert.equal(layout.columns,2);
    assert.ok(layout.scrollWidth <= layout.width,JSON.stringify(layout));
    assert.ok(layout.metricBottom <= layout.height,JSON.stringify(layout));
    assert.ok(layout.scrollHeight <= layout.height * 2,JSON.stringify(layout));
    if (process.env.V5_EXPECTED_BUILD) {
      await page.waitForFunction(commit => document.querySelector('#build-id').title === commit,
        process.env.V5_EXPECTED_BUILD);
    }
    await page.reload();
    await page.locator('#inputs[data-v5-ready="true"]').waitFor();
    for (const [field,prefix,list] of [['distance','22','recentDistance'],['height','-2','recentHeight']]) {
      await page.fill('#'+field,prefix);
      assert.ok(await page.locator('#'+list+' option').count(),field+' history');
    }
    await page.locator('#wind').focus();
    assert.equal(await page.locator('#wind optgroup[data-history] option[value="1"]').count(),1);

    await page.setInputFiles('#photo',image);
    for (const [id,value] of Object.entries(expected)) {
      await page.waitForFunction(({id,value}) => {
        const actual = document.getElementById(id).value;
        return typeof value === 'number' ? actual !== '' && Number(actual) === value : actual === value;
      },{id,value},{timeout:60000});
    }
    await page.waitForFunction(() => /มุมจากภาพ|อ่านมุมไม่ได้/.test(document.querySelector('#angle-status').textContent),
      null,{timeout:60000});
    const automaticAngle = await page.inputValue('#angle');
    if (process.env.V5_EXPECTED_ANGLE) {
      const degrees = Number(process.env.V5_EXPECTED_ANGLE);
      const delta = Math.abs(Number(automaticAngle) - degrees);
      assert.ok(automaticAngle !== '' && Math.min(delta,360-delta) <= 2,`Angle ${automaticAngle} vs ${degrees}`);
    } else if (automaticAngle !== '') {
      assert.ok(Number(automaticAngle) >= 0 && Number(automaticAngle) < 360);
    }
    await page.fill('#angle','225');
    await page.locator('#wind-tools').evaluate(element => element.open = true);
    assert.equal(await page.locator('#dial-face').evaluate(el => el.style.getPropertyValue('--bearing')),'225deg');
    await page.click('#angle-plus');
    assert.equal(await page.inputValue('#angle'),'226');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({browser:name,layout,fields:expected,automaticAngle,
      angleStatus:await page.locator('#angle-status').textContent()}));
  } finally {
    await browser.close();
  }
}

(async () => {
  for (const [name,engine] of Object.entries({chromium,webkit})) await check(name,engine);
})().catch(error => {console.error(error);process.exitCode=1});
