const assert = require('node:assert/strict');
const {chromium,webkit} = require('playwright');

const kind = process.argv[2] || 'chromium';
(async () => {
  const browser = await (kind === 'webkit' ? webkit : chromium).launch(kind === 'chromium'
    ? {executablePath:'/usr/bin/chromium',args:['--no-sandbox']} : {});
  try {
    const page = await browser.newPage({viewport:{width:430,height:932},hasTouch:true,isMobile:true});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(() => {
      if (sessionStorage.getItem('shot-defaults-seeded')) return;
      localStorage.setItem('pangyaxlab.v5.clubSet.v1',JSON.stringify({
        '1W':{base:320,card:8,ps1:10,ps2:20,maxSpin:21},
        '2W':{base:300,card:8,ps1:10,ps2:20,maxSpin:21},
        '3W':{base:280,card:8,ps1:10,ps2:20,maxSpin:21},
      }));
      sessionStorage.setItem('shot-defaults-seeded','yes');
    });
    const ready = () => page.locator('#inputs[data-v5-ready]').waitFor({timeout:120000});
    await page.goto(process.env.TEST_URL || 'http://127.0.0.1:3533/v5/',{waitUntil:'domcontentloaded',timeout:120000});
    await ready();
    await page.locator('#calculation-settings > summary').click();
    const ps = () => page.locator('#ps').inputValue();
    const range = () => page.locator('#clubDistance').inputValue();
    assert.equal(await page.locator('#engine-mode').inputValue(),'hybrid');

    for (const [club,base] of [['1W',320],['2W',300],['3W',280]]) {
      await page.selectOption('#club',club);
      for (const [shot,expected] of [['tomahawk','1'],['spike','1'],['dunk','0']]) {
        await page.selectOption('#ps','2');
        await page.selectOption('#shot',shot);
        assert.equal(await ps(),expected);
        assert.equal(await range(),String(base+(expected==='1'?18:0)));
        for (const [mode,bonus] of [['0',0],['1',18],['2',28]]) {
          await page.selectOption('#ps',mode);
          assert.equal(await ps(),mode);
          assert.equal(await range(),String(base+bonus));
        }
      }
    }

    await page.selectOption('#shot','spike');
    await page.selectOption('#ps','2');
    await page.selectOption('#club','2W');
    assert.equal(await ps(),'2');
    assert.equal(await range(),'328');
    await page.reload({waitUntil:'domcontentloaded'});
    await ready();
    await page.locator('#calculation-settings > summary').click();
    assert.equal(await page.locator('#shot').inputValue(),'spike');
    assert.equal(await ps(),'2');
    assert.equal(await range(),'328');
    await page.fill('#clubDistance','327.5');
    await page.fill('#slope','0.1');
    await page.reload({waitUntil:'domcontentloaded'});
    await ready();
    await page.locator('#calculation-settings > summary').click();
    assert.equal(await ps(),'2');
    assert.equal(await range(),'327.5');

    const png = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 16;
      return canvas.toDataURL('image/png');
    });
    const file = {name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(png.split(',')[1],'base64')};
    for (const ingress of ['file','clipboard','paste']) {
      await page.selectOption('#club','1W');
      await page.selectOption('#shot','tomahawk');
      await page.selectOption('#ps','2');
      await page.selectOption('#lie','custom');
      await page.fill('#lieValue','93');
      if (ingress==='file') {
        await page.locator('#photo').setInputFiles(file);
      } else if (ingress==='clipboard') {
        await page.evaluate(async url=>{
          const blob = await (await fetch(url)).blob();
          Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
            read:async()=>[{types:['image/png'],getType:async()=>blob}],
          }});
        },png);
        await page.locator('#clipboard-image').click();
      } else {
        await page.evaluate(async url=>{
          const blob = await (await fetch(url)).blob();
          const transfer = new DataTransfer();
          transfer.items.add(new File([blob],'synthetic.png',{type:'image/png'}));
          document.querySelector('#clipboard-paste').dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer,cancelable:true}));
        },png);
      }
      await page.waitForFunction(() => {
        const value = id=>document.getElementById(id).value;
        return value('shot')==='dunk' && value('ps')==='0' && value('lie')==='100' && value('lieValue')==='100';
      },null,{timeout:15000});
      if (ingress!=='file') assert.ok(await page.locator('#capture-preview').isVisible());
      const draft = await page.evaluate(()=>JSON.parse(localStorage.getItem('pangyaxlab.v5.lastInput.v1')));
      assert.deepEqual([draft.values.shot,draft.values.ps,draft.values.lie],['dunk','0','100']);
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    console.log(kind+' PASS 430x932 · shot presets, Manual PS2 and range, reload, file/clipboard/paste resets');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
