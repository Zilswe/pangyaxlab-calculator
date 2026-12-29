import {advancedInput} from '../../wind-reader/v5/advanced-solver.mjs';
import {simulateAdvanced} from '../../wind-reader/v5/advanced-flight.mjs';
import {coupledSearch} from '../../wind-reader/v5/coupled-search.mjs';

const SCALE = 3.2;
// The experimental fast path must exceed the V6 search's 0.005y target.
// Otherwise keep its original fallback, acceptance, and coverage.
const FAST_TARGET = 0.0005;
const RAD = Math.PI/180;
const invalid = reason => ({status:'Unsupported',reason});

export function nativeSlopeFor(tilt) {
  if (tilt.kind==='source') return Number.isFinite(tilt.value) ? tilt.value : null;
  if (tilt.kind!=='hud' || tilt.frame!=='post-wind' || !Number.isFinite(tilt.value) ||
      Math.abs(tilt.value)>=90) return null;
  if (tilt.value===0) return 0;
  // Signed factor is external evidence, not a fitted default. The HUD reading
  // is optical pitch; tan(angle) is only a slope ratio if that mapping holds.
  if (!Number.isFinite(tilt.signedScale) || tilt.signedScale===0) return null;
  return tilt.signedScale*Math.tan(tilt.value*RAD)/0.00875;
}

export function findShot(flight, spin, seed, {fast=true}={}) {
  let evaluations=0;
  let point;
  const sample = (power,aim) => {
    evaluations++;
    const crossing=simulateAdvanced({...flight,spin},power,aim);
    if (!crossing) return null;
    const xError=crossing.x/SCALE, zError=crossing.z/SCALE-flight.distance;
    return {spin,power,aim,xError,zError,miss:Math.hypot(xError,zError)};
  };
  if (fast && seed && Number.isFinite(seed.aim) && seed.power>=0 && seed.power<=1) {
    point=sample(seed.power,seed.aim);
    let jacobian;
    for (let step=0;point && step<8;step++) {
      if (point.miss<=FAST_TARGET) return {solution:point,evaluations,method:'warm-secant'};
      if (!jacobian) {
        const dp=point.power>0.9999?-1e-4:1e-4;
        const p=sample(point.power+dp,point.aim);
        if (!p) break;
        // Rotation supplies a cheap initial yaw derivative. Wind and slope
        // are not rotation-invariant, so only the full flight can accept it.
        jacobian=[(p.xError-point.xError)/dp,-(point.zError+flight.distance),
          (p.zError-point.zError)/dp,point.xError];
      }
      const [j00,j01,j10,j11]=jacobian;
      const det=j00*j11-j01*j10;
      if (!Number.isFinite(det) || Math.abs(det)<1e-10) break;
      const dp=(-point.xError*j11+point.zError*j01)/det;
      const da=(point.xError*j10-point.zError*j00)/det;
      const bounded=Math.max(1,Math.abs(dp)/0.2,Math.abs(da)/(Math.PI/4));
      let next;
      for (let backtrack=0;backtrack<4;backtrack++) {
        const factor=2**(-backtrack)/bounded;
        const trial=sample(Math.max(0,Math.min(1,point.power+dp*factor)),point.aim+da*factor);
        if (trial && trial.miss<point.miss) {next=trial;break;}
      }
      if (!next) break;
      const u=next.power-point.power, v=next.aim-point.aim;
      const norm=u*u+v*v;
      const x=(next.xError-point.xError-j00*u-j01*v)/norm;
      const z=(next.zError-point.zError-j10*u-j11*v)/norm;
      jacobian=[j00+x*u,j01+x*v,j10+z*u,j11+z*v];
      point=next;
    }
  }
  const fallback=coupledSearch(flight,spin,seed);
  return {...fallback,evaluations:evaluations+fallback.evaluations,method:'v6-fallback'};
}

export function solveV7(input, tilt, seed, options) {
  if (input.slope!==0 || (input.physicsSlope!=null && input.physicsSlope!==0)) {
    return invalid('Excel/Physics Slope ต้องเป็น 0 ก่อนใช้ลูกเอียงในการจำลอง');
  }
  if (!Number.isInteger(input.spin) || input.spin<0 || input.spin>21) return invalid('Spin ต้องเป็นจำนวนเต็ม 0–21');
  const slope=nativeSlopeFor(tilt);
  if (slope===null) return invalid('องศา HUD ยังไม่มีค่าแปลงพร้อมเครื่องหมายที่ยืนยันได้');
  const flight=advancedInput({...input,physicsSlope:slope,physicsSlopeConfirmed:true});
  if (flight.status) return flight;
  const search=findShot(flight,input.spin,seed,options);
  if (!search.solution) return {...invalid('ไม่พบจุดตัดหลุมในขอบเขตการค้นหา'),evaluations:search.evaluations};
  const shot={...search.solution};
  shot.aim=((shot.aim+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
  const aimDegrees=-shot.aim/RAD;
  const aimYards=Math.abs(aimDegrees)<90 ? input.distance*Math.tan(-shot.aim) : null;
  return {...shot,aimDegrees,aimYards,caliper:input.range*shot.power,
    status:'Experimental',method:search.method,evaluations:search.evaluations};
}
