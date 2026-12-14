import { dunk, manualWind } from './v412-dunk.mjs';
import { cases } from './v412-cases.mjs';
import { dialDirection, pointAngle, polar, quadrantAngle } from './geometry.mjs';
import { formatPB4 } from './result-format.mjs';
import { powerShotRange } from './club-profiles.mjs';

const $ = id => document.getElementById(id);
const books = new Map();
async function load(key) {
  if (!books.has(key)) {
    books.set(key, fetch('./' + key + '.json').then(response => {
      if (!response.ok) throw Error();
      return response.json();
    }).catch(() => { books.delete(key); return null; }));
  }
  return books.get(key);
}

const canvas = $('rose');
const ctx = canvas.getContext('2d');
ctx.scale(2.4,2.4);
function line(from, to, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(...from);
  ctx.lineTo(...to);
  ctx.stroke();
}
function draw(direction) {
  ctx.clearRect(0,0,200,200);
  ctx.font = 'bold 14px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let a=0; a<360; a+=5) {
    ctx.fillStyle = a>90 && a<270 ? '#ffc978' : '#b9efa1';
    line(polar(a, a%30 ? 89 : 82), polar(a,96), 2, ctx.fillStyle);
    if (!(a%30)) ctx.fillText(quadrantAngle(a), ...polar(a,69));
  }
  if (!direction) return;
  const a = direction.dial;
  line(polar(a,-36),polar(a,57),4,'#76e3ff');
  for (const offset of [-12,12]) line(polar(a+offset,41),polar(a,57),4,'#76e3ff');
}
function move(e) {
  const b = canvas.getBoundingClientRect();
  const x=e.clientX-b.left-b.width/2, y=e.clientY-b.top-b.height/2;
  if (Math.hypot(x,y)<5) return;
  $('bearing').value = dialDirection(pointAngle(x,y));
  refresh();
}
canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); move(e); };
canvas.onpointermove = e => { if (canvas.hasPointerCapture(e.pointerId)) move(e); };

function add(parent, tag, text, cls='') {
  const item = document.createElement(tag);
  item.className = cls;
  item.textContent = text;
  parent.append(item);
  return item;
}
const labels = {left:'ซ้าย', right:'ขวา'};
const revision = new Map();
async function render(target, input, actual) {
  const token = Symbol();
  revision.set(target,token);
  target.textContent = 'กำลังคำนวณ…';
  const answer = await dunk(load,input);
  if (revision.get(target)!==token) return;
  target.replaceChildren();
  if (answer.error) return add(target,'p',answer.error,'warning');
  if (answer.comparison) add(target,'p','ไม่มีผลยืนยันสำหรับ 252y · แสดง Caliper, PB และ Spin ของไม้ต้นทางแยกกัน เฉพาะ Power เทียบเกจ 252y ไม่ใช่สูตรยิง 252y','warning');
  if (answer.rows.length>1 && answer.rows[0].spin!==answer.rows[1].spin) add(target,'p','Spin ต่างกัน • แสดงแยกสองตาราง ไม่เฉลี่ย Spin','warning');
  for (const row of answer.rows) {
    const card = add(target,'article','','card');
    add(card,'p',(answer.experimental?'Experimental':'Verified · เทียบสูตร Excel')+' · '+row.source,'tag');
    const grid = add(card,'div','','metrics');
    const metric = (label,value) => {
      const box = add(grid,'div','','metric');
      add(box,'small',label);
      add(box,'b',value);
    };
    metric(row.range?'Power เทียบเกจ':'Power',row.percent.toFixed(2)+'%');
    metric('Caliper',row.caliper.toFixed(2)+'y');
    metric('Aim · Estimated',row.aim.aimDegrees.toFixed(2)+'° '+(labels[input.side] || '—'));
    metric('Spin',row.spin);
    if (row.percent>100) add(card,'p','เกินสเกลระยะไม้','warning');
    if (actual) {
      const differences = [];
      for (const [key,predicted,unit] of [['power',row.percent,' จุด %'],['caliper',row.caliper,'y'],['aim',row.aim.aimDegrees,'°'],['spin',row.spin,'']]) {
        if (Number.isFinite(actual[key])) differences.push(key+' '+(actual[key]-predicted).toFixed(key==='spin'?0:3)+unit);
      }
      add(card,'p',differences.length?'จริง − เว็บ (Aim เทียบขนาด) · '+differences.join(' · '):'ยังไม่มีผลจริงให้เทียบ','small');
    }
    const details = add(card,'details','');
    add(details,'summary','Advanced · PB และระยะข้าง');
    add(details,'p','PB '+row.pb.toFixed(3)+' · PB/4 '+formatPB4(row.pb)+' · ระยะข้าง '+row.aim.lateralYards.toFixed(2)+'y');
    add(details,'p','หน้าปัด '+answer.direction.dial+'° → Excel '+answer.direction.angle+'° '+answer.direction.windSide+' · Aim ประมาณจาก PB/4 ทิศเล็งต้องเลือกเอง','small');
    if (row.range) add(details,'p','Power เทียบเกจจาก Caliper ÷ '+input.normal+'y · Power ในตาราง '+row.excelPercent.toFixed(2)+'%','small');
  }
}
const number = id => $(id).valueAsNumber;
const ranges = {'1W':'292','3W':'252'};
let activeClub = '1W';
function refresh() {
  if (activeClub!==$('wood').value) {
    ranges[activeClub] = $('normal').value;
    activeClub = $('wood').value;
    $('normal').value = ranges[activeClub];
    $('normal').min = activeClub==='3W'?240:280;
    $('normal').max = activeClub==='3W'?252:302;
  }
  $('compare3w').hidden = activeClub!=='3W' || number('normal')!==252;
  if ($('compare3w').hidden) $('allow3w').checked=false;
  const normal = number('normal'), dial = number('bearing');
  const dir = manualWind(dial);
  const power = powerShotRange({normal,powerBonus:10,card:8});
  $('profile').textContent = power ? 'Power Shot '+power+'y (+10 +8) · Dunk ใช้ Normal เท่านั้น' : '';
  draw(dir);
  $('flow').textContent = dir ? dir.angle+'° '+dir.windSide+(dir.crosswind?' ลมขวาง':dir.windSide==='VF'?' ลมส่ง':' ลมต้าน') : 'แตะหน้าปัดลม';
  render($('answers'),{club:activeClub,experimental:$('allow3w').checked,normal,distance:number('pin'),elevation:number('rise'),wind:number('speed'),dial,side:$('side').value});
}
$('inputs').oninput = refresh;
$('sign').onclick = () => { if ($('rise').value) $('rise').value=-number('rise'); refresh(); };

