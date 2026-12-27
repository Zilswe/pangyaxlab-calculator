import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { simulateAdvanced } from '../docs/wind-reader/v5/advanced-flight.mjs';
import { advancedInput, solveAdvanced } from '../docs/wind-reader/v5/advanced-solver.mjs';
import { evaluateClubShot } from '../docs/wind-reader/v5/club-engine.mjs';
import { excelWind } from '../docs/wind-reader/v5/shot-selection.mjs';
import { windVector } from '../docs/physics.mjs';
import { screenshotWind } from '../docs/wind-reader/v4/integration.mjs';

const radians = Math.PI / 180;
const inputBase = {club:'1W', shot:'dunk', ps:0, range:320, distance:215, height:-80,
  wind:4, angle:0, lie:100, slope:0, maxSpin:21, screenMultiplier:1};
const round = (value, places) => Number(value.toFixed(places));

function replay(input, spin, fraction, aimDegrees, record = false) {
  const flight = advancedInput(input);
  if (flight.status) return null;
  const landing = simulateAdvanced({...flight, spin}, fraction, -aimDegrees * radians, record);
  if (!landing) return null;
  const x = landing.x / 3.2;
  const z = landing.z / 3.2;
  if (record) {
    assert.ok(landing.path.at(-2).y > landing.y);
    assert.ok(Math.abs(landing.y / 3.2 - input.height * 1.094) < 1e-9);
  }
  return {x, y:landing.y / 3.2, z, xError:x, zError:z-input.distance,
    miss:Math.hypot(x,z-input.distance), time:landing.time,
    ...(record ? {sampledApex:Math.max(...landing.path.map(p=>p.y))/3.2} : {})};
}

// V6.1.2 card precision and an independent two-decimal Aim setting hypothesis.
// Actual game input granularity and the two Power controls' equivalence are unknown.
function displayReplay(input, result) {
  const aimCard = round(result.aimDegrees,4);
  const aimHud = round(result.aimDegrees,2);
  const caliperPower = round(result.caliper,1)/input.range;
  const percentPower = round(result.percent,2)/100;
  return {
    caliperCard:replay(input,result.spin,caliperPower,aimCard),
    percentCard:replay(input,result.spin,percentPower,aimCard),
    caliperHudAim:replay(input,result.spin,caliperPower,aimHud),
    percentHudAim:replay(input,result.spin,percentPower,aimHud),
  };
}

function stats() {
  return {cases:0,solved:0,maxMiss:0,failures:{},spins:{},rounding:{}};
}
function accumulate(summary, input, result) {
  summary.cases++;
  if (result.status !== 'Experimental') {
    const reason = result.failureCategory ?? result.status;
    summary.failures[reason] = (summary.failures[reason] ?? 0) + 1;
    return;
  }
  assert.ok(Number.isInteger(result.spin) && result.spin >= 0 && result.spin <= input.maxSpin);
  assert.ok(result.miss <= 0.02 && result.power >= 0 && result.power <= 1);
  summary.solved++;
  summary.maxMiss = Math.max(summary.maxMiss,result.miss);
  summary.spins[result.spin] = (summary.spins[result.spin] ?? 0) + 1;
  for (const [name, landing] of Object.entries(displayReplay(input,result))) {
    const row = summary.rounding[name] ??= {withinTarget:0,maxMiss:0,sumMiss:0,noIntersection:0};
    if (!landing) { row.noIntersection++; continue; }
    row.withinTarget += Number(landing.miss <= 0.02);
    row.maxMiss = Math.max(row.maxMiss,landing.miss);
    row.sumMiss += landing.miss;
  }
}

function checkWindAxes() {
  for (let angle=0; angle<360; angle++) {
    const reading = {status:'Returned Angle', currentAngle:angle};
    const aligned = screenshotWind(reading,'aligned').dial;
    const mirrored = screenshotWind(reading,'mirrored').dial;
    assert.equal(aligned,angle);
    assert.equal(mirrored,(360-angle)%360);
    const flight = advancedInput({...inputBase,angle});
    const vector = windVector(1,flight.angle);
    assert.ok(Math.abs(vector.x-Math.sin(angle*radians)) < 1e-12);
    assert.ok(Math.abs(vector.z-Math.cos(angle*radians)) < 1e-12);
    const excel = excelWind(angle);
    assert.equal(excel.side, vector.z < -1e-12 ? 'head' : 'tail');
    assert.equal(excel.lateral, Math.abs(vector.x)<1e-12 ? null : vector.x>0 ? 'right' : 'left');
  }
}

