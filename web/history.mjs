export const SCHEMA_VERSION = 2;
export const ENGINE_VERSION = '1.1';

const finite = Number.isFinite;
const nullableNumber = value => value === null || finite(value);
const inRange = (value, min, max) => finite(value) && value >= min && value <= max;

export function inputValid(input) {
  return input && typeof input.character === 'string' && input.character.trim().length > 0 &&
    input.character.length <= 40 && inRange(input.distance, 0.01, 1000) &&
    inRange(input.elevation, -300, 300) && inRange(input.wind, 0, 30) && finite(input.angle) &&
    inRange(input.ground, 1, 100) && inRange(input.slope, -30, 30) &&
    inRange(input.spin, -30, 30) && inRange(input.curve, -30, 30) &&
    inRange(input.range, 100, 400) && [0, 10].includes(input.powerShot) &&
    ['power', 'control', 'accuracy', 'spinStat', 'curveStat'].every(key =>
      inRange(input[key], 0, 100) && Number.isInteger(input[key]));
}

export function errors(shot) {
  // Real ground contact cannot be directly compared with the model's hole-height plane.
  if (shot.actualReference !== 'hole-plane') return { x: null, z: null, total: null };
  const x = shot.actualLandingX === null || shot.predictedLandingX === null ? null : shot.actualLandingX - shot.predictedLandingX;
  const z = shot.actualLandingZ === null || shot.predictedLandingZ === null ? null : shot.actualLandingZ - shot.predictedLandingZ;
  return { x, z, total: x === null || z === null ? null : Math.hypot(x, z) };
}

function legacyValid(shot) {
  const keys = ['distance', 'elevation', 'wind', 'angle', 'ground', 'slope', 'spin', 'curve', 'range', 'power', 'powerShot'];
  return shot.input && keys.every(key => finite(shot.input[key])) && shot.input.distance > 0 &&
    shot.input.range > 0 && shot.input.ground > 0 && [0, 10].includes(shot.input.powerShot) &&
    finite(shot.actualPower) && shot.actualPower >= 0 && finite(shot.actualAim) &&
    (shot.actualLanding === null || (finite(shot.actualLanding) && shot.actualLanding >= 0)) &&
    nullableNumber(shot.predictedLanding);
}

export function migrateShot(original) {
  if (!original || typeof original !== 'object') throw new Error('invalid shot');
  let shot = original;
  if (original.schemaVersion === undefined || original.schemaVersion === 1) {
    if (!legacyValid(original)) throw new Error('invalid legacy shot');
    shot = { ...original, schemaVersion: SCHEMA_VERSION, sourceSchemaVersion: 1,
      engineVersion: '1.1', actualLandingX: null, actualLandingZ: original.actualLanding,
      predictedLandingX: null, predictedLandingZ: original.predictedLanding,
      actualReference: 'unspecified', course: '', hole: null, notes: '' };
  }
  if (shot.schemaVersion !== SCHEMA_VERSION || ![1, 2].includes(shot.sourceSchemaVersion) ||
      typeof shot.engineVersion !== 'string' || !shot.engineVersion || shot.engineVersion.length > 50 ||
      typeof shot.id !== 'string' || !shot.id || shot.id.length > 100 ||
      typeof shot.created !== 'string' || !finite(Date.parse(shot.created)) ||
      !shot.input || typeof shot.input !== 'object' ||
      !finite(shot.actualPower) || shot.actualPower < 0 || !finite(shot.actualAim) ||
      !nullableNumber(shot.actualLandingX) ||
      !(shot.actualLandingZ === null || (finite(shot.actualLandingZ) && shot.actualLandingZ >= 0)) ||
      !nullableNumber(shot.predictedLandingX) || !nullableNumber(shot.predictedLandingZ) ||
      !['unspecified', 'ground', 'hole-plane'].includes(shot.actualReference) ||
      !['unknown', 'hole', 'miss'].includes(shot.outcome) ||
      typeof shot.course !== 'string' || shot.course.length > 100 ||
      !(shot.hole === null || (Number.isInteger(shot.hole) && inRange(shot.hole, 1, 18))) ||
      typeof shot.notes !== 'string' || shot.notes.length > 1000 ||
      !((shot.predictedPower === null && shot.predictedAim === null) ||
        (finite(shot.predictedPower) && finite(shot.predictedAim))) ||
      typeof shot.predictedReachable !== 'boolean') throw new Error('invalid shot');
  if (shot.sourceSchemaVersion === 1) {
    if (!legacyValid(shot)) throw new Error('invalid legacy shot');
  } else if (!inputValid(shot.input) || shot.actualPower > shot.input.range + shot.input.powerShot ||
      (shot.actualLandingX !== null && shot.actualReference === 'unspecified') ||
      (shot.actualLandingZ !== null && shot.actualReference === 'unspecified')) {
    throw new Error('out of range');
  }
  return shot;
}

export function completeness(shot) {
  const legacyInvalid = !inputValid(shot.input) || shot.actualPower > shot.input.range + shot.input.powerShot;
  if (legacyInvalid) return 'ตรวจข้อมูลเดิม';
  return shot.course.trim() && shot.hole !== null && shot.actualLandingX !== null &&
    shot.actualLandingZ !== null && shot.actualReference !== 'unspecified' && shot.outcome !== 'unknown'
    ? 'ครบตามช่องบันทึก' : 'ข้อมูลยังไม่ครบ';
}
