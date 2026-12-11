import { detectArrow } from './vision.mjs';

// Experimental ROI from the user-provided 1895 × 1067 research fixture.
// No coordinate or text here is an observed shot result.
export const REGIONS = Object.freeze({
  distance: { x:46.43799, y:11.43393, w:7.12401, h:4.02999, filter:'red', whitelist:'0123456789.-', psm:'7' },
  elevation: { x:50.65963, y:8.43486, w:5.27704, h:3.28022, filter:'white', whitelist:'0123456789.-', psm:'7' },
  windSpeed: { x:96.62269, y:91.09653, w:0.84433, h:2.53046, filter:'white', whitelist:'0123456789', psm:'8' },
  club: { x:0.79156, y:77.78819, w:3.95778, h:5.15464, filter:'white', whitelist:'0123456789WwIiPpSs', psm:'7' },
  spin: { x:3.32454, y:96.71978, w:1.05541, h:2.90534, filter:'white', whitelist:'0123456789', psm:'8' },
  curve: { x:8.28496, y:96.53233, w:1.10818, h:3.28022, filter:'white', whitelist:'0123456789', psm:'8' },
  windAngle: { x:91.71504, y:81.25586, w:7.86280, h:13.87067, filter:'arrow' },
});

export async function analyzeFixture(bitmap, workerFactory, progress = () => {}) {
  if (!bitmap || bitmap.width * bitmap.height > 40000000) throw new Error('invalid image');
  const worker = await workerFactory();
  const source = document.createElement('canvas');
  source.width = bitmap.width; source.height = bitmap.height;
  source.getContext('2d').drawImage(bitmap, 0, 0);
  const observations = {};
  try {
    for (const [field, roi] of Object.entries(REGIONS)) {
      progress(field);
      const x = Math.round(roi.x / 100 * source.width);
      const y = Math.round(roi.y / 100 * source.height);
      const right = Math.round((roi.x + roi.w) / 100 * source.width);
      const bottom = Math.round((roi.y + roi.h) / 100 * source.height);
      const crop = document.createElement('canvas');
      crop.width = Math.max(1, right - x); crop.height = Math.max(1, bottom - y);
      const ctx = crop.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(source, x, y, crop.width, crop.height, 0, 0, crop.width, crop.height);
      if (roi.filter === 'arrow') {
        const arrow = detectArrow(ctx.getImageData(0, 0, crop.width, crop.height));
        observations[field] = { raw: arrow ? arrow.imageDegrees.toFixed(1) + '° ภาพ' : '', confidence: null, origin: 'fixture-cv' };
        continue;
      }
      const target = document.createElement('canvas');
      target.width = crop.width * 4; target.height = crop.height * 4;
      const targetContext = target.getContext('2d', { willReadFrequently: true });
      targetContext.imageSmoothingEnabled = false;
      targetContext.drawImage(crop, 0, 0, target.width, target.height);
      const pixels = targetContext.getImageData(0, 0, target.width, target.height);
      for (let i = 0; i < pixels.data.length; i += 4) {
        const [red, green, blue] = pixels.data.subarray(i, i + 3);
        const selected = roi.filter === 'white' ? red > 180 && green > 180 && blue > 180
          : red > 140 && red > green * 1.35 && red > blue * 1.35;
        const value = selected ? 0 : 255;
        pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
        pixels.data[i + 3] = 255;
      }
      targetContext.putImageData(pixels, 0, 0);
      await worker.setParameters({ tessedit_char_whitelist: roi.whitelist, tessedit_pageseg_mode: roi.psm });
      const result = await worker.recognize(target);
      observations[field] = { raw: result.data.text.trim(), confidence: result.data.confidence, origin: 'fixture-ocr' };
    }
    return observations;
  } finally {
    await worker.terminate();
  }
}
