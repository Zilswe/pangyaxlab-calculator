import {simulateAdvanced} from './advanced-flight.mjs';

// Numerical search of the existing flight equations. Power stays in [0,1].
// Yaw may span the full circle so strong wind is not restricted to ±90°.
export function coupledSearch(flight, spin, previous, budget = 1500) {
  let evaluations = 0;
  let best = null;
  const sample = (power, aim) => {
    if (evaluations >= budget) return null;
    evaluations++;
    aim = ((aim+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
    const landing = simulateAdvanced({...flight,spin}, power, aim);
    if (!landing) return null;
    const xError = landing.x / 3.2;
    const zError = landing.z / 3.2 - flight.distance;
    const trial = {spin,power,aim,xError,zError,miss:Math.hypot(xError,zError)};
    if (!best || trial.miss < best.miss) best = trial;
    return trial;
  };
  const seeds = previous ? [[previous.power,previous.aim]] : [];
  seeds.push([0.02,0],[0.1,0],[0.5,0],[1,0],[0.05,Math.PI/2],[0.05,-Math.PI/2],[0.1,Math.PI],[0.5,Math.PI]);
  for (const [power,aim] of seeds) {
    let point = sample(power,aim);
    for (let iteration=0;point && iteration<24;iteration++) {
      if (point.miss<=0.005) return {solution:point,evaluations};
      const dp = point.power>=0.9999 ? -0.0001 : 0.0001;
      const da = 0.0001;
      const byPower = sample(point.power+dp,point.aim);
      const byAim = sample(point.power,point.aim+da);
      if (!byPower || !byAim) break;
      const j00=(byPower.xError-point.xError)/dp;
      const j10=(byPower.zError-point.zError)/dp;
      const j01=(byAim.xError-point.xError)/da;
      const j11=(byAim.zError-point.zError)/da;
      const determinant=j00*j11-j01*j10;
      if (!Number.isFinite(determinant) || Math.abs(determinant)<1e-10) break;
      let powerStep=(-point.xError*j11+point.zError*j01)/determinant;
      let aimStep=(-point.zError*j00+point.xError*j10)/determinant;
      const scale=Math.max(1,Math.abs(powerStep)/0.2,Math.abs(aimStep)/(Math.PI/4));
      powerStep/=scale;
      aimStep/=scale;
      let accepted=null;
      for (let backtrack=0;backtrack<7;backtrack++) {
        const factor=2**(-backtrack);
        const nextPower=Math.max(0,Math.min(1,point.power+powerStep*factor));
        const next=sample(nextPower,point.aim+aimStep*factor);
        if (next && next.miss<point.miss) {accepted=next;break;}
      }
      if (!accepted) break;
      point=accepted;
    }
  }
  return {solution:best?.miss<=0.02 ? best : null,evaluations,best};
}
