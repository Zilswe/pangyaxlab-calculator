const storageKey = 'pangyaxlab.windReader.shotLearning.v1';
const defaults = { '1W': 289, '2W': 260, '3W': 240 };
const recordClubs = [...Object.keys(defaults), '6I'];
const validShotMode = (shot,mode) => mode === (['dunk','beam'].includes(shot) ? 'normal' : 'power') &&
  ['dunk','toma','spike','dunkPower','beam'].includes(shot);
const sides = ['left', 'right'];
export const outcomes = ['holed', 'missed', 'left', 'right', 'short', 'long', 'unknown'];
const between = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const integer = (value, min, max) => Number.isInteger(value) && between(value, min, max);
const optional = (value, check) => value === null || check(value);
const date = value => typeof value === 'string' && value.length <= 32 && Number.isFinite(Date.parse(value));
const inputSourceFields = ['club', 'normal', 'mode', 'distance', 'elevation', 'wind', 'windAngle'];
const sourceKinds = ['OCR', 'Manual', 'Profile'];

function validateRecording(recording, outcome) {
  const { build, success, failure, inputSources } = recording;
  const countsValid = (outcome === 'unknown' && success === null && failure === null) ||
    (integer(success, 0, 99999) && integer(failure, 0, 99999) && success + failure > 0 &&
      (outcome === 'unknown' || (outcome === 'holed' ? success > 0 : failure > 0)));
  if (!countsValid || !optional(build, value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)) ||
      !inputSources || !inputSourceFields.every(field => sourceKinds.includes(inputSources[field]))) {
    throw Error('จำนวนครั้งหรือข้อมูลที่มาของช็อตไม่ถูกต้อง');
  }
  return { build, success, failure, inputSources: Object.fromEntries(inputSourceFields.map(field => [field, inputSources[field]])) };
}

// V4.15–V4.18 use the same history key and export schema. Missing optional
// fields in older rows remain unknown. Do not copy predicted values into Actual.
function normalizeLegacyShot(row) {
  if (!row || typeof row!=='object' || !row.actual) return row;
  const actual = {club:null,normal:null,caliper:null,spin:null,aim:null,side:null,
    power:null,lateral:null,...row.actual};
  const predicted = row.predicted==null ? null : {spin:null,aim:null,side:null,anchorRange:null,...row.predicted};
  const training = row.training==null ? row.training :
    {context:null,depth:null,side:null,...row.training};
  return {...row,actual,predicted,equipment:row.equipment ?? null,...(training==null?{}:{training})};
}

