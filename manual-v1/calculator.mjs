import { excel } from './excel.mjs';
import { clubReferences, shotMode } from './club-profiles.mjs';

const cellsByShot = {
  dunk: { sheet: 'DUNK_1W', pins: ['J13', 'J14'],
    outputs: [['I4','I5','I3','I7','I8','I9','I6'], ['J4','J5','J3','J7','J8','J9','J6']],
    pinRange: [42, 250.35], percentRange: [15, 100] },
  toma: { sheet: 'CC', pins: ['J11', 'J12'],
    outputs: [['E4','E5','E3','E6','E7','E8'], ['F4','F5','F3','F6','F7','F8']],
    pinRange: [236.95, 301.77], percentRange: [80, 100] },
};

const woodShots = {
  '2W': {
    dunk: { pins: ['J83','J84'], pinRange: [125.12, 234.1], percentRange: [60, 100],
      outputs: [['I13','I14','I12','I15'], ['J13','J14','J12','J15']] },
    toma: { pins: ['J47','J48'], pinRange: [227.48, 286.01], percentRange: [80, 100],
      outputs: [['E13','E14','E12'], ['F13','F14','F12']] },
  },
  '3W': {
    dunk: { pins: ['J101','J102'], pinRange: [118.15, 216.97], percentRange: [60, 100],
      outputs: [['I20','I21','I19','I22'], ['J20','J21','J19','J22']] },
    toma: { pins: ['J65','J66'], pinRange: [216.2, 270.19], percentRange: [80, 100],
      outputs: [['E20','E21','E19'], ['F20','F21','F19']] },
  },
};

const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;

function readOptionalMarker(read, cell) {
  try {
    const value = read(cell);
    return Number.isFinite(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function calculate(cells, input) {
  const workbook = workbookFor(input);
  return calculateWorkbook(cells, input, workbook);
}

export function calculateWorkbook(cells, input, workbook) {
  const base = cellsByShot[input.shot];
  if (!base || input.mode !== shotMode(input.shot)) {
    return { error: 'เลือก Dunk แบบ Normal หรือ Tomahawk แบบ Power Shot' };
  }
  if (!workbook) return { error: 'ยังไม่มีสูตรที่ตรวจสอบแล้วสำหรับชุดระยะไม้และโบนัสนี้' };
  const shot = workbook === '280-8-woods' ? { ...woodShots[input.club][input.shot], sheet: 'CC' }
    : workbook === '286-6' ? { ...base, pinRange: [87.2, 263],
    outputs: [['I4','I5','I3','I6'], ['J4','J5','J3','J6']] }
    : workbook === '302-8-dunk' ? { ...base, pinRange: [45.3, 270.7],
    outputs: [['I4','I5','I3','I6'], ['J4','J5','J3','J6']] }
    : workbook === '302-8' ? { ...base, pinRange: [255.29, 322.2],
      outputs: [['E4','E5','E3','E6'], ['F4','F5','F3','F6']] } : base;
  if (!inRange(input.distance, ...shot.pinRange) || !inRange(input.elevation, -25, 20) ||
      !inRange(input.wind, 0, 9) || !inRange(input.angle, 0, 90)) {
    return { error: 'ข้อมูลอยู่นอกช่วงที่เปิดใช้สำหรับชุดสูตรนี้' };
  }
  const read = excel(cells, Object.fromEntries(
    [input.distance, input.elevation, input.wind, input.angle, 0, 0, 1]
      .map((value, index) => ['Calculadora!B' + (index + 1), value]),
  ));
  const index = input.windSide === 'VF' ? 0 : input.windSide === 'VB' ? 1 : -1;
  if (index === -1) return { error: 'เลือกคอลัมน์ VF หรือ VB ตาม Excel' };
  try {
    const adjustedPin = read(shot.sheet + '!' + shot.pins[index]);
    if (!inRange(adjustedPin, ...shot.pinRange)) return { error: 'ระยะหลังปรับลมและความสูงอยู่นอกช่วงตาราง' };
    const hasMarkers = workbook === '280-8';
    const [percent, power, pb, fourth, right, aim, originalSpin] = shot.outputs[index].map((cell, outputIndex) => {
      const address = 'Calculadora!' + cell;
      return hasMarkers && outputIndex >= 3 && outputIndex <= 5 ? readOptionalMarker(read, address) : read(address);
    });
    const left = hasMarkers ? fourth : undefined;
    const spin = hasMarkers ? originalSpin : fourth;
    if (!inRange(percent, ...shot.percentRange) || ![power, pb].every(Number.isFinite)) {
      return { error: 'สูตร Excel ให้ค่านอกช่วงที่รองรับ' };
    }
    return { percent, power, pb, left, right, aim, spin, workbook };
  } catch {
    return { error: 'สูตร Excel ให้ข้อผิดพลาดสำหรับข้อมูลชุดนี้' };
  }
}

export function workbookFor({ club = '1W', shot, mode, normal, power, card }) {
  if (!Object.hasOwn(clubReferences, club) || !Object.hasOwn(cellsByShot, shot) || mode !== shotMode(shot)) return null;
  if (club !== '1W') {
    const reference = clubReferences[club];
    return normal === reference.normal && (shot === 'dunk' || (power === reference.power && card === reference.card))
      ? '280-8-woods' : null;
  }
  if (shot === 'dunk') {
    if (normal === 280) return '280-8';
    if (normal === 286) return '286-6';
  }
  if (shot === 'toma' && card === 8) {
    if (normal === 280 && power === 298) return '280-8';
    if (normal === 302 && power === 320) return '302-8';
  }
  return null;
}
