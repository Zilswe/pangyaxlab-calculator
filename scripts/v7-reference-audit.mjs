// Pass the latest consolidated private reference file as the first argument.
// Only aggregate counts and errors are printed. Never commit the input file.
import {readFileSync} from 'node:fs';
import {advancedInput} from '../docs/wind-reader/v5/advanced-solver.mjs';
import {simulateAdvanced} from '../docs/wind-reader/v5/advanced-flight.mjs';
import {solveV7} from '../docs/research/v7/solver.mjs';

const doc=JSON.parse(readFileSync(process.argv[2],'utf8'));
const out={cases:doc.cases.length,attempts:0,reportedHoled:0,reportedMissed:0,unclassifiedOutcome:0,
  goldenDisplayControls:0,tiltObservations:0,comparisonOnly:0,completeControls:0,incompleteControls:0,
  replayableFlat:0,flatReplayMissYards:[],pairedFlatSolutions:0,flatSolutionsLost:0,flatResidualDegraded:0};
const conditionalCalibration=[];
const RAD=Math.PI/180;
const side=value=>({left:-1,right:1,center:0})[value];
for (const row of doc.cases) {
  const c=row.inputs;
  for (const shot of row.shots) {
    const o=shot.game_observation, d=shot.recommendation_display;
    out.attempts++;
    if (o.result==='holed') out.reportedHoled++;
    else if (o.result==='missed') out.reportedMissed++;
    else out.unclassifiedOutcome++;
    if (row.version==='6.1.2' && d && o.result==='holed') out.goldenDisplayControls++;
    if (row.ball_tilt) out.tiltObservations++;
    if (o.caliper_unchanged_between_attempts || o.aim_magnitude_range_deg) out.comparisonOnly++;
    const spin=o.actual_spin ?? o.spin ?? d?.spin;
    const range=shot.club_range_y ?? c.club_range_y;
    const caliper=o.actual_caliper_y ?? o.caliper_y ?? d?.caliper_y;
    const power=(o.actual_power_pct ?? o.power_pct ?? d?.power_pct ?? caliper/range*100)/100;
    const angle=o.actual_aim_deg ?? o.aim_deg ?? d?.aim_deg;
    const direction=side(o.aim_side ?? d?.aim_side);
    if (row.ball_tilt?.displayed_degrees && Number.isFinite(o.additional_aim_yards) && d) {
      const distance=c.distance_y;
      const flight=advancedInput({club:c.club,range,shot:c.shot.toLowerCase(),ps:{Normal:0,PS1:1,PS2:2}[c.power_shot],
        distance,height:c.height_m,wind:c.wind_game_display_m,angle:c.wind_dial_angle_deg,
        lie:c.lie_pct ?? 100,slope:0,physicsSlope:0});
      if (!flight.status && Number.isFinite(side(o.additional_aim_side))) {
        const before=simulateAdvanced({...flight,spin},power,-Math.atan2(side(d.aim_side)*d.aim_yards,distance));
        const actualYaw=-Math.atan2(side(d.aim_side)*d.aim_yards+side(o.additional_aim_side)*o.additional_aim_yards,distance);
        const error=slope=>{
          const point=simulateAdvanced({...flight,spin,slope},power,actualYaw);
          return before && point ? (point.x-before.x)/3.2 : NaN;
        };
        let lower=-10, upper=10, lowError=error(lower), highError=error(upper);
        if (Number.isFinite(lowError) && Number.isFinite(highError) && lowError*highError<0) {
          for (let i=0;i<28;i++) {
            const mid=(lower+upper)/2, value=error(mid);
            if (!Number.isFinite(value)) break;
            if (Math.sign(value)===Math.sign(lowError)) {lower=mid;lowError=value;}
            else {upper=mid;highError=value;}
          }
          const root=(lower+upper)/2;
          if (Math.abs(error(root))<0.001) conditionalCalibration.push(root*0.00875/Math.tan(row.ball_tilt.displayed_degrees*RAD));
        }
      }
    }
    if (![angle,direction,power,spin].every(Number.isFinite)) {out.incompleteControls++;continue;}
    out.completeControls++;
    // Only replay explicitly flat rows; display controls are not precise game telemetry.
    if (c.slope!==0 || !Number.isFinite(c.lie_pct) || row.ball_tilt) continue;
    const input={club:shot.club ?? c.club, shot:c.shot.toLowerCase(), ps:{Normal:0,PS1:1,PS2:2}[c.power_shot],range,
      distance:c.distance_y,height:c.height_m,wind:c.wind_game_display_m,angle:c.wind_dial_angle_deg,
      lie:c.lie_pct,slope:0,physicsSlope:0,spin};
    const flight=advancedInput(input);
    if (flight.status) continue;
    const seed={power,aim:-angle*direction*RAD};
    const landing=simulateAdvanced({...flight,spin},seed.power,seed.aim);
    if (landing) {
      out.replayableFlat++;
      out.flatReplayMissYards.push(Math.hypot(landing.x/3.2,landing.z/3.2-input.distance));
    }
    const prior=solveV7(input,{kind:'source',value:0},seed,{fast:false});
    const current=solveV7(input,{kind:'source',value:0},seed);
    if (prior.status==='Experimental' && current.status!=='Experimental') out.flatSolutionsLost++;
    if (prior.status==='Experimental' && current.status==='Experimental') {
      out.pairedFlatSolutions++;
      if (prior.miss<=0.005 && current.miss>0.005) out.flatResidualDegraded++;
    }
  }
}
const sorted=out.flatReplayMissYards.sort((a,b)=>a-b);
out.flatReplayMissYards=sorted.length?{min:sorted[0],median:sorted[Math.floor(sorted.length/2)],max:sorted.at(-1)}:null;
out.conditionalCalibration={roots:conditionalCalibration.length,
  signedScaleRange:conditionalCalibration.length?[Math.min(...conditionalCalibration),Math.max(...conditionalCalibration)]:null,
  assumptions:'100% Lie where absent; paired lateral crossing at fixed displayed Power/Spin; no independent HUD angle or holdout setup'};
console.log(JSON.stringify(out,null,2));
