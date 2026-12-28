import {cropKey,recognitionKey,readCachedPass,rememberPass,setRecognitionMode,probeNumericTemplates} from './hud-session-ocr.mjs?v=6.1.9';
import { agreeOnClub, locateClubBadge } from './club-badge.mjs';
import { loadScreenshot } from '../image-loader.mjs';
import { locateScreenshot } from '../screenshot-analysis.mjs';
import { corroborateRangeDigits, corroborateWindDigit, detectShotMode, detectMainPowerBar, resolveHudLayout, hudLayout, ocrFields, normalizeElevationOcr, parseHudOcr, pinLabelRegions, pixelBounds, resolveRangeEvidence, resolveWindLabels,
  reviewCandidate, summarizeWindFailure, validateCriticalPasses } from './shot-hud.mjs?v=6.1.9';
import { sha256 } from './ocr-fingerprint.mjs';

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

// Warm the same resident worker used by the fallback queue.
export function warmHudOcr() { return ocrWorker(); }

function removeEdgeInk(data, width, height, pad) {
  const stack = [];
  const visit = (x, y) => {
    if (x < pad || x >= width - pad || y < pad || y >= height - pad) return;
    const index = (y * width + x) * 4;
    if (data[index] !== 0) return;
    data[index] = data[index + 1] = data[index + 2] = 255;
    stack.push([x, y]);
  };
  for (let x = pad; x < width - pad; x++) {
    visit(x, pad);
    visit(x, height - pad - 1);
  }
  for (let y = pad; y < height - pad; y++) {
    visit(pad, y);
    visit(width - pad - 1, y);
  }
  while (stack.length) {
    const [x, y] = stack.pop();
    visit(x - 1, y); visit(x + 1, y); visit(x, y - 1); visit(x, y + 1);
  }
}

function leadingWindGlyph(canvas, pixels, pad) {
  const { data, width, height } = pixels;
  const cropWidth = width - 2 * pad, cropHeight = height - 2 * pad;
  let left = -1, right = -1, top = height, bottom = 0;
  for (let x = pad; x < width - pad; x++) {
    let first = height, last = 0;
    for (let y = pad; y < height - pad; y++) {
      if (data[(y * width + x) * 4] !== 0) continue;
      first = Math.min(first, y);
      last = y;
    }
    if (first === height) {
      if (left !== -1) break;
      continue;
    }
    if (left === -1) left = x;
    right = x;
    top = Math.min(top, first);
    bottom = Math.max(bottom, last);
  }
  const glyphWidth = right - left + 1, glyphHeight = bottom - top + 1;
  // A suffix by itself must not qualify. The first glyph starts on the left
  // half of the compass-relative label crop and spans a plausible digit height.
  if (left < 0 || left - pad >= cropWidth * .50 || glyphWidth < cropWidth * .04 ||
      glyphWidth > cropWidth * .48 || glyphHeight < cropHeight * .25) return null;
  const targetHeight = 96;
  const targetWidth = Math.round(glyphWidth * targetHeight / glyphHeight);
  const result = Object.assign(document.createElement('canvas'), {
    width: targetWidth + 2 * pad, height: targetHeight + 2 * pad,
  });
  const ctx = result.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, result.width, result.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, left, top, glyphWidth, glyphHeight, pad, pad, targetWidth, targetHeight);
  return result;
}

function splitElevationLabel(canvas, pixels, pad, part, wind = false) {
  const {data,width,height} = pixels;
  const spans = [];
  let start = null;
  for (let x = pad; x <= width - pad; x++) {
    let ink = false;
    if (x < width - pad) for (let y = pad; y < height - pad && !ink; y++) {
      ink = data[(y * width + x) * 4] === 0;
    }
    if (ink && start === null) start = x;
    if (!ink && start !== null) {
      spans.push([start,x]);
      start = null;
    }
  }
  if (wind ? spans.length !== 2 : spans.length < 5) return null;
  const [left] = spans[0];
  const [unitLeft,right] = spans.at(-1);
  const previous = spans.at(-2)[1];
  const lineWidth = right - left;
  const unitWidth = (right - unitLeft) / lineWidth;
  if (unitWidth < (wind ? .35 : .10) || unitWidth > (wind ? .8 : .32) || unitLeft - previous < lineWidth * .025) return null;
  const x0 = part === 'unit' ? unitLeft : left;
  const x1 = part === 'unit' ? right : previous;
  const isolated = Object.assign(document.createElement('canvas'), {
    width: x1 - x0 + 2 * pad, height,
  });
  const ctx = isolated.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,isolated.width,height);
  ctx.drawImage(canvas,x0,0,x1-x0,height,pad,0,x1-x0,height);
  return isolated;
}