function windPerturbations(input, power, calm) {
  return [0,90,180,270].map(angle => {
    const hit = replay({...input,angle,wind:4},10,power,0);
    return {angle, x:hit.x-calm.x, z:hit.z-calm.z, time:hit.time};
  });
}

function syntheticStudy() {
  checkWindAxes();
  const study = {status:'Experimental', distance:inputBase.distance, height:inputBase.height, axisAdapterChecks:360, clubs:{}};
  for (const [i,club] of ['1W','2W','3W'].entries()) {
    const base = {...inputBase,club,range:320-i*20};
    const summary = stats();
    const byWind = {};
    for (let wind=1; wind<=9; wind++) {
      byWind[wind] = stats();
      for (let angle=0; angle<360; angle++) {
        const input = {...base,wind,angle};
        // Any legal integer is eligible. Ordering near 10 is only a search seed.
        const result = solveAdvanced(input,{spin:10});
        accumulate(summary,input,result);
        accumulate(byWind[wind],input,result);
      }
    }
    const stratified = stats();
    for (const height of [-80,0]) for (let wind=1; wind<=9; wind++) {
      for (let angle=0; angle<360; angle+=15) for (let spin=0; spin<=base.maxSpin; spin++) {
        const input = {...base,height,wind,angle,spin};
        accumulate(stratified,input,solveAdvanced(input));
      }
    }
    const windByHeight = [];
    const flatPower = solveAdvanced({...base,height:0,wind:0,spin:10}).power;
    for (let height=0; height>=-80; height--) {
      const input = {...base,height,wind:0};
      const solved = solveAdvanced({...input,spin:10});
      const row = {height, status:solved.status};
      if (solved.status === 'Experimental') {
        const calm = replay(input,10,solved.power,0,true);
        row.power = solved.percent;
        row.calm = calm;
        row.wind = windPerturbations(input,solved.power,calm);
        const fixed = replay(input,10,flatPower,0,true);
        row.fixedPower = {percent:100*flatPower,calm:fixed,wind:windPerturbations(input,flatPower,fixed)};
      }
      windByHeight.push(row);
    }
    study.clubs[club] = {summary,byWind,stratified,windByHeight};
    console.error(club, JSON.stringify(summary));
  }
  return study;
}

function privateStudy(filename) {
  const rows = JSON.parse(readFileSync(filename,'utf8'));
  const models = ['models','extra-models','1w-toma-s7'].flatMap(name =>
    JSON.parse(readFileSync(new URL('../docs/wind-reader/v5/'+name+'.json',import.meta.url))));
  return rows.map(row => {
    const input = {...inputBase,...row.environment};
    const flight = advancedInput(input);
    const choice = {club:input.club, shot:input.shot, ps:input.ps, distance:input.range, spin:null};
    const raw = evaluateClubShot(models,choice,input.angle,input,false);
    const candidates = Array.from({length:input.maxSpin+1},(_, spin) => {
      const solved = solveAdvanced({...input,spin},raw);
      const {path,...result} = solved;
      return {spin,...result,rounded:result.status==='Experimental' ? displayReplay(input,result) : null};
    });
    const replayControls = controls => {
      const fraction = controls.percent == null ? controls.caliper/input.range : controls.percent/100;
      return {...controls, assumedPowerFromCaliper:controls.percent==null,
        simulated:replay(input,controls.spin,fraction,controls.aimDegrees,true)};
    };
    return {gameOutcome:row.gameOutcome, bearing:input.angle, sourceBearing:flight.angle,
      excelWind:excelWind(input.angle), windVector:windVector(input.wind,flight.angle), raw,
      candidates, controls:row.controls.map(replayControls),
      bearingSensitivity:[-3,-1,0,1,3].map(offset => {
        const trial = {...input,angle:(input.angle+offset+360)%360,spin:10};
        const result = solveAdvanced(trial,raw);
        return {offset,status:result.status,caliper:result.caliper,aimDegrees:result.aimDegrees,time:result.time};
      })};
  });
}

const [, , mode, output, input] = process.argv;
if (!output || !['synthetic','private'].includes(mode) || (mode==='private' && !input)) {
  throw Error('Usage: node scripts/v613-physics-investigation.mjs synthetic OUTPUT | private OUTPUT INPUT');
}
const result = mode === 'private' ? privateStudy(input) : syntheticStudy();
writeFileSync(output, JSON.stringify(result,null,2)+'\n',{mode:mode==='private' ? 0o600 : 0o644, flag:'wx'});
