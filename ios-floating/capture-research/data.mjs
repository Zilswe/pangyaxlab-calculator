// Data provenance is independent from any physics engine or game integration.
export const FIELD_SPECS = Object.freeze({
  distance: { min: 0.01, max: 1000 }, elevation: { min: -300, max: 300 },
  windSpeed: { min: 0, max: 30 }, windAngle: { min: 0, max: 360 },
  club: { choices: ['1W'] }, powerShot: { choices: ['normal', 'power'] },
  ground: { min: 1, max: 100 }, spin: { min: -30, max: 30 }, curve: { min: -30, max: 30 },
});

export function createDataStore() {
  const manual = new Map();
  const observations = new Map();
  function setManual(field, value, kind = 'manual', note = '') {
    const spec = FIELD_SPECS[field];
    if (!spec || !['manual', 'assumption', 'calibrated'].includes(kind)) throw new TypeError('invalid field or provenance');
    if (value == null || (typeof value === 'string' && !value.trim())) { manual.delete(field); return; }
    let parsed;
    if (spec.choices) {
      if (!spec.choices.includes(value)) throw new RangeError('invalid choice');
      parsed = value;
    } else {
      parsed = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(parsed) || parsed < spec.min || parsed > spec.max) throw new RangeError('out of range');
    }
    if (kind === 'calibrated' && (typeof note !== 'string' || !note.trim())) throw new Error('calibration evidence required');
    manual.set(field, { value: parsed, kind, evidence: kind === 'calibrated' ? note.trim() : '' });
  }
  function observe(field, raw, confidence, origin = 'fixture-ocr') {
    if (!(field in FIELD_SPECS) || typeof raw !== 'string' || !['fixture-ocr', 'fixture-cv'].includes(origin)) throw new TypeError('invalid observation');
    if (confidence !== null && (!Number.isFinite(confidence) || confidence < 0 || confidence > 100)) throw new RangeError('invalid confidence');
    observations.set(field, { raw, confidence, origin, status: raw.trim() ? 'uncertain' : 'not-detected' });
  }
  function clearObservations() { observations.clear(); }
  function snapshot() {
    return Object.fromEntries(Object.keys(FIELD_SPECS).map(field => [field, {
      selected: manual.get(field) || null,
      observation: observations.get(field) || null,
    }]));
  }
  return { setManual, observe, clearObservations, snapshot };
}
