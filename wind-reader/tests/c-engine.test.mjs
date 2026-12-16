import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateC, compareCMethods, interpolateC } from '../v4/c-engine.mjs';
import { dunkTables } from '../v4/c-dunk-data.mjs';
import { manualWind } from '../v4/integration.mjs';
const shot={club:'1W',normal:302,shot:'dunk',mode:'normal',distance:219.5,elevation:-6.25,speed:6};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10);

test('published Dunk rows are preserved and matched-fold comparison favors normalized distance',()=>{
  assert.deepEqual(dunkTables.map(t=>t.rows.length),[73,67]);
  assert.deepEqual(dunkTables[1].rows[10],[184,.543,233.3]);
  const stats=compareCMethods();
  assert.equal(stats.fraction.count,119);
  assert.equal(stats.distance.count,119);
  assert.ok(stats.fraction.mae<stats.distance.mae);
  assert.equal(interpolateC([[180,.4],[182,.6]],181),.5);
  assert.equal(interpolateC([[180,.4],[182,.6]],179),null);
});

test('Hole 16 uses actual flag distance and shows no Aim without a measured angle',()=>{
  const r=calculateC(shot);
  near(r.references[0].flag,219.5*274/302);
  near(r.base,.607657284768212);
  assert.ok(r.error);
  assert.equal(r.aim,undefined);
});

test('physical units, Manual C adjustments and independent aim direction',()=>{
  for (const dial of [0,45,90,135,180,225,270,315,360]){
    const wind=manualWind(dial);
    const r=calculateC({...shot,...wind,aimSide:'right',heightAdjustment:.03,windAdjustment:-.01});
    near(r.final,r.base+.02);
    near(r.squares,r.final*6*Math.sin(wind.angle*Math.PI/180));
    near(r.pb,r.squares/.22);
    near(r.lateral,r.squares*1.5);
    near(r.aim,Math.atan2(r.lateral,shot.distance)*180/Math.PI);
    assert.equal(r.side,'right');
  }
  const flat=calculateC({...shot,elevation:0,angle:90,heightAdjustment:.03});
  assert.equal(flat.base,flat.final);
  assert.equal(flat.side,null);
  assert.equal(calculateC({...shot,speed:0,angle:45}).aim,0);
});

test('all requested club profiles, no Tomahawk table or endpoint extrapolation',()=>{
  for (const [club,normal] of [['1W',302],['2W',282],['3W',262]])
    assert.ok(Number.isFinite(calculateC({...shot,club,normal,angle:45}).aim));
  for (const patch of [{shot:'toma',mode:'power'},{normal:280},{distance:400},{distance:1},{angle:-1}])
    assert.ok(calculateC({...shot,angle:45,...patch}).error);
});
