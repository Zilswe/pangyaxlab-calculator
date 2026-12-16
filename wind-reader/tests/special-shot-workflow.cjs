const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const engine=process.env.BROWSER==='webkit' ? webkit : chromium;
  const browser=await engine.launch(engine===chromium ? {executablePath:'/usr/bin/chromium',args:['--no-sandbox']} : {});
  try {
    const page=await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(new URL('v4/',process.env.TEST_URL).href);
    const id=name=>page.locator('#'+name);
    const field=name=>id('shot').locator('[name='+name+']');
    const editor=name=>id('special-editor').locator('[name='+name+']');
    const quick=name=>id('shot-record').locator('[name='+name+']');
    const source=id('special-result-source');

    const copySeed=()=>page.evaluate(async()=>{
      const {openSpecialShots,listSpecialShots}=await import('./special-shot-store.mjs');
      const db=await openSpecialShots();
      try {return (await listSpecialShots(db)).find(row=>row.id==='chronicle-1-chaos-hole-2');}
      finally {db.close();}
    });
    const seed=await copySeed();
    await field('club').selectOption('1W');
    await field('shot').selectOption('toma');
    for (const [name,value] of Object.entries({normal:'302',distance:'225.48',elevation:'-79.53',wind:'2'}))
      await field(name).fill(value);
    await field('aimSide').selectOption('left');
    await id('special-venue').locator('summary').tap();
    await field('course').fill(seed.course);
    await field('hole').fill(seed.hole);
    await id('advanced').locator(':scope > summary').tap();
    await field('manual').fill('77');
    await source.filter({hasText:'Insufficient Data'}).waitFor();
    await id('special-lookup-gaps').getByText(/มุมหน้าปัด.*โบนัส.*Spin.*Caliper.*Power.*Aim/).waitFor();
    await id('special-lookup-gaps').getByRole('button',{name:'ดู / แก้ไขรายการเดิม'}).tap();
    assert.equal(await editor('totalPower').inputValue(),'320');
    assert.equal(await editor('caliper').inputValue(),'');
    assert.equal(await editor('aim').inputValue(),'');
    await id('special-editor-missing').filter({hasText:/ยังขาด.*Caliper/}).waitFor();
    await id('special-cancel').tap();
    assert.equal(await id('screenshot-result').isHidden(),true);
    assert.equal(await id('result-status').innerText(),'ข้อมูลนอกช่วงที่สูตรรองรับ');
    assert.deepEqual(await copySeed(),seed);

    const measured={course:'Synthetic special venue',hole:'9',club:'1W',normal:302,powerBonus:10,card:8,
      totalPower:320,mode:'power',shot:'toma',distance:225.48,elevation:-79.53,
      wind:2,dial:77,windSide:'vf',aimSide:'right',spin:10,result:'holed'};
    const importRows=async(shots,count)=>{
      await id('special-import').setInputFiles({name:'synthetic.json',mimeType:'application/json',
        buffer:Buffer.from(JSON.stringify({schema:1,shots}))});
      await id('special-status').filter({hasText:`นำเข้า ${count}`}).waitFor();
    };
    await field('course').fill(measured.course);
    await field('hole').fill('9');
    const near=[
      {...measured,id:'qa-near-a',distance:224.48,caliper:252,power:78,aim:.30},
      {...measured,id:'qa-near-b',distance:226.48,caliper:253,power:79,aim:.39},
      {...measured,id:'qa-near-c',wind:2.5,caliper:254,power:80,aim:.48},
    ];
    await importRows([...near.slice(0,2),{...near[2],hole:'8'}],3);
    assert.equal(await id('screenshot-result').isHidden(),true);
    await importRows([{...near[2],id:'qa-near-d'}],1);
    await source.filter({hasText:'Learned Estimate'}).waitFor();
    await id('screenshot-result').filter({hasText:/253\.00y · Power 79\.00%[\s\S]*0\.39° · ทิศเล็ง ขวา · Spin 10/}).waitFor();
    assert.equal(await id('quick-shot').isVisible(),true);
    await importRows([{...measured,id:'qa-actual',caliper:245.12,power:73.45}],1);
    await id('special-lookup-gaps').getByRole('button',{name:'ดู / แก้ไขรายการเดิม'}).tap();
    await id('special-save').waitFor();
    await editor('aim').fill('.61');
    await id('special-save').tap();
    await id('special-status').filter({hasText:'บันทึกช็อตแล้ว'}).waitFor();
    await source.filter({hasText:/Exact Match.*Synthetic special venue.*หลุม 9.*qa-actual/}).waitFor();
    await id('screenshot-result').filter({hasText:/245\.12y · Power 73\.45%[\s\S]*0\.61° · ทิศเล็ง ขวา · Spin 10/}).waitFor();
    assert.equal(await id('manual-aim-choice').isHidden(),true);
    await id('quick-shot').locator('[data-outcome=holed]').tap();
    assert.equal(await quick('side').inputValue(),'right');
    await id('confirm-calculated-shot').tap();
    assert.equal(await quick('caliper').inputValue(),'245.12');
    assert.equal(await quick('aim').inputValue(),'0.61');
    assert.equal(await quick('spin').inputValue(),'10');
    assert.equal(await quick('power').inputValue(),'73.45');
    await id('shot-record').locator('button[type=submit]').tap();
    await id('shot-record').waitFor({state:'hidden'});
    const logged=await page.evaluate(()=>JSON.parse(localStorage.getItem('pangyaxlab.windReader.shotLearning.v1')).shots);
    assert.equal(logged.length,1);
    assert.equal(logged[0].predicted.kind,'special');
    assert.equal(logged[0].predicted.pb,null);
    assert.equal(logged[0].training.context,null);
    assert.equal(logged[0].actual.side,'right');

    await field('hole').fill('7');
    await source.filter({hasText:'Insufficient Data'}).waitFor();
    assert.equal(await id('quick-shot').isHidden(),true);
    assert.equal(await field('aimSide').inputValue(),'left');
    assert.deepEqual(await copySeed(),seed);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS',engine.name(),'Chronicle read-only, missing-field edit link, venue scoping, experimental and exact at -79.53m, quick record');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
