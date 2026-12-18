import { fixtureImage } from './validation-fixtures.mjs';
import { validationResult } from './validation-metrics.mjs';
import { locateScreenshot, outline, readCrop } from './screenshot-analysis.mjs';

export function validationRunner() {
  const frame = document.createElement('canvas');
  const source = document.createElement('canvas');
  const crop = Object.assign(document.createElement('canvas'), { width: 250, height: 250 });

  async function run(fixture, preview) {
    const loaded = await fixtureImage(source, fixture);
    try {
      const { image } = loaded;
      const hud = locateScreenshot(image, frame);
      const detection = { reason: hud.reason, selected: Boolean(hud.selected), bounds: hud.bounds };
      if (hud.selected) {
        const result = readCrop(image, hud.bounds, crop, hud.selected);
        detection.reason = result.reason;
        detection.support = result.arrow.support;
        detection.score = Math.round(result.score * 100);
        if (!result.reason) detection.prediction = result.arrow.degrees;
        if (preview && !result.reason) outline(result.ctx, result.arrow);
      }
      if (preview) preview(image, detection, crop);
      return validationResult(fixture, detection);
    } finally {
      loaded.dispose();
    }
  }

  return run;
}
