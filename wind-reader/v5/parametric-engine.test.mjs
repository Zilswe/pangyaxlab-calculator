import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {calculateModel} from './model-engine.mjs';
import {evaluateClubShot} from './club-engine.mjs';

const read = file => JSON.parse(readFileSync(new URL(file,import.meta.url)));
const models = [...read('models.json'), ...read('extra-models.json')];
const refs = read('parametric-references.json');
const input = refs.source[0].input;
const normal = {club:'1W',shot:'dunk',ps:0,spin:11,distance:300};
let fields=0,maxError=0;
function equalFields(actual, expected) {
  assert.notEqual(actual.status,'Unsupported',actual.reason);
  for(const [key,value] of Object.entries(expected)) {
    if(value===null) assert.equal(actual[key],null,key);
    else {
      const error=Math.abs(actual[key]-value);
      assert.ok(error<1e-8,`${key}: ${actual[key]} vs ${value}`);
      maxError=Math.max(maxError,error);
    }
    fields++;
  }
}

test('native source cells match independent recalculations for uphill and variable 6I',()=>{
  assert.equal(refs.source.length,12);
  for(const reference of refs.source) {
    const model=models.find(m=>m.id===reference.model);
    const extra=reference.club===150?{clubDistance:150,spin:6}:{};
    const result=calculateModel(model,{...reference.input,...extra});
    if(Object.values(reference.expected).some(v=>typeof v==='string'&&v.startsWith('#'))) {
      assert.equal(result.status,'Unsupported',reference.model);
    } else equalFields(result,reference.expected);
  }
  const iron=evaluateClubShot(models,{club:'6I',shot:'iron',ps:0,spin:6,distance:150},
    80.9,refs.source[6].input,true);
  assert.equal(iron.method,'workbook-parameter');
  equalFields(iron,refs.source[6].expected);
  const positive=evaluateClubShot(models,{...normal,distance:310},80.9,{...input,height:3},true);
  assert.equal(positive.status,'Estimated');
});

test('independent Calc sheet reproduces the new range steps and spin response',()=>{
  assert.equal(refs.fit.length,3);
  for(const row of refs.fit) {
    const result=evaluateClubShot(models,{...normal,distance:row.club},80.9,input,true);
    assert.equal(result.status,'Estimated');
    assert.equal(result.method,row.club===310?'interpolation':'extrapolation');
    equalFields(result,row.expected);
  }
});

test('range sweep covers every 1W length for the reference conditions without swapping models',()=>{
  for(const direction of [80.9,99.1]) {
    for(let distance=270;distance<=358;distance++) {
      const result=evaluateClubShot(models,{...normal,spin:null,distance},direction,input,true);
      assert.notEqual(result.status,'Unsupported',direction+' / '+distance);
      assert.ok(result.caliper<=distance&&result.percent>0&&result.percent<=100);
    }
  }
  assert.equal(evaluateClubShot(models,normal,80.9,input,true).model,'dunk300-s11-tail');
  assert.equal(evaluateClubShot(models,{...normal,distance:359},80.9,input,true).status,'Unsupported');
  assert.equal(evaluateClubShot(models,{...normal,distance:310},80.9,{...input,spin:10},true).status,'Unsupported');
});

test('paired wood and shot profiles use independent source branches and guard unsupported extrapolation',()=>{
  for(const [club,shot,ps,spin,distance,expected,flag] of [
    ['2W','dunk',0,11,290,[280,300],224.42],
    ['3W','dunk',0,11,270,[260,280],224.42],
    ['1W','tomahawk',1,7,328,[318,338],224.42],
    ['1W','spike',1,7,328,[318,338],305],
  ]) {
    const result=evaluateClubShot(models,{club,shot,ps,spin,distance},80.9,{...input,distance:flag},true);
    assert.deepEqual(result.anchors,expected,JSON.stringify(result));
    assert.equal(result.status,'Estimated');
  }
  const base={club:'3W',shot:'dunk',ps:0,spin:11,distance:270};
  const get=(values,direction=80.9)=>evaluateClubShot(models,base,direction,{...input,...values},true);
  const original=get({});
  assert.notEqual(get({height:-2}).percent,original.percent);
  assert.notEqual(get({wind:3}).pbScreen,original.pbScreen);
  assert.notEqual(get({},99.1).percent,original.percent);
  assert.notEqual(get({slope:.25}).pbScreen,original.pbScreen);
  assert.notEqual(get({lie:85}).percent,original.percent);
  const scaled=get({screenMultiplier:1.5});
  assert.ok(Math.abs(scaled.pbScreen-original.pbScreen*1.5)<1e-9);
  assert.equal(scaled.caliper,original.caliper);
  assert.equal(evaluateClubShot(models,{...base,distance:281},80.9,input,true).status,'Unsupported');
  assert.equal(evaluateClubShot(models,{...normal,shot:'double-spike',ps:2,distance:348},80.9,input,true).status,'Unsupported');
});
test.after(()=>console.log(JSON.stringify({parametricReferenceFields:fields,maxError})));
