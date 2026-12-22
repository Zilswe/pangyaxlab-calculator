const assert = require('node:assert/strict');
const {webkit} = require('playwright');
(async () => {
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage({viewport: {width: 430, height: 932}});
    await page.goto(process.env.TEST_URL);
    const result = await page.evaluate(async () => {
      const {createImageHandoff} = await import('./image-handoff.mjs');
      const input = document.createElement('input');
      input.type = 'file'; document.body.append(input);
      const names = [];
      input.addEventListener('change', () => names.push(input.files[0].name));
      const receive = createImageHandoff(input);
      const canvas = document.createElement('canvas');
      canvas.width = 430; canvas.height = 200;
      canvas.getContext('2d').fillRect(0, 0, 430, 200);
      const base64 = canvas.toDataURL('image/png').split(',')[1];
      const first = await receive({base64});
      const second = await receive({base64});
      let invalid;
      try { await receive({base64: btoa('not a PNG')}); }
      catch (error) { invalid = error.message; }
      return {first, second, names, invalid, inputs: document.querySelectorAll('input').length};
    });
    assert.equal(result.first.status, 'delivered');
    assert.equal(result.first.width, 430);
    assert.equal(result.second.height, 200);
    assert.deepEqual(result.names, ['native-capture.png', 'native-capture.png']);
    assert.equal(result.inputs, 1);
    assert.equal(result.invalid, 'INVALID_PNG');
    console.log(JSON.stringify(result));
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});
