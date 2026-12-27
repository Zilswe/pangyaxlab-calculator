const assert = require('node:assert/strict');
const {chromium, webkit} = require('playwright');
const engine = process.argv[2] === 'webkit' ? webkit : chromium;
const game = process.env.IMG_1482_FILE;
const portrait = process.env.IMG_1483_FILE;
assert.ok(game && portrait && process.env.TEST_URL, 'Provide both original files and TEST_URL');
(async () => {
  const browser = await engine.launch(engine === chromium
    ? {executablePath: '/usr/bin/chromium', args: ['--no-sandbox']} : {});
  try {
    const page = await browser.newPage({viewport: {width: 430, height: 932}});
    await page.goto(process.env.TEST_URL);
    await page.locator('#inputs[data-v5-ready]').waitFor({timeout: 180000});
    await page.locator('#photo').setInputFiles(game);
    await page.waitForFunction(() => document.querySelector('#ball-tilt-status').textContent.includes('มุมเส้นในภาพ'));
    const angle = Number(await page.inputValue('#final-slope-angle'));
    const status = await page.locator('#ball-tilt-status').textContent();
    // Visible green centres near (300,1070.5) and (395,1077.5).
    // A curved edge gives an approximate chord reference, not an in-game tilt truth.
    const reference = Math.atan2(7,95)*180/Math.PI;
    assert.ok(angle > 0 && Math.abs(angle-reference)<1, String(angle));
    assert.equal(await page.locator('#ball-tilt-crop').isVisible(), false);
    await page.locator('#ball-tilt-details > summary').click();
    assert.equal(await page.locator('#ball-tilt-crop').isVisible(), true);
    await page.fill('#distance','197.06');
    assert.equal(Number(await page.inputValue('#final-slope-angle')),angle);
    await page.reload();
    await page.locator('#inputs[data-v5-ready]').waitFor({timeout:180000});
    assert.equal(Number(await page.inputValue('#final-slope-angle')),angle);
    assert.match(await page.locator('#ball-tilt-status').textContent(),/ภาพเดิม/);
    await page.locator('#photo').setInputFiles(portrait);
    await page.waitForFunction(() => document.querySelector('#ball-tilt-status').textContent.includes('BALL_HUD_LAYOUT'));
    assert.equal(await page.inputValue('#final-slope-angle'),'');
    console.log(JSON.stringify({browser:engine.name(),angle,reference,status,portrait:'abstained',reload:'passed'}));
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error);process.exitCode=1;});
