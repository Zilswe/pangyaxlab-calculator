import test from 'node:test';
import assert from 'node:assert/strict';
import {exampleShot,normalizeShot,findSpecialShot,fingerprint,incompleteSpecialShots} from '../v4/special-shot-model.mjs';

const context = {club:'1W',normal:302,shot:'toma',mode:'power',powerBonus:10,card:8,
  totalPower:320,distance:225,elevation:-79.5,wind:2,dial:359,windSide:'vf',course:'Chronicle 1 Chaos',hole:'2'};
const measured = {spin:10,caliper:245,power:76.5,aim:.4,aimSide:'right',result:'holed'};
const observation = normalizeShot({...context,...measured});

test('the user-confirmed Chronicle result retains unknown fields and never predicts a value', () => {
  const seed = normalizeShot(exampleShot);
  assert.equal(seed.elevation,-79.53);
  assert.equal(seed.totalPower,320);
  assert.equal(seed.result,'holed');
  for (const key of ['normal','powerBonus','card','caliper','power','aim','spin','dial'])
    assert.equal(Object.hasOwn(seed,key),false);
  assert.equal(findSpecialShot([seed],{...context,distance:225.48,elevation:-79.53}),null);
  const [pending] = incompleteSpecialShots([seed],{...context,distance:225.48,elevation:-79.53});
  assert.equal(pending.row.id,seed.id);
  assert.deepEqual(pending.missing,['มุมหน้าปัด TO (°)','ระยะไม้ Normal (y)','โบนัส Power (y)',
    'โบนัสการ์ด (y)','Spin','Caliper (y)','Power (%)','Aim (°)','ทิศเล็ง']);
});

test('full context matches at severe negative elevation without a formula range cap', () => {
  assert.deepEqual(findSpecialShot([observation],context),{
    source:'Exact Match',values:{spin:10,caliper:245,power:76.5,aim:.4,aimSide:'right'},count:1,
    references:[{id:null,course:'Chronicle 1 Chaos',hole:'2'}],
  });
  const north = normalizeShot({...observation,dial:360});
  assert.equal(findSpecialShot([north],{...context,dial:0}).source,'Exact Match');
  assert.equal(findSpecialShot([observation],{...context,shot:'dunk'}),null);
  for (const place of [{course:''},{hole:''},{course:'Other'},{hole:'3'}])
    assert.equal(findSpecialShot([observation],{...context,...place}),null);
  assert.equal(findSpecialShot([observation],{...context,course:' chronicle 1 chaos '}).source,'Exact Match');
  const headOn = {...observation,aim:0};
  assert.equal(findSpecialShot([headOn],context).values.aimSide,null);
  assert.equal(findSpecialShot([observation],{...context,club:'2W'}),null);
  assert.equal(findSpecialShot([observation],{...context,normal:301}),null);
  assert.equal(findSpecialShot([observation],{...context,mode:'normal'}),null);
  assert.equal(findSpecialShot([observation],{...context,card:7}),null);
  assert.equal(findSpecialShot([observation],{...context,spin:11}),null);
});

test('partial, failed, and conflicting measurements cannot produce a match', () => {
  assert.equal(findSpecialShot([{...observation,result:'missed'}],context),null);
  assert.equal(findSpecialShot([{...observation,aimSide:undefined}],context),null);
  assert.equal(findSpecialShot([{...observation,caliper:undefined}],context),null);
  assert.equal(findSpecialShot([observation,{...observation,spin:11}],context),null);
});

test('interpolates within three distinct nearby contexts across 360° with agreement on Spin and side', () => {
  const rows = [
    {...observation,distance:224,elevation:-80,wind:1,dial:356,aim:.35},
    {...observation,distance:226,elevation:-79,wind:3,dial:2,aim:.45},
    {...observation,distance:225.5,elevation:-79.2,wind:2,dial:359,aim:.40},
  ];
  const result = findSpecialShot([...rows,rows[0]],context);
  assert.equal(result.source,'Learned Estimate');
  assert.equal(result.count,3);
  assert.equal(result.values.spin,10);
  assert.ok(result.values.aim >= .35 && result.values.aim <= .45);
  assert.equal(findSpecialShot([rows[0],rows[0],rows[1]],context),null);
  assert.equal(findSpecialShot(rows,{...context,distance:226.1}),null);
  assert.equal(findSpecialShot([rows[0],rows[1],{...rows[2],aimSide:'left'}],context),null);
  assert.equal(findSpecialShot([rows[0],rows[1],{...rows[2],spin:11}],context),null);
  assert.equal(findSpecialShot([rows[0],rows[1],{...rows[2],aim:.8}],context),null);
  assert.equal(findSpecialShot([rows[0],rows[1],{...rows[2],course:'Other'}],context),null);
  assert.equal(findSpecialShot([rows[0],rows[1],{...rows[2],hole:'3'}],context),null);
  assert.equal(findSpecialShot(rows,{...context,course:null}),null);
});

test('validation checks conflicting angles and bonuses and fingerprints ignore cosmetic changes', () => {
  assert.throws(() => normalizeShot({...context,dial:180}),/VF\/VB/);
  assert.throws(() => normalizeShot({...context,totalPower:321}),/Power Shot/);
  assert.throws(() => normalizeShot({...observation,wind:10}),/แรงลม/);
  assert.throws(() => normalizeShot({...observation,spin:1.5}),/Spin/);
  assert.throws(() => normalizeShot({...observation,image:'data:image/svg+xml;base64,QQ=='}),/รูปภาพ/);
  assert.equal(fingerprint(observation),
    fingerprint(normalizeShot({...observation,course:' Chronicle 1 chaos ',notes:'other note'})));
  assert.notEqual(fingerprint(observation),fingerprint({...observation,aim:.5}));
});
