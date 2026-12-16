import test from 'node:test';
import assert from 'node:assert/strict';
import {blueLagoon16,observedC,recommendWindAim,windDiagnostics} from '../v4/adaptive-wind.mjs';
import {manualWind} from '../v4/integration.mjs';

const input={club:'1W',normal:302,shot:'dunk',mode:'normal',distance:219.5,elevation:-6.25,wind:7,aimSide:'right'};
const wind={...manualWind(102.7),source:'manual'};
const baseline={aim:2.02,side:'right',source:'fixture'};
const spin=10;
function fixture(overrides={}) {
  return {id:'shot',at:'2026-01-01T00:00:00.000Z',input,wind,
    actual:{club:'1W',normal:302,aim:1.95,side:'right',spin},
    predicted:{...baseline,spin},outcome:'holed',recording:{success:1,failure:0},...overrides};
}
const fit=(shots,patch={},options={})=>recommendWindAim(shots,{...input,...patch},
  options.wind??wind,options.baseline??baseline,options.spin??spin,options.engine??'excel',options.dismissed);

test('one successful confirmed shot applies Actual Aim minus original Calculated Aim',()=>{
  const outcome=fit([fixture()]);
  assert.equal(outcome.count,1);
  assert.equal(outcome.correction,-.07);
  assert.equal(outcome.aim,1.95);
});
test('same displayed Aim produces no correction and a later matching shot can supersede a correction',()=>{
  const row=fixture();
  const same=fixture({id:'new',at:'2026-01-01T00:01:00.000Z',actual:{...row.actual,aim:2.021}});
  assert.equal(fit([row,same]).aim,undefined);
  assert.match(fit([row,same]).reason,/0\.01°/);
});
test('scope keeps corrections within their engine, exact club and wind, and nearby conditions',()=>{
  const row=fixture();
  assert.equal(fit([row],{distance:223,elevation:-7},{wind:manualWind(108)}).aim,1.95);
  for (const patch of [{club:'2W'},{normal:301},{shot:'toma'},{wind:6},{distance:240},{elevation:-4},{elevation:1}])
    assert.equal(fit([row],patch).count,0);
  for (const options of [{wind:manualWind(125)},{wind:manualWind(77.3)},{spin:11},
    {baseline:{...baseline,side:'left'}},{baseline:{...baseline,source:'other'}},{engine:'c'}])
    assert.equal(fit([row],{},options).count,0);
  const c={...baseline,heightAdjustment:0,windAdjustment:0};
  const withC=fixture({cEngine:{aim:2.02,side:'right',height:0,wind:0,adaptiveAim:1.96}});
  assert.equal(fit([withC],{},{engine:'c',baseline:c}).aim,1.95);
  assert.equal(fit([withC]).count,0);
});
test('reject missing shot evidence, a different actual bearing, and non-holed results',()=>{
  const row=fixture();
  const incomplete=[
    fixture({actual:{...row.actual,aim:null}}),
    fixture({actual:{...row.actual,spin:null}}),
    fixture({wind:{...row.wind,source:'image'}}),
    fixture({actual:{...row.actual,windDial:117}}),
    fixture({outcome:'missed'}),
  ];
  for(const sample of incomplete) assert.equal(fit([sample]).count,0);
  assert.equal(fit([fixture({wind:{...row.wind,source:'image'},training:{confirmed:true}})]).count,1);
});
test('copies are ignored, condition cancellation persists by observation identity, and a later shot can replace it',()=>{
  const row=fixture();
  const copy=fixture({id:'copy',at:'2026-01-01T00:00:00+00:00'});
  const outcome=fit([row,row,copy]);
  assert.equal(outcome.count,1);
  assert.equal(outcome.excluded['รหัสช็อตซ้ำ'],1);
  assert.equal(outcome.excluded['ช็อตซ้ำจากเวลาและค่าที่วัด'],1);
  const dismissed=new Set(outcome.identities);
  assert.equal(fit([row,copy],{},{dismissed}).aim,undefined);
  const newer=fixture({id:'new',at:'2026-01-01T09:00:00Z',actual:{...row.actual,aim:1.97}});
  assert.equal(fit([row,newer],{},{dismissed}).aim,1.97);
});
test('C diagnostics still require an actual measured direction and do not guess the reported case',()=>{
  assert.equal(observedC(blueLagoon16.distance,blueLagoon16.speed,null,blueLagoon16.actualAim),null);
  const row=fixture();
  assert.equal(windDiagnostics([row]).length,0);
  assert.equal(windDiagnostics([fixture({actual:{...row.actual,windDial:102.7}})])[0].count,1);
});
