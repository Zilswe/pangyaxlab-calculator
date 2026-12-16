import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepare,solve} from '../v4/unified.mjs';
import {equations} from '../v4/equations.mjs';
import {excel} from '../v4/calculator-v1.5/excel.mjs';
import {workbookFor,calculate} from '../v4/calculator-v1.5/calculator.mjs';
import {sample008,sample009} from '../v4/field-validation.mjs';
import {shotCorrections} from '../v4/shot-learning.mjs';
import {manualWind} from '../v4/integration.mjs';

const json=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const cells=json('../v4/calculator-v1.5/302-8.json');
const data=json('../v4/physics.json');
const cases=json('../../research/tomahawk-302.json');
const base={club:'1W',normal:302,shot:'toma',mode:'power',powerBonus:10,card:8,spin:null,
  distance:226.18,elevation:-2.5,wind:1,terrain:1,slope:0};
const wind=manualWind(75.8);
const run=async patch=>(await solve(name=>{assert.equal(name,'302-8');return cells;},
  ()=>data,{...base,...patch},wind)).result;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' vs '+b);

test('1W 302+10+8 Auto cannot supply a Caliper at 226.18y VF',async()=>{
  assert.equal(wind.windSide,'VF');
  assert.equal(wind.angle,75.8);
  const shot=prepare(base);
  assert.equal(shot.power,320);
  assert.equal(workbookFor(shot),'302-8');
  assert.ok(calculate(cells,{...shot,...wind}).error);
  const r=await run({});
  assert.match(r.error,/320y .*Spin 7 .*221\.74y .*INDEX -45/);
  assert.equal(r.aim,undefined);
  assert.equal(r.caliper,undefined);
  for(const spin of [7,30])assert.ok((await run({spin})).error);
});

test('original and Renewal VF cells match separately recalculated workbook expressions',async()=>{
  for(const {distance,CC,Calculadora:c,Tomahawk:t} of cases){
    const read=excel(cells,Object.fromEntries([distance,-2.5,1,75.8,0,0,1].map((v,i)=>['Calculadora!B'+(i+1),v])));
    near(read('Caliper!F363'),320);
    near(read('CC!J11'),CC.J11);
    near(read('Calculadora!E3')/4,c.E2);
    for(const k of ['E3','E4','E6'])near(read('Calculadora!'+k),c[k]);
    const r=await run({distance});
    if(c.E5==='#VALUE!'){
      assert.throws(()=>read('Calculadora!E5'),/INDEX/);
      assert.match(r.error,/Caliper INDEX/);
    }else{
      near(r.caliper,c.E5);
      near(r.pb,c.E3);
      near(r.percent,c.E4);
      near(r.spin,c.E6);
      near(r.aim.aimDegrees,Math.atan2(Math.abs(c.E2)*4.6/3.45,distance)*180/Math.PI);
      if(distance===258||distance===322.21)assert.match(r.level,/Experimental/);
    }
    for(const [spin,start] of [[7,17],[30,128]]){
      const m=data.models.find(x=>x.club==='1W'&&x.shot==='toma'&&x.base===302&&x.card===8&&x.spin===spin);
      const get=equations(data,{...base,...wind,distance});
      m.ids.slice(0,4).forEach((id,j)=>{
        const val=t['H'+(start+j)];
        if(typeof val==='string')assert.equal(get(id),val);
        else near(get(id),val);
      });
    }
  }
});

test('adjacent gauges require two valid knots to interpolate',async()=>{
  for(const normal of [301,303]){
    assert.ok((await run({normal})).error);
    assert.match((await run({normal,distance:270})).level,/Experimental/);
  }
  near((await run({normal:301,distance:258})).caliper,255.98);
  assert.ok((await run({normal:303,distance:258})).error);
});
test('VB observations have opposite aim sides and no measured prediction side',()=>{
  for(const {reference:r} of [sample008,sample009]){
    assert.equal(r.windSide,'VB');
    const predicted=r.reportedPrediction??r.calculated;
    assert.equal(shotCorrections({actual:r.actual,predicted}).signedAim,null);
  }
  assert.equal(sample008.reference.actual.side,'right');
  assert.equal(sample009.reference.actual.side,'left');
});
