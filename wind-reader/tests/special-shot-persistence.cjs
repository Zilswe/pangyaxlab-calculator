const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
const {TEST_URL,OTHER_PREVIEW_URL,TEST_PROFILE_DIR,EXPECTED_BUILD,TEST_PHASE,PREVIEW_VERIFICATION_SECRET}=process.env;
const stable=new URL('v4/',TEST_URL);
const other=OTHER_PREVIEW_URL && new URL('v4/',OTHER_PREVIEW_URL);
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
const additions=[
  {id:'qa-persistence-one',course:'QA synthetic one',distance:201,image},
  {id:'qa-persistence-two',course:'QA synthetic two',distance:202},
  {id:'qa-persistence-three',course:'QA synthetic three',distance:203},
];

async function run() {
  assert.ok(TEST_PROFILE_DIR && EXPECTED_BUILD);
  assert.ok(['before','after'].includes(TEST_PHASE));
  const engine=process.env.BROWSER==='webkit' ? webkit : chromium;
  const shell=engine===chromium ? {executablePath:'/usr/bin/chromium',args:['--no-sandbox']} : {};
  async function open() {
    const context=await engine.launchPersistentContext(TEST_PROFILE_DIR,{
      ...devices['iPhone 15 Pro Max'],...shell,acceptDownloads:true,serviceWorkers:'block',
      ignoreHTTPSErrors:!!PREVIEW_VERIFICATION_SECRET,
    });
    const origins=new Set([stable.origin,other?.origin]);
    if (PREVIEW_VERIFICATION_SECRET) await context.route(url=>origins.has(url.origin),route=>route.continue({
      headers:{...route.request().headers(),'x-vercel-protection-bypass':PREVIEW_VERIFICATION_SECRET},
    }));
    const page=context.pages()[0];
    return {context,page};
  }

  async function rows(page) {
    return page.evaluate(async()=>{
      const {openSpecialShots,exportSpecialShots}=await import('./special-shot-store.mjs');
      const db=await openSpecialShots();
      try { return (await exportSpecialShots(db)).shots; }
      finally { db.close(); }
    });
  }

  async function assertBuild(page) {
    await page.locator('#build-id').filter({hasText:EXPECTED_BUILD.slice(0,12)}).waitFor();
    assert.equal(await page.locator('#build-id').getAttribute('title'),EXPECTED_BUILD);
    assert.equal(new URL(page.url()).origin,stable.origin);
  }

  const seedId='chronicle-1-chaos-hole-2';
  const openPage=async page=>{
    assert.equal((await page.goto(stable.href)).status(),200);
    await assertBuild(page);
    await page.locator('#special-library > summary').tap();
  };
  async function count(page,n) {
    await page.locator('#special-count').filter({hasText:new RegExp('^'+n+' ช็อต')}).waitFor();
    const data=await rows(page);
    assert.equal(data.length,n);
    assert.equal(new Set(data.map(row=>row.id)).size,n);
    return data;
  }

  let original;
  const first=await open();
  try {
    const {page}=first;
    await openPage(page);
    if (TEST_PHASE==='before') {
      const [seed]=await count(page,1);
      assert.equal(seed.id,seedId);
      const backup={schema:1,shots:[{...seed,distance:321,notes:'Conflict must be skipped',image},...additions]};
      const input=page.locator('#special-import');
      const importFile=async (shots,message)=>{
        await input.setInputFiles({name:'synthetic-backup.json',mimeType:'application/json',
          buffer:Buffer.from(JSON.stringify(shots))});
        await page.locator('#special-status').filter({hasText:message}).waitFor();
      };
      await importFile(backup,'นำเข้า 3 · ซ้ำ 1');
      original=await count(page,4);
      assert.deepEqual(original.find(row=>row.id===seedId),seed);
      await importFile(backup,'นำเข้า 0 · ซ้ำ 4');
      await importFile({schema:1,shots:[{...additions[0],id:'qa-duplicate-content'}]},'นำเข้า 0 · ซ้ำ 1');
      assert.deepEqual(await count(page,4),original);
      await page.reload();
      await assertBuild(page);
      await page.locator('#special-library > summary').tap();
      assert.deepEqual(await count(page,4),original);
      if (other) {
        assert.equal((await page.goto(other.href)).status(),200);
        assert.notEqual(new URL(page.url()).origin,stable.origin);
        await page.locator('#special-library > summary').tap();
        assert.deepEqual(await count(page,1),[seed]);
      }
      console.log('PASS',engine.name(),'initial 1, import 3 + skip conflicting ID 1, total 4 after refresh, duplicate import stays 4, separate preview origin still 1');
    } else {
      original=await count(page,4);
      assert.deepEqual(original.find(row=>row.id===seedId),{
        id:seedId,course:'Chronicle 1 Chaos',hole:'2',distance:225.48,elevation:-79.53,
        wind:2,club:'1W',shot:'toma',mode:'power',totalPower:320,result:'holed',
        notes:'Hole-in-One ตามคำยืนยันผู้เล่น',
      });
      for (const fixture of additions) {
        const {createdAt,...record}=original.find(row=>row.id===fixture.id);
        assert.ok(createdAt);
        assert.deepEqual(record,fixture);
      }
      console.log('PASS',engine.name(),'stable preview moved to',EXPECTED_BUILD.slice(0,12),'with all 4 records and attached image intact');
    }
  } finally {await first.context.close();}

  const reopened=await open();
  try {
    await openPage(reopened.page);
    assert.deepEqual(await count(reopened.page,4),original);
    console.log('PASS',engine.name(),'closed and reopened the same browser profile, total 4');
  } finally {await reopened.context.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