export function validateShot(record) {
  record = normalizeLegacyShot(record);
  const { id, at, input, wind, predicted, actual, outcome, equipment } = record ?? {};
  const aimRange = actual?.aimRange ?? null;
  const special = predicted?.kind === 'special';
  const supportedShot = input && (special
    ? ['dunk','toma','spike'].includes(input.shot) && ['normal','power'].includes(input.mode)
    : validShotMode(input.shot,input.mode) && (input.club==='6I')===(input.shot==='beam'));
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(id) || !date(at) || !outcomes.includes(outcome) ||
      !supportedShot || !recordClubs.includes(input.club) ||
      !integer(input.normal, 1, 999) || !between(input.distance, .01, 999) || !between(input.elevation, -999, 999) ||
      !between(input.wind, 0, 9) || !wind || !between(wind.dial, 0, 360) || !between(wind.angle, 0, 90) ||
      !['VF', 'VB'].includes(wind.windSide) || !actual ||
      !optional(actual.club, v => recordClubs.includes(v)) || !optional(actual.normal, v => integer(v, 1, 999)) ||
      !optional(actual.caliper, v => between(v, .01, 999)) || !optional(actual.spin, v => integer(v, 0, 30)) ||
      !optional(aimRange, v => v && between(v.min, 0, 180) && between(v.max, v.min, 180) && sides.includes(v.side)) ||
      !optional(actual.windDial ?? null, v => between(v,0,360)) ||
      !optional(actual.aim, v => between(v, 0, 180)) || !optional(actual.side, v => sides.includes(v)) ||
      !optional(actual.power, v => between(v, 0, 100)) || !optional(actual.lateral, v => between(v, 0, 999)) ||
      !optional(equipment, v => v && optional(v.powerBonus, n => integer(n, 0, 100)) && optional(v.cardBonus, n => integer(n, 0, 100)) &&
        optional(v.maxSpin, n => integer(n, 0, 30))) ||
      !optional(predicted, v => v && typeof v.source === 'string' && v.source.length <= 600 &&
        !/\p{Cc}/u.test(v.source) && between(v.percent, 0, 999) && between(v.caliper, 0, 999) &&
        (special ? v.pb === null : between(v.pb, -999, 999)) && optional(v.spin, n => between(n, 0, 30)) &&
        optional(v.lateral ?? null, n => between(n, 0, 999)) &&
        optional(v.aim, n => between(n, 0, 180)) && optional(v.side, n => sides.includes(n)) &&
        optional(v.anchorRange, n => integer(n, 1, 999)))) throw Error('ข้อมูลประวัติช็อตไม่ถูกต้อง');
  // Copy only recognized data. In particular, an imported screenshot is never stored.
  const stored = { id, at, outcome, ...(record.recording != null ? { recording: validateRecording(record.recording, outcome) } : {}),
    input: Object.fromEntries(['club', 'shot', 'mode', 'normal', 'distance', 'elevation', 'wind']
    .map(key => [key, input[key]])), wind: { dial: wind.dial, angle: wind.angle, windSide: wind.windSide,
      source: wind.source === 'manual' ? 'manual' : 'image', imageAngle: between(wind.imageAngle, 0, 360) ? wind.imageAngle : null,
      axis: wind.axis === 'mirrored' ? 'mirrored' : 'aligned' },
    predicted: predicted && { ...(special ? {kind:'special'} : {}), lateral: predicted.lateral ?? null, ...Object.fromEntries(['source', 'percent', 'caliper', 'pb', 'spin', 'aim', 'side', 'anchorRange']
      .map(key => [key, predicted[key]])) },
    actual: { ...Object.fromEntries(['club', 'normal', 'caliper', 'spin', 'aim', 'side', 'power', 'lateral']
      .map(key => [key, actual[key]])),
    ...(actual.windDial != null ? {windDial:actual.windDial} : {}),
    aimRange: aimRange && { min: aimRange.min, max: aimRange.max, side: aimRange.side } },
    equipment: equipment && { powerBonus: equipment.powerBonus, cardBonus: equipment.cardBonus, maxSpin: equipment.maxSpin } };
  if (record.training != null) {
    const {context,settings,confirmed,depth,side} = record.training;
    if (!(context===null || (typeof context==='string' && context.length<=2048)) ||
        typeof confirmed!=='boolean' || !settings || !integer(settings.powerBonus,0,100) ||
        !integer(settings.card,0,100) || !optional(depth,n=>between(n,-999,999)) ||
        !optional(side,n=>between(n,-999,999))) throw Error('ข้อมูล Adaptive ไม่ถูกต้อง');
    stored.training = {context,settings:{powerBonus:settings.powerBonus,card:settings.card},confirmed,depth,side};
  }
  if (record.landing != null) {
    const {scale,depthGrids,sideGrids,replay} = record.landing;
    if (!between(scale,.01,999) || !optional(depthGrids,n=>between(n,-99900,99900)) ||
        !optional(sideGrids,n=>between(n,-99900,99900)) || typeof replay!=='boolean')
      throw Error('ข้อมูลช่องกรีนไม่ถูกต้อง');
    stored.landing = {scale,depthGrids,sideGrids,replay};
  }
  if (record.cEngine != null) {
    const {base,final,height,wind,squares,pb,lateral,aim,side,spin=null,adaptiveAim=null} = record.cEngine;
    if (input.shot!=='dunk' || ![base,final,squares,pb,lateral].every(n=>between(n,0,1e6)) ||
        ![height,wind].every(n=>between(n,-1e6,1e6)) || !between(aim,0,90) ||
        !optional(side,v=>sides.includes(v)) || !optional(spin,v=>between(v,0,30)) ||
        !optional(adaptiveAim,v=>between(v,0,90))) throw Error('ข้อมูล C Engine ไม่ถูกต้อง');
    stored.cEngine = {base,final,height,wind,squares,pb,lateral,aim,side,spin,adaptiveAim};
  }
  if (stored.recording) stored.recording.eligibility = calibrationEligibility(stored);
  return stored;
}

export function shotCounts(row) {
  if (row.recording) return [row.recording.success, row.recording.failure];
  if (row.outcome === 'holed') return [1, 0];
  return row.outcome === 'unknown' ? [null, null] : [0, 1];
}

export function shotCorrections({ actual, predicted }) {
  const delta = metric => Number.isFinite(actual[metric]) && Number.isFinite(predicted?.[metric])
    ? actual[metric] - predicted[metric] : null;
  const aimMagnitude = delta('aim');
  const signed = (value, side) => side === 'left' ? -value : value;
  return {
    caliper: delta('caliper'), spin: delta('spin'), aimMagnitude,
    signedAim: aimMagnitude !== null && sides.includes(actual.side) && sides.includes(predicted.side)
      ? signed(actual.aim, actual.side) - signed(predicted.aim, predicted.side) : null,
    power: Number.isFinite(actual.caliper) && actual.normal > 0 ? actual.caliper / actual.normal * 100 : null,
  };
}

