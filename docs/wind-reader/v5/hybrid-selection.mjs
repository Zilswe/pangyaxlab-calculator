import {precisionRisk,integerSpinOptions,caliperConsistency} from './precision-engine.mjs';
import {knownShotIssue} from './known-shot-issues.mjs';
import {solveRobustShot,rankAlternatives} from './advanced-solver.mjs';

const outputs = ['caliper','percent','spin','aimScreen','pbScreen'];
export function usableExcel(result, input) {
  return result && result.status !== 'Unsupported' && outputs.every(key=>Number.isFinite(result[key])) &&
    result.percent>0 && result.percent<=100 && result.spin>=0 && result.spin<=(input.maxSpin ?? 21) &&
    (input.spin == null || result.spin===input.spin);
}

export function preferExcel(result, input) {
  // Native source status is Unverified because game units are not certified.
  // Preserve Exact, workbook-parameter and Recovered outputs without rounding.
  return usableExcel(result,input) && result.status !== 'Estimated';
}

export function precisionPhysics(input, excel) {
  if (!knownShotIssue(input) && precisionRisk(input,excel) && input.spin==null) {
    const options=integerSpinOptions(input,excel);
    const ranked=rankAlternatives(options.map(option=>({result:option.result})));
    if (ranked[0]?.result.status==='Experimental') return {...ranked[0].result,integerCompensationOptions:options};
  }
  return solveRobustShot(input,excel);
}

export function resolveHybrid(input, excel, simulate = precisionPhysics) {
  const advisory = knownShotIssue(input) ?? precisionRisk(input,excel);
  if (preferExcel(excel,input)) {
    return {engine:'excel',status:excel.status,reason:'ใช้สูตร Excel ตรงหรือสูตรต้นทางที่กู้คืนได้'+(advisory?' · '+advisory.source+' · เปรียบเทียบ Experimental ได้โดยกดเลือกเอง':''),advisory,result:excel};
  }
  const physics = simulate(input,excel?.status==='Unsupported' ? {} : excel);
  if (physics.status==='Experimental' && physics.miss<=0.02 &&
      Number.isInteger(physics.spin) && physics.spin>=0 && physics.spin<=(input.maxSpin ?? 21)) {
    return {engine:'physics',status:'Experimental',reason:advisory ? advisory.source + (advisory.kind ? '' : advisory.locationConfirmed ? '' : ' · จับคู่เงื่อนไขตัวเลข สนาม/หลุมยังไม่ยืนยัน') + ' · ' + advisory.warning : excel?.reason ?? 'ไม่มีผล Excel ตรงที่ใช้ได้ · แสดงผลจำลอง',
      advisory,
      result:physics,precision:{consistency:caliperConsistency(excel,input.range),options:physics.integerCompensationOptions??integerSpinOptions(input,excel)},excelStatus:excel?.status??'missing'};
  }
  if (advisory) return {engine:null,status:'Unsupported',reason:advisory.source+' · Physics ยังไม่พบคำตอบ · '+physics.reason,advisory,result:physics};
  if (excel?.status==='Estimated' && usableExcel(excel,input)) {
    return {engine:'excel',status:'Estimated',reason:'ใช้ Excel Estimated · Physics ยังไม่พบคำตอบ',result:excel,
      physicsFailure:physics.reason};
  }
  return {engine:null,status:'Unsupported',reason:'ยังไม่มีผลที่ใช้งานได้จาก Excel หรือ Physics',
    excelReason:excel?.reason,physicsReason:physics.reason,result:physics};
}
