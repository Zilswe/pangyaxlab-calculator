import {AIM_LATERAL_TOLERANCE_YARDS} from './physics-solver.mjs';
import {solveAdvanced} from './advanced-solver.mjs';
export {sourceQuantization,sourceIntegerPhase,relaxedSpinCaliper} from './source-quantization.mjs';

export function caliperConsistency(raw, range) {
  if (![raw?.caliper,raw?.percent,range].every(Number.isFinite) || range<=0) return null;
  const powerDerived=range*raw.percent/100;
  return {rawCaliper:raw.caliper,rawPower:raw.percent,powerDerived,delta:raw.caliper-powerDerived,
    tickYards:null,reference360StepYards:range/360,quantizerStatus:'requires-native-source-trace',status:'arithmetic-only',
    warning:'Power-derived Caliper ไม่ใช่คำตอบชดเชย Spin · ต้องแก้ Power/Aim ใหม่เมื่อเปลี่ยน Spin'};
}

export function precisionRisk(input, raw) {
  if (raw?.status==='Unsupported' || !Number.isFinite(raw?.spin)) return null;
  const fractional=Math.abs(raw.spin-Math.round(raw.spin))>1e-9;
  // This is an advisory study boundary, not a physical discontinuity or fit.
  if (input.height<=-60 && input.height>=-80 && fractional) return {
    kind:'deep-height-fractional-spin',
    source:'Precision risk · หลุมต่ำ −60 ถึง −80m และ Spin Excel ทศนิยม',
    warning:'แนะนำเปรียบเทียบ Spin จำนวนเต็มในแบบจำลอง · ยังไม่ยืนยันความแม่นยำในเกม',
  };
  return null;
}

export function integerSpinOptions(input, raw) {
  const max=input.maxSpin??21;
  if (!Number.isFinite(raw?.spin) || !Number.isInteger(max) || max<0 || max>21) return [];
  const integers=[...new Set([Math.floor(raw.spin),Math.ceil(raw.spin)])].filter(spin=>spin>=0&&spin<=max);
  const options=integers.map(spin=>{
    const result=solveAdvanced({...input,spin},raw);
    return {spin,result,deltaCaliper:result.status==='Experimental'?result.caliper-raw.caliper:null,
      deltaPower:result.status==='Experimental'?result.percent-raw.percent:null,
      // Excel screen Aim and geometric Aim have no verified common units.
      deltaAim:null,aimComparison:'different-units',reliability:'Experimental · source-model root; game accuracy unverified'};
  });
  const reference=options.filter(row=>row.result.status==='Experimental').sort((a,b)=>Math.abs(a.spin-raw.spin)-Math.abs(b.spin-raw.spin)||a.spin-b.spin)[0];
  for (const option of options) {
    option.referenceSpin=reference?.spin??null;
    option.deltaAimModel=reference&&option.result.status==='Experimental'?option.result.aimDegrees-reference.result.aimDegrees:null;
    option.deltaCaliperModel=reference&&option.result.status==='Experimental'?option.result.caliper-reference.result.caliper:null;
    option.deltaAimResolution=2*Math.atan2(AIM_LATERAL_TOLERANCE_YARDS,input.distance)*180/Math.PI;
    option.deltaAimResolved=Number.isFinite(option.deltaAimModel)&&Math.abs(option.deltaAimModel)>option.deltaAimResolution;
    option.deltaPowerModel=reference&&option.result.status==='Experimental'?option.result.percent-reference.result.percent:null;
  }
  return options;
}
