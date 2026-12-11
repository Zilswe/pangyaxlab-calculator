const { chromium, webkit, devices } = require('playwright');
const assert = require('node:assert/strict');
const testURL = process.env.TEST_URL || 'http://127.0.0.1:3012/';


async function verifyUniversal(browser, profile) {
  const page = await browser.newPage(profile);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(testURL);
  const field = name => page.locator(`[name=${name}]`);
  const type = async values => {
    for (const [name, value] of Object.entries(values)) await field(name).fill(value);
  };
  assert.equal(await field('powerBonus').inputValue(), '10');
  await page.locator('#gauge-yards').fill('265.1');
  await page.locator('#gauge-percent').getByText('93.02%', { exact: true }).waitFor();
  await type({ normal: '286' });
  await page.locator('#gauge-percent').getByText('92.69%', { exact: true }).waitFor();
  assert.equal(await field('power').inputValue(), '304');
  await type({ powerBonus: '11', card: '6' });
  assert.equal(await field('power').inputValue(), '303');
  await page.locator('#current-1w').click();
  assert.equal(await field('normal').inputValue(), '285');
  assert.equal(await field('card').inputValue(), '8');

  const result = page.locator('#experimental-result');
  const toggle = page.locator('#experimental-toggle');
  const status = page.locator('#experimental-status');
  const adjusted = page.locator('#calibration-result');
  const multiplier = page.locator('#aim-multiplier');
  await type({ distance: '230.83', elevation: '-3.10', wind: '4', angle: '34.4' });
  await field('windSide').selectOption('VB');
  await result.waitFor({ state: 'hidden' });
  await toggle.check();
  await result.locator('#experimental-power').getByText('93.07%', { exact: true }).waitFor();
  await result.locator('#experimental-caliper').getByText('265.19y', { exact: true }).waitFor();
  await result.locator('#experimental-pb').getByText('2.17 · 8.679', { exact: true }).waitFor();
  await result.locator('#experimental-spin').getByText('11', { exact: true }).waitFor();
  await page.locator('#experimental-aim-side').selectOption('left');
  const aimOffsetSwitch = page.locator('#aim-offset-toggle');
  const aimOffset = page.locator('#aim-offset');
  await aimOffsetSwitch.check();
  await aimOffset.fill('-0.30');
  await adjusted.getByText(/0\.64° ซ้าย.*2\.59y/).waitFor();
  assert.equal(await result.locator('#experimental-before-aim').innerText(), '0.72°');
  await type({ normal: '284' });
  await page.locator('#calibration-scope').getByText(/284y/).waitFor();
  assert.equal(await aimOffsetSwitch.isChecked(), false);
  await type({ normal: '285' });
  await page.locator('#calibration-scope').getByText(/285y/).waitFor();
  assert.equal(await aimOffsetSwitch.isChecked(), true);
  assert.equal(await aimOffset.inputValue(), '-0.30');
  await aimOffsetSwitch.uncheck();
  await page.locator('#experimental-aim-side').selectOption('left');
  await multiplier.fill('0.900');
  await page.locator('#caliper-offset').fill('-0.65');
  await adjusted.filter({ hasText: /264\.54y.*0\.65° ซ้าย.*2\.60y/ }).waitFor();
  await field('windSide').selectOption('VF');
  await page.locator('#calibration-scope').filter({ hasText: /VF/ }).waitFor();
  assert.equal(await multiplier.inputValue(), '1.000');
  await field('windSide').selectOption('VB');
  await page.locator('#calibration-scope').filter({ hasText: /VB/ }).waitFor();
  assert.equal(await multiplier.inputValue(), '0.900');

  await page.reload();
  await type({ distance: '230.83', elevation: '-3.10', wind: '4', angle: '34.4' });
  await field('windSide').selectOption('VB');
  await toggle.check();
  await adjusted.filter({ hasText: /264\.54y/ }).waitFor();
  assert.equal(await multiplier.inputValue(), '0.900');
  await field('shot').selectOption('toma');
  await status.filter({ hasText: /303y/ }).waitFor();
  await result.waitFor({ state: 'hidden' });
  await field('shot').selectOption('dunk');
  await type({ normal: '303' });
  await status.filter({ hasText: /280–302y/ }).waitFor();
  await type({ normal: '280' });
  await page.locator('#experimental').waitFor({ state: 'hidden' });
  await page.locator('#result').filter({ hasText: /94\.44%/ }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  await page.close();
}

async function verifyCalibrationReport(browser, profile) {
  const page = await browser.newPage(profile);
  await page.goto(testURL);
  await page.getByRole('link', { name: /Calibration Report/ }).click();
  await page.getByRole('heading', { name: 'Calibration Report', exact: true }).waitFor();
  const cards = page.locator('#shot-comparisons section');
  await cards.first().getByText('264.5', { exact: true }).waitFor();
  await cards.last().getByText('ประมาณจากภาพ', { exact: false }).waitFor();
  assert.equal(await cards.count(), 2);
  const observations = page.locator('#calibration-observations tbody tr');
  assert.equal(await observations.count(), 4);
  await observations.nth(1).getByText(/23.3° VF/).waitFor();
  await observations.last().getByText('ตรงตามการปัด').waitFor();
  await observations.last().getByText('265.10', { exact: true }).waitFor();
  const shotCard = page.locator('#engine-shot-cards section').last();
  await shotCard.getByText('93.02%', { exact: true }).waitFor();
  await shotCard.getByText('+0.094 → -0.272', { exact: true }).waitFor();
  assert.ok(await shotCard.evaluate(element => element.scrollWidth <= element.clientWidth));
  await page.getByText('ดูตารางทดสอบ Leave-One-Shot-Out', { exact: true }).click();
  const comparison = page.locator('#engine-calibration-results');
  await comparison.getByText('Baseline Engine V1.4', { exact: true }).waitFor();
  await comparison.getByRole('row').filter({ hasText: /004/ }).getByText('92.94', { exact: true }).waitFor();
  await comparison.getByRole('row').filter({ hasText: /004/ }).getByText('264.828', { exact: true }).waitFor();
  const models = page.locator('#aim-model-results');
  await models.getByText('0.142', { exact: true }).waitFor();
  await models.getByText('0.131', { exact: true }).waitFor();
  await models.getByText('ดูผลคลาดเคลื่อนรายช็อต · Experimental 285y', { exact: true }).click();
  assert.equal(await models.getByText('144', { exact: true }).count(), 4);
  await page.locator('#sweep-control').fill('16.4');
  await page.locator('#sweep-selected').getByText('0.349', { exact: true }).waitFor();
  await page.getByText('ดูผลครบ 151 มุมต่อโปรไฟล์').click();
  assert.equal(await page.locator('#sweep-all tbody tr').count(), 302);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.close();
}

async function verifyActualProfile(browser, profile) {
  const page = await browser.newPage(profile);
  await page.goto(testURL);
  const field = name => page.locator(`[name=${name}]`);
  const result = page.locator('#result');
  await page.locator('#example').click();
  const actual = page.locator('#actual-profile');
  await actual.filter({ hasText: /285y.*295y.*8y.*303y/ }).waitFor();
  for (const [shot, referenceRange] of [['dunk', /Normal 280y/], ['toma', /Power Shot 298y/]]) {
    await field('shot').selectOption(shot);
    await page.locator('#club-reference').filter({ hasText: referenceRange }).waitFor();
    await result.filter({ hasText: /ผลเทียบ Excel.*PB\/4/s }).waitFor();
    await page.locator('#aim-status').filter({ hasText: /Estimated.*Excel/ }).waitFor();
    await page.locator('#reference').click();
    await result.filter({ hasText: /Estimated.*ยังไม่มีสูตร/ }).waitFor();
    assert.doesNotMatch(await result.innerText(), /Caliper|PB\/4/);
    await page.locator('#estimated-aim').waitFor({ state: 'hidden' });
    await page.locator('#reference').click();
  }
  assert.equal(await field('normal').inputValue(), '285');
  assert.equal(await field('power').inputValue(), '303');
  await page.reload();
  await actual.filter({ hasText: /285y.*295y.*8y.*303y/ }).waitFor();
  assert.equal(await page.locator('#reference').getAttribute('aria-pressed'), 'false');
  await page.close();
}

async function verifyEstimatedAim(browser, profile) {
  const page = await browser.newPage(profile);
  await page.goto(testURL);
  await page.locator('#example').click();
  const field = name => page.locator(`[name=${name}]`);
  const aim = page.locator('#estimated-aim');
  for (const [name, value] of Object.entries({ distance: '227.73', elevation: '-3.65', wind: '4', angle: '64.9' })) {
    await field(name).fill(value);
  }
  await field('windSide').selectOption('VB');
  await aim.filter({ hasText: /1\.16°.*ซ้าย.*4\.6y.*3\.45.*92\.82%.*Estimated/s }).waitFor();
  await field('aimSide').selectOption('right');
  await aim.locator('#aim-direction').filter({ hasText: 'ขวา' }).waitFor();
  await field('windSide').selectOption('VF');
  await aim.locator('#aim-pb4').filter({ hasText: '3.38' }).waitFor();
  assert.equal(await aim.locator('#aim-direction').innerText(), 'ขวา');
  await field('aimSide').selectOption('');
  await aim.locator('#aim-direction').filter({ hasText: 'เลือกซ้ายหรือขวา' }).waitFor();
  assert.ok(await aim.evaluate(element => element.scrollWidth <= element.clientWidth));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await field('distance').fill('0');
  await aim.waitFor({ state: 'hidden' });
  await page.close();
}

async function verifyClubs(browser, profile) {
  const page = await browser.newPage(profile);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(testURL);
  const field = name => page.locator(`[name=${name}]`);
  const result = page.locator('#result');
  const expectResult = hasText => result.filter({ hasText }).waitFor();

  await field('shot').selectOption('toma');
  assert.equal(await field('mode').inputValue(), 'power');
  await expectResult(/ยังไม่มีสูตร/);
  for (const [name, value] of Object.entries({ distance: '242.35', elevation: '1.46', wind: '5', angle: '1.6' })) {
    await field(name).fill(value);
  }
  await page.locator('h1').click();
  await page.locator('#reference').click();
  await expectResult(/81\.47%.*243\.37y/);
  assert.equal(await field('distance').inputValue(), '242.35');
  await field('distance').fill('230.83');
  await expectResult(/นอกช่วง/);
  for (const [name, value] of Object.entries({ distance: '285', elevation: '0', wind: '9', angle: '90' })) {
    await field(name).fill(value);
  }
  await expectResult(/94\.90%.*283\.10y.*PB\/4 9\.14/s);
  assert.doesNotMatch(await result.innerText(), /จุดเล็งตามคอลัมน์ Excel/);
  await page.locator('h1').click();

  for (const [club, normal, power, tomaVF, tomaVB, dunkVF, dunkVB] of [
    ['2W', '260', '278', '84.50', '87.16', '82.59', '84.43'],
    ['3W', '240', '258', '88.72', '92.43', '86.93', '89.31'],
  ]) {
    await field('club').selectOption(club);
    assert.equal(await field('normal').inputValue(), normal);
    assert.equal(await field('power').inputValue(), power);
    assert.match(await page.locator('#club-reference').innerText(), /Special 280\/8/);
    await page.locator('#example').click();
    await expectResult(`${tomaVF}%`);
    await page.locator('#aim-power').filter({ hasText: `${tomaVF}%` }).waitFor();
    await field('windSide').selectOption('VB');
    await expectResult(`${tomaVB}%`);
    await field('shot').selectOption('dunk');
    assert.equal(await field('mode').inputValue(), 'normal');
    await page.locator('#example').click();
    await expectResult(`${dunkVF}%`);
    await page.locator('#aim-power').filter({ hasText: `${dunkVF}%` }).waitFor();
    await field('windSide').selectOption('VB');
    await expectResult(`${dunkVB}%`);
    await field('shot').selectOption('toma');
  }

  await field('club').selectOption('2W');
  await field('normal').fill('262');
  await expectResult(/ยังไม่มีสูตร/);
  await field('club').selectOption('3W');
  assert.equal(await field('normal').inputValue(), '240');
  await field('normal').fill('241');
  await field('club').selectOption('2W');
  assert.equal(await field('normal').inputValue(), '262');
  await page.reload();
  assert.equal(await field('normal').inputValue(), '285');
  for (const [club, value] of [['2W', '262'], ['3W', '241']]) {
    await field('club').selectOption(club);
    assert.equal(await field('normal').inputValue(), value);
    await field('normal').click();
    assert.deepEqual(await page.locator('#input-history [data-use]').evaluateAll(items =>
      [...new Set(items.map(item => item.dataset.use))]), [value]);
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  await page.close();
}

async function verifyPB4(browser, profile) {
  const page = await browser.newPage(profile);
  await page.goto(testURL);
  await page.locator('#example').click();
  const field = name => page.locator(`[name=${name}]`);
  const result = page.locator('#result');
  await field('distance').fill('230.83');
  await field('elevation').fill('3.1');
  await field('wind').fill('4');
  await field('angle').fill('10');
  await result.filter({ hasText: /PB\/4 0\.65.*2\.599 PB/s }).waitFor();
  await field('windSide').selectOption('VB');
  await result.filter({ hasText: /PB\/4 0\.68.*2\.726 PB/s }).waitFor();
  await page.getByText('PB/4 = ค่าช่องกรีนสำหรับอ้างอิงตำแหน่งในเกม', { exact: true }).waitFor();
  assert.ok(await result.evaluate(element => element.scrollWidth <= element.clientWidth));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await field('normal').fill('286');
  await field('distance').fill('180');
  await field('elevation').fill('0');
  await field('wind').fill('0');
  await field('angle').fill('0');
  await result.filter({ hasText: /สูตร Excel ให้ข้อผิดพลาด/ }).waitFor();
  assert.doesNotMatch(await result.innerText(), /PB\/4/);
  await page.close();
}

async function verifyHistory(browser, profile) {
  const page = await browser.newPage(profile);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(testURL);
  await page.locator('#example').click();
  const elevation = page.locator('[name=elevation]');
  const distance = page.locator('[name=distance]');
  const history = page.locator('#input-history');
  const recent = history.getByRole('region', { name: 'ประวัติล่าสุด' });
  const frequent = history.getByRole('region', { name: 'เลขที่ใช้บ่อย' });
  const use = (section, value) => section.locator(`[data-use="${value}"]`);
  const activate = locator => profile.hasTouch ? locator.tap() : locator.click();
  const saved = field => page.evaluate(name => JSON.parse(localStorage.getItem(
    `pangyaxlab.manual.inputHistory.v1:${name}`)), field);

  for (const field of ['normal', 'power', 'card', 'distance', 'elevation', 'wind', 'angle']) {
    assert.equal(await saved(field), null);
  }
  await activate(elevation);
  await history.getByText('ยังไม่มีประวัติในช่องนี้').waitFor();
  await elevation.fill('-2');
  assert.equal(await saved('elevation'), null);
  await elevation.fill('-2.20');
  assert.equal(await saved('elevation'), null);
  await elevation.press('Enter');
  assert.equal((await saved('elevation'))[0].count, 1);
  await elevation.fill('1.46');
  await distance.focus();
  assert.equal((await saved('elevation'))[0].value, '1.46');
  await distance.fill('243');
  await elevation.focus();
  assert.equal((await saved('distance'))[0].value, '243');
  await elevation.fill('-2');
  assert.equal(await use(recent, '1.46').count(), 0);
  await activate(use(recent, '-2.20'));
  assert.equal(await elevation.inputValue(), '-2.20');
  assert.equal((await saved('elevation'))[0].count, 2);
  await page.getByText(/95\.84%.*268\.33y/).waitFor();

  await elevation.fill('-2.20');
  await activate(use(recent, '-2.20'));
  assert.equal((await saved('elevation'))[0].count, 3);
  await elevation.fill('0.5');
  await elevation.press('Enter');

  const angle = page.locator('[name=angle]');
  const dial = page.locator('#direction');
  await dial.fill('164.1');
  assert.equal(await saved('angle'), null);
  await angle.fill('15.8');
  await angle.press('Enter');
  await dial.fill('175');
  await activate(angle);
  await activate(use(recent, '15.8'));
  assert.equal(await dial.inputValue(), '164.2');
  assert.equal(await page.locator('#wind-status').innerText(), 'VB — ลมต้าน');
  assert.equal((await saved('angle'))[0].count, 2);

  await page.reload();
  await activate(elevation);
  assert.equal(await frequent.locator('[data-use]').first().getAttribute('data-use'), '-2.20');
  assert.equal(await recent.locator('[data-use]').first().getAttribute('data-use'), '0.5');
  await activate(recent.getByRole('button', { name: 'ลบ -2.20 จากประวัติ' }));
  assert.equal(await history.locator('[data-use="-2.20"]').count(), 0);
  assert.equal((await saved('distance'))[0].value, '243');

  // Model the visual viewport shrinking around the field when an on-screen keyboard opens.
  const fits = await page.evaluate(() => {
    const field = document.querySelector('[name=elevation]').getBoundingClientRect();
    const viewport = window.visualViewport;
    const top = Math.max(0, field.top - 130);
    const bottom = field.bottom + 12;
    Object.defineProperties(viewport, {
      offsetTop: { value: top },
      height: { value: bottom - top },
    });
    viewport.dispatchEvent(new Event('resize'));
    const popover = document.querySelector('#input-history').getBoundingClientRect();
    return popover.top >= top && popover.bottom <= bottom && popover.width <= viewport.width;
  });
  assert.ok(fits, 'history fits the visual viewport when the keyboard is open');
  assert.deepEqual(errors, []);
  await page.close();
}

async function verify(engine, options, profile) {
  const browser = await engine.launch(options);
  try {
    const page = await browser.newPage(profile);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(testURL);
    const field = name => page.locator('[name="' + name + '"]');
    assert.equal(await field('normal').inputValue(), '285');
    assert.equal(await field('power').inputValue(), '303');
    const range = page.locator('#direction');
    const windStatus = page.locator('#wind-status');
    await page.getByRole('button', { name: 'โหลดตัวอย่าง Excel' }).click();
    await page.getByText(/96.58%.*270.67y/).waitFor();
    await field('angle').fill('5.1');
    await page.getByText(/Spin ที่สูตรเลือก 10/).waitFor();
    await field('angle').fill('5.2');
    await page.getByText(/Spin ที่สูตรเลือก 11/).waitFor();
    await field('wind').fill('9');
    await field('angle').fill('90');
    await page.getByText(/98\.00%.*274\.56y/).waitFor();
    assert.match(await windStatus.innerText(), /ลมขวาง.*VF/);
    await page.getByText(/Spin ที่สูตรเลือก 11/).waitFor();
    assert.equal(await page.getByText(/จุดเล็งตามคอลัมน์ Excel/).count(), 0);
    await field('wind').fill('5');
    await range.fill('15.9');
    assert.equal(await field('angle').inputValue(), '15.9');
    assert.equal(await windStatus.innerText(), 'VF — ลมส่ง');
    await page.getByText(/5\.828 PB/).waitFor();
    await range.fill('164.1');
    assert.equal(await field('angle').inputValue(), '15.9');
    assert.equal(await windStatus.innerText(), 'VB — ลมต้าน');
    await page.getByText(/6\.242 PB/).waitFor();
    await field('windSide').selectOption('VF');
    assert.match(await windStatus.innerText(), /^VF — ลมส่ง .*VB — ลมต้าน/);
    await page.getByText(/5\.828 PB/).waitFor();
    assert.equal(await range.inputValue(), '164.1');
    await field('windSide').selectOption('');
    await field('angle').fill('90');
    await field('angle').fill('12.3');
    assert.equal(await range.inputValue(), '167.7');
    assert.equal(await windStatus.innerText(), 'VB — ลมต้าน');
    await field('angle').fill('');
    await page.getByText(/กรอกข้อมูลให้ครบ/).waitFor();
    await field('angle').fill('12.3');
    await field('normal').fill('281');
    await field('power').fill('299');
    await page.getByText(/ยังไม่มีสูตรที่ตรวจสอบแล้วสำหรับชุดระยะไม้/).waitFor();
    await field('shot').selectOption('toma');
    await page.getByRole('button', { name: 'โหลดตัวอย่าง Excel' }).click();
    await page.getByText(/81.47%.*243.37y/).waitFor();
    await field('angle').fill('15.9');
    await page.locator('#result').filter({ hasText: /PB\/4 0\.87.*3\.478 PB/s }).waitFor();
    await range.fill('164.1');
    await page.locator('#result').filter({ hasText: /PB\/4 0\.90.*3\.618 PB/s }).waitFor();
    await field('normal').fill('281');
    await field('power').fill('299');
    await page.getByText(/ยังไม่มีสูตรที่ตรวจสอบแล้วสำหรับชุดระยะไม้/).waitFor();

    const dial = page.locator('#dial');
    await dial.scrollIntoViewIfNeeded();
    const box = await dial.boundingBox();
    const x = box.x + box.width * 0.5;
    const y = box.y + box.height * 0.75;
    if (profile.hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    assert.ok(Math.abs(Number(await field('angle').inputValue())) < 1);
    assert.equal(await windStatus.innerText(), 'VB — ลมต้าน');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
    await verifyClubs(browser, profile);
    await verifyActualProfile(browser, profile);
    await verifyPB4(browser, profile);
    await verifyEstimatedAim(browser, profile);
    await verifyCalibrationReport(browser, profile);
    await verifyUniversal(browser, profile);
    await verifyHistory(browser, profile);
    console.log('PASS', engine.name(), process.env.DEVICE || 'iPhone emulation');
  } finally { await browser.close(); }
}

const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
verify(engine, engine === chromium ? { executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] } : {},
  process.env.DEVICE === 'desktop' ? { viewport: { width: 1280, height: 800 } }
    : devices[process.env.DEVICE === 'ipad' ? 'iPad Pro 11 landscape' : 'iPhone 15 Pro Max'])
  .catch(error => { console.error(error); process.exitCode = 1; });