function textCrop(image, roi, ink, field, options = {}) {
  const { x, y, width, height } = pixelBounds(roi, image.naturalWidth, image.naturalHeight);
  if (x < 0 || y < 0 || x + width > image.naturalWidth || y + height > image.naturalHeight) {
    throw new Error('OCR_CROP_OUT_OF_BOUNDS');
  }
  const padding = options.padding ?? 18;
  const scale = options.scale ?? (field === 'range' ? 3 : 4);
  const canvas = document.createElement('canvas');
  canvas.width = width * scale + padding * 2;
  canvas.height = height * scale + padding * 2;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (options.rawColor && options.padding) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingEnabled = options.smooth ?? field !== 'elevation';
  ctx.drawImage(image, x, y, width, height, padding, padding, width * scale, height * scale);
  // Preserve the original coloured glyphs for a fallback Tesseract pass.
  // Some Pangya HUD labels have cyan interiors and dark outlines; binary
  // thresholding can erase the digit even when it is visible to the player.
  if (options.rawColor) return canvas;
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = pixels;
  const whiteThreshold = options.threshold ?? (field === 'range' ? 180 : field === 'elevation' ? 175 : 185);
  let inkPixels = 0;
  let left = canvas.width, top = canvas.height, right = -1, bottom = -1;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const color = ink === 'red' ? options.core
      ? r > 155 && r - g >= 70 && r - b >= 55
      : r > 135 && r > 1.5 * g && r > 1.3 * b
      : Math.min(r, g, b) > whiteThreshold;
    // The speed label can have blue/cyan ink. A separate pass rejects the
    // silver ring and the dark blue arrow by requiring a bright blue tint.
    const cyan = g >= whiteThreshold && b >= g && b - r >= (options.cyanDelta ?? 30) && b - g <= 105;
    const isGlyph = data[i + 3] > 128 && (options.cyan ? cyan : color);
    inkPixels += Number(isGlyph);
    if (isGlyph && options.trim) {
      const pixel = i / 4;
      const px = pixel % canvas.width, py = Math.floor(pixel / canvas.width);
      left = Math.min(left, px);
      right = Math.max(right, px);
      top = Math.min(top, py);
      bottom = Math.max(bottom, py);
    }
    data[i] = data[i + 1] = data[i + 2] = isGlyph ? 0 : 255;
    data[i + 3] = 255;
  }
  if (options.removeEdgeInk) {
    removeEdgeInk(data, canvas.width, canvas.height, padding);
    if (!data.some((value, index) => index % 4 === 0 && value === 0)) return null;
  }
  if (!inkPixels) return null;
  ctx.putImageData(pixels, 0, 0);
  if (options.leadingDigit) return leadingWindGlyph(canvas, pixels, padding);
  if (options.elevationPart) return splitElevationLabel(canvas, pixels, padding, options.elevationPart);
  if (options.windPart) return splitElevationLabel(canvas, pixels, padding, options.windPart, true);
  if (!options.trim) return canvas;

  const widthGlyphs = right - left + 1, heightGlyphs = bottom - top + 1;
  const cropped = document.createElement('canvas');
  cropped.width = widthGlyphs + 2 * padding;
  cropped.height = heightGlyphs + 2 * padding;
  const trimmed = cropped.getContext('2d');
  trimmed.fillStyle = '#fff';
  trimmed.fillRect(0, 0, cropped.width, cropped.height);
  trimmed.drawImage(canvas, left, top, widthGlyphs, heightGlyphs, padding, padding, widthGlyphs, heightGlyphs);
  return cropped;
}