export function calibrationEligibility(row) {
  const [success] = shotCounts(row);
  if (!success) return 'NoConfirmedSuccess';
  if (row.input.club !== row.actual.club || row.input.normal !== row.actual.normal) return 'ProfileMismatch';
  if (row.predicted?.kind === 'special') return 'ReferenceOnly';
  if (!row.predicted || !Number.isFinite(row.actual.caliper) || !Number.isFinite(row.actual.aim) ||
      !row.actual.side || !Number.isFinite(row.actual.spin)) return 'Incomplete';
  return row.predicted.anchorRange != null ? 'ReferenceOnly' : 'Eligible';
}

export function summarizeShots(rows, filters = {}) {
  const matches = rows.filter(({ input, wind, actual }) =>
    (!filters.club || input.club === filters.club) &&
    (filters.normal == null || input.normal === filters.normal) &&
    (filters.spin == null || actual.spin === filters.spin) &&
    (filters.wind == null || input.wind === filters.wind) &&
    (!filters.side || wind.windSide === filters.side));
  const metrics = ['caliper', 'aimMagnitude', 'spin', 'signedAim'];
  const groups = new Map();
  let success = 0, failure = 0, unknown = 0;
  for (const row of matches) {
    const [made, missed] = shotCounts(row);
    if (made === null || missed === null) unknown++;
    else { success += made; failure += missed; }
    const { input, wind, actual } = row;
    const key = JSON.stringify([row.course ?? null, row.hole ?? null, input.club, input.normal, input.shot, input.mode,
      input.distance, input.elevation, input.wind, wind.dial, wind.angle, wind.windSide, actual.spin]);
    const condition = groups.get(key) ?? Object.fromEntries(metrics.map(metric => [metric, { sum: 0, count: 0 }]));
    groups.set(key, condition);
    const errors = shotCorrections(row);
    for (const metric of metrics) {
      if (errors[metric] === null) continue;
      condition[metric].sum += Math.abs(errors[metric]);
      condition[metric].count++;
    }
  }
  const errors = Object.fromEntries(metrics.map(metric => {
    const available = [...groups.values()].map(group => group[metric]).filter(value => value.count);
    return [metric, { count: available.length, mae: available.length
      ? available.reduce((total, value) => total + value.sum / value.count, 0) / available.length : null }];
  }));
  return { matches, conditions: groups.size, total: success + failure + unknown, success, failure, unknown,
    rate: success + failure ? success / (success + failure) * 100 : null, errors };
}

export function calibrationProposal(shots, club, normal) {
  const fields = ['caliper', 'spin', 'aim'];
  const errors = Object.fromEntries(fields.map(field => [field, []]));
  for (const row of shots) {
    if (row.input.club !== club || row.input.normal !== normal || !shotCounts(row)[0] ||
        row.actual.club !== club || row.actual.normal !== normal || !row.predicted || row.predicted.kind === 'special' || row.predicted.anchorRange !== null) continue;
    for (const field of fields) {
      if (!Number.isFinite(row.actual[field]) || !Number.isFinite(row.predicted[field])) continue;
      if (field === 'aim' && !row.actual.side) continue;
      // Aim is magnitude only if the model does not supply a side. Contradictory
      // known sides are excluded from the magnitude proposal.
      if (field === 'aim' && row.predicted.side && row.predicted.side !== row.actual.side) continue;
      errors[field].push(row.actual[field] - row.predicted[field]);
    }
  }
  return Object.fromEntries(fields.map(field => {
    const values = errors[field];
    return [field, { count: values.length, offset: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null }];
  }));
}

