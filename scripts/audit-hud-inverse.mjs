// Read private observations in place. Emit aggregate research results only.
import {readFileSync} from 'node:fs';
import {prepareNative,nativeCrossing} from '../docs/research/v8/native-flight.mjs';
import {compareMappingFamilies,invertNativeSlope,normalizedGeometry} from './lib/hud-inverse.mjs';

const file=process.argv[2];
if(!file) throw Error('Pass the consolidated Real Game Reference JSON path. Optional second argument: earlier calibration JSON.');
const load=path=>JSON.parse(readFileSync(path,'utf8'));
const archive=load(file);
const RAD=Math.PI/180;
const sign={left:-1,right:1,center:0};
const totals={attempts:0,holed:0,flatControls:0,nonzeroTiltControls:0,missingComparableControls:0,
  earlierCalibrationHoled:0,earlierWithoutComparableControls:0};
const flatReplay=[];
const flatSpuriousSlope=[];
const candidates=[];
const pairedVsPin=[];

for(const bucket of archive.cases) for(const shot of bucket.shots) {
  totals.attempts++;
  const c=bucket.inputs,o=shot.game_observation,d=shot.recommendation_display;
  if(o.result!=='holed') continue;
  totals.holed++;
  const spin=o.actual_spin??o.spin??d?.spin;
  const range=shot.club_range_y??c.club_range_y;
  const power=(o.actual_power_pct??o.power_pct??d?.power_pct??(o.actual_caliper_y??o.caliper_y??d?.caliper_y)/range*100)/100;
  const input={club:shot.club??c.club,shot:c.shot.toLowerCase(),range,ps:{Normal:0,PS1:1}[c.power_shot],
    distance:c.distance_y,height:c.height_m,wind:c.wind_game_display_m,angle:c.wind_dial_angle_deg,lie:c.lie_pct,slope:0,spin};
  const flat=bucket.tee_conditions_confirmation?.flat_tee===true&&c.slope===0;
  const tilt=bucket.ball_tilt;
  if(!Number.isInteger(spin)||!Number.isFinite(power)||(!flat&&!tilt)) {totals.missingComparableControls++;continue;}
  // The only archived tilted setup lacks recorded Lie. Test 100% as a
  // conditional reconstruction and leave it out of confirmed calibration.
  const config=prepareNative({...input,lie:input.lie??100});
  if(config.status) {totals.missingComparableControls++;continue;}
  if(flat) {
    const aim=(o.actual_aim_deg??o.aim_deg??d?.aim_deg)*sign[o.aim_side??d?.aim_side];
    if(!Number.isFinite(aim)) {totals.missingComparableControls++;continue;}
    const yaw=-aim*RAD;
    const replay=nativeCrossing(config,spin,power,yaw);
    if(!replay) {totals.missingComparableControls++;continue;}
    totals.flatControls++;
    flatReplay.push(Math.hypot(replay.x,replay.z-input.distance));
    // A free slope can absorb other model errors even on a confirmed flat tee.
    // This control disproves treating every inverse root as measured terrain.
    const counterfactual=invertNativeSlope(config,{spin,power,aim:yaw},{mode:'pin'});
    if(counterfactual?.root!=null) flatSpuriousSlope.push(counterfactual.root);
    continue;
  }
  const before=d?.aim_yards*sign[d?.aim_side];
  const after=before+o.additional_aim_yards*sign[o.additional_aim_side];
  const geometry=normalizedGeometry(tilt.line,tilt.ball_diameter_pixels);
  const angleDegrees=geometry?.angleDegrees??tilt.displayed_degrees;
  if(![angleDegrees,before,after].every(Number.isFinite)||angleDegrees===0) {totals.missingComparableControls++;continue;}
  const controls={spin,power,windAim:-Math.atan2(before,input.distance),aim:-Math.atan2(after,input.distance)};
  const inverse=invertNativeSlope(config,controls);
  if(inverse?.root==null) {totals.missingComparableControls++;continue;}
  totals.nonzeroTiltControls++;
  const absolute=invertNativeSlope(config,controls,{mode:'pin'});
  const point=inverse.cross(inverse.root);
  const group=JSON.stringify([input.club,input.shot,input.ps,range,input.distance,input.height,input.wind,input.angle,input.lie,angleDegrees]);
  candidates.push({...inverse,group,angleDegrees,geometry,power,spin,club:input.club,shot:input.shot});
  pairedVsPin.push({paired:inverse.root,pin:absolute?.root??null,alongError:point.z-input.distance});
}

if(process.argv[3]) for(const row of load(process.argv[3]).shots??[]) {
  if(row.result!=='holed') continue;
  totals.earlierCalibrationHoled++;
  // The separate early calibration record stores Excel Aim with an observed
  // total side offset, without a confirmed integer Spin or native HUD pose.
  if(!(Number.isInteger(row.actual?.spin)&&row.actual?.spinConfirmed&&row.actual?.ballTiltConfirmed)) {
    totals.earlierWithoutComparableControls++;
  }
}

const bounds=values=>values.length?[Math.min(...values),Math.max(...values)]:null;
const report={...totals,flatReplayMissYards:bounds(flatReplay),flatCounterfactual:{count:flatSpuriousSlope.length,
  inferredSlopeBreak:bounds(flatSpuriousSlope)},
  inverse:{pairedSlopeBreak:bounds(pairedVsPin.map(row=>row.paired)),pinSlopeBreak:bounds(pairedVsPin.map(row=>row.pin).filter(Number.isFinite)),
    alongErrorYards:bounds(pairedVsPin.map(row=>row.alongError)),powerFraction:bounds(candidates.map(row=>row.power)),
    spins:[...new Set(candidates.map(row=>row.spin))],clubs:[...new Set(candidates.map(row=>row.club))],shots:[...new Set(candidates.map(row=>row.shot))],
    hasMatchedNativePixels:candidates.some(row=>row.geometry!==null)},mapping:compareMappingFamilies(candidates)};
console.log(JSON.stringify(report,null,2));
