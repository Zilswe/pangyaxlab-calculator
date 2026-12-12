import { loadScreenshot } from '../image-loader.mjs';
import { detectShotMode, hudLayout, parseClubDistance, pixelBounds } from './shot-hud.mjs';

const assets = new URL('./ocr-assets/', import.meta.url);
let workerPromise;
let queue = Promise.resolve();

function ocrWorker() {
  return workerPromise ??= (async () => {
    if (!globalThis.Tesseract) await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL('tesseract.min.js', assets).href;
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    const worker = await globalThis.Tesseract.createWorker('eng', 1, {
      workerPath: new URL('worker.min.js', assets).href,
      corePath: new URL('tesseract-core-lstm.wasm.js', assets).href,
      langPath: assets.href,
      gzip: false,
    });
    await worker.setParameters({ tessedit_char_whitelist: '0123456789yY', tessedit_pageseg_mode: '7' });
    return worker;
  })().catch(error => { workerPromise = null; throw error; });
}

function rangeImage(image, roi) {
  const { x, y, width, height } = pixelBounds(roi, image.naturalWidth, image.naturalHeight);
  const padding = 15;
  const canvas = document.createElement('canvas');
  canvas.width = width * 3 + padding * 2;
  canvas.height = height * 3 + padding * 2;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, x, y, width, height, padding, padding, width * 3, height * 3);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    const isGlyph = data[i + 3] > 128 && Math.min(data[i], data[i + 1], data[i + 2]) > 180;
    data[i] = data[i + 1] = data[i + 2] = isGlyph ? 0 : 255;
    data[i + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

export async function inspectShotHud(file, onMode, stillCurrent = () => true) {
  const loaded = await loadScreenshot(file, () => {});
  try {
    const image = loaded.image;
    const layout = hudLayout(image.naturalWidth, image.naturalHeight);
    if (!layout) {
      onMode({ mode: null, reason: 'Unsupported HUD layout' });
      return { distance: null, confidence: null };
    }
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = Math.round(canvas.width / (image.naturalWidth / image.naturalHeight));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    onMode(detectShotMode(ctx.getImageData(0, 0, canvas.width, canvas.height)));
    const target = rangeImage(image, layout.range);
    const read = queue.then(async () => {
      if (!stillCurrent()) return { distance: null, confidence: null };
      const result = await (await ocrWorker()).recognize(target);
      const { text, confidence } = result.data;
      return { distance: parseClubDistance(text, confidence), confidence };
    });
    queue = read.catch(() => {});
    return await read;
  } finally {
    loaded.dispose();
  }
}
