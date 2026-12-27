import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {advancedInput} from '../docs/wind-reader/v5/advanced-solver.mjs';
import {simulateAdvanced} from '../docs/wind-reader/v5/advanced-flight.mjs';
import {windVector} from '../docs/physics.mjs';

const RAD = Math.PI / 180;
const wrap = angle => (angle + 360) % 360;
const [inputPath,outputPath] = process.argv.slice(2);
if (!inputPath || !outputPath) throw Error('Usage: node scripts/v613-game-physics-audit.mjs PRIVATE_JSON PRIVATE_OUTPUT');
const dataset = JSON.parse(readFileSync(inputPath,'utf8'));
assert.equal(dataset.schema_version,1);

function inputFor(conditions, shot) {
  return {club:conditions.club ?? shot.club, range:conditions.club_range_y ?? shot.club_range_y,
    shot:conditions.shot.toLowerCase(), ps:0, distance:conditions.distance_y,
    height:conditions.height_m, wind:conditions.wind_game_display_m, angle:conditions.wind_dial_angle_deg,
    lie:conditions.lie_pct,slope:conditions.slope,maxSpin:21};
}

function replay(input,spin,power,aimDegrees,bearing=input.angle,height=input.height) {
  const flight = advancedInput({...input,angle:wrap(bearing),height});
  if (flight.status) return {status:flight.status,reason:flight.reason};
  const aim = -aimDegrees*RAD;
  const hit = simulateAdvanced({...flight,spin},power,aim,true);
  if (!hit) return {status:'No descending intersection'};
  assert.ok(hit.path.at(-2).y>hit.y);
  const x = hit.x/3.2;
  const z = hit.z/3.2;
  const wind = windVector(input.wind,flight.angle);
  return {status:'Experimental',bearing:wrap(bearing),modelWind:wind,time:hit.time,
    xError:x,zError:z-input.distance,miss:Math.hypot(x,z-input.distance),
    heightYards:hit.y/3.2,geometricAimYards:input.distance*Math.tan(aimDegrees*RAD)};
}

const results=[];
for (const row of dataset.cases) for (const shot of row.shots) {
  const input = inputFor(row.inputs,shot);
  const observed = shot.game_observation;
  const display = shot.recommendation_display;
  const controls = display ?? observed;
  const {spin,caliper_y:caliper,aim_deg:aim,aim_side:side} = controls;
  const entry = {id:shot.id, outcome:observed.result, controlEvidence:display ? 'reported recommendation display' : 'reported actual settings', input};
  results.push(entry);
  if (![spin,caliper,aim].every(Number.isFinite) || !['left','right'].includes(side)) {
    entry.controlEvidence='incomplete';
    if (Number.isFinite(observed.reference_caliper_y) && Number.isFinite(aim)) {
      const reference=row.shots.find(candidate=>candidate.recommendation_display?.spin===spin);
      if (reference) {
        const original=reference.recommendation_display;
        const signed=original.aim_side==='left'?-1:1;
        const power=observed.reference_caliper_y/input.range;
        entry.hypotheticalSameControls={
          evidence:'counterfactual only: other controls and side were not confirmed',
          before:replay(input,spin,power,signed*original.aim_deg),
          after:replay(input,spin,power,signed*aim),
        };
      }
    }
    continue;
  }

  const signedAim=side==='left' ? -aim : aim;
  const power=caliper/input.range;
  const launch = {spin,caliperAssumedPower:power,displayedPower:display?.power_pct??null,signedAim};
  entry.launch = launch;
  entry.base = replay(input,spin,power,signedAim);
  entry.frame = {
    plusReportedAim:replay(input,spin,power,signedAim,input.angle+signedAim),
    minusReportedAim:replay(input,spin,power,signedAim,input.angle-signedAim),
  };
  entry.controls = {
    roundedAimHundredth:replay(input,spin,power,Number(signedAim.toFixed(2))),
    percentAsEntry:display?.power_pct==null ? null : replay(input,spin,display.power_pct/100,signedAim),
  };
  // Isolate two distinct effects: an exact unit conversion at the same
  // reported height, and a counterfactual shallower plane at fixed launch.
  entry.height = {
    exactMetresToYards:replay(input,spin,power,signedAim,input.angle,input.height/(0.9144*1.094)),
    planeMinus60m:replay(input,spin,power,signedAim,input.angle,-60),
  };
}
writeFileSync(outputPath,JSON.stringify({
  source:'External user reference. Only modeled replay residuals are numeric.',
  coordinateSystem:'X right positive; Z long positive; geometry relative to pin in the simulator',
  noParametersFitted:true,results
},null,2)+'\n',{mode:0o600,flag:'wx'});