export function createShotLearning(getStorage) {
  let state;
  try { state = JSON.parse(getStorage().getItem(storageKey)); } catch {}
  state = { profiles: {}, shots: [], ...state };
  const save = next => {
    getStorage().setItem(storageKey, JSON.stringify(next));
    state = next;
  };
  function profile(club) {
    if (!Object.hasOwn(defaults, club)) throw Error('เลือกไม้ก่อน');
    return state.profiles[club] ?? { current: defaults[club], previous: club === '1W' ? 287 : null, upgrades: club === '1W' ? [{ from: 287, to: 289, at: null }] : [],
      ranges: {} };
  }
  function equipment(club, range) {
    return profile(club).ranges[range] ?? { powerBonus: null, cardBonus: null, maxSpin: null, calibration: [], active: null };
  }
  function saveProfile(club, updated) {
    save({ ...state, profiles: { ...state.profiles, [club]: updated } });
  }
  return {
    profile, equipment,
    setProfile(club, range, values) {
      if (!integer(range, 1, 999) || !optional(values.powerBonus, n => integer(n, 0, 100)) ||
          !optional(values.cardBonus, n => integer(n, 0, 100)) || !optional(values.maxSpin, n => integer(n, 0, 30))) throw Error('ค่าระยะไม้ โบนัส หรือ Spin ไม่ถูกต้อง');
      const old = profile(club);
      const changed = old.current !== range;
      saveProfile(club, { ...old, current: range, previous: changed ? old.current : old.previous,
        upgrades: changed ? [...old.upgrades, { from: old.current, to: range, at: new Date().toISOString() }] : old.upgrades,
        ranges: { [old.current]: equipment(club, old.current), ...old.ranges, [range]: { ...equipment(club, range), ...values } } });
    },
    activateProfile(club, range) {
      const old = profile(club);
      if (!Object.hasOwn(old.ranges, range)) throw Error('ไม่พบโปรไฟล์ที่บันทึก');
      if (old.current !== range) saveProfile(club, { ...old, current: range, previous: old.current });
    },
    shots: () => state.shots.map(normalizeLegacyShot),
    import(entries) {
      if (!Array.isArray(entries)) throw Error('รูปแบบประวัติไม่ถูกต้อง');
      const found = new Map(state.shots.map(row => [row.id, row]));
      for (const entry of entries.map(validateShot)) if (!found.has(entry.id)) found.set(entry.id, entry);
      save({ ...state, shots: [...found.values()] });
    },
    saveCalibration(club, range) {
      const old = profile(club), settings = equipment(club, range);
      const proposal = calibrationProposal(state.shots, club, range);
      if (!Object.values(proposal).some(item => item.count)) throw Error('ยังไม่มีคู่ข้อมูลยิงจริงและผลคำนวณที่ใช้ได้');
      const version = { at: new Date().toISOString(), proposal, previous: settings.active };
      saveProfile(club, { ...old, ranges: { ...old.ranges, [range]: { ...settings,
        calibration: [...settings.calibration, version], active: settings.calibration.length } } });
    },
    rollback(club, range) {
      const old = profile(club), settings = equipment(club, range);
      const active = settings.calibration[settings.active];
      if (!active) return;
      saveProfile(club, { ...old, ranges: { ...old.ranges, [range]: { ...settings, active: active.previous } } });
    },
  };
}

export function exportShots(rows, type) {
  if (type === 'json') return JSON.stringify({ schema: 1, shots: rows }, null, 2);
  const columns = ['club', 'normal_y', 'outcome', 'caliper_actual_y', 'spin_actual', 'aim_actual_deg', 'record_json'];
  const escape = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
  return [columns.join(','), ...rows.map(row => [row.input.club, row.input.normal, row.outcome, row.actual.caliper,
    row.actual.spin, row.actual.aim, JSON.stringify(row)].map(escape).join(','))].join('\r\n');
}

export function importShots(text, type) {
  if (type === 'json') {
    const file = JSON.parse(text.replace(/^\uFEFF/,''));
    if (file.schema !== 1 || !Array.isArray(file.shots)) throw Error('ไม่รองรับ Schema ของ JSON');
    return file.shots.map(validateShot);
  }
  const [header, ...lines] = text.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/);
  if (header !== 'club,normal_y,outcome,caliper_actual_y,spin_actual,aim_actual_deg,record_json') {
    throw Error('ใช้ไฟล์ CSV ที่ส่งออกจากหน้านี้');
  }
  return lines.map(line => {
    const row = /^(?:"(?:[^"]|"")*",){6}"((?:[^"]|"")*)"$/.exec(line);
    if (!row) throw Error('แถว CSV ไม่ถูกต้อง');
    return validateShot(JSON.parse(row[1].replaceAll('""', '"')));
  });
}

// Report per-row JSON import failures while keeping valid rows from the file.
export function importShotReport(text,type) {
  if (type!=='json') return {rows:importShots(text,type),rejected:[]};
  const file = JSON.parse(text.replace(/^\uFEFF/,''));
  if (file.schema !== 1 || !Array.isArray(file.shots)) throw Error('ไม่รองรับ Schema ของ JSON');
  const rows=[],rejected=[];
  for (const [index,row] of file.shots.entries()) {
    try { rows.push(validateShot(row)); }
    catch (error) { rejected.push({index:index+1,id:row?.id,reason:error.message}); }
  }
  return {rows,rejected};
}
