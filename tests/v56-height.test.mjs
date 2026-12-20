import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {calculateModel} from '../docs/wind-reader/v5/model-engine.mjs';
import {evaluateClubShot,effectiveDistance} from '../docs/wind-reader/v5/club-engine.mjs';

const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url)));
const models=['models','extra-models'].flatMap(name=>read('../docs/wind-reader/v5/'+name+'.json'));
const mapped=new Map(models.map(model=>[model.id,model]));
const fixtures=read('./v56-height-references.json');
const nearlyEqual=(a,b,msg)=>assert.ok(Math.abs(a-b)<1e-8,`${msg}: ${a} vs ${b}`);

test('source controls define inclusive target, with worksheet failures and per-input errors',()=>{
  const model=mapped.get('dunk300-s11-tail');
  const base={distance:224.42,height:0,wind:4,angle:80.9};
  const checks={height:-80.01,distance:0,wind:10,angle:NaN,slope:Infinity,lie:70,screenMultiplier:0};
  for(const [field,value] of Object.entries(checks)) {
    const result=calculateModel(model,{...base,[field]:value});
    assert.equal(result.status,'Unsupported');
    assert.equal(result.field,field);
  }
  assert.equal(calculateModel(model,{...base,height:20.01}).field,'height');
  for (const height of [-80,0,20]) assert.equal(calculateModel(model,{...base,height}).model,model.id);
  for (const height of [-80,20]) {
    const shot=evaluateClubShot(models,{club:'1W',shot:'dunk',ps:0,spin:11,distance:310},80.9,
      {...base,height},true);
    assert.equal(shot.status,'Unsupported');
    assert.match(shot.reason,/จุดอ้างอิง 320y.*Excel/);
  }
});

test('3W Tomahawk PS1 uphill matches the real workbook, with Spin Group separate',()=>{
  const row=fixtures.find(f=>f.workbook==='300'&&f.case==='3w-uphill').rows.find(r=>r.model==='toma278-s7-head');
  const choice={club:'3W',shot:'tomahawk',ps:1,spin:7,distance:278};
  const actual=evaluateClubShot(models,choice,134.2,row.input,true);
  assert.equal(actual.model,row.model);
  for(const [key,value] of Object.entries(row.expected)) {
    if(Number.isFinite(value)) nearlyEqual(actual[key],value,key);
    else assert.equal(actual[key],value,key);
  }
  assert.equal(actual.spinGroup,7);
  assert.equal(actual.playableSpin,null);
  assert.equal(evaluateClubShot(models,choice,134.2,{...row.input,spin:7},true).status,'Unsupported');
});

test('all three Calc workbooks agree for ranges, boundary cases and branch errors',()=>{
  const caseKinds=new Set(fixtures.map(({case:name})=>name));
  for(const required of ['bottom','level','top','3w-uphill']) assert.ok(caseKinds.has(required));
  const counts={};
  let values=0, maxError=0;
  for(const {workbook,case:name,rows} of fixtures) {
    const count=counts[workbook]??={valid:0,rejected:0};
    for(const row of rows) {
      const result=calculateModel(mapped.get(row.model),row.input);
      const context=workbook+' / '+name+' / '+row.model;
      const valid=Object.entries(row.expected).every(([key,val])=>key==='hwi'
        ? !(typeof val==='string' && val.startsWith('#')) : Number.isFinite(val))
        && row.expected.percent>=0 && row.expected.percent<=100;
      if(!valid) {
        assert.equal(result.status,'Unsupported',context);
        count.rejected++;
        continue;
      }
      assert.notEqual(result.status,'Unsupported',context+' '+result.reason);
      count.valid++;
      for(const [key,value] of Object.entries(row.expected)) {
        if(Number.isFinite(value)) {
          nearlyEqual(result[key],value,context+' '+key);
          maxError=Math.max(maxError,Math.abs(result[key]-value));
        } else assert.equal(result[key],value,context+' '+key);
        values++;
      }
    }
  }
  assert.equal(Object.keys(counts).length,3);
  console.log(JSON.stringify({fixtures:fixtures.length,counts,values,maxError}));
});

test('effective range selects the PS total and adds Card only once',()=>{
  const config={base:258,card:2,ps1:18,ps2:28};
  assert.deepEqual([0,1,2].map(ps=>effectiveDistance(config,ps)),[260,278,288]);
  assert.equal(effectiveDistance({base:258,card:2},1),null);
  assert.equal(effectiveDistance({card:2,ps1:18},1),null);
});
