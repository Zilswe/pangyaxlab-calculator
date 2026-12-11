// ==UserScript==
// @name         XLAB Floating Calculator
// @namespace    pangyaxlab-floating
// @version      0.1.0
// @description  Local experimental calculator for PangyaXlab
// @match        https://play.pangyaxlab.com/*
// @noframes
// @grant        none
// @run-at       document-idle
// ==/UserScript==

/*
MIT License

Copyright (c) 2021 Acrisio Fragoso Vieira Filho

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
(() => {
'use strict';
// Normal Dunk / 1W adapted from SuperSS-Dev by Acrisio Fragoso Vieira Filho.
// MIT license. See LICENSE and the project README for the pinned source.
const RAD = Math.PI / 180;
const STEP = 0.02;
const MASS = 0.045926999;
const SCALE = 3.2;
const YARDS_PER_PB = 0.2167;

const PROFILE = {
  character: 'Kooh', range: 257, power: 29, control: 32, accuracy: 16, spinStat: 10, curveStat: 4,
};
const CASE_001 = {
  distance: 230.83, elevation: -3.10, wind: 4, angle: 205, ground: 100, slope: 0, spin: 0, curve: 0,
};

function windVector(speed, angle) {
  return { x: -speed * Math.sin(angle * RAD), z: speed * Math.cos(angle * RAD) };
}

function simulate(input, fraction, aim = 0, record = false) {
  const targetHeight = input.elevation * 1.094 * SCALE;
  const longShot = input.distance >= 58;
  // Equivalent to Club.getPower/getPower2 with an inferred total equipment adjustment.
  const effectiveBonus = input.range - (230 + (input.power - 15) * 2);
  const powerShotCard = input.powerShot ? (input.powerShotCard || 0) : 0;
  const launchPower = (1 + (effectiveBonus + (input.powerShot || 0) + powerShotCard + (input.power - 15) * 2) * 1.5 / 230) * 236;
  const spin = input.spin / 30;
  const curve = input.curve / 30;
  const yaw = aim - curve * 0.349065847694874;
  const loft = 10 * RAD + (longShot ? 0 : spin * 0.0698131695389748);
  // For scalar slope the middle row of the line-ball rotation is (0, 1, 0).
  const adjustedCurve = curve + input.slope * 0.00875 * Math.cos(aim) * 0.5;
  const speed = launchPower * Math.sqrt(fraction) * Math.sqrt(input.ground * 0.01)
    * (1 + Math.abs(adjustedCurve) * 0.1);
  let vx = -Math.sin(yaw) * Math.cos(loft) * speed;
  let vy = Math.sin(loft) * speed;
  let vz = Math.cos(yaw) * Math.cos(loft) * speed;
  let spinRate = longShot ? (1.5 + (effectiveBonus / 2 + powerShotCard / 2 + input.power - 15) / 170) * fraction ** 2 : 0;
  const curveForce = 0.75 * adjustedCurve * fraction * 1.61;
  const wind = windVector(input.wind, input.angle);
  let x = 0;
  let y = 0;
  let z = 0;
  const path = record ? [{ z, y }] : undefined;

  for (let step = 1; step <= 3000; step++) {
    const horizontalSpeed = Math.hypot(vx, vz);
    const turn = horizontalSpeed ? curveForce / horizontalSpeed : 0;
    const drag = Math.hypot(vx, vy, vz) * 0.00008;
    const fx = -vz * turn + wind.x * STEP - vx * drag;
    const fy = -34.295295715332 * MASS + 0.55 * 3 * spinRate - vy * drag;
    const fz = vx * turn + wind.z * STEP - vz * drag;
    vx += fx / MASS * STEP;
    vy += fy / MASS * STEP;
    vz += fz / MASS * STEP;
    if (longShot) spinRate -= (0.5 - spin * 0.1) * STEP;

    const nextY = y + vy * STEP;
    if (vy < 0 && nextY <= targetHeight) {
      if (y < targetHeight) return null;
      const finalStep = (targetHeight - y) / vy;
      const landing = { x: x + vx * finalStep, z: z + vz * finalStep, y: targetHeight };
      if (path) path.push(landing);
      return { ...landing, time: (step - 1) * STEP + finalStep, path };
    }
    x += vx * STEP;
    y = nextY;
    z += vz * STEP;
    if (path && step % 4 === 0) path.push({ y, z });
  }
  return null;
}

function align(input, fraction) {
  let aim = 0;
  for (let iteration = 0; iteration < 32; iteration++) {
    const landing = simulate(input, fraction, aim);
    if (!landing) return null;
    if (Math.abs(landing.x) < 0.0001 && landing.z > 0) return { ...landing, aim };
    aim += Math.atan2(landing.x, landing.z);
  }
  return null;
}

function search(input, limit = 100, start = 0) {
  const target = input.distance * SCALE;
  const full = align(input, 1);
  let lower = start / 100;
  let best;

  // Scan before bisecting so the solver can select the first bracket.
  for (let sample = start + 1; sample <= limit; sample++) {
    let upper = sample / 100;
    const endpoint = sample === 100 ? full : align(input, upper);
    if (!endpoint || endpoint.z < target - 0.00001) {
      lower = upper;
      continue;
    }
    best = { ...endpoint, fraction: upper };
    for (let iteration = 0; iteration < 36; iteration++) {
      const middle = (lower + upper) / 2;
      const trial = align(input, middle);
      if (trial && trial.z >= target) {
        best = { ...trial, fraction: middle };
        upper = middle;
      } else {
        lower = middle;
      }
    }
    if (Math.abs(best.z - target) <= 0.001) break;
    best = undefined;
    lower = sample / 100;
  }
  return { best, full };
}

function solve(input) {
  const legal = search(input);
  const { full } = legal;
  const best = legal.best ?? search(input, 130, 100).best;
  const carry = full ? full.z / SCALE : null;
  if (!best) return { reachable: false, carry };

  const { aim, fraction, x, z } = best;
  // Same angle-to-PB convention as desvioByDegree in Smart Calculator.
  const aimYards = -Math.sin(aim) * input.distance / 1.5;
  const crosswind = -windVector(input.wind, input.angle).x;
  const calm = Math.abs(crosswind) > 1e-6 ? search({ ...input, wind: 0 }, 130).best : null;
  const hwi = calm ? (aimYards + Math.sin(calm.aim) * input.distance / 1.5) / crosswind : null;
  const landing = simulate(input, fraction, aim, true);
  return {
    reachable: Boolean(legal.best), carry, fraction, shotPower: (input.range + (input.powerShot || 0) + (input.powerShot ? (input.powerShotCard || 0) : 0)) * fraction,
    aimDegrees: -aim / RAD, aimPB: aimYards / YARDS_PER_PB, hwi,
    miss: Math.hypot(x, z - input.distance * SCALE) / SCALE,
    path: landing.path,
  };
}


const KOOH = Object.freeze({
  character: 'Kooh', power: 41, control: 34, accuracy: 18, spinStat: 11, curveStat: 6,
  range: 281, powerShotBonus: 10, powerShotCard: 8,
});

function shotRange(profile, enabled) {
  return profile.range + (enabled ? profile.powerShotBonus + profile.powerShotCard : 0);
}

function normalizeAngle(value) {
  return ((value % 360) + 360) % 360;
}

function quadrantAngle(angle) {
  const half = normalizeAngle(angle) % 180;
  return Math.min(half, 180 - half);
}

function pointAngle(x, y) {
  return normalizeAngle(Math.atan2(x, -y) * 180 / Math.PI);
}

function polar(angle, radius, center = 100) {
  const rad = angle * Math.PI / 180;
  return [center + Math.sin(rad) * radius, center - Math.cos(rad) * radius];
}

function makeDraggable(handle, panel, save) {
  let drag;
  const clamp = () => {
    const maxX = Math.max(0, window.innerWidth - panel.offsetWidth);
    const maxY = Math.max(0, window.innerHeight - panel.offsetHeight);
    const rect = panel.getBoundingClientRect();
    const left = Math.min(maxX, Math.max(0, rect.left));
    const top = Math.min(maxY, Math.max(0, rect.top));
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
  };
  handle.addEventListener('pointerdown', event => {
    if (event.target.closest('button') || event.button !== 0 || !event.isPrimary) return;
    const rect = panel.getBoundingClientRect();
    drag = { id: event.pointerId, x: event.clientX - rect.left, y: event.clientY - rect.top };
    handle.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  handle.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    panel.style.left = event.clientX - drag.x + 'px';
    panel.style.top = event.clientY - drag.y + 'px';
    clamp();
  });
  const finish = event => {
    if (!drag || drag.id !== event.pointerId) return;
    drag = null;
    save({ x: parseFloat(panel.style.left), y: parseFloat(panel.style.top) });
  };
  handle.addEventListener('pointerup', finish);
  handle.addEventListener('pointercancel', finish);
  window.addEventListener('resize', clamp);
  clamp();
  return () => window.removeEventListener('resize', clamp);
}





const KEY = 'pangyaxlab.ios-floating.v1';

function mountFloating() {
  if (document.getElementById('xlab-floating-host')) return;
  const host = document.createElement('div');
  host.id = 'xlab-floating-host';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host{all:initial;color-scheme:dark;font-family:-apple-system,BlinkMacSystemFont,sans-serif}
      *{box-sizing:border-box} .panel{position:fixed;left:12px;top:70px;z-index:2147483647;width:min(310px,calc(100vw - 16px));max-height:min(72vh,560px);max-height:min(72dvh,560px);overflow:auto;background:rgba(12,25,28,.96);color:#f3faf6;border:1px solid #6d9088;border-radius:14px;box-shadow:0 10px 34px #0009;font-size:14px}
      .bar{position:sticky;top:0;display:flex;align-items:center;gap:5px;padding:7px 9px;background:#1b3637;touch-action:none;z-index:1;cursor:move}
      .bar strong{flex:1}.bar small{color:#a8c9bf}.body{padding:10px}button,input,select{font:inherit;color:inherit}button,select,input{border:1px solid #67867c;border-radius:7px;background:#172b2a;min-height:38px;padding:5px 8px}button{cursor:pointer}.bar button{min-width:38px}button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #a9f3b8;outline-offset:2px}
      .grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}label{display:block;color:#c6d8d1;font-size:12px}input,select{display:block;width:100%;font-size:16px;margin-top:3px} .result{margin:10px 0;padding:8px;border:1px solid #416657;border-radius:8px;line-height:1.45;white-space:pre-line}.hint{color:#c1d2cb;font-size:12px;line-height:1.45;margin:6px 0}.primary{background:#a3e9aa;color:#10251a;font-weight:700;width:100%}details{margin-top:8px}summary{cursor:pointer;color:#bdf3c1;padding:6px 0}.wheel{display:block;width:min(100%,230px);height:auto;margin:auto;touch-action:none}.row{display:flex;gap:6px;align-items:center}.row button{flex:1}.row label{flex:1}.body[hidden]{display:none}
    </style>
    <section class="panel" role="region" aria-label="เครื่องคำนวณ Pangya">
      <header class="bar"><strong>XLAB <small>· Kooh</small></strong><button type="button" data-action="min" aria-label="ย่อเครื่องคำนวณ" aria-expanded="true">−</button><button type="button" data-action="close" aria-label="ปิดเครื่องคำนวณ">×</button></header>
      <div class="body">
        <p class="hint">1W 281y · Power Shot 299y<br>ผลจำลองยังไม่ได้ยืนยันในเกม</p>
        <div class="grid">
          <label>ระยะหลุม (y)<input name="distance" type="number" step="any" min=".01" max="1000" value="230.83"></label>
          <label>ความสูง (m)<input name="elevation" type="number" step="any" min="-300" max="300" value="-3.1"></label>
          <label>ไม้<select name="club"><option value="1w">1W</option></select></label>
          <label>ช็อต<select name="shot"><option value="dunk">Dunk</option><option value="tomahawk">Tomahawk · ยังไม่รองรับ</option><option value="spike">Spike · ยังไม่รองรับ</option><option value="cobra">Cobra · ยังไม่รองรับ</option></select></label>
          <label>Power Shot<select name="power"><option value="0">Normal · 281y</option><option value="1">Power Shot · 299y</option></select></label>
          <label>แรงลม<input name="wind" type="number" step="any" min="0" max="30" value="4"></label>
          <label>มุมลม Engine (°)<input name="angle" type="number" step="any" value="205"></label>
          <label>Spin<input name="spin" type="number" step="any" min="-30" max="30" value="0"></label>
          <label>Curve<input name="curve" type="number" step="any" min="-30" max="30" value="0"></label>
        </div>
        <p class="hint">สมมติพื้น 100% และความเอียงลูก 0 · กรอกมุม Engine ด้วยตนเอง</p>
        <button class="primary" data-action="calculate">คำนวณ Dunk</button>
        <div class="result" role="status">กรอกข้อมูลแล้วกดคำนวณ</div>
        <details><summary>วงวัดทิศลม</summary>
          <svg class="wheel" viewBox="0 0 200 200" role="img" aria-label="วงวัดมุมลม ลากเพื่อปรับมุม"></svg>
          <p class="hint wind-info"></p>
          <div class="row"><label>ขนาดวงวัด<input name="scale" type="range" min="60" max="100" value="100"></label><button data-action="copy">คัดลอกไปช่องมุม</button></div>
          <p class="hint">มุมภาพตามเข็มนาฬิกา ยังไม่ยืนยันการแปลงเป็นมุม Engine ตรวจทิศก่อนใช้</p>
        </details>
      </div>
    </section>`;
  document.documentElement.appendChild(host);
  const panel = root.querySelector('.panel');
  const body = root.querySelector('.body');
  const bar = root.querySelector('.bar');
  const svg = root.querySelector('.wheel');
  const info = root.querySelector('.wind-info');
  const result = root.querySelector('.result');
  const get = name => root.querySelector('[name="' + name + '"]');
  let state = { angle: 45, scale: 100 };
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (Number.isFinite(stored.angle)) state.angle = normalizeAngle(stored.angle);
    if (Number.isFinite(stored.scale)) state.scale = Math.min(100, Math.max(60, stored.scale));
    if (Number.isFinite(stored.x)) panel.style.left = stored.x + 'px';
    if (Number.isFinite(stored.y)) panel.style.top = stored.y + 'px';
    if (stored.fields && typeof stored.fields === 'object') {
      for (const name of ['distance', 'elevation', 'club', 'shot', 'power', 'wind', 'angle', 'spin', 'curve']) {
        const field = get(name);
        if (typeof stored.fields[name] !== 'string') continue;
        const previous = field.value;
        field.value = stored.fields[name];
        if (!field.validity.valid || field.value === '') field.value = previous;
      }
    }
  } catch {}
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  };
  for (const name of ['distance', 'elevation', 'club', 'shot', 'power', 'wind', 'angle', 'spin', 'curve']) {
    get(name).addEventListener('input', () => {
      state.fields = Object.fromEntries(['distance', 'elevation', 'club', 'shot', 'power', 'wind', 'angle', 'spin', 'curve']
        .map(key => [key, get(key).value]));
      save();
    });
  }
  const stopDrag = makeDraggable(bar, panel, position => { Object.assign(state, position); save(); });
  const ns = 'http://www.w3.org/2000/svg';
  function element(tag, attributes) {
    const e = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attributes)) e.setAttribute(key, value);
    svg.append(e);
    return e;
  }
  function line(angle, from, to, color, width) {
    const [x1, y1] = polar(angle, from), [x2, y2] = polar(angle, to);
    element('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': width });
  }
  function renderDial() {
    svg.replaceChildren();
    element('circle', { cx: 100, cy: 100, r: 78, fill: '#0b2229', stroke: '#80a9a7', 'stroke-width': 0.7 });
    for (let angle = 0; angle < 360; angle += 5) {
      const major = angle % 30 === 0;
      line(angle, major ? 63 : angle % 10 === 0 ? 69 : 73, 78, '#d4e8e1', major ? 0.8 : 0.4);
      if (major) {
        const [x, y] = polar(angle, 88);
        const text = element('text', { x, y, fill: '#d4e8e1', 'font-size': 7, 'text-anchor': 'middle', 'dominant-baseline': 'central' });
        text.textContent = String(quadrantAngle(angle));
      }
    }
    line(0, 0, 78, '#91aaa5', .5); line(90, 0, 78, '#91aaa5', .5);
    line(180, 0, 78, '#91aaa5', .5); line(270, 0, 78, '#91aaa5', .5);
    line(state.angle, 0, 74, '#a3f5b6', 1.2);
    const [x, y] = polar(state.angle, 74);
    element('circle', { cx: x, cy: y, r: 3, fill: '#a3f5b6' });
    element('circle', { cx: 100, cy: 100, r: 1.8, fill: '#fff' });
    svg.style.width = state.scale + '%';
    get('scale').value = state.scale;
    info.textContent = `ภาพ ${state.angle.toFixed(1)}° · สเกล 0–90° ${quadrantAngle(state.angle).toFixed(1)}°`;
  }
  function setPointer(event) {
    const box = svg.getBoundingClientRect();
    state.angle = Math.round(pointAngle(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2) * 10) / 10 % 360;
    renderDial();
    save();
  }
  svg.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    svg.setPointerCapture(event.pointerId); setPointer(event); event.preventDefault();
  });
  svg.addEventListener('pointermove', event => { if (svg.hasPointerCapture(event.pointerId)) setPointer(event); });
  get('scale').addEventListener('input', event => { state.scale = Number(event.target.value); renderDial(); save(); });
  root.querySelector('[data-action="copy"]').addEventListener('click', () => {
    get('angle').value = state.angle.toFixed(1);
    get('angle').dispatchEvent(new Event('input', { bubbles: true }));
    result.textContent = 'คัดลอกมุมภาพแล้ว โปรดยืนยันทิศและมุม Engine ก่อนคำนวณ';
  });
  root.querySelector('[data-action="min"]').addEventListener('click', event => {
    body.hidden = !body.hidden;
    event.currentTarget.textContent = body.hidden ? '+' : '−';
    event.currentTarget.setAttribute('aria-expanded', String(!body.hidden));
  });
  root.querySelector('[data-action="close"]').addEventListener('click', () => { stopDrag(); host.remove(); });
  root.querySelector('[data-action="calculate"]').addEventListener('click', () => {
    if (get('shot').value !== 'dunk' || get('club').value !== '1w') {
      result.textContent = 'ช็อตนี้ยังไม่รองรับการคำนวณ';
      return;
    }
    const inputs = ['distance', 'elevation', 'wind', 'angle', 'spin', 'curve'];
    if (inputs.some(name => !get(name).validity.valid || !Number.isFinite(get(name).valueAsNumber))) {
      result.textContent = 'กรุณากรอกข้อมูลให้ครบและอยู่ในช่วงที่กำหนด';
      return;
    }
    const input = { ...KOOH, ground: 100, slope: 0, powerShot: get('power').value === '1' ? KOOH.powerShotBonus : 0 };
    for (const name of inputs) input[name] = get(name).valueAsNumber;
    const answer = solve(input);
    if (answer.fraction === undefined) { result.textContent = 'ไม่พบคำตอบในช่วงจำลอง'; return; }
    const direction = Math.abs(answer.aimDegrees) < .005 ? 'ตรง' : answer.aimDegrees < 0 ? 'ซ้าย' : 'ขวา';
    result.textContent = `${answer.reachable ? 'อยู่ในระยะ' : 'ต้องใช้แรงเกิน 100% · ค่าวิเคราะห์'}\nPower ${(answer.fraction * 100).toFixed(2)}% · ${answer.shotPower.toFixed(2)}y จาก ${shotRange(KOOH, Boolean(input.powerShot))}y\nเล็ง${direction} ${Math.abs(answer.aimDegrees).toFixed(2)}° · ${Math.abs(answer.aimPB).toFixed(2)} PB`;
  });
  renderDial();
}


mountFloating();

})();
