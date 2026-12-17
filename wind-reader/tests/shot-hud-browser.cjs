const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { mkdir, readFile, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

async function saveDiagnostics(page, filename, engine) {
  const original = await readFile(filename);
  const bytes = original.toString('base64');
  const { mode, results, attempts } = await page.evaluate(async ({ bytes, name, type }) => {
    const { inspectShotHud } = await import('./hud-capture.mjs');
    const data = Uint8Array.from(atob(bytes), character => character.charCodeAt(0));
    const file = new File([data], name, { type });
    const attempts = [];
    const results = {};
    let mode;
    await inspectShotHud(file, value => { mode = value; }, (field, value) => { results[field] = value; },
      () => true, attempt => {
        attempts.push(attempt);
      });
    return { mode, results, attempts };
  }, { bytes, name: path.basename(filename), type: /\.jpe?g$/i.test(filename) ? 'image/jpeg' : 'image/png' });
  const folder = path.join(process.env.OCR_DIAGNOSTICS, engine, path.parse(filename).name);
  await mkdir(folder, { recursive: true });
  const records = [];
  for (const [index, { crop, originalCrop, ...attempt }] of attempts.entries()) {
    const prefix = (index + 1) + '-' + attempt.field;
    const image = crop ? prefix + '-processed.png' : null;
    const sourceImage = originalCrop ? prefix + '-source.png' : null;
    if (image) await writeFile(path.join(folder, image), Buffer.from(crop.split(',')[1], 'base64'));
    if (sourceImage) await writeFile(path.join(folder, sourceImage), Buffer.from(originalCrop.split(',')[1], 'base64'));
    records.push({ ...attempt, sourceImage, image });
  }
  const fixture = { name: path.basename(filename), bytes: original.length, sha256: createHash('sha256').update(original).digest('hex') };
  await writeFile(path.join(folder, 'results.json'), JSON.stringify({ fixture, mode, results, attempts: records }, null, 2));
  console.log(`OCR diagnostics written locally to ${folder}`);
}

async function run() {
  const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
  const args = ['--no-sandbox'];
  if (process.env.WIND_TEST_PROXY_SPKI) args.push('--ignore-certificate-errors-spki-list=' + process.env.WIND_TEST_PROXY_SPKI);
  const browser = await engine.launch(engine === chromium ? { executablePath: '/usr/bin/chromium', args } : {});
  try {
    const page = await browser.newPage(devices['iPhone 15 Pro Max']);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const ocrConsole = [];
    const ocrResponses = new Map();
    page.on('console', entry => { if (entry.type() === 'error' || /OCR_(?:WORKER|FIELD|CAPTURE)/.test(entry.text())) ocrConsole.push(entry.text()); });
    page.on('response', response => {
      if (response.url().includes('/ocr-assets/')) ocrResponses.set(new URL(response.url()).pathname.split('/').at(-1), response.status());
    });
    await page.goto(new URL('v4/', process.env.TEST_URL || 'http://127.0.0.1:3000/').href);
    if (process.env.OCR_DIAGNOSTICS) {
      for (const fixture of [process.env.WIND_SCREENSHOT, process.env.OCR_ICE_SPA, process.env.OCR_SAMPLE_0744,
        process.env.OCR_SAMPLE_002, process.env.OCR_SAMPLE_0622, process.env.OCR_NON_GAME_SCREENSHOT].filter(Boolean)) {
        await saveDiagnostics(page, fixture, engine.name());
      }
    }
    const mode = page.locator('#shot [name=mode]');
    const shot = page.locator('#shot [name=shot]');
    const file = page.locator('#photo');
    const range = page.locator('#displayed-distance');
    const normal = page.locator('#shot [name=normal]');
    await page.locator('#advanced > summary').click();
    const ocr = page.locator('#club-distance-status');
    const state = page.locator('#mode-status');
    async function confirmDistance() {
      await page.locator('#ocr-distance:is([data-state=pending],[data-state=detected])').waitFor({ timeout: 60_000 });
      const confirmation = page.locator('#confirm-distance');
      if (await confirmation.isVisible()) await confirmation.click();
    }
    async function setFixture(kind, distance, wind = 5, alternate = false) {
      const base64 = await page.evaluate(({ kind, distance, wind, alternate }) => {
        const canvas = document.createElement('canvas');
        canvas.width = alternate ? 1950 : 1895;
        canvas.height = alternate ? 1000 : 1067;
        const ctx = canvas.getContext('2d');
        function fill(color, x, y, width, height) {
          ctx.fillStyle = color;
          ctx.fillRect(x, y, width, height);
        }
        ctx.scale(canvas.width / 1895, canvas.height / 1067);
        fill(alternate ? '#51597a' : '#208750', 0, 0, 1895, 1067);
        fill('#d2dbdc', 530, 873, 900, 10);
        fill(kind === 'normal' ? '#246482' : '#9d4039', 530, 885, 910, 17);
        if (kind === 'power') {
          fill('#933e2b', 350, 824, 118, 30);
          fill('#b3bd42', 474, 824, 114, 30);
          fill('#306fad', 591, 824, 113, 30);
        }
        ctx.font = 'bold 27px sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(distance + 'y', 23, 791);
        ctx.fillText('-3.65m', 962, 119);
        ctx.font = 'bold 29px sans-serif';
        ctx.fillText('1W', 22, 872);
        ctx.font = 'bold 23px sans-serif';
        ctx.fillText(wind + 'm', 1835, 993);
        ctx.font = 'bold 30px sans-serif';
        ctx.fillStyle = '#e00025';
        ctx.fillText('227.73y', 890, 156);
        return canvas.toDataURL(alternate ? 'image/jpeg' : 'image/png', .84).split(',')[1];
      }, { kind, distance, wind, alternate });
      await file.setInputFiles({ name: kind + (alternate ? '-alternate.jpg' : '-synthetic.png'),
        mimeType: alternate ? 'image/jpeg' : 'image/png', buffer: Buffer.from(base64, 'base64') });
    }
    if (process.env.OCR_NON_GAME_SCREENSHOT) {
      await file.setInputFiles(process.env.OCR_NON_GAME_SCREENSHOT);
      await state.filter({ hasText: /ภาพ Unverified/ }).waitFor();
      for (const field of ['distance', 'elevation', 'club', 'wind']) {
        await page.locator('#ocr-' + field).filter({ hasText: /OCR Failed/ }).waitFor();
        assert.equal(await page.locator(`#shot [name=${field}]`).inputValue(), '');
      }
      await ocr.filter({ hasText: /OCR Failed/ }).waitFor();
      assert.equal(await mode.inputValue(), '');
      assert.equal(await normal.inputValue(), '');
      assert.equal(await range.inputValue(), '');
      console.log('Non-game screenshot: no fields autofilled');
    }
    if (process.env.OCR_ICE_SPA) {
      const original = await readFile(process.env.OCR_ICE_SPA);
      assert.equal(createHash('sha256').update(original).digest('hex'),
        '56e7df1977ede5d9e42b32c45153b87bfc948f5f572bf11696b55d173fd8ee43',
        'OCR_ICE_SPA must point to the original IMG_0678.PNG');
      await file.setInputFiles(process.env.OCR_ICE_SPA);
      await page.locator('#ocr-image-size').getByText(/2796×1290/).waitFor();
      await page.locator('#candidate-list').getByText(/COMPASS_SELECTED/).waitFor();
      await page.locator('#photo-status').getByText(/อ่านหัว–ท้ายลูกศรได้/).waitFor();
      await ocr.filter({ hasText: /Detected 291y/ }).waitFor({ timeout: 60_000 });
      await confirmDistance();
      assert.equal(await page.locator('#shot [name=distance]').inputValue(), '231.68');
      assert.equal(await page.locator('#shot [name=elevation]').inputValue(), '-7.53');
      assert.equal(await page.locator('#shot [name=wind]').inputValue(), '6');
      assert.equal(await page.locator('#shot [name=club]').inputValue(), '1W');
      assert.equal(await mode.inputValue(), 'normal');
      await page.locator('#upgrade-caption').getByText(/291y.*289y/).waitFor();
      assert.equal(await normal.inputValue(), '291');
      for (const field of ['distance', 'elevation', 'wind', 'club', 'range']) {
        await page.locator('#ocr-diagnostic-field').selectOption(field);
        await page.locator('#ocr-effective-value').getByText(/Source: OCR/).waitFor();
      }
      console.log('IMG_0678.PNG original: five values from OCR, Normal mode and wind compass located');
      await page.reload();
      await page.locator('#advanced > summary').click();
    } else {
      console.log('MISSING_REAL_FIXTURE IMG_0678.PNG');
    }
    if (process.env.OCR_SAMPLE_0744) {
      const original = await readFile(process.env.OCR_SAMPLE_0744);
      assert.equal(original.subarray(0, 3).toString('hex'), 'ffd8ff', 'IMG_0744 must be the original JPEG');
      await file.setInputFiles(process.env.OCR_SAMPLE_0744);
      const wind = page.locator('#ocr-wind');
      await page.locator('#ocr-wind:is([data-state=detected],[data-state=pending],[data-state=failed])').waitFor({ timeout: 120_000 });
      await page.locator('#ocr-diagnostic-field').selectOption('wind');
      const attempts = await page.locator('#ocr-attempts figcaption').allTextContents();
      assert.equal(await page.locator('#shot [name=wind]').inputValue(), '2',
        ['IMG_0744 wind', await wind.innerText(), ...attempts].join('\n'));
      assert.equal(await wind.getAttribute('data-source'), 'ocr');
      await confirmDistance();
      for (const [name, expected] of Object.entries({ distance: '224.42', elevation: '-3.41', club: '1W' })) {
        assert.equal(await page.locator('#shot [name=' + name + ']').inputValue(), expected, name);
      }
      console.log('IMG_0744.jpeg original: OCR detected 2m, 224.42y, −3.41m and 1W');
      await page.reload();
      await page.locator('#advanced > summary').click();
    } else {
      console.log('MISSING_REAL_FIXTURE IMG_0744.jpeg');
    }
    if (process.env.OCR_SAMPLE_0622) {
      await file.setInputFiles(process.env.OCR_SAMPLE_0622);
      await ocr.filter({ hasText: /285y/ }).waitFor({ timeout: 60_000 });
      assert.notEqual(await page.locator('#shot [name=distance]').inputValue(), '231.83');
      const confirm = page.locator('#confirm-distance');
      if (await confirm.isVisible()) assert.match(await confirm.textContent(), /281\.83y/);
      assert.equal(await page.locator('#shot [name=elevation]').inputValue(), '');
      assert.equal(await page.locator('#ocr-elevation').getAttribute('data-state'), 'failed');
      assert.equal(await page.locator('#shot [name=wind]').inputValue(), '1');
      assert.equal(await page.locator('#shot [name=club]').inputValue(), '1W');
      await page.locator('#use-observed-normal').click();
      assert.equal(await normal.inputValue(), '285');
      assert.equal(await page.locator('#calculate').isDisabled(), true);
    }
    await setFixture('normal', 285);
    await state.filter({ hasText: /ภาพ Normal/ }).waitFor();
    assert.equal(await mode.inputValue(), 'normal');
    assert.equal(await shot.inputValue(), 'dunk');
    await ocr.filter({ hasText: /285y/ }).waitFor({ timeout: 60_000 });
    assert.equal(await range.inputValue(), '285');
    assert.equal(await normal.inputValue(), '');
    assert.match(await page.locator('#upgrade-caption').innerText(), /285y.*289y/);
    await page.locator('#use-observed-normal').click();
    assert.equal(await normal.inputValue(), '285');
    await normal.fill('292');
    assert.equal(await normal.inputValue(), '292');
    await page.locator('#reset-photo-values').click();
    assert.equal(await normal.inputValue(), '');
    await page.locator('#use-observed-normal').click();
    assert.equal(await normal.inputValue(), '285');
    assert.match(await page.locator('#selected-photo').innerText(), /normal-synthetic\.png/);
    await confirmDistance();
    for (const [field, expected] of Object.entries({ distance: '227.73', elevation: '-3.65', club: '1W', wind: '5' })) {
      assert.equal(await page.locator(`#shot [name=${field}]`).inputValue(), expected,
        field + ': ' + await page.locator('#ocr-' + field).innerText());
    }

    await setFixture('normal', 285, 5, true);
    await state.filter({ hasText: /ภาพ Normal/ }).waitFor();
    await ocr.filter({ hasText: /285y/ }).waitFor({ timeout: 60_000 });
    assert.equal(await page.locator('#shot [name=club]').inputValue(), '1W');

    await setFixture('normal', 285, 7);
    await ocr.filter({ hasText: /285y/ }).waitFor({ timeout: 60_000 });
    assert.equal(await page.locator('#shot [name=club]').inputValue(), '1W');
    const sevenWind = await page.locator('#shot [name=wind]').inputValue();
    if (sevenWind === '') {
      assert.match(await page.locator('#ocr-wind').textContent(), /OCR Failed/);
    } else {
      assert.equal(sevenWind, '7');
      assert.equal(await page.locator('#ocr-wind').getAttribute('data-source'), 'ocr');
    }
    console.log('Synthetic desktop 7m:', sevenWind || 'abstained');

    await setFixture('power', 303);
    await state.filter({ hasText: /ภาพ Power Shot/ }).waitFor();
    assert.equal(await mode.inputValue(), 'power');
    assert.equal(await shot.inputValue(), '');
    assert.equal(await page.locator('#use-displayed-distance').isDisabled(), true);
    await ocr.filter({ hasText: /303y/ }).waitFor({ timeout: 60_000 });
    assert.equal(await range.inputValue(), '303');
    assert.equal(await normal.inputValue(), '');
    assert.equal(await page.locator('#calculate').isDisabled(), true);
    assert.match(await page.locator('#result-status').innerText(), /Power Shot ยังไม่รองรับ/);
    await normal.fill('290');

    await setFixture('ambiguous', 291);
    await state.filter({ hasText: /ภาพ Unverified/ }).waitFor();
    assert.equal(await mode.inputValue(), '');
    await ocr.filter({ hasText: /291y/ }).waitFor({ timeout: 60_000 });
    assert.equal(await normal.inputValue(), '290');
    if (process.env.WIND_SCREENSHOT) {
      await file.setInputFiles(process.env.WIND_SCREENSHOT);
      await state.filter({ hasText: /ภาพ Power Shot/ }).waitFor();
      await ocr.filter({ hasText: /267y/ }).waitFor({ timeout: 60_000 });
      assert.equal(await normal.inputValue(), '290');
      const observed = {};
      assert.equal(await page.locator('#shot [name=distance]').inputValue(), '');
      await confirmDistance();
      for (const [field, expected] of Object.entries({ distance: '224.42', elevation: '-3.41', club: '1W', wind: '1' })) {
        observed[field] = await page.locator('#ocr-' + field).innerText();
        assert.equal(await page.locator(`#shot [name=${field}]`).inputValue(), expected, observed[field]);
      }
      await page.locator('#raw').filter({ hasText: /75\.[01]°/ }).waitFor();
      console.log('Real historical Power Shot:', JSON.stringify(observed), 'Club Distance 267y', await page.locator('#raw').innerText());
    }
    async function shiftedPhoneHud(club, wind, lowerRim = false) {
      const bytes = await page.evaluate(async ({ club, wind, lowerRim }) => {
        const { drawFixture, validationCases } = await import('../validation-fixtures.mjs');
        const base = validationCases().find(item => item.id === 'standard-2796-45-3');
        const canvas = document.createElement('canvas');
        drawFixture(canvas, { ...base, hud: { x: 2385, y: 1020, radius: 112 } });
        const ctx = canvas.getContext('2d');
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = '#d2dbdc';
        ctx.fillRect(850, 1021, 1100, 12);
        ctx.fillStyle = '#246482';
        ctx.fillRect(850, 1043, 1100, 16);
        for (const [radius, color] of [[47, '#c5c6c8'], [36, '#202020']]) {
          ctx.beginPath();
          ctx.arc(298, 994, radius, 0, 2 * Math.PI);
          ctx.fillStyle = color;
          ctx.fill();
        }
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 28px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(club, 298, 1004);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#78b6f0';
        ctx.font = 'bold 31px sans-serif';
        ctx.fillText(wind + 'm', 2423, lowerRim ? 1152 : 1101);
        return canvas.toDataURL().split(',')[1];
      }, { club, wind, lowerRim });
      await file.setInputFiles({ name: 'shifted-phone-hud.png', mimeType: 'image/png', buffer: Buffer.from(bytes, 'base64') });
    }

    for (const [club, wind, lowerRim] of [['1W', '4', true], ['1W', '6'], ['1W', '7'], ['2W', '8'], ['1W', '9']]) {
      await shiftedPhoneHud(club, wind, lowerRim);
      for (const [field, expected] of Object.entries({ club, wind })) {
        const detail = page.locator('#ocr-' + field);
        await page.locator(`#ocr-${field}:is([data-state=detected],[data-state=pending],[data-state=failed])`)
          .waitFor({ timeout: 60_000 });
        const value = await page.locator(`#shot [name=${field}]`).inputValue();
        if (['2W', '7'].includes(expected) && !value) {
          assert.equal(await detail.getAttribute('data-source'), 'none');
          const state = await detail.getAttribute('data-state');
          assert.ok(state === 'failed' || state === 'pending');
          if (state === 'pending') {
            const unit = field === 'wind' ? 'm' : '';
            assert.match(await page.locator('#confirm-' + field).textContent(),new RegExp(expected + unit));
          }
          console.log('Shifted phone', field, expected, await detail.textContent());
          continue;
        }
        assert.equal(await detail.getAttribute('data-source'), 'ocr', field + ' expected ' + expected + ': ' + await detail.textContent());
        assert.equal(value, expected);
        assert.match(await detail.textContent(), /คะแนน \d+\/100/);
      }
    }

    if (process.env.OCR_SAMPLE_002) {
      await file.setInputFiles(process.env.OCR_SAMPLE_002);
      for (const [field, expected] of Object.entries({ club: '1W', wind: '6' })) {
        const detail = page.locator('#ocr-' + field);
        await detail.filter({ hasText: /Detected|Failed/ }).waitFor({ timeout: 60_000 });
        assert.equal(await detail.getAttribute('data-source'), 'ocr', field + ': ' + await detail.textContent() + ' ' + await detail.getAttribute('title'));
        assert.equal(await page.locator(`#shot [name=${field}]`).inputValue(), expected);
      }
    }

    await mode.selectOption('normal');
    await state.filter({ hasText: /เลือกเอง Normal/ }).waitFor();
    assert.equal(await shot.inputValue(), 'dunk');
    await range.fill('276');
    await page.locator('#use-displayed-distance').click();
    assert.equal(await page.locator('#shot [name=normal]').inputValue(), '276');
    await page.locator('#shot [name=wind]').fill('7');
    assert.equal(await page.locator('#ocr-wind').getAttribute('data-source'), 'manual');
    assert.match(await page.locator('#ocr-wind').textContent(), /กรอกเอง/);
    await page.locator('#shot [name=club]').selectOption('1W');
    assert.equal(await page.locator('#ocr-club').getAttribute('data-source'), 'manual');
    for (const [field, value] of Object.entries({ normal: '285', distance: '227.73', elevation: '-3.65', manual: '40.7' })) {
      await page.locator(`#shot [name=${field}]`).fill(value);
    }
    await page.locator('#calculate').click();
    await page.locator('#screenshot-result').filter({ hasText: /Spin/ }).waitFor();
    await file.setInputFiles({ name: 'blank.png', mimeType: 'image/png', buffer: Buffer.alloc(0) });
    await page.locator('#ocr-distance').filter({ hasText: /Failed/ }).waitFor();
    assert.equal(await page.locator('#shot [name=distance]').inputValue(), '227.73');
    assert.equal(await page.locator('#shot [name=elevation]').inputValue(), '-3.65');
    assert.equal(await page.locator('#shot [name=wind]').inputValue(), '7');
    assert.equal(await page.locator('#shot [name=club]').inputValue(), '1W');
    assert.equal(await page.locator('#ocr-club').getAttribute('data-source'), 'manual');
    assert.equal(await page.locator('#ocr-wind').getAttribute('data-source'), 'manual');
    assert.match(await page.locator('#ocr-wind').textContent(), /กรอกเอง.*OCR Failed.*EMPTY_FILE.*คะแนน —/);
    assert.match(await page.locator('#selected-photo').innerText(), /blank\.png/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    assert.deepEqual(ocrConsole, []);
    for (const name of ['tesseract.min.js', 'worker.min.js', 'tesseract-core-lstm.wasm.js', 'eng.traineddata']) {
      assert.ok([200, 304].includes(ocrResponses.get(name)), name + ': ' + JSON.stringify([...ocrResponses]));
    }
    console.log('OCR asset responses:', JSON.stringify([...ocrResponses]));
    console.log(`PASS ${engine.name()} · synthetic Normal / Power / Unverified and separate OCR · iPhone viewport`);
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