async function recognizeField(worker, image, layout, field, { whitelist, ink }, getCompass, onAttempt, pinRegions, elevationPunctuation, includeImages = true, session) {
  let windFingerprintRecorded = false;
  const run = async ({ roi = layout[field], psm = '7', chars = whitelist, ...options } = {}) => {
    const current=()=>{ if(session&&!session.current())throw Error('OCR_SUPERSEDED'); };
    current();
    const key=session ? await cropKey(image,roi,{field,ink,psm,chars,options,elevationPunctuation}) : null;
    current();
    let reading=readCachedPass(key), crop;
    const sourceHit=Boolean(reading);
    if(reading) session.hits++;
    else {
      crop=textCrop(image,roi,ink,field,options);
      reading={text:'',confidence:0};
      if(crop) {
        const prepared=session ? await recognitionKey(crop,{field,psm,chars,elevationPunctuation}) : null;
        current();
        const cached=readCachedPass(prepared);
        if(cached) {
          reading=cached;
          session.hits++;
        } else {
          await setRecognitionMode(worker,chars,psm,Boolean(session));
          current();
          const {data}=await worker.recognize(crop);
          if(session)session.recognitions++;
          reading=field==='elevation'&&elevationPunctuation
            ? {...data,text:normalizeElevationOcr(data.text)} : data;
          rememberPass(prepared,reading);
        }
        rememberPass(key,reading);
      }
    }
    const bounds = pixelBounds(roi, image.naturalWidth, image.naturalHeight);
    let originalCrop, pixelSha256;
    if (onAttempt && includeImages) {
      const original = Object.assign(document.createElement('canvas'), { width: bounds.width, height: bounds.height });
      const ctx = original.getContext('2d');
      ctx.drawImage(image, bounds.x, bounds.y, bounds.width, bounds.height, 0, 0, bounds.width, bounds.height);
      if (field === 'wind' && !windFingerprintRecorded) {
        windFingerprintRecorded = true;
        pixelSha256 = await sha256(ctx.getImageData(0, 0, bounds.width, bounds.height).data);
      }
      originalCrop = original.toDataURL('image/png');
    }
    onAttempt?.({
      field, layout: layout.name, roi, psm, chars, options,
      pixels: bounds, originalCrop, maskEmpty: !crop && !sourceHit, pixelSha256,
      parsed: parseHudOcr(field, reading.text, reading.confidence),
      crop: includeImages ? crop?.toDataURL('image/png') ?? null : null,
    });
    return reading;
  };
  const first = await run();
  if (field === 'range') {
    const primary = parseHudOcr(field, first.text, first.confidence);
    // Cross-check the club-range label with the original pixels before
    // accepting it. Keep the existing gauge conflict protection.
    const originalRange = await run({ rawColor: true, psm: '7', scale: 5, smooth: false });
    const originalParsed = parseHudOcr(field, originalRange.text, originalRange.confidence);
    if (!layout.rangeGauge) return primary;
    const readGauge = async options => {
      const row = await run({ roi: layout.rangeGauge, ...options });
      return parseHudOcr(field, row.text, row.confidence);
    };
    const gauge = await readGauge({ threshold: 170, trim: true });
    const firstEvidence = resolveRangeEvidence(primary, originalParsed, gauge);
    if (firstEvidence.reason === 'OCR_RANGE_CONFLICT' || (firstEvidence.value !== null && gauge.value !== null)) return firstEvidence;
    const badge = await run({ threshold: 165, trim: true, smooth: false, scale: 5, psm: '8' });
    const alternate = parseHudOcr(field, badge.text, badge.confidence);
    const evidence = resolveRangeEvidence(primary, originalParsed, gauge, alternate);
    if (evidence.reason === 'OCR_RANGE_CONFLICT' || evidence.value !== null) return evidence;
    if (alternate.value !== null && (primary.value !== null || gauge.value !== null)) {
      return resolveRangeEvidence(alternate, originalParsed, gauge);
    }
    if (gauge.value !== null) {
      const repeat = await readGauge({ threshold: 195, smooth: false, trim: true, scale: 4 });
      const verified = resolveRangeEvidence(primary, originalParsed, gauge, alternate, repeat);
      if (verified.value !== null || verified.reason === 'OCR_RANGE_CONFLICT') return verified;
    }
    // The dark outline encloses the near-white fill above the club badge.
    // At the gauge, omit the trailing unit and clear the bright frame.
    const bright = await run({ threshold: 230, padding: 35, scale: 4, smooth: false });
    const brightLabel = parseHudOcr(field, bright.text, bright.confidence);
    if (brightLabel.value !== null) {
      if (gauge.value !== null && gauge.value !== brightLabel.value) {
        return { ...brightLabel, value: null, reason: 'OCR_RANGE_CONFLICT' };
      }
      const [left, top, right, bottom] = layout.rangeGauge;
      const w = right - left, h = bottom - top;
      const digits = await readGauge({ roi: [left + .08 * w, top + .16 * h, left + .72 * w, top + .85 * h],
        chars: '0123456789', threshold: 225, padding: 35, scale: 4, smooth: false, removeEdgeInk: true });
      const verified = corroborateRangeDigits(brightLabel, digits);
      if (verified) return verified;
    }
    // Snow or sky connected to the badge crop edges can mask white digits.
    // Require the isolated label to agree with a second reading, including the unit.
    const clean = await run({ removeEdgeInk: true, threshold: 175 });
    const sharp = await run({ removeEdgeInk: true, threshold: 205, smooth: false });
    const readings = [originalParsed, gauge, alternate, brightLabel,
      ...[clean, sharp].map(row => parseHudOcr(field, row.text, row.confidence))].filter(r => r.value !== null);
    if (new Set(readings.map(r => r.value)).size > 1) return { ...primary, reason: 'OCR_RANGE_CONFLICT' };
    const labels = readings.filter(r => /y$/i.test(r.raw));
    if (labels.length >= 2) return { ...labels[0], consensus: true, confidence: Math.min(...labels.map(r => r.confidence)) };
    return primary;
  }
  if (field === 'distance' || field === 'elevation') {
    const alternate = await run({ core: field === 'distance', trim: true,
      smooth: false, scale: 5, threshold: 175 });
    const checked = validateCriticalPasses(field, [first, alternate]);
    if (checked.reason === 'OCR_CRITICAL_CONFLICT' || (field === 'elevation' && checked.value !== null)) return checked;
    // Another scan can clarify faint punctuation without overruling a conflict.
    const third = await run({ trim: true, smooth: true, scale: 3, threshold: 180, psm: field === 'distance' ? '7' : '8' });
    const passes = [first, alternate, third];
    const result = validateCriticalPasses(field, passes);
    if (result.reason === 'OCR_CRITICAL_CONFLICT') return result;
    if (field === 'elevation' && result.reason === 'OCR_ELEVATION_UNCERTAIN') {
      // Enlarging the lowercase unit can split it into multiple characters.
      for (const threshold of [175, 210]) {
        passes.push(await run({ chars: '0123456789.-+m', scale: 1, trim: true, threshold }));
      }
    }
    let verified = validateCriticalPasses(field, passes);
    if (field === 'elevation' && elevationPunctuation && verified.reason === 'OCR_ELEVATION_UNCERTAIN') {
      const [left,top,right,bottom] = pinRegions?.elevation ?? layout.elevation;
      const roi = [Math.max(0,left-.006),top,right,bottom];
      const chars = '0123456789.,-+mM';
      passes.push(await run({roi,chars,trim:true,smooth:false,scale:4}),
        await run({roi,chars,rawColor:true,padding:25,smooth:true,scale:3}));
      verified = validateCriticalPasses(field, passes);
    }
    if (verified.reason === 'OCR_CRITICAL_CONFLICT' || !pinRegions ||
        (verified.value !== null && (field === 'elevation' || /y$/i.test(verified.raw)))) return verified;

    // The pin labels can move together. Use the detected red line to recover
    // clipped signs or units, and retain credible disagreements across crops.
    const roi = pinRegions[field];
    passes.push(await run({ roi, trim: true, smooth: false, scale: 4 }),
      await run({ roi, rawColor: true, padding: 25, smooth: true, scale: 3 }));
    const shifted = validateCriticalPasses(field, passes);
    if (field !== 'elevation' || shifted.reason !== 'OCR_ELEVATION_UNCERTAIN') return shifted;

    // Segment a clearly separated unit. Keep the height only when independent
    // number reads agree and the suffix itself is recognized as metres.
    const unitOptions = { roi, elevationPart: 'unit', chars: 'mM', psm: '10' };
    let unit = await run({ ...unitOptions, scale: 4 });
    if (unit.confidence < 70 || !/^m$/i.test(unit.text.trim())) {
      unit = await run({ ...unitOptions, scale: 2, smooth: true, threshold: 195 });
    }
    if (unit.confidence < 70 || !/^m$/i.test(unit.text.trim())) return shifted;
    const digits = { roi, elevationPart: 'number', chars: '0123456789.-+', smooth: true };
    const split = [];
    for (const [scale, psm] of [[5, '8'], [3, '7'], [2, '7']]) {
      const number = await run({ ...digits, scale, psm });
      const text = number.text.trim();
      if (number.confidence >= 70 && /^[+-]?\d{1,2}\.\d{2}$/.test(text)) {
        split.push({ text: text + 'm', confidence: Math.min(number.confidence, unit.confidence) });
      }
    }
    if (split.length < 2) return shifted;
    return validateCriticalPasses(field, [...passes, ...split]);
  }
  const parsed = parseHudOcr(field, first.text, first.confidence);
  const result = field === 'wind' && parsed.value !== null && !/^\d\s*m$/i.test(parsed.raw)
    ? { ...parsed, value: null, reason: 'OCR_WIND_NO_CONSENSUS' } : parsed;
  if (result.value !== null && !(field === 'wind' && layout.whiteWindLabel)) return result;
  if (field === 'club') {
    const hint = pixelBounds(layout.club, image.naturalWidth, image.naturalHeight);
    const extraX = Math.round(hint.width * 1.15), extraY = Math.round(hint.height * 1.4);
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
    const badgeSamples = badge ? [
      await run({ roi: badge, threshold: 170, smooth: false, psm: '8' }),
      await run({ roi: badge, threshold: 200, smooth: true, psm: '7' }),
      await run({ roi: badge, threshold: 190, smooth: true, scale: 5, psm: '7' }),
    ] : [];
    let supported = agreeOnClub([...samples, ...badgeSamples]);
    if (badge && supported.reason === 'OCR_CLUB_INSUFFICIENT' &&
        !badgeSamples.some(sample => parseHudOcr(field, sample.text, sample.confidence).value !== null)) {
      // Remove blank margins of the geometry-backed crop before single-line OCR.
      badgeSamples.push(await run({ roi: badge, threshold: 180, trim: true, scale: 5, psm: '7' }));
      supported = agreeOnClub([...samples, ...badgeSamples]);
    }
    samples.push(...badgeSamples);
    if (supported.value !== null) return supported;
    if (supported.reason === 'OCR_CLUB_CONFLICT') {
      if (badge) {
        // Recheck the localized badge with the original color and trimmed mask.
        // A low-confidence vote cannot veto agreement across these crops.
        const raw = { roi: badge, rawColor: true, psm: '7', padding: 35, scale: 5 };
        const color = [await run({ ...raw, smooth: false }), await run({ ...raw, smooth: true })];
        const trimmed = await run({ roi: badge, threshold: 180, trim: true, scale: 5, psm: '7' });
        const verified = agreeOnClub([...badgeSamples, trimmed, ...color].filter(sample => sample.confidence >= 70));
        const all = agreeOnClub([...samples, trimmed, ...color].filter(sample => sample.confidence >= 70));
        if (verified.value !== null && all.value === verified.value) {
          return { ...verified, evidence: 'club-badge-recheck' };
        }
      }
      return { ...strongestFailure(samples, result), reason: supported.reason };
    }
    // Once the rim localizes the badge, accept an exact reading at the same
    // confidence threshold as for the original crop.
    for (const sample of badgeSamples) {
      const candidate = parseHudOcr(field, sample.text, sample.confidence);
      if (candidate.value !== null) return candidate;
    }
    if (badge) {
      // The single-line original retains the thin stroke of the club digit
      // and its separation from W, which the binary mask can distort.
      const options = { roi: badge, rawColor: true, padding: 35, scale: 5 };
      const color = [await run({ ...options, smooth: false }), await run({ ...options, smooth: true })];
      const combined = agreeOnClub([...samples, ...color]);
      if (combined.reason === 'OCR_CLUB_CONFLICT') return { ...strongestFailure([...samples, ...color], result), reason: combined.reason };
      const verified = agreeOnClub(color);
      if (verified.value !== null) return { ...verified, evidence: 'club-badge-original' };
      samples.push(...color);
    }
    const failure = strongestFailure(samples, result);
    return failure.raw ? { ...failure, reason: 'OCR_CLUB_INSUFFICIENT' } : failure;
  }
  if (field !== 'wind') return result;

  const label = first.text.trim().toLowerCase().replace(/[^\S\r\n]+/g, '');
  const attempts = [first];
  if (layout.whiteWindLabel) {
    // The white label crosses the light rim. Remove ink touching the crop
    // boundary and require agreement on a complete digit-plus-unit label.
    const clean = {trim:true,removeEdgeInk:true,scale:3};
    const white = [await run({...clean,threshold:218,smooth:false}),
      await run({...clean,threshold:235,smooth:true,psm:'8'})];
    const verified = resolveWindLabels(result.value === null ? '' : label,white);
    if (verified.value !== null || verified.reason === 'OCR_WIND_CONFLICT') return verified;
    const split = {removeEdgeInk:true,threshold:235,smooth:true};
    const unit = await run({...split,windPart:'unit',chars:'mM',psm:'8',scale:2});
    if (unit.confidence >= 70 && /^m$/i.test(unit.text.trim())) {
      const labels = [];
      const supportingGlyphs = [];
      let strongDigit;
      for (const [scale,psm] of [[3,'8'],[4,'10'],[2,'10']]) {
        const digit = await run({...split,windPart:'number',chars:'0123456789',psm,scale});
        if (!/^\d$/.test(digit.text.trim())) continue;
        if (digit.confidence >= 60 && digit.confidence < 70) supportingGlyphs.push(digit.text.trim()+'m');
        if (digit.confidence < 70) continue;
        const combined = {text:digit.text.trim()+'m',confidence:Math.min(digit.confidence,unit.confidence)};
        if (digit.confidence >= 90) strongDigit = combined;
        labels.push(combined);
      }
      const checked = resolveWindLabels(result.value === null ? '' : label,[...white,...labels]);
      if (checked.consensus || checked.reason === 'OCR_WIND_CONFLICT') return checked;
      // Corroborate a strong digit and unit with a weaker matching reading
      // of the full label or a second crop of the digit.
      if (strongDigit && unit.confidence >= 85 &&
          (supportingGlyphs.includes(strongDigit.text) || white.some(reading =>
            reading.confidence >= 50 && reading.text.trim().toLowerCase() === strongDigit.text))) {
        return {...parseHudOcr(field,strongDigit.text,strongDigit.confidence),
          consensus:true,evidence:'white-wind-label-and-glyphs'};
      }
    }
    attempts.push(...white);
  }
  // Read the coloured original as well as the binary mask. Use the existing
  // two-pass consensus rules: a single isolated digit must not autofill wind.
  const rawLabel = await run({ rawColor: true, psm: '7', scale: 5, smooth: false });
  const rawLabelRepeat = await run({ rawColor: true, psm: '8', scale: 4, smooth: true });
  attempts.push(rawLabel, rawLabelRepeat);
  const rawResolved = resolveWindLabels(label, [rawLabel, rawLabelRepeat]);
  if (rawResolved.value !== null || rawResolved.reason === 'OCR_WIND_CONFLICT') return rawResolved;
  if (layout.windDigit) {
    const options = { roi: layout.windDigit, threshold: 175, psm: '8', chars: '0123456789' };
    const digit = await run({ ...options, smooth: false });
    attempts.push(digit);
    const reading = parseHudOcr(field, digit.text, digit.confidence);
    if (reading.value !== null) {
      if (label === reading.value + 'm') return { ...reading, consensus: true };
      if (!/^\d\s*m?$/.test(label)) {
        const alternate = await run({ ...options, smooth: true, scale: 3 });
        attempts.push(alternate);
        const other = parseHudOcr(field, alternate.text, alternate.confidence);
        if (reading.value === other.value) return { ...reading,
          confidence: Math.min(reading.confidence, other.confidence), consensus: true };
      }
    }
  }
  // The nominal phone label is useful even when the compass rim is occluded.
  const fixedColor = await run({ cyan: true, threshold: 106, trim: true, smooth: false });
  const fixedColorRepeat = await run({ cyan: true, threshold: 125, trim: true, scale: 5 });
  attempts.push(fixedColor, fixedColorRepeat);
  const fixed = resolveWindLabels(label, [fixedColor, fixedColorRepeat]);
  if (fixed.value !== null || fixed.reason === 'OCR_WIND_CONFLICT') return fixed;

  const { frame, hud } = getCompass();
  const selected = hud.selected ?? hud.ringOnly;
  if (!selected) {
    const failure = strongestFailure(attempts, result);
    return { ...failure, reason: fixed.reason ?? failure.reason };
  }
  // Locate the lower-right label from the selected ring, retaining space
  // beyond its rim for the unit. The arrow's bearing is not used in OCR.
  const { x, y, r } = selected;
  const bound = (value, size) => Math.max(0, Math.min(1, value / size));
  const roi = [bound(x + .20 * r, frame.width), bound(y + .40 * r, frame.height),
    bound(x + 1.28 * r, frame.width), bound(y + 1.07 * r, frame.height)];
  const recropped = [
    await run({ roi, psm: '7', cyan: true, threshold: 106, smooth: false }),
    await run({ roi, psm: '7', cyan: true, threshold: 125, scale: 3 }),
    await run({ roi, psm: '7', threshold: 175 }),
    await run({ roi, psm: '7', cyan: true, threshold: 112, trim: true, scale: 5 }),
  ];
  const tighter = [bound(x + .22 * r, frame.width), bound(y + .46 * r, frame.height),
    bound(x + 1.04 * r, frame.width), bound(y + .98 * r, frame.height)];
  let resolved = resolveWindLabels(label, recropped);
  if (resolved.value !== null) return resolved;
  if (resolved.reason !== 'OCR_WIND_CONFLICT') {
    // A tighter cyan crop keeps the label near the lower rim while avoiding
    // adjacent HUD elements. Keep the same confidence and conflict checks.
    recropped.push(await run({ roi: tighter, psm: '7', cyan: true, threshold: 106, scale: 5 }));
    resolved = resolveWindLabels(label, recropped);
    if (resolved.value !== null) return resolved;
  }
  if (resolved.reason !== 'OCR_WIND_CONFLICT') {
    // The label can straddle the lower rim. Restrict the additional area to
    // bright cyan and the digit-plus-unit grammar to exclude adjacent HUD text.
    const lowerRim = [bound(x + .20 * r, frame.width), bound(y + .61 * r, frame.height),
      bound(x + 1.28 * r, frame.width), bound(y + 1.52 * r, frame.height)];
    recropped.push(await run({ roi: lowerRim, psm: '7', cyan: true, threshold: 106, trim: true, scale: 4 }),
      await run({ roi: lowerRim, psm: '7', cyan: true, threshold: 125, trim: true, scale: 5, smooth: false }));
    resolved = resolveWindLabels(label, recropped);
    if (resolved.value !== null) return resolved;
  }
  if (resolved.reason === 'OCR_WIND_NO_CONSENSUS') {
    // Clear adjacent background connected to the crop boundary. The isolated
    // digit can corroborate a readable full label, but cannot replace it.
    const digit = await run({ roi: tighter, chars: '0123456789', cyan: true, cyanDelta: 60,
      threshold: 125, scale: 5, padding: 35, smooth: false, removeEdgeInk: true });
    const agreement = corroborateWindDigit([...attempts, ...recropped], digit);
    if (agreement) return agreement;
  }
  if (resolved.reason !== 'OCR_WIND_CONFLICT') {
    // Run even if all full labels fell below their automatic threshold.
    // A deterministic, digit-only crop can supply a value for review.
    const digit = await run({ roi: tighter, chars: '0123456789', psm: '10', leadingDigit: true,
      cyan: true, cyanDelta: 60, threshold: 125, scale: 1, smooth: false, removeEdgeInk: true });
    const agreement = corroborateWindDigit([...attempts, ...recropped], digit);
    if (agreement) return agreement;
  }
  if (resolved.reason !== 'OCR_WIND_CONFLICT') {
    // At smaller screenshot sizes a large enlargement thickens the cyan
    // glyphs and can join the digit to the unit or fill narrow counters.
    for (const smooth of [false, true]) {
      recropped.push(await run({ roi, cyan: true, cyanDelta: 55,
        threshold: 110, scale: 2, padding: 22, smooth, removeEdgeInk: true }));
    }
    resolved = resolveWindLabels(label, recropped);
    if (resolved.value !== null) return resolved;
  }
  if (layout.name === 'phone-landscape' && resolved.reason !== 'OCR_WIND_CONFLICT') {
    // Widen the nominal phone ROI upward and left for labels that straddle the rim.
    const [left,top,right,bottom] = layout.wind;
    const expanded = [left - .25*(right-left), top - .75*(bottom-top), right + .15*(right-left), bottom];
    for (const smooth of [true, false]) {
      recropped.push(await run({ roi: expanded, psm: '8', cyan: true, cyanDelta: 85, threshold: 110, removeEdgeInk: true, smooth }));
    }
    resolved = resolveWindLabels(label, [...attempts, ...recropped]);
    if (resolved.value !== null) return resolved;
  }
  if (resolved.reason !== 'OCR_WIND_CONFLICT') {
    // The wide 'm' can defeat whole-word OCR even with a clean mask. Verify
    // the two separated glyphs independently in the compass-localized ROI.
    const clean = { roi, cyan: true, cyanDelta: 60, threshold: 125,
      removeEdgeInk: true, smooth: false, psm: '10' };
    const unit = await run({ ...clean, windPart: 'unit', chars: 'mM', psm: '8', scale: 2 });
    if (unit.confidence >= 70 && /^m$/i.test(unit.text.trim())) {
      const digits = [];
      for (const scale of [1, 2, 3, 4]) {
        const digit = await run({ ...clean, windPart: 'number', chars: '0123456789', scale });
        if (digit.confidence >= 70 && /^\d$/.test(digit.text.trim())) {
          digits.push({ text: digit.text.trim() + 'm', confidence: Math.min(unit.confidence, digit.confidence) });
        }
      }
      if (digits.length >= 2) {
        const checked = resolveWindLabels(label, [...attempts, ...recropped, ...digits]);
        if (checked.value !== null) return { ...checked, evidence: 'compass-digit-and-unit' };
      }
    }
  }
  return { ...result, reason: resolved.reason ?? result.reason };
}

