import {nativeCrossing,prepareNative} from './native-flight.mjs';
import {solveNative} from './native-solver.mjs';

const RAD=Math.PI/180;
const GRADE_SCALE=0.00875;

export function compareTomahawkSlope(input,player,flat,reading) {
  const fail=reason=>({status:'Unsupported',reason});
  if (input.shot!=='tomahawk' || input.ps!==1) return fail('ผลทดลองนี้ใช้กับ Tomahawk PS1 เท่านั้น');
  if (!reading?.postWind || !Number.isFinite(reading.degrees) || Math.abs(reading.degrees)>=90) {
    return fail('ต้องใช้เส้นเขียวจากช็อตเดิมหลังเผื่อลม');
  }
  if (!Number.isFinite(reading.referenceAimDegrees) || Math.abs(reading.referenceAimDegrees)>=90) {
    return fail('ไม่ทราบแกนแนวเล็งของภาพหลังเผื่อลม');
  }
  if (!flat || !Number.isInteger(flat.spin) || !Number.isFinite(flat.aim) || !Number.isFinite(flat.power)) {
    return fail('ยังไม่มีค่าฐาน V8 ของช็อตนี้');
  }
  const base=prepareNative({...input,spin:flat.spin},player);
  if (base.status) return base;
  const baseline=nativeCrossing(base,flat.spin,flat.power,flat.aim);
  if (!baseline) return fail('ไม่มีจุดตัดระดับหลุมของช็อตฐาน');
  // Competing optical-to-grade hypotheses. The source does not calibrate the HUD.
  const grade=Math.tan(reading.degrees*RAD);
  const nativeSlopeYaw=-reading.referenceAimDegrees*RAD;
  const rows=[1,-1].map(sign=>{
    const nativeSlope=sign*grade/GRADE_SCALE;
    const atFixedControls=nativeCrossing({...base,nativeSlope,nativeSlopeYaw},flat.spin,flat.power,flat.aim);
    const solved=solveNative({...input,spin:flat.spin,nativeSlope,nativeSlopeYaw},player);
    return {sign,nativeSlope,atFixedControls:atFixedControls?{
      deltaX:atFixedControls.x-baseline.x,deltaZ:atFixedControls.z-baseline.z,
    }:null,solved:solved.best??null,reason:solved.reason??null};
  });
  return {status:'Experimental',spin:flat.spin,basePower:flat.power,baseAimYards:flat.aimYards,rows};
}
