const {webkit, chromium} = require('playwright');
const assert = require('node:assert/strict');
const url = process.env.TEST_URL || 'http://127.0.0.1:3012/v412-calibration.html';
async function run(engine) {
  const browser = await engine.launch(engine===chromium?{executablePath:'/usr/bin/chromium',args:['--no-sandbox']}:{});
  try {
    const page = await browser.newPage({viewport:{width:375,height:812},hasTouch:true,isMobile:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    const get = id=>page.locator('#'+id);
    const fits = async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.match(await get('profile').innerText(),/310y/);
    for(const [id,n] of Object.entries({pin:224.42,rise:3.41,speed:2,bearing:235.7})) await get(id).fill(String(n));
    await get('sign').tap();
    await get('side').selectOption('right');
    await get('answers').getByText('259.22y').waitFor();
    assert.match(await get('answers').innerText(),/0.44° ขวา/);
    await fits();
    const b=await get('rose').boundingBox();
    await page.touchscreen.tap(b.x+b.width/2,b.y+b.height*.85);
    assert.match(await get('flow').innerText(),/VB/);
    await page.touchscreen.tap(b.x+b.width/2,b.y+b.height*.15);
    assert.match(await get('flow').innerText(),/VF/);
    await get('review').tap();
    await get('replay').getByText('257.40y').waitFor();
    await get('case').selectOption('292a');
    assert.match(await get('replay').innerText(),/ขาดมุม/);
    assert.equal(await get('actualCaliper').inputValue(),'');
    await get('case').selectOption('291b');
    await get('replay').getByText('263.63y').waitFor();
    assert.equal(await get('actualSpin').inputValue(),'');
    await get('actualSpin').fill('12');
    assert.match(await get('replay').innerText(),/0–11/);
    await get('case').selectOption('291a');
    await get('replay').getByText('272.64y').waitFor();
    for(const width of [320,390,1280]) {
      await page.setViewportSize({width,height:810});
      await fits();
      await get('play').click();
      await fits();
      assert.equal(await get('rise').inputValue(),'-3.41');
      await get('review').click();
    }
    await get('case').selectOption('291b');
    assert.equal(await get('actualSpin').inputValue(),'12');
    await get('reset').click();
    assert.equal(await get('actualSpin').inputValue(),'');
    await get('replay').getByText('263.63y').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name());
  } finally {await browser.close();}
}
run(process.env.BROWSER==='webkit'?webkit:chromium).catch(e=>{console.error(e);process.exitCode=1;});
