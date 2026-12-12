import { calibrationProposal, createShotLearning, exportShots, importShots } from './shot-learning.mjs';

const byId = id => document.getElementById(id);
const outcomeLabel = { holed: 'ลงหลุม', missed: 'ไม่ลงหลุม', left: 'พลาดซ้าย', right: 'พลาดขวา',
  short: 'สั้น', long: 'ยาว', unknown: 'ไม่ทราบสาเหตุ' };
const optionalNumber = input => Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : null;
const metricNames = { caliper: 'Caliper (y)', spin: 'Spin', aim: 'ขนาดมุมเล็ง (°)' };

export function initShotLearning(applyProfile) {
  const store = createShotLearning(() => window.localStorage);
  const profileForm = byId('club-upgrade');
  const form = byId('shot-record');
  const open = byId('open-shot-record');
  const status = byId('learning-status');
  let snapshot;

  const profileSelection = () => [profileForm.elements.club.value, profileForm.elements.normal.valueAsNumber];
  function formatProposal(proposal) {
    return Object.entries(proposal).map(([key, value]) =>
      `${metricNames[key]} ${value.offset === null ? '—' : (value.offset > 0 ? '+' : '') + value.offset.toFixed(3)} · n=${value.count}`).join('\n');
  }

  function showProfile(loadCurrent) {
    const club = profileForm.elements.club.value;
    const profile = store.profile(club);
    if (loadCurrent) profileForm.elements.normal.value = profile.current;
    const [, range] = profileSelection();
    const equipment = store.equipment(club, range);
    for (const field of ['powerBonus', 'cardBonus', 'maxSpin']) profileForm.elements[field].value = equipment[field] ?? '';
    byId('profile-summary').textContent = `ปัจจุบัน ${profile.current}y · ก่อนหน้า ${profile.previous ?? '—'} · ` +
      `ประวัติ ${profile.upgrades.map(entry => `${entry.from}→${entry.to}y`).join(', ') || '—'}`;
    renderHistory();
  }

  function renderHistory() {
    const [club, range] = profileSelection();
    const shots = store.shots();
    const proposal = calibrationProposal(shots, club, range);
    byId('calibration-proposal').textContent = `ข้อเสนอจากช็อตลงหลุมที่มีค่าจริง (ค่าจริง − คำนวณ)\n${formatProposal(proposal)}\nใช้เปรียบเทียบเท่านั้น กลุ่มตัวอย่างอาจซ้ำเงื่อนไขเดิม`;
    const { active, calibration } = store.equipment(club, range);
    byId('calibration-version').textContent = active === null ? 'ยังไม่มีเวอร์ชันอ้างอิง' :
      `เวอร์ชันอ้างอิง ${active + 1}/${calibration.length}\n${formatProposal(calibration[active].proposal)}`;
    byId('rollback-calibration').disabled = active === null;
    byId('save-calibration').disabled = !Object.values(proposal).some(item => item.count);
    byId('recent-shots').replaceChildren(...shots.filter(row => row.input.club === club && row.input.normal === range)
      .slice().reverse().slice(0, 10).map(row => {
        const item = document.createElement('li');
        item.textContent = `${outcomeLabel[row.outcome]} · ${row.input.distance}y · ${row.wind.dial}° · Caliper ${row.actual.caliper ?? '—'} · Spin ${row.actual.spin ?? '—'} · Aim ${row.actual.aim ?? '—'}°`;
        return item;
      }));
  }

  profileForm.elements.club.addEventListener('change', () => showProfile(true));
  profileForm.elements.normal.addEventListener('change', () => showProfile(false));
  profileForm.addEventListener('submit', event => {
    event.preventDefault();
    try {
      const [club, range] = profileSelection();
      store.setProfile(club, range, Object.fromEntries(['powerBonus', 'cardBonus', 'maxSpin']
        .map(field => [field, optionalNumber(profileForm.elements[field])])));
      showProfile(true);
      applyProfile(club, range);
      status.textContent = 'บันทึกโปรไฟล์แล้ว';
    } catch (error) { status.textContent = error.message; }
  });
  for (const [id, action] of [['save-calibration', 'saveCalibration'], ['rollback-calibration', 'rollback']]) {
    byId(id).addEventListener('click', () => {
      try {
        store[action](...profileSelection());
        renderHistory();
        status.textContent = 'อัปเดตเวอร์ชันอ้างอิงแล้ว';
      } catch (error) { status.textContent = error.message; }
    });
  }

  for (const type of ['json', 'csv']) {
    byId('export-' + type).addEventListener('click', () => {
      const data = exportShots(store.shots(), type);
      const url = URL.createObjectURL(new Blob([data], { type: type === 'json' ? 'application/json' : 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'pangyaxlab-shots.' + type;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }
  byId('import-shots').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    try {
      const count = store.shots().length;
      store.import(importShots(await file.text(), /\.csv$/i.test(file.name) ? 'csv' : 'json'));
      status.textContent = `นำเข้า ${store.shots().length - count} รายการใหม่`;
      renderHistory();
    } catch (error) { status.textContent = error.message; }
  });

  open.addEventListener('click', () => {
    if (!snapshot) return;
    form.hidden = false;
    byId('record-status').textContent = '';
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!snapshot) return;
    const { input, wind, result, candidates } = snapshot;
    const options = form.elements;
    const prediction = result.error ? candidates.find(item => String(item.range) === options.candidate.value) : result;
    const predicted = prediction ? { source: prediction.source, percent: prediction.percent, caliper: prediction.caliper,
      pb: prediction.pb, spin: prediction.spin ?? null, aim: prediction.aim?.aimDegrees ?? null, side: prediction.aim?.side ?? null,
      anchorRange: prediction.range ?? null } : null;
    const actual = Object.fromEntries(['caliper', 'spin', 'aim', 'power', 'lateral'].map(field => [field, optionalNumber(options[field])]));
    actual.side = options.side.value || null;
    actual.club = options.actualClub.value || null;
    actual.normal = optionalNumber(options.actualNormal);
    try {
      store.import([{ id: crypto.randomUUID(), at: new Date().toISOString(), input, wind, predicted, actual,
        outcome: options.outcome.value, equipment: store.equipment(input.club, input.normal) }]);
      form.reset();
      byId('record-status').textContent = 'บันทึกผลยิงแล้ว';
      byId('shot-learning').open = true;
      profileForm.elements.club.value = input.club;
      profileForm.elements.normal.value = input.normal;
      showProfile(false);
    } catch (error) { byId('record-status').textContent = error.message; }
  });
  showProfile(true);

  return {
    current: club => store.profile(club).current,
    confirmUpgrade(club, range) {
      try {
        const { powerBonus, cardBonus, maxSpin } = store.equipment(club, range);
        store.setProfile(club, range, { powerBonus, cardBonus, maxSpin });
        profileForm.elements.club.value = club;
        showProfile(true);
        applyProfile(club, range);
      } catch (error) { status.textContent = error.message; byId('shot-learning').open = true; }
    },
    useShot(value) {
      snapshot = value;
      form.hidden = true;
      form.reset();
      open.hidden = !value;
      if (!value) return;
      optionsForCandidates(value.candidates);
    },
  };

  function optionsForCandidates(candidates) {
    const select = form.elements.candidate;
    select.replaceChildren(new Option('งดเลือกผลอ้างอิง', ''), ...candidates.map(row => new Option(row.source, row.range)));
    byId('record-candidate').hidden = !candidates.length;
  }
}
