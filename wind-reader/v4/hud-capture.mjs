import { agreeOnClub, locateClubBadge } from './club-badge.mjs';
import { loadScreenshot } from '../image-loader.mjs';
import { detectShotMode, hudLayout, ocrFields, parseHudOcr, pixelBounds } from './shot-hud.mjs';

const assets = new URL('./ocr-assets/', import.meta.url);
let workerPromise;
let queue = Promise.resolve();

function ocrWorker() {
  return workerPromise ??= (async () => {
    if (!globalThis.Tesseract) await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL('tesseract.min.js', assets).href;
      script.onload = resolve;
      script.onerror = () => reject(new Error('OCR_SCRIPT_LOAD'));
      document.head.append(script);
    });
    return globalThis.Tesseract.createWorker('eng', 1, {
      workerPath: new URL('worker.min.js', assets).href,
      corePath: new URL('tesseract-core-lstm.wasm.js', assets).href,
      langPath: assets.href,
      gzip: false,
    });
  })().catch(error => { workerPromise = null; throw error; });
}

function textCrop(image, roi, ink, field, options = {}) {
  const { x, y, width, height } = pixelBounds(roi, image.naturalWidth, image.naturalHeight);
  const padding = 18;
  const scale = options.scale ?? (field === 'range' ? 3 : 4);
  const canvas = document.createElement('canvas');
  canvas.width = width * scale + padding * 2;
  canvas.height = height * scale + padding * 2;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = options.smooth ?? field !== 'elevation';
  ctx.drawImage(image, x, y, width, height, padding, padding, width * scale, height * scale);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = pixels;
  const whiteThreshold = options.threshold ?? (field === 'range' ? 180 : field === 'elevation' ? 175 : 185);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const color = ink === 'red' ? r > 135 && r > 1.5 * g && r > 1.3 * b
      : Math.min(r, g, b) > whiteThreshold;
    const isGlyph = data[i + 3] > 128 && color;
    data[i] = data[i + 1] = data[i + 2] = isGlyph ? 0 : 255;
    data[i + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

async function recognizeField(worker, image, layout, field, { whitelist, ink }) {
  const run = async ({ roi = layout[field], psm = '7', chars = whitelist, ...options } = {}) => {
    await worker.setParameters({ tessedit_char_whitelist: chars, tessedit_pageseg_mode: psm });
    const { data } = await worker.recognize(textCrop(image, roi, ink, field, options));
    return data;
  };
  const first = await run();
  const result = parseHudOcr(field, first.text, first.confidence);
  if (result.value !== null) return result;
  if (field === 'club') {
    const hint = pixelBounds(layout.club, image.naturalWidth, image.naturalHeight);
    const extraX = Math.round(hint.width * .75), extraY = Math.round(hint.height * .82);
    const x = Math.max(0, hint.x - extraX), y = Math.max(0, hint.y - extraY);
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(image.naturalWidth - x, hint.x + hint.width + extraX - x);
    canvas.height = Math.min(image.naturalHeight - y, hint.y + hint.height + extraY - y);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, x, y, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    const inner = locateClubBadge(ctx.getImageData(0, 0, canvas.width, canvas.height),
      { ...hint, x: hint.x - x, y: hint.y - y });
    const badge = inner?.map((fraction, index) => index % 2
      ? (y + fraction * canvas.height) / image.naturalHeight : (x + fraction * canvas.width) / image.naturalWidth);
    const samples = [first, await run({ threshold: 195, smooth: false, psm: '8' }),
      await run({ threshold: 215, smooth: true, psm: '8' })];
    if (badge) {
      samples.push(await run({ roi: badge, threshold: 170, smooth: false, psm: '8' }),
        await run({ roi: badge, threshold: 210, smooth: true, psm: '7' }));
    }
    const supported = agreeOnClub(samples);
    if (supported.value !== null) return supported;
    return { ...result, reason: supported.reason === 'OCR_CLUB_CONFLICT' ? supported.reason : result.reason };
  }
  if (field === 'wind' && layout.windDigit) {
    const options = { roi: layout.windDigit, threshold: 175, psm: '8', chars: '0123456789' };
    const digit = await run({ ...options, smooth: false });
    const reading = parseHudOcr(field, digit.text, digit.confidence);
    if (reading.value !== null) {
      const label = first.text.trim().toLowerCase();
      if (label === reading.value + 'm') return { ...reading, consensus: true };
      // Ring highlights can obscure the suffix on WebKit. Cross-check the digit using
      // another sampling method and refuse to replace a conflicting complete label.
      if (!/^\d\s*m?$/.test(label)) {
        const alternate = await run({ ...options, smooth: true, scale: 3 });
        const other = parseHudOcr(field, alternate.text, alternate.confidence);
        if (reading.value === other.value) return { ...reading,
          confidence: Math.min(reading.confidence, other.confidence), consensus: true };
      }
    }
  }
  return result;
}

export async function inspectShotHud(file, onMode, onField, stillCurrent = () => true) {
  const loaded = await loadScreenshot(file, () => {});
  try {
    const image = loaded.image;
    const layout = hudLayout(image.naturalWidth, image.naturalHeight);
    if (!layout) {
      onMode({ mode: null, reason: 'Unsupported HUD layout' });
      for (const field of Object.keys(ocrFields)) onField(field, { value: null, reason: 'OCR_UNSUPPORTED_LAYOUT' });
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = Math.round(canvas.width / (image.naturalWidth / image.naturalHeight));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    onMode(detectShotMode(ctx.getImageData(0, 0, canvas.width, canvas.height)));
    const read = queue.then(async () => {
      if (!stillCurrent()) return;
      let worker;
      try {
        worker = await ocrWorker();
      } catch (error) {
        console.warn('OCR_WORKER_INIT', error);
        for (const field of Object.keys(ocrFields)) onField(field, { value: null, reason: 'OCR_WORKER_INIT' });
        return;
      }
      for (const [field, { whitelist, ink }] of Object.entries(ocrFields)) {
        if (!stillCurrent()) break;
        try {
          onField(field, await recognizeField(worker, image, layout, field, { whitelist, ink }));
        } catch (error) {
          console.warn('OCR_FIELD_FAILED', field, error);
          onField(field, { value: null, reason: 'OCR_FIELD_FAILED' });
        }
      }
    });
    queue = read.catch(() => {});
    await read;
  } finally {
    loaded.dispose();
  }
}
