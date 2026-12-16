export const exampleShot = {
  id: 'chronicle-1-chaos-hole-2', course: 'Chronicle 1 Chaos', hole: '2',
  distance: 225.48, elevation: -79.53, wind: 2, club: '1W', shot: 'toma',
  mode: 'power', totalPower: 320, result: 'holed',
  notes: 'Hole-in-One ตามคำยืนยันผู้เล่น',
};

export const fields = [
  ['course','สนาม','text'], ['hole','หลุม','text'],
  ['distance','ระยะหลุม (y)','number',0], ['elevation','ความสูง (m)','number'],
  ['wind','แรงลม (m)','number',0,9], ['dial','มุมหน้าปัด TO (°)','number',0,360],
  ['windSide','VF / VB',{vf:'VF',vb:'VB'}],
  ['club','ไม้',{ '1W':'1W','2W':'2W','3W':'3W','6I':'6I' }],
  ['normal','ระยะไม้ Normal (y)','number',0],
  ['shot','ประเภทช็อต',{dunk:'Dunk',toma:'Tomahawk',spike:'Spike'}],
  ['mode','โหมดเกจ',{normal:'Normal',power:'Power Shot'}],
  ['powerBonus','โบนัส Power (y)','number',0], ['card','โบนัสการ์ด (y)','number',0],
  ['totalPower','ระยะ Power Shot รวม (y)','number',0],
  ['spin','Spin','number',0,30], ['caliper','Caliper (y)','number',0],
  ['power','Power (%)','number',0], ['aim','Aim (°)','number',0,90],
  ['aimSide','ทิศเล็ง',{left:'ซ้าย',right:'ขวา'}],
  ['result','ผลยิง',{holed:'ลงหลุม',missed:'ไม่ลง',unconfirmed:'ยังไม่ยืนยัน'}],
  ['notes','หมายเหตุ','textarea'],
];
const numbers = new Set(fields.filter(field => field[2] === 'number').map(([key]) => key));
const allowedImage = /^data:image\/(?:png|jpeg|webp|gif|avif|heic|heif);base64,[A-Za-z0-9+/]+={0,2}$/;
export const imageLimit = 16_000_000;

const rounded = (value, digits=6) => Number(value.toFixed(digits));
const bearing = dial => rounded(dial) % 360;
const sideFor = dial => dial > 90 && dial < 270 ? 'vb' : 'vf';
const stringKey = value => (value ?? '').trim().normalize('NFKC').toLowerCase();
const conditionFields = ['distance','elevation','wind','dial','windSide'];
const profileFields = ['club','normal','shot','mode','powerBonus','card'];
const results = ['spin','caliper','power','aim','aimSide'];
const angleDegrees = (a,b) => Math.min(Math.abs(a-b), 360-Math.abs(a-b));

export function normalizeShot(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('รูปแบบช็อตไม่ถูกต้อง');
  const row = {};
  for (const [key,label,type,min,max] of fields) {
    const item = raw[key];
    if (item == null || item === '' || typeof item === 'string' && item.trim() === '') continue;
    if (numbers.has(key)) {
      const value = typeof item === 'string' ? Number(item) : item;
      if (!Number.isFinite(value) || value < (min ?? -Infinity) || value > (max ?? Infinity) ||
          key === 'spin' && !Number.isInteger(value) ||
          ['distance','normal','totalPower','caliper'].includes(key) && value <= 0)
        throw new Error('ตรวจค่า ' + label);
      row[key] = key === 'dial' ? bearing(value) : rounded(value);
    } else if (typeof item !== 'string') {
      throw new Error('ตรวจค่า ' + label);
    } else if (typeof type === 'object') {
      if (!Object.hasOwn(type,item)) throw new Error('ตรวจค่า ' + label);
      row[key] = item;
    } else {
      row[key] = item.trim().slice(0,key === 'notes' ? 4000 : 120);
    }
  }
  if (row.dial != null && row.windSide && row.windSide !== sideFor(row.dial))
    throw new Error('มุมหน้าปัดและ VF/VB ขัดกัน');
  if (row.mode === 'power' && [row.normal,row.powerBonus,row.card,row.totalPower].every(Number.isFinite) &&
      Math.abs(row.normal + row.powerBonus + row.card - row.totalPower) > .000001)
    throw new Error('ระยะ Power Shot รวมขัดกับระยะ Normal และโบนัส');
  if (!Object.keys(row).some(key => key !== 'result')) throw new Error('กรอกข้อมูลช็อตอย่างน้อยหนึ่งช่อง');
  if (raw.image != null && (typeof raw.image !== 'string' || raw.image.length > imageLimit || !allowedImage.test(raw.image)))
    throw new Error('รูปภาพไม่รองรับหรือใหญ่เกิน 12 MB');
  if (typeof raw.id === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(raw.id)) row.id = raw.id;
  if (typeof raw.createdAt === 'string' && Number.isFinite(Date.parse(raw.createdAt)))
    row.createdAt = new Date(raw.createdAt).toISOString();
  if (raw.image) row.image = raw.image;
  return row;
}

export function fingerprint(row) {
  const identity = fields.filter(([key]) => key !== 'notes').map(([key]) => key);
  return JSON.stringify(identity.map(key => {
    if (row.mode === 'normal' && ['powerBonus','card','totalPower'].includes(key)) return null;
    if (key === 'windSide' && row.dial != null) return sideFor(row.dial);
    return typeof row[key] === 'string' ? stringKey(row[key]) : row[key] ?? null;
  }));
}

