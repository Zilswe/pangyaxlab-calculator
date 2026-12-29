import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {advancedInput} from '../docs/wind-reader/v5/advanced-solver.mjs';
import {simulateAdvanced} from '../docs/wind-reader/v5/advanced-flight.mjs';
import {nativeCrossing,prepareNative} from '../docs/research/v8/native-flight.mjs';
import {solveNative} from '../docs/research/v8/native-solver.mjs';

const reference=JSON.parse(readFileSync(process.argv[2],'utf8'));
const {solveV7}=await import(pathToFileURL(resolve(process.argv[3])).href);
const counts={attempts:0,eligibleFlat:0,incompleteOrTilted:0,paired:0,goldenFlatReplays:0,
  worstSourceFlightDeltaYards:0,worstV6MissYards:0,worstV7SolverResidual:0,worstV8SolverResidual:0};
const sign={left:-1,right:1,center:0};

for (const row of reference.cases) for (const shot of row.shots) {
  counts.attempts++;
  const c=row.inputs, o=shot.game_observation, d=shot.recommendation_display;
  const spin=o.actual_spin??o.spin??d?.spin;
  const signedAim=(o.actual_aim_deg??o.aim_deg??d?.aim_deg)*sign[o.aim_side??d?.aim_side];
  const range=shot.club_range_y??c.club_range_y;
  const power=(o.actual_power_pct??o.power_pct??d?.power_pct??(o.actual_caliper_y??o.caliper_y??d?.caliper_y)/range*100)/100;
  if (row.ball_tilt||c.slope!==0||![spin,signedAim,c.lie_pct,power].every(Number.isFinite)) {
    counts.incompleteOrTilted++;
    continue;
  }
  counts.eligibleFlat++;
  const input={club:shot.club??c.club,shot:c.shot.toLowerCase(),ps:{Normal:0,PS1:1}[c.power_shot],range,
    distance:c.distance_y,height:c.height_m,wind:c.wind_game_display_m,angle:c.wind_dial_angle_deg,
    lie:c.lie_pct,slope:0,spin};
  const aim=-signedAim*Math.PI/180, v6=advancedInput(input), v8=prepareNative(input);
  if (v6.status||v8.status) continue;
  const a=simulateAdvanced({...v6,spin},power,aim), b=nativeCrossing(v8,spin,power,aim);
  if (!a||!b) continue;
  const delta=Math.hypot(a.x/3.2-b.x,a.z/3.2-b.z);
  counts.worstSourceFlightDeltaYards=Math.max(counts.worstSourceFlightDeltaYards,delta);
  counts.worstV6MissYards=Math.max(counts.worstV6MissYards,Math.hypot(a.x/3.2,a.z/3.2-input.distance));
  const seven=solveV7(input,{kind:'source',value:0},{power,aim}), eight=solveNative(input);
  if (seven.status==='Experimental'&&eight.status==='Experimental') {
    counts.paired++;
    if (row.version==='6.1.2'&&d&&o.result==='holed') counts.goldenFlatReplays++;
    counts.worstV7SolverResidual=Math.max(counts.worstV7SolverResidual,seven.miss);
    counts.worstV8SolverResidual=Math.max(counts.worstV8SolverResidual,eight.best.miss);
  }
}
console.log(JSON.stringify(counts,null,2));
