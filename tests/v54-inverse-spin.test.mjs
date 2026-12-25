import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { evaluateClubShot } from '../docs/wind-reader/v5/club-engine.mjs';
import { invertSpinPhase } from '../docs/wind-reader/v5/inverse-spin.mjs';

const read = path => JSON.parse(readFileSync(new URL(path,import.meta.url)));
const models = ['models','extra-models'].flatMap(name => read('../docs/wind-reader/v5/'+name+'.json'));
const [baseline,...counterfactuals] = read('./v54-spin-references.json');
const sourceInputs = {distance:224.42,height:-3.41,wind:4};
const shot = (distance, input={}, spin=null, direction=80.9) => evaluateClubShot(models,
  {club:'1W',shot:'dunk',ps:0,spin,distance},direction,{...sourceInputs,...input},true);
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);

test('back-substitution recovers 10 and 11 in Calc but breaks the original power constraint',()=>{
  const reference=shot(300);
  near(reference.spinEquation.gain,baseline.gain);
  near(reference.spinEquation.power,baseline.powerCell);
  for(const probe of counterfactuals) {
    const result=shot(300,{spin:probe.requested});
    assert.equal(result.status,'Unsupported');
    assert.equal(result.caliper,undefined);
    assert.equal(result.spinSolver.selected,null);
    const [check]=result.spinSolver.phaseChecks;
    assert.equal(check.rootCount,72);
    near(check.nearestPower,probe.powerCell);
    near(check.spinResidual,probe.spinCell-probe.requested);
    near(check.powerResidual,probe.powerCell-baseline.powerCell);
    assert.ok(Math.abs(check.powerResidual)>.04);
  }
  assert.equal(reference.spinSolver.status,'unsupported');
  assert.equal(reference.playableSpin,null);
  for(const [key,expected] of Object.entries(baseline.expected)) {
    near(key==='hwiCoefficient'?reference.hwiCoefficient.value:reference[key],expected);
  }
});

test('a flat response and an out-of-domain spin are explicitly separated',()=>{
  assert.equal(invertSpinPhase({power:87,gain:0,group:11,powerFloor:80},11).rootCount,'continuous');
  assert.equal(invertSpinPhase({power:87,gain:0,group:11,powerFloor:80},10).rootCount,0);
  assert.equal(invertSpinPhase({power:87,gain:.5,group:11,powerFloor:80},10).rootCount,0);
  assert.equal(shot(300,{spin:30},11).spinSolver.phaseChecks[0].rootCount,0);
  assert.equal(shot(320).spinSolver.status,'unsupported');
  assert.equal(shot(320).spinEquation.spinCell,'1w s11!B25');
  assert.equal(shot(320,{},null,99.1).spinEquation.spinCell,'1w s11!B30');
  assert.equal(shot(310,{spin:10}).status,'Unsupported');
});

test('Auto and Manual select complete native results within the saved spin cap',()=>{
  const input={distance:236,height:-7,wind:2,slope:-.15};
  const auto=shot(280,input,null,75.8);
  assert.equal(auto.playableSpin,10);
  assert.deepEqual(auto.spinSolver.options.map(item=>item.spin),[10,30]);
  const native=shot(280,{...input,spin:30},null,75.8);
  assert.equal(native.playableSpin,30);
  assert.equal(native.spinSolver.spinResidual,0);
  assert.equal(native.spinSolver.excelSpin,10);
  const workbookRows=read('./v53-excel-references.json');
  for(const [key,expected] of Object.entries(workbookRows.at(-1).expected)) {
    near(key==='hwiCoefficient'?native.hwiCoefficient.value:native[key],expected);
  }
  assert.equal(shot(280,{...input,spin:30,maxSpin:11},null,75.8).status,'Unsupported');
  const capped=shot(280,{...input,maxSpin:8},null,75.8);
  assert.equal(capped.status,'Unsupported');
  assert.equal(capped.field,'spin');
  assert.equal(capped.caliper,undefined);
});

test('the native 6I range keeps its combined output at Spin 6',()=>{
  const choice={club:'6I',shot:'iron',ps:0,spin:null,distance:150};
  const input={distance:75,height:-2,wind:2};
  const auto=evaluateClubShot(models,choice,80.9,input,true);
  const manual=evaluateClubShot(models,choice,80.9,{...input,spin:6},true);
  assert.equal(manual.playableSpin,6);
  assert.equal(manual.method,'workbook-parameter');
  assert.equal(auto.caliper,manual.caliper);
  assert.equal(auto.pbScreen,manual.pbScreen);
  assert.equal(evaluateClubShot(models,choice,80.9,{...input,spin:5},true).status,'Unsupported');
});
