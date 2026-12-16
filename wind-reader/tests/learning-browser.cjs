const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require('playwright');

(async () => {
  const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
  const args = ['--no-sandbox'];
  if (process.env.WIND_TEST_PROXY_SPKI) args.push('--ignore-certificate-errors-spki-list=' + process.env.WIND_TEST_PROXY_SPKI);
  const browser = await engine.launch(engine === chromium ? { executablePath: '/usr/bin/chromium', args } : {});
  try {
    const page = await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('v4/', process.env.TEST_URL || 'http://127.0.0.1:3041/').href);
    const field = name => page.locator(`#shot [name=${name}]`);
    await page.locator('#advanced > summary').click();
    await field('club').selectOption('1W');
    await field('mode').selectOption('normal');
    assert.equal(await field('normal').inputValue(), '289');
    for (const [name, value] of Object.entries({ distance: '224.42', elevation: '-3.41', wind: '4', manual: '208.4' })) {
      await field(name).fill(value);
    }
    await field('manual').fill('279.4');
    await page.locator('#calculate').click();
    await page.locator('#screenshot-result').getByText(/Caliper 256\.14y/).waitFor();
    assert.match(await page.locator('#excel-details').innerText(), /PB 13\.518.*Spin 11[\s\S]*Aim 1\.15°.*4\.51y/);
    await field('manual').fill('208.4');
    await page.locator('#calculate').click();
    await page.locator('#adaptive-candidates').getByText(/89\.89%/).waitFor();
    await page.locator('#adaptive-candidates').getByText(/90\.27%/).waitFor();
    assert.equal(await page.locator('#screenshot-result').isHidden(), true);
    await page.locator('#quick-shot [data-outcome=holed]').tap();
    const record = page.locator('#shot-record');
    assert.equal(await record.locator('[name=outcome]').inputValue(), 'holed');
    assert.equal(await record.locator('[name=caliper]').inputValue(), '');
    assert.equal(await page.locator('#confirm-calculated-shot').isDisabled(), true);
    await record.locator('[name=candidate]').selectOption('286');
    assert.equal(await record.locator('[name=actualClub]').inputValue(), '1W');
    assert.equal(await record.locator('[name=actualNormal]').inputValue(), '289');
    await record.locator('[name=caliper]').fill('259.7');
    await record.locator('[name=spin]').fill('10');
    await record.locator('[name=aim]').fill('.50');
    await page.locator('#aim-plus').tap();
    assert.equal(await record.locator('[name=aim]').inputValue(), '0.51');
    await page.locator('#aim-minus').tap();
    assert.equal(await record.locator('[name=aim]').inputValue(), '0.5');
    await record.locator('[name=side]').selectOption('right');
    await page.locator('#aim-comparison').getByText(/Aim คำนวณ.*Aim จริง 0\.50° ขวา.*1\.96y/).waitFor();
    await record.locator('#record-advanced > summary').click();
    await record.locator('[name=aimMin]').fill('.49');
    await record.locator('[name=aimMax]').fill('.51');
    await record.locator('[name=rangeSide]').selectOption('right');
    await record.getByRole('button', { name: 'ยืนยันบันทึกผลยิง' }).click();
    await page.locator('#record-status').getByText(/บันทึกผลยิงแล้ว/).waitFor();
    await page.locator('#recent-shots').getByText(/259\.7/).waitFor();
    await page.locator('#recent-shots').getByText(/0\.49–0\.51° ขวา/).waitFor();
    await page.locator('#field-validation summary').click();
    await page.locator('#sample-006-aggregate').getByText(/18\/18/).waitFor();
    await page.locator('#sample-006-reference').getByText(/1\.12–1\.15° ขวา/).waitFor();
    await page.locator('#field-validation-007 summary').click();
    await page.locator('#sample-007-aggregate').getByText(/18\/18/).waitFor();
    await page.locator('#sample-007-actual').getByText(/255\.3y.*0\.16–0\.18° ขวา/).waitFor();
    await page.locator('#sample-007-predictions').getByText(/286.*Spin 11.*1\.08y.*0\.0055°/).waitFor();
    await page.locator('#sample-007-predictions').getByText(/302.*Spin 10.*1\.40y.*0\.0000°/).waitFor();
    await page.locator('#sample-007-proposal').getByText(/-1\.40y.*สูตรไม่เปลี่ยน/).waitFor();
    await page.locator('#field-validation-008 summary').click();
    await page.locator('#sample-008-aggregate').getByText(/30\/30.*1W Normal 291y/).waitFor();
    await page.locator('#sample-008-conditions').getByText(/Ice Spa หลุม 2.*239\.41y.*-7\.55m.*ลม 4m.*209°.*29° VB/).waitFor();
    await page.locator('#sample-008-errors').getByText(/Caliper.*271\.40y.*272\.64y.*-1\.24y/).waitFor();
    await page.locator('#sample-008-errors').getByText(/ขนาดมุมเล็ง.*0\.55°.*0\.60°.*-0\.05°/).waitFor();
    await page.locator('#sample-008-observation').getByText(/0\.55° ขวา.*0\.60° ไม่ลง.*หนึ่งเงื่อนไข/).waitFor();
    await page.locator('#field-validation-009 summary').click();
    await page.locator('#sample-009-aggregate').getByText(/50\/50.*1W Normal 291y/).waitFor();
    await page.locator('#sample-009-conditions').getByText(/Blue Lagoon หลุม 2.*230\.83y.*-3\.1m.*ลม 1m.*159\.1°.*20\.9° VB/).waitFor();
    await page.locator('#sample-009-prediction').getByText(/PB 1\.297.*PB\/4 0\.32/).waitFor();
    await page.locator('#sample-009-errors').getByText(/Spin.*จริง —.*คำนวณ 11.*ส่วนต่าง —/).waitFor();
    await page.locator('#sample-009-observation').getByText(/0\.10° ซ้าย.*Spin 11.*รอยืนยัน/).waitFor();
    await page.locator('#sample-009-comparison').getByText(/#008.*-1\.24y.*-0\.05°.*-0\.21y/).waitFor();
    await page.locator('#sample-009-comparison').getByText(/#009.*-0\.03y.*-0\.01°.*-0\.03y/).waitFor();
    if (process.env.WIND_SCREENSHOT) {
      await page.locator('#wind-pair summary').click();
      await page.locator('#wind-before').setInputFiles(process.env.WIND_SCREENSHOT);
      await page.locator('#wind-after').setInputFiles(process.env.WIND_SCREENSHOT);
      await page.locator('#wind-pair-result').getByText(/ต่าง 0\.0°.*ยังไม่ยืนยัน/).waitFor();
    }
    await field('normal').fill('286');
    await page.locator('#calculate').click();
    await page.locator('#screenshot-result').getByText(/90\.70%/).waitFor();
    await page.locator('#quick-shot [data-outcome=holed]').tap();
    await page.locator('#confirm-calculated-shot').tap();
    assert.notEqual(await record.locator('[name=caliper]').inputValue(), '');
    assert.equal(await record.locator('[name=side]').inputValue(), '');
    await record.locator('[name=side]').selectOption('left');
    await record.locator('[name=caliper]').fill('259.6');
    await record.getByRole('button', { name: 'เพิ่ม Caliper 0.1 หลา' }).tap();
    assert.equal(await record.locator('[name=caliper]').inputValue(), '259.7');
    const spin = Number(await record.locator('[name=spin]').inputValue());
    await record.getByRole('button', { name: 'เพิ่ม Spin' }).tap();
    assert.equal(Number(await record.locator('[name=spin]').inputValue()), spin + 1);
    await record.getByRole('button', { name: 'ลด Spin' }).tap();
    await record.getByRole('button', { name: 'เพิ่มจำนวนยิงลง' }).tap();
    await record.getByRole('button', { name: 'เพิ่มจำนวนยิงไม่ลง' }).tap();
    await record.getByRole('button', { name: 'ยืนยันบันทึกผลยิง' }).click();
    await page.locator('#calibration-proposal').getByText(/Caliper.*-0\.083.*n=1/).waitFor();
    await page.locator('#save-calibration').click();
    await page.locator('#save-calibration').click();
    await page.locator('#calibration-version').getByText(/2\/2/).waitFor();
    await page.locator('#rollback-calibration').click();
    await page.locator('#calibration-version').getByText(/1\/2/).waitFor();

    await page.locator('#quick-shot [data-outcome=left]').tap();
    assert.equal(await record.locator('[name=failure]').inputValue(), '1');
    assert.equal(await record.locator('[name=spin]').inputValue(), '');
    await record.getByRole('button', { name: 'ยืนยันบันทึกผลยิง' }).click();
    await page.locator('#shot-history > summary').click();
    await page.locator('#shot-filters [name=club]').selectOption('1W');
    await page.locator('#shot-filters [name=normal]').fill('286');
    await page.locator('#shot-history-summary').getByText(/ยิง 4 ครั้ง.*ลง 2.*ไม่ลง 2.*2 เงื่อนไข.*50\.00%/).waitFor();
    await page.locator('#shot-filters [name=normal]').fill('291');
    await page.locator('#shot-history-summary').getByText(/ยิง 80 ครั้ง.*ลง 80.*2 เงื่อนไข.*100\.00%/).waitFor();
    await page.locator('#shot-filters [name=spin]').fill('10');
    await page.locator('#shot-history-summary').getByText(/ยิง 30 ครั้ง.*1 เงื่อนไข/).waitFor();

    for (const type of ['json', 'csv']) {
      const pending = page.waitForEvent('download');
      await page.locator('#export-' + type).click();
      const download = await pending;
      const buffer = await require('node:fs/promises').readFile(await download.path());
      if (type === 'json') {
        const { shots } = JSON.parse(buffer);
        assert.equal(shots.length, 3);
        assert.deepEqual(shots.map(row => [row.recording.success, row.recording.failure, row.actual.side]),
          [[1, 0, 'right'], [2, 1, 'left'], [0, 1, null]]);
        assert.equal(shots[0].predicted.anchorRange, 286);
        assert.equal(shots[0].recording.eligibility, 'ReferenceOnly');
        assert.equal(shots[1].recording.inputSources.wind, 'Manual');
        assert.equal(shots[2].actual.caliper, null);
      }
      await page.locator('#import-shots').setInputFiles({ name: 'history.' + type,
        mimeType: type === 'json' ? 'application/json' : 'text/csv',
        buffer });
      await page.locator('#learning-status').getByText(/นำเข้า 0 รายการใหม่/).waitFor();
    }
    await page.locator('#club-upgrade [name=normal]').fill('290');
    await page.locator('#club-upgrade [name=maxSpin]').fill('27');
    await page.locator('#club-upgrade button[type=submit]').click();
    assert.equal(await field('normal').inputValue(), '290');
    await page.reload();
    await page.locator('#shot-learning > summary').click();
    await page.locator('#profile-summary').getByText(/290y.*289.*289→290y/).waitFor();
    await page.locator('#club-upgrade [name=normal]').fill('289');
    await page.locator('#club-upgrade [name=normal]').blur();
    await page.locator('#recent-shots').getByText(/259\.7/).waitFor();
    await page.locator('#club-upgrade [name=club]').selectOption('2W');
    assert.equal(await page.locator('#club-upgrade [name=normal]').inputValue(), '260');
    await page.locator('#club-upgrade [name=club]').selectOption('1W');
    // A separate browser context checks the upgrade prompt for the initial 289y profile.
    const fresh = await browser.newPage(devices['iPhone 15 Pro Max']);
    await fresh.goto(page.url());
    await fresh.locator('#shot-learning > summary').click();
    await fresh.locator('#profile-summary').getByText(/289y/).waitFor();
    await fresh.locator('#confirm-291').click();
    await fresh.locator('#profile-summary').getByText(/291y.*ก่อนหน้า 289/).waitFor();
    assert.equal(await fresh.locator('#shot [name=normal]').inputValue(), '291');
    await fresh.reload();
    await fresh.locator('#shot-learning > summary').click();
    await fresh.locator('#profile-summary').getByText(/291y.*ก่อนหน้า 289/).waitFor();
    // The confirmed 291y profile survives image replacement, even if neither
    // file can supply an angle or an OCR result.
    const missing = { name: 'empty.png', mimeType: 'image/png', buffer: Buffer.alloc(0) };
    await fresh.locator('#club-upgrade [name=normal]').fill('293');
    await fresh.locator('#club-upgrade button[type=submit]').click();
    await fresh.locator('#profile-summary').getByText(/293y.*ก่อนหน้า 291.*Experimental/).waitFor();
    for (const range of ['289', '293', '291']) {
      await fresh.locator('#saved-club-range').selectOption(range);
      await fresh.locator('#activate-club-range').click();
      assert.equal(await fresh.locator('#shot [name=normal]').inputValue(), range);
    }
    await fresh.locator('#profile-summary').getByText(/289→291y.*291→293y/).waitFor();
    await fresh.reload();
    const freshField = name => fresh.locator(`#shot [name=${name}]`);
    await fresh.locator('#photo').setInputFiles(missing);
    await fresh.locator('#photo-status').getByText(/EMPTY_FILE/).waitFor();
    await freshField('club').selectOption('1W');
    await freshField('mode').selectOption('normal');
    assert.equal(await freshField('normal').inputValue(), '291');
    await freshField('fallbackAngle').fill('279.4');
    await fresh.locator('#photo').setInputFiles(missing);
    await fresh.locator('#photo-status').getByText(/EMPTY_FILE/).waitFor();
    assert.equal(await freshField('fallbackAngle').inputValue(), '');
    await freshField('mode').selectOption('normal');
    assert.equal(await freshField('normal').inputValue(), '291');
    for (const [name, value] of Object.entries({ distance: '224.42', elevation: '-3.41', wind: '4', fallbackAngle: '279.4' })) {
      await freshField(name).fill(value);
    }
    await fresh.locator('#calculate').click();
    await fresh.locator('#screenshot-result').getByText(/Caliper/).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);

    // Stub the OCR boundary to exercise the profile/UI state with known
    // results. This does not simulate a game screenshot or measure OCR.
    const state = await browser.newPage(devices['iPhone 15 Pro Max']);
    await state.route('**/v4/hud-capture.mjs', route => route.fulfill({
      contentType: 'text/javascript',
      body: `export async function inspectShotHud(_file, mode, field) {
        mode({mode:'normal'});
        for (const [key,value] of Object.entries({distance:218.46,elevation:-1.25,wind:3,club:'1W',range:291}))
          field(key,{value,confidence:96,auto:true});
      }`,
    }));
    await state.goto(page.url());
    await state.locator('#shot-learning > summary').click();
    await state.locator('#club-upgrade [name=normal]').fill('289');
    await state.locator('#club-upgrade button[type=submit]').click();
    await state.reload();
    await state.locator('#photo').setInputFiles(missing);
    await state.locator('#ocr-distance[data-state=detected]').waitFor();
    await state.locator('#photo-status').getByText(/EMPTY_FILE/).waitFor();
    await state.locator('#shot [name=fallbackAngle]').fill('15');
    await state.locator('#result-status').getByText(/291y.*289y/).waitFor();
    assert.equal(await state.locator('#calculate').isDisabled(), true);
    await state.locator('#advanced > summary').click();
    await state.locator('#ocr-diagnostic-field').selectOption('range');
    await state.locator('#ocr-effective-value').getByText(/289.*Profile/).waitFor();
    await state.locator('#use-observed-normal').click();
    await state.locator('#ocr-effective-value').getByText(/291.*OCR/).waitFor();
    assert.equal(await state.locator('#calculate').isEnabled(), true);
    await state.locator('#shot [name=normal]').fill('288');
    await state.locator('#ocr-effective-value').getByText(/288.*Manual/).waitFor();
    console.log(`PASS ${engine.name()} · 289y scenarios, shot record, upgrade and profile reload`);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