function strongestFailure(attempts, result) {
  let strongest = result;
  for (const { text, confidence } of attempts) {
    if (text.trim() && confidence > (strongest.confidence ?? 0)) {
      strongest = { ...result, confidence, raw: text.trim() };
    }
  }
  return strongest;
}
export async function inspectShotHud(file, onMode, onField, stillCurrent = () => true, onAttempt, { elevationPunctuation = false, mainPowerBar = false, loadImage = loadScreenshot, fastCapture = false, sessionOcr = false, onStats, omitMode = false } = {}) {
  const loaded = await loadImage(file, () => {});
  try {
    const image = loaded.image;
    const w=image.naturalWidth,h=image.naturalHeight;
    const width=Math.min(960,w), height=Math.max(1,Math.round(width*h/w));
    const commonLayout=loaded.layout ?? (sessionOcr&&omitMode ? hudLayout(width,height) : null);
    let pixels,frame;
    // Known V5 capture geometry only needs the small red pin-label search.
    // Other callers keep the legacy full probe used for mode/layout fallback.
    if(!commonLayout||!omitMode||commonLayout.distance[0]<.46){
      frame=commonLayout&&omitMode?{width,height}:null;
      const box=frame
        ? pixelBounds([.423,commonLayout.distance[1]-.008,.590,commonLayout.distance[3]],width,height)
        : {x:0,y:0,width,height};
      if(frame)Object.assign(frame,{x:box.x,y:box.y});
      const canvas=Object.assign(document.createElement('canvas'),{width:box.width,height:box.height});
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(image,-box.x,-box.y,width,height);
      pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    }
    let compass;
    const getCompass = () => {
      if (compass) return compass;
      const frame = document.createElement('canvas');
      const hud = locateScreenshot(image, frame, { adaptive: true, gameHud: true });
      return compass = { frame, hud };
    };
    let layout = commonLayout ?? resolveHudLayout(pixels, undefined, mainPowerBar);
    if (!layout && image.naturalWidth > image.naturalHeight) {
      const { frame, hud } = getCompass();
      if (hud.selected) layout = resolveHudLayout(pixels, {
        x: hud.selected.x / frame.width, y: hud.selected.y / frame.height,
      }, mainPowerBar);
    }
    if (!layout) {
      onMode({ mode: null, reason: 'Unsupported HUD layout' });
      for (const field of Object.keys(ocrFields)) onField(field, { value: null, reason: 'OCR_UNSUPPORTED_LAYOUT' });
      return;
    }
    if(!omitMode)onMode((mainPowerBar ? detectMainPowerBar : detectShotMode)(pixels, layout));
    const pinRegions=layout.distance[0]<.46?pinLabelRegions(pixels,layout,frame??pixels):null;
    const session=sessionOcr&&!onAttempt?{hits:0,recognitions:0,current:stillCurrent,templates:{}}:null;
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
      const fields=fastCapture ? ['club','distance','elevation','wind','range'] : Object.keys(ocrFields);
      for (const field of fields) {
        const {whitelist,ink}=ocrFields[field];
        if (!stillCurrent()) break;
        try {
          const attempts=[];
          const probe=session?probeNumericTemplates(image,layout[field],field,layout.name):null;
          const result = await recognizeField(worker, image, layout, field, { whitelist, ink }, getCompass, attempt => {
            attempts.push(attempt);
            if (stillCurrent()) onAttempt?.(attempt);
          }, pinRegions, elevationPunctuation, !fastCapture || Boolean(onAttempt),session);
          if (stillCurrent()) {
            if(probe){
              session.templates[field]={proposal:probe.proposal,accepted:result.value};
              probe.learn(result);
            }
            const outcome = field === 'wind' ? summarizeWindFailure(result, attempts) :
              { ...result, candidate: reviewCandidate(field, result, attempts) };
            const reason = outcome.value === null && attempts.length && attempts.every(attempt => attempt.maskEmpty)
              ? 'OCR_MASK_EMPTY' : outcome.reason;
            onField(field, { ...outcome, reason });
          }
        } catch (error) {
          if(error.message==='OCR_SUPERSEDED') break;
          console.warn('OCR_FIELD_FAILED', field, error);
          if (stillCurrent()) onField(field, { value: null,
            reason: error.message === 'OCR_CROP_OUT_OF_BOUNDS' ? error.message : 'OCR_FIELD_FAILED',
            processingError: error.message });
        }
      }
    });
    queue = read.catch(() => {});
    await read;
    if(session&&stillCurrent())onStats?.({hits:session.hits,recognitions:session.recognitions,templates:session.templates});
  } finally {
    loaded.dispose();
  }
}
