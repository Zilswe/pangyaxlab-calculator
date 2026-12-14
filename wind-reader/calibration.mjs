export function parseReference(text) {
  if (!text.trim()) return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 && value <= 360 ? value % 360 : NaN;
}

export function angularError(predicted, reference) {
  if (!Number.isFinite(predicted) || !Number.isFinite(reference)) return null;
  return Math.abs(((predicted - reference + 180) % 360 + 360) % 360 - 180);
}

const key = 'pangyaxlab.wind-reader.calibration.v1';
const maxSamples = 12;

export function calibrationHistory(storage) {
  let samples;
  try {
    samples = JSON.parse(storage.getItem(key));
  } catch {
    samples = [];
  }
  if (!Array.isArray(samples)) samples = [];
  samples = samples.filter(sample => sample && Number.isFinite(sample.predicted) &&
    Number.isFinite(sample.confidence) && (sample.reference === null || Number.isFinite(sample.reference)) &&
    /^data:image\/jpeg;base64,/.test(sample.crop)).slice(0, maxSamples);
  return {
    list: () => samples,
    add(sample) {
      const updated = [sample, ...samples].slice(0, maxSamples);
      storage.setItem(key, JSON.stringify(updated));
      samples = updated;
    },
  };
}
