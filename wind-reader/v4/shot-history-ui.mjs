import {replayImage} from './replay-evidence.mjs';
import { sample006, sample007, sample008, sample009 } from './field-validation.mjs';
import { calibrationEligibility, shotCorrections, shotCounts, summarizeShots } from './shot-learning.mjs';

const samples = [sample006, sample007, sample008, sample009].map((sample, index) => {
  const { aggregate, reference } = sample;
  const { actual, calculated, reportedPrediction } = reference;
  return {
    id: 'Field #' + String(index + 6).padStart(3, '0'),
    course: reference.course, hole: reference.hole, outcome: 'holed',
    input: { ...reference, shot: 'dunk', mode: 'normal' },
    actual: { ...actual, club: reference.club, normal: reference.normal },
    wind: { dial: reference.imageAngle, angle: reference.angle, windSide: reference.windSide },
    predicted: reportedPrediction ? { ...reportedPrediction, anchorRange: reportedPrediction.range ?? null }
      : calculated ?? null,
    recording: { success: aggregate.made, failure: aggregate.attempts - aggregate.made },
  };
});

const eligibilityLabel = {
  NoConfirmedSuccess: 'ยังไม่มีผลลงที่ยืนยัน',
  ProfileMismatch: 'ไม้ที่ใช้จริงต่างจากบริบทคำนวณ',
  Incomplete: 'ข้อมูลสอบเทียบยังไม่ครบ',
  ReferenceOnly: 'ใช้เทียบตารางอ้างอิง',
  Eligible: 'ข้อมูลครบสำหรับวิเคราะห์',
};
export const shotEligibilityLabel = row => eligibilityLabel[calibrationEligibility(row)];
const format = (value, decimals) => value == null ? '—' : value.toFixed(decimals);

export function initShotHistory(byId, getShots) {
  const panel = byId('shot-history');
  const filters = byId('shot-filters');
  const render = () => {
    if (!panel.open) return;
    const field = name => filters.querySelector(`[name="${name}"]`);
    const number = name => Number.isFinite(field(name).valueAsNumber) ? field(name).valueAsNumber : null;
    const { matches, conditions, total, success, failure, unknown, rate, errors } = summarizeShots(
      [...getShots().slice().reverse(), ...samples], {
        club: field('club').value, normal: number('normal'), spin: number('spin'), wind: number('wind'), side: field('side').value,
      });
    byId('shot-history-summary').textContent =
      `ยิง ${total} ครั้ง · ลง ${success} · ไม่ลง ${failure} · ไม่ทราบผล ${unknown} · ${conditions} เงื่อนไข · อัตราลง ${rate == null ? '—' : rate.toFixed(2) + '%'}`;
    const error = (key, unit) => errors[key].mae === null ? '—' : `${errors[key].mae.toFixed(3)}${unit} (${errors[key].count} เงื่อนไข)`;
    byId('shot-history-errors').textContent =
      `MAE Caliper ${error('caliper', 'y')} · ขนาด Aim ${error('aimMagnitude', '°')} · Aim แยกทิศ ${error('signedAim', '°')} · Spin ${error('spin', '')}`;
    byId('shot-history-results').replaceChildren(...matches.map(row => {
      const item = document.createElement('li');
      const [made, missed] = shotCounts(row);
      const correction = shotCorrections(row);
      item.textContent = `${row.course ? row.id + ' · ' + row.course + ' หลุม ' + row.hole + ' · ' : ''}` +
        `${row.input.club} ${row.input.normal}y · ${row.input.distance}y · ลม ${row.input.wind}m ${row.wind.windSide} · Spin จริง ${row.actual.spin ?? '—'}` +
        ` · ${made == null ? 'ไม่ทราบผล' : `ลง ${made} / ไม่ลง ${missed}`} · ${shotEligibilityLabel(row)}` +
        ` · Caliper Δ ${format(correction.caliper, 2)} · ขนาด Aim Δ ${format(correction.aimMagnitude, 2)} · Aim แยกทิศ Δ ${format(correction.signedAim, 2)} · Spin Δ ${format(correction.spin, 0)}` +
        ` · Power เทียบเกจ ${correction.power == null ? '—' : correction.power.toFixed(2) + '%'}` +
        (row.training ? ` · ${row.training.confirmed ? 'ยืนยันเงื่อนไขแล้ว' : 'ยังไม่ยืนยัน'} · สั้น/ยาว ${format(row.training.depth,2)}y · ซ้าย/ขวา ${format(row.training.side,2)}y` : '');
      if (row.actual.windDial != null)
        item.append(document.createTextNode(` · มุมลมจริง ${row.actual.windDial}°`));
      if (row.cEngine) {
        const c = row.cEngine;
        item.append(document.createTextNode(` · C Engine ทดลอง · C ${c.final.toFixed(4)} · Aim ${c.aim.toFixed(2)}° · ระยะข้าง ${c.lateral.toFixed(2)}y`+
          ` · Adaptive Aim ${format(c.adaptiveAim,2)}° · Aim จริง ${format(row.actual.aim,2)}° · ทิศจริง ${row.actual.side==='left'?'ซ้าย':row.actual.side==='right'?'ขวา':'—'}`));
      }
      if (row.landing?.replay) {
        const review = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = 'ดูภาพรีเพลย์';
        review.append(summary);
        review.addEventListener('toggle',async () => {
          if (!review.open || review.children.length>1) return;
          const content = document.createElement('div');
          review.append(content);
          try {
            const blob = await replayImage(row.id);
            if (!blob) {
              content.textContent = 'ไม่พบภาพในเบราว์เซอร์นี้';
              return;
            }
            const url = URL.createObjectURL(blob);
            const image = document.createElement('img');
            image.className = 'replay-evidence';
            image.alt = 'ภาพรีเพลย์ที่บันทึกไว้';
            image.onload = image.onerror = ()=>URL.revokeObjectURL(url);
            image.src = url;
            content.append(image);
          } catch { content.textContent = 'เปิดภาพรีเพลย์ไม่ได้'; }
        });
        item.append(review);
      }
      return item;
    }));
  };
  panel.addEventListener('toggle', render);
  filters.addEventListener('input', render);
  return render;
}