function context(row) {
  if (!row || !stringKey(row.course) || !stringKey(row.hole) || !['dunk','toma','spike'].includes(row.shot) || !row.club || !['normal','power'].includes(row.mode) ||
      !(row.normal > 0) || !(row.distance > 0) || ![row.elevation,row.wind,row.dial].every(Number.isFinite) ||
      row.wind < 0 || row.wind > 9 || row.dial < 0 || row.dial > 360 ||
      row.mode === 'power' && ![row.powerBonus,row.card].every(Number.isFinite)) return null;
  const dial = bearing(row.dial);
  const windSide = sideFor(dial);
  if (row.windSide && row.windSide !== windSide) return null;
  return {...row,dial,windSide, ...(row.mode === 'normal' ? {powerBonus:null,card:null} : {})};
}

function measured(row) {
  return row.result === 'holed' && [row.caliper,row.power,row.aim,row.spin].every(Number.isFinite) &&
    (row.aim === 0 || ['left','right'].includes(row.aimSide));
}

const signature = (row, keys) => JSON.stringify(keys.map(key => row[key] ?? null));
const venueKey = row => JSON.stringify([stringKey(row.course),stringKey(row.hole)]);
const settingsKey = row => JSON.stringify([row.spin,row.caliper,row.power,row.aim,row.aim === 0 ? null : row.aimSide]);
const valuesFor = row => Object.fromEntries(results.map(key => [key,key === 'aimSide' && row.aim === 0 ? null : row[key] ?? null]));
const reference = row => ({id:row.id ?? null,course:row.course,hole:row.hole});

export function missingSpecialFields(row) {
  const keys = [...profileFields,...conditionFields,'course','hole',...results].filter(key => {
    if (key === 'windSide' || key === 'aimSide' && row.aim === 0) return false;
    if (row.mode !== 'power' && ['powerBonus','card'].includes(key)) return false;
    return row[key] == null || row[key] === '';
  });
  const missing = fields.filter(([key]) => keys.includes(key)).map(([,label]) => label);
  if (!row.result || row.result === 'unconfirmed') missing.push('ยืนยันผลลงหลุม');
  return missing;
}

// Incomplete observations are editable leads, never prediction inputs.
export function incompleteSpecialShots(rows, query) {
  if (!stringKey(query.course) || !stringKey(query.hole)) return [];
  const keys = [...profileFields,...conditionFields].filter(key =>
    key !== 'windSide' && (query.mode === 'power' || !['powerBonus','card'].includes(key)));
  return rows.filter(row => venueKey(row) === venueKey(query) && row.result !== 'missed' &&
    keys.every(key => row[key] == null || query[key] == null ||
      typeof query[key] === 'number' && !Number.isFinite(query[key]) || row[key] === query[key]))
    .map(row => ({row,missing:missingSpecialFields(row)}))
    .filter(({missing}) => missing.length);
}

export function findSpecialShot(rows, request) {
  const query = context(request);
  if (!query) return null;
  const eligible = rows.filter(measured).map(context).filter(row => row &&
    signature(row,profileFields) === signature(query,profileFields) &&
    (query.spin == null || query.spin === row.spin) &&
    venueKey(row) === venueKey(query));
  const key = signature(query,conditionFields);
  const exact = eligible.filter(row => signature(row,conditionFields) === key);
  if (exact.length) {
    if (new Set(exact.map(settingsKey)).size !== 1) return null;
    return {source:'Exact Match',values:valuesFor(exact[0]),count:exact.length,references:exact.map(reference)};
  }

  // Conservative experimental neighborhood. Angle distance wraps at 360°.
  // Repeated observations of one condition contribute once, and conflicting
  // settings, spin, or aim directions are enough to abstain.
  const nearby = eligible.flatMap(row => {
    if (row.windSide !== query.windSide) return [];
    const deltas = [Math.abs(row.distance-query.distance)/2,Math.abs(row.elevation-query.elevation),
      Math.abs(row.wind-query.wind),angleDegrees(row.dial,query.dial)/8];
    return deltas.every(delta => delta <= 1) ? [{row,deltas}] : [];
  });
  const distinct = new Map();
  for (const sample of nearby) {
    const key = signature(sample.row,conditionFields);
    if (distinct.has(key) && settingsKey(distinct.get(key).row) !== settingsKey(sample.row)) return null;
    distinct.set(key,sample);
  }
  const samples = [...distinct.values()];
  if (samples.length < 3 || new Set(samples.map(({row}) => row.spin)).size !== 1 ||
      new Set(samples.map(({row}) => row.aimSide ?? null)).size !== 1) return null;
  const metric = key => samples.map(({row}) => row[key]);
  for (const [key,max] of [['caliper',2],['power',2],['aim',.20]]) {
    const values = metric(key);
    if (Math.max(...values)-Math.min(...values) > max) return null;
  }
  // Avoid extrapolating along any of the four observed axes.
  const spans = (key, value) => {
    const values = metric(key);
    return value >= Math.min(...values) && value <= Math.max(...values);
  };
  const angleOffsets = samples.map(({row}) => ((row.dial-query.dial+540)%360)-180);
  if (!spans('distance',query.distance) || !spans('elevation',query.elevation) ||
      !spans('wind',query.wind) || Math.min(...angleOffsets)>0 || Math.max(...angleOffsets)<0) return null;
  const weights = samples.map(({deltas}) => 1/(.25+deltas.reduce((sum,value) => sum+value**2,0)));
  const total = weights.reduce((sum,weight) => sum+weight,0);
  const values = valuesFor(samples[0].row);
  for (const key of ['caliper','power','aim'])
    values[key] = metric(key).reduce((sum,value,i) => sum+value*weights[i],0)/total;
  values.aimSide = values.aim === 0 ? null : samples[0].row.aimSide;
  return {source:'Learned Estimate',values,count:samples.length,references:samples.map(({row}) => reference(row))};
}
