import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {calculateAdaptiveShot} from '../v4/adaptive-shot.mjs';
import {dunkNormal, manualWind, screenshotWind} from '../v4/integration.mjs';

const books = new Map();
async function load(name) {
  if (!books.has(name)) {
    const file = new URL('../v4/calculator-v1.5/'+name+'.json',import.meta.url);
    books.set(name, JSON.parse(await readFile(file,'utf8')));
  }
  return books.get(name);
}
const base = {club:'1W',mode:'normal',shot:'dunk',distance:231.68,elevation:-7.53,wind:6,normal:291};
const run = (shot,dial) => calculateAdaptiveShot(load,dunkNormal(shot),manualWind(dial));

test('full precision results survive intervening club, wind and profile changes with cached and fresh workbooks', async()=>{
  const image = screenshotWind({status:'Returned Angle',currentAngle:15.1},'aligned');
  const expected = await calculateAdaptiveShot(load,dunkNormal(base),image);
  assert.deepEqual(expected.candidates.map(r=>[r.range,r.spin]),[[286,11],[302,10]]);
  for (const [club,normal] of [['3W',240],['2W',260],['1W',280],['1W',289],['1W',292]]) {
    await run({...base,club,normal,distance:181.14,wind:4,elevation:-0.3},128.6);
    assert.deepEqual(await run(base,15.1),expected);
  }
  books.clear();
  assert.deepEqual(await run(base,15.1),expected);
});

test('3W 252y cannot select a different Normal table or reach the adaptive 1W path',async()=>{
  const result = await calculateAdaptiveShot(()=>assert.fail('unexpected table lookup'),
    dunkNormal({...base,club:'3W',normal:252,distance:181.14,elevation:-.30,wind:4}),manualWind(128.6));
  assert.match(result.result.error,/240y/);
  assert.deepEqual(result.candidates,[]);
});
