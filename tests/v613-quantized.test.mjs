import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {solveAdvanced} from '../docs/wind-reader/v5/advanced-solver.mjs';
import {quantizedOptions} from '../docs/wind-reader/v5/quantized-solver.mjs';
import {evaluateClubShot} from '../docs/wind-reader/v5/club-engine.mjs';
import {integerSpinOptions} from '../docs/wind-reader/v5/precision-engine.mjs';

const models = ['models','extra-models','1w-toma-s7'].flatMap(name =>
  JSON.parse(readFileSync(new URL('../docs/wind-reader/v5/'+name+'.json',import.meta.url))));

test('quantized replay uses one launch fraction, bounded controls and deterministic improvement', () => {
  const input = {club:'2W',shot:'dunk',ps:0,range:299.96,distance:207,height:-67,wind:8,angle:112,
    lie:98,slope:0,maxSpin:21,spin:13};
  const root = solveAdvanced(input);
  assert.equal(root.status,'Experimental');
  const original = structuredClone(root);
  const rows = quantizedOptions(input,root);
  assert.equal(rows.length,4);
  assert.deepEqual(root,original);
  assert.deepEqual(rows,quantizedOptions(input,root));
  for (const {grid,baseline,best,evaluations,status} of rows) {
    assert.equal(best.spin,input.spin);
    assert.ok(best.power>=0 && best.power<=1 && evaluations<=82);
    assert.equal(best.caliper,best.power*input.range);
    assert.equal(best.percent,best.power*100);
    assert.ok(Math.abs(best[grid.control]/grid.step-Math.round(best[grid.control]/grid.step))<1e-9);
    assert.ok(Math.abs(best.aimDegrees/grid.aimStep-Math.round(best.aimDegrees/grid.aimStep))<1e-9);
    assert.ok(best.miss<=baseline.miss);
    assert.equal(status,best.miss<=0.02?'Experimental':'No local solution');
  }
  assert.deepEqual(quantizedOptions({...input,maxSpin:12},root),[]);
  assert.deepEqual(quantizedOptions({...input,spin:12},root),[]);
});

test('private 27 December golden display fixtures survive the worker path', {skip:!process.env.V613_GAME_REFERENCE}, async () => {
  const reference = JSON.parse(readFileSync(process.env.V613_GAME_REFERENCE));
  const round = (n,places) => Number(n.toFixed(places));
  let count=0;
  for (const row of reference.cases.filter(row=>row.version==='6.1.2')) {
    const golden = row.shots.filter(shot=>shot.recommendation_display && shot.game_observation.result==='holed');
    if (!golden.length) continue;
    const conditions=row.inputs;
    const input={club:conditions.club,shot:conditions.shot.toLowerCase(),ps:0,range:conditions.club_range_y,
      distance:conditions.distance_y,height:conditions.height_m,wind:conditions.wind_game_display_m,
      angle:conditions.wind_dial_angle_deg,lie:conditions.lie_pct,slope:conditions.slope,maxSpin:21,screenMultiplier:1};
    const excel=evaluateClubShot(models,{club:input.club,shot:input.shot,ps:0,distance:input.range,spin:null},input.angle,input,false);
    // Register one handler, then invoke it for each fixture on the same worker.
    const result=await comparisonForCase(input,excel);
    assert.equal(result.type,'comparison');
    assert.deepEqual(result.precision.options,integerSpinOptions(input,excel));
    const raw=row.excel_raw_display;
    assert.deepEqual([round(excel.caliper,2),round(excel.percent,2),round(excel.spin,3),round(excel.aimScreen,3),round(excel.pbScreen,3)],
      [raw.caliper_y,raw.power_pct,raw.spin,raw.aim_raw,raw.pb_raw]);
    for (const {recommendation_display:expected} of golden) {
      const {result:root,deltaCaliper}=result.precision.options.find(option=>option.spin===expected.spin);
      assert.equal(root.status,'Experimental');
      assert.deepEqual({
        spin:root.spin,caliper_y:round(root.caliper,1),power_pct:round(root.percent,2),
        aim_deg:round(Math.abs(root.aimDegrees),4),aim_side:root.aimDegrees<0?'left':'right',
        aim_yards:round(Math.abs(root.aimYards),3),delta_caliper_vs_raw_y:round(deltaCaliper,2),
      },expected);
      assert.equal(result.precision.quantized.filter(row=>row.spin===expected.spin).length,4);
      count++;
    }
  }
  assert.equal(count,6);
});

let comparisonHandler;
async function comparisonForCase(input,excel) {
  if (!comparisonHandler) {
    // Import safely once because the worker installs its handler at module load.
    const prior = globalThis.self;
    globalThis.self = {};
    try {
      await import('../docs/wind-reader/v5/physics-worker.mjs');
      comparisonHandler = self.onmessage;
    } finally {
      if (prior === undefined) delete globalThis.self;
      else globalThis.self = prior;
    }
  }
  const prior = globalThis.self;
  let result;
  globalThis.self={postMessage(value) { result=value; }};
  try {
    comparisonHandler({data:{type:'comparison',input,excel,sourceModel:models.find(model=>model.id===excel.model)}});
    return result;
  } finally {
    if (prior === undefined) delete globalThis.self;
    else globalThis.self=prior;
  }
}
