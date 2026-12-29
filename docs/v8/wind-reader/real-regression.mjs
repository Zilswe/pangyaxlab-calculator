import { angularError, parseReference } from './calibration.mjs';
import { loadScreenshot } from './image-loader.mjs';
import { context, locateScreenshot, outline, readCrop, recoverRingArrow, reviewBearings } from './screenshot-analysis.mjs';

export const realBaselines = [
  { id: 'Real-01', angle: 108.7, score: 82, wind: 7 },
  { id: 'Real-02', angle: 187.2, score: 98, wind: 2 },
  { id: 'Real-03', angle: 335.4, score: 78, wind: 7, note: 'Bonus ซ้อนบริเวณลูกศร' },
  { id: 'Real-04', angle: 93.8, score: 83, wind: 5 },
];
export const baselineDimensions = { width: 2796, height: 1290 };

export function createRealAnalyzer(options) {
  const frame = document.createElement('canvas');
  const crop = Object.assign(document.createElement('canvas'), { width: 250, height: 250 });
  const verifyCrop = options?.recoverRingArrow
    ? Object.assign(document.createElement('canvas'), { width: 192, height: 192 }) : null;
  const thumbnail = document.createElement('canvas');
  return async file => {
    try {
      const { image, dispose } = await (options?.loadImage ?? loadScreenshot)(file, () => {});
      try {
        const { naturalWidth: width, naturalHeight: height } = image;
        const scale = Math.min(1, 360 / Math.max(width, height));
        thumbnail.width = Math.max(1, Math.round(width * scale));
        thumbnail.height = Math.max(1, Math.round(height * scale));
        const painter = context(thumbnail);
        painter.drawImage(image, 0, 0, thumbnail.width, thumbnail.height);
        const thumb = thumbnail.toDataURL('image/jpeg', .75);
        const result = { filename: file.name, width, height, status: 'Abstained', location: 'Not located', thumb };
        try {
          const hud = locateScreenshot(image, frame, options);
          if (hud.diagnostics) result.candidates = hud.diagnostics;
          result.location = hud.selected ? 'Located' : (hud.ranked.length || hud.ringOnly) ? 'Unconfirmed candidate' : 'Not located';
          result.bounds = hud.bounds ?? null;
          result.reason = hud.reason ?? null;
          const ringOnly = options?.gameHud && hud.reason === 'HUD_ARROW' && hud.ringOnly;
          let reading;
          if (hud.selected || ringOnly) {
            reading = readCrop(image, hud.bounds, crop, hud.selected, options);
            if (ringOnly) {
              result.review = reviewBearings(reading.arrow);
              result.reviewReason = reading.reason ?? 'REVIEW_ONLY';
              const recovered = verifyCrop && recoverRingArrow(image, hud.bounds, crop, verifyCrop, reading);
              if (recovered) {
                reading = recovered;
                result.location = 'Located';
                result.arrowSource = 'native-ring-recrop';
                delete result.review;
                delete result.reviewReason;
              } else {
                reading = null;
                context(crop).drawImage(image, hud.bounds.x, hud.bounds.y, hud.bounds.size, hud.bounds.size,
                  0, 0, crop.width, crop.height);
              }
            }
          }
          if (reading) {
            result.score = Math.round(reading.score * 100);
            result.reason = reading.reason;
            if (options?.gameHud && reading.reason) result.review = reviewBearings(reading.arrow);
            if (!reading.reason) {
              const { head, tail, degrees } = reading.arrow;
              result.status = 'Returned Angle';
              result.currentAngle = degrees;
              const toOriginal = ({ x, y }) => ({
                x: hud.bounds.x + x * hud.bounds.size / crop.width,
                y: hud.bounds.y + y * hud.bounds.size / crop.height,
              });
              result.head = toOriginal(head);
              result.tail = toOriginal(tail);
              if (options?.adaptive) result.originalCrop = crop.toDataURL('image/jpeg', .86);
              outline(reading.ctx, reading.arrow);
            }
          } else if (hud.bounds && !ringOnly) {
            const { x, y, size } = hud.bounds;
            context(crop).drawImage(image, x, y, size, size, 0, 0, crop.width, crop.height);
          }
          if (hud.bounds) result.crop = crop.toDataURL('image/jpeg', .86);
          if (result.bounds) {
            const { x, y, size } = result.bounds;
            painter.strokeStyle = '#ffeb42';
            painter.lineWidth = 2;
            painter.strokeRect(x * scale, y * scale, size * scale, size * scale);
            result.thumb = thumbnail.toDataURL('image/jpeg', .75);
          }
        } catch (error) {
          result.status = 'Failed';
          result.reason = error.message;
        }
        return result;
      } finally {
        dispose();
      }
    } catch (error) {
      return { filename: file.name, status: 'Failed', location: 'Not run', reason: error.message };
    }
  };
}

export function describeRealResult(image, caseId, reference = {}) {
  const baseline = realBaselines.find(item => item.id === caseId);
  const value = parseReference(reference.angle ?? '');
  const source = reference.source?.trim();
  const verified = typeof value === 'number' && Number.isFinite(value) && Boolean(source) && reference.independent === true;
  const currentAngle = image.status === 'Returned Angle' ? image.currentAngle : null;
  return {
    filename: image.filename, caseId: baseline?.id ?? null,
    width: image.width ?? null, height: image.height ?? null,
    baselineDimensionsMatch: baseline && image.width && image.height
      ? image.width === baselineDimensions.width && image.height === baselineDimensions.height : null,
    detectionStatus: image.status, autoLocate: image.location,
    reason: image.reason ?? null, crop: image.bounds ?? null,
    head: currentAngle === null ? null : image.head ?? null, tail: currentAngle === null ? null : image.tail ?? null,
    previousAngle: baseline?.angle ?? null, currentAngle,
    regressionDifference: angularError(currentAngle, baseline?.angle),
    detectionQualityScore: image.score ?? null,
    groundTruthStatus: verified ? 'Verified' : 'Unverified',
    groundTruth: verified ? { angle: value, source, confirmation: 'User confirmed an independent image-angle reference' } : null,
    angularError: verified ? angularError(currentAngle, value) : null,
  };
}

export function realReport(rows) {
  return {
    version: '3.3', kind: 'real-screenshot-regression', rows,
    baselineCases: realBaselines.map(baseline => ({
      id: baseline.id, previousAngle: baseline.angle, previousQualityScore: baseline.score,
      wind: baseline.wind, expectedDimensions: baselineDimensions,
      fixtureStatus: rows.some(row => row.caseId === baseline.id) ? 'Matched by user' : 'Missing Fixtures',
    })),
  };
}