function compare() {
  const c = cases[$('case').value];
  const spin = number('actualSpin');

  const actual = {aim:number('actualAim'),power:number('actualPower'),caliper:number('actualCaliper'),spin};
  const invalid = document.querySelector('#archive input:invalid');
  if (c.dial === null || invalid) {
    revision.delete($('replay'));
    $('replay').textContent = invalid?'ตรวจค่าที่กรอก · Spin ต้องเป็นจำนวนเต็ม 0–11':'ขาดมุมลม จึงยังคำนวณซ้ำไม่ได้';
    return;
  }
  render($('replay'),{...c,club:'1W',normal:c.club,elevation:c.height},actual);
}
function history() {
  const past = $('past');
  past.replaceChildren();
  try {
    const manual = JSON.parse(localStorage.getItem('pangyaxlab:shot-validation:v1')||'[]');
    const learning = JSON.parse(localStorage.getItem('pangyaxlab.windReader.shotLearning.v1')||'{}');
    for (const r of [...manual,...(learning.shots||[])].reverse()) {
      const shot = r.input ?? r;
      add(past,'p',[r.shotId??r.id,shot.club,shot.normal+'y',shot.distance+'y',r.outcome,
        'Aim '+(r.predicted?.aim??r.predAim??'—')+' → '+(r.actual?.aim??r.actualAim??'—')].join(' · '),'small');
    }
    if (!past.childElementCount) past.textContent='ยังไม่มีข้อมูลบนโดเมนนี้';
  } catch { past.textContent='อ่านประวัติในเครื่องไม่ได้'; }
}
function show(review) {
  $('live').hidden = review;
  $('archive').hidden = !review;
  $('play').setAttribute('aria-pressed',String(!review));
  $('review').setAttribute('aria-pressed',String(review));
  if (review) { history(); compare(); }
}
$('play').onclick = () => show(false);
$('review').onclick = () => show(true);
$('case').addEventListener('change',compare);
$('reset').addEventListener('click',compare);
for (const input of document.querySelectorAll('#archive input')) input.addEventListener('input',compare);
if (location.hash === '#three-wood') $('wood').value = '3W';
refresh();
if (location.hash === '#review') show(true);
