const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium, webkit } = require('playwright');

// Run against a static server rooted at the selected build's docs directory.
// V619_FILES is a JSON map of six fixture labels to local originals in capture order.
const [engine, stage, origin] = process.argv.slice(2);
const candidate = stage === 'candidate';
const fixtures = Object.entries(JSON.parse(process.env.V619_FILES));
assert.equal(fixtures.length, 6);
assert.ok(['chromium', 'webkit'].includes(engine));
assert.ok(['baseline', 'candidate'].includes(stage));

async function main() {
  const browser = engine === 'chromium'
    ? await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] })
    : await webkit.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true });
    await page.addInitScript(() => {
      const NativeWorker = window.Worker;
      window.ocrWorkerCount = 0;
      window.Worker = class extends NativeWorker {
        constructor(...args) {
          super(...args);
          window.ocrWorkerCount++;
        }
      };
    });
    const metadata = new URL('wind-reader/v5/build-info.json', origin);
    await page.goto(metadata.href);
    const moduleUrl = new URL('wind-reader/v4/hud-capture.mjs', origin).href;

    for (let i = 0; i < 18; i++) {
      const [name, path] = fixtures[i % fixtures.length];
      const bytes = fs.readFileSync(path).toString('base64');
      const result = await page.evaluate(async ({ name, bytes, candidate, moduleUrl }) => {
        const { inspectShotHud } = await import(moduleUrl);
        const file = new File([Uint8Array.from(atob(bytes), char => char.charCodeAt(0))], name + '.png', { type: 'image/png' });
        const fields = {};
        let stats;
        const start = performance.now();
        await inspectShotHud(file, () => {}, (key, value) => {
          fields[key] = { ...value, ms: performance.now() - start };
        }, undefined, undefined, {
          elevationPunctuation: true,
          mainPowerBar: true,
          fastCapture: true,
          sessionOcr: candidate,
          omitMode: candidate,
          onStats: value => { stats = value; },
        });
        return { name, ms: performance.now() - start, fields, stats, workers: window.ocrWorkerCount };
      }, { name, bytes, candidate, moduleUrl });
      assert.equal(Object.keys(result.fields).length, 5);
      assert.equal(result.workers, 1);
      console.log(JSON.stringify({ i, ...result }));
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
