import {calibrationDiagnostics, calibrationContext, correctedResult, evaluateCalibration} from './adaptive-calibration.mjs';

export function initAdaptiveCalibration(shots,formatResult) {
  const get = id => document.getElementById(id);
  const key = 'pangyaxlab.adaptiveCalibration.v1';
  const toggle = get('adaptive-enabled');
  let state = {enabled:false,versions:[]};
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && Array.isArray(saved.versions)) state = saved;
  } catch {}
  let shot;
  const save = next => {
    try {
      localStorage.setItem(key,JSON.stringify(next));
      state = next;
      render();
    } catch {
      toggle.checked = state.enabled === true;
      get('adaptive-status').textContent = 'บันทึกการตั้งค่าไม่ได้';
    }
  };
  function review() {
    if (!shot) return {};
    const {input,wind,result} = shot;
    const context = calibrationContext(input,wind,result);
    const evidence = evaluateCalibration(shots(),context);
    const fingerprint = evidence && JSON.stringify(evidence);
    return {context,evidence,fingerprint};
  }
  function render() {
    toggle.checked = state.enabled === true;
    const {context,evidence,fingerprint} = review();
    const versions = state.versions.filter(v=>v.context===context);
    const latest = versions.findLast(v=>!v.rolledBackAt);
    const approval = latest?.fingerprint===fingerprint;
    const pass = evidence && ['caliper','power','aim'].some(metric=>evidence.metrics[metric].pass);
    const result = get('adaptive-result');
    result.hidden = true;
    result.textContent = '';
    get('adaptive-approve').disabled = !pass || approval;
    get('adaptive-rollback').disabled = !latest;
    get('adaptive-status').textContent = evidence
      ? `ข้อมูลยืนยัน ${evidence.samples} รายการ · ${pass ? approval ? 'อนุมัติผลทดสอบชุดนี้แล้ว' : 'มีผลทดสอบพร้อมให้พิจารณา' : 'ใช้ Baseline · หลักฐานยังไม่ผ่านเกณฑ์'}`
      : 'ใช้ Baseline · รอผลจากชุดสูตร Excel ที่รองรับการสอบเทียบ';
    get('adaptive-metrics').textContent = evidence ? Object.entries(evidence.metrics).map(([name,m])=>
      `${{caliper:'Caliper (y)',power:'Power (จุด %)',aim:'Aim (°)',spin:'Spin'}[name]} · ${m.count} วัน · ฝึก ${m.train} / ทดสอบ ${m.validation}`+
      (m.baseline==null?'':` · MAE ${m.baseline.toFixed(3)} → ${m.adaptive.toFixed(3)} · Δ ${m.offset.toFixed(3)} · ${m.pass?'ดีขึ้น '+m.validation+'/'+m.validation+' วัน':'ยังไม่ผ่าน'}`)).join('\n') : '';
    get('adaptive-cohorts').textContent = shot ? calibrationDiagnostics(shots(),shot.input).map(g=>{
      const format = (v,n)=>v===null?'ไม่ทราบ':v.toFixed(2)+'y ('+n+')';
      return `${g.key} · ${g.count} รายการ · มัธยฐานหน้า/หลัง ${format(g.depth,g.depths)} · ซ้าย/ขวา ${format(g.side,g.sides)}`;
    }).join('\n') || 'ยังไม่มีประวัติของไม้และท่านี้' : '';
    get('adaptive-log').textContent = versions.map(v=>v.at+' · '+(v.rolledBackAt ? 'ย้อนการอนุมัติ '+v.rolledBackAt : 'อนุมัติ Correction')).reverse().join('\n');
    if (state.enabled && pass && approval) {
      result.textContent = 'Adaptive · ค่าชดเชยจากผลยิงจริง\n'+formatResult(correctedResult(shot.result,shot.input,evidence));
      result.hidden = false;
    }
  }
  toggle.addEventListener('input',event=>event.stopPropagation());
  toggle.addEventListener('change',()=>save({...state,enabled:toggle.checked}));
  get('adaptive-approve').addEventListener('click',()=>{
    const {context,evidence,fingerprint} = review();
    if (!evidence || !['caliper','power','aim'].some(metric=>evidence.metrics[metric].pass)) return;
    save({...state,versions:[...state.versions,{context,fingerprint,at:new Date().toISOString()}]});
  });
  get('adaptive-rollback').addEventListener('click',()=>{
    const {context} = review();
    const latest = state.versions.findLastIndex(v=>v.context===context && !v.rolledBackAt);
    if (latest>=0) save({...state,versions:state.versions.map((v,i)=>i===latest
      ? {...v,rolledBackAt:new Date().toISOString()} : v)});
  });
  get('adaptive-reset').addEventListener('click',()=>save({enabled:false,versions:state.versions.map(v=>v.rolledBackAt ? v
    : {...v,rolledBackAt:new Date().toISOString()})}));
  render();
  return {update(value){shot=value;render();},refresh:render};
}
