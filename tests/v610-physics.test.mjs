import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {simulateAdvanced} from '../docs/wind-reader/v5/advanced-flight.mjs';
import {advancedInput, solveAdvanced, solveRobustShot, clubAlternatives, rankAlternatives} from '../docs/wind-reader/v5/advanced-solver.mjs';

const input = {club:'1W', range:320, shot:'dunk', ps:0, distance:225.48, height:-79.53,
  wind:3, angle:137.3, lie:100, slope:0, maxSpin:21};
const profiles = Object.fromEntries(['1W','2W','3W'].map((club, i) => [club,{base:320-i*20, card:8, ps1:10, ps2:20, maxSpin:21}]));

test('source-backed 27 Club/Shot/PS branches solve jointly with legal integer Spin', () => {
  const alternatives = clubAlternatives(profiles, input);
  assert.equal(alternatives.length,27);
  for (const row of alternatives) {
    assert.equal(row.range,profiles[row.club].base + [0,18,28][row.ps]);
    const result = solveAdvanced(row.input,{spin:10.311,percent:68});
    assert.equal(result.status,'Experimental',JSON.stringify(row));
    assert.ok(result.miss<=0.02);
    assert.ok(Number.isInteger(result.spin) && result.spin<=21);
    assert.ok(result.percent>0 && result.percent<=100);
    assert.ok(Math.abs(result.yError)<1e-10);
    assert.equal(result.sensitivity.samples.length,6);
    assert.ok(result.evaluations<=44002);
    const landed=simulateAdvanced({...advancedInput(row.input),spin:result.spin},result.power,result.aim);
    assert.ok(Math.hypot(landed.x/3.2,landed.z/3.2-input.distance)<=0.02);
  }
});

test('unknown units, unsupported shots, confirmation, and profile limits remain explicit', () => {
  assert.equal(solveAdvanced({...input,physicsSlope:2}).status,'Unsupported');
  assert.equal(solveAdvanced({...input,slope:2}).status,'Unsupported');
  const flat=solveAdvanced(input);
  const tilted=solveAdvanced({...input,slope:2,physicsSlope:2,physicsSlopeConfirmed:true});
  assert.equal(tilted.status,'Experimental');
  assert.notEqual(flat.aimDegrees,tilted.aimDegrees);
  assert.equal(solveAdvanced({...input,shot:'cobra'}).status,'Unsupported');
  assert.equal(solveAdvanced({...input,spin:22}).status,'Unsupported');
  assert.equal(solveAdvanced({...input,spin:11,maxSpin:10}).status,'Unsupported');
  assert.equal(solveAdvanced({...input,range:null}).status,'Unsupported');
  assert.equal(solveAdvanced({...input,ps:1,range:340,psBonus:12}).status,'Unsupported');
  const absent=clubAlternatives({},input);
  assert.equal(absent.length,3);
  assert.ok(absent.every(row=>row.status==='Unsupported'));
  const far=solveAdvanced({...input,distance:2000,spin:10});
  assert.equal(far.status,'No solution');
  assert.equal(far.failureCategory,'power-upper-bound');
});

test('best club ranks perturbation robustness before numerical residual; flags incomplete envelopes', () => {
  const row=(miss,worstMiss,complete=true)=>({result:{status:'Experimental',miss,sensitivity:{complete,worstMiss}}});
  const precise=row(0.00001,5),robust=row(0.004,0.5),partial=row(0.00001,0.1,false);
  assert.deepEqual(rankAlternatives([precise,partial,robust]),[robust,precise,partial]);
});

test('independent pinned source parity for special shots, PS mapping, wind and slope', {skip:!process.env.PANGYA_REFERENCE_JS}, () => {
  const source=readFileSync(process.env.PANGYA_REFERENCE_JS,'utf8');
  const upstream=vm.runInNewContext(source+`
    (i,power,aim)=>{
      const c=new Club(); c.init(CLUB_INFO['_'+i.club]);
      const b=new Ball(); b.slope=new Vector3D(-i.slope*0.00875,1,0);
      const w=new Wind(); w.wind=i.wind; w.degree=i.angle;
      const q=new QuadTree();
      const bonus=i.range-c.power_base-getPowerShotFactory(i.ps);
      q.initShot(b,c,w,{position:new Vector3D(0,0,0),distance:i.distance,percentShot:power,
        ground:i.ground,mira_rad:aim,slope_mira_rad:0,shot:SHOT_TYPE[i.shot.toUpperCase()],ps:i.ps,
        spin:i.spin/30,curva:0,power:{pwr:15,options:{auxpart:bonus,card:0,mascot:0,ps_card:0,total:()=>bonus}}});
      const plane=i.elevation*1.094*3.2;
      for(let n=0;n<3000;n++){
        const old=b.position.clone(); q.ballProcess(0.02); const p=b.position;
        if(p.y<old.y && old.y>=plane && p.y<=plane){
          const t=(plane-old.y)/(p.y-old.y);
          return {x:old.x+t*(p.x-old.x),y:plane,z:old.z+t*(p.z-old.z)};
        }
      }
      return null;
    }`);
  let maxError=0,checks=0;
  for (const alternative of clubAlternatives(profiles,input)) {
    for (const [distance,height,wind,angle,lie,spin,slope,power,aim] of [
      [40,1,9,8,75,21,2,0.83,-0.013],
      [135,15,5,254,88,3,-4,0.91,0.01],
      [192,-65,8,92,98,17,0,0.74,-0.02],
      [230,0,0,360,100,0,7,0.66,0.03],
    ]) {
      const flight={...advancedInput({...alternative.input,distance,height,wind,angle,lie,
        physicsSlope:slope,physicsSlopeConfirmed:true}),spin};
      const expected=upstream(flight,power,aim),actual=simulateAdvanced(flight,power,aim);
      assert.equal(Boolean(actual),Boolean(expected));
      if (!actual) continue;
      for (const axis of ['x','y','z']) {
        const difference=Math.abs(actual[axis]-expected[axis])/3.2;
        maxError=Math.max(maxError,difference); checks++;
        assert.ok(difference<1e-8,alternative.club+' '+alternative.shot+' '+axis+' '+difference);
      }
    }
  }
  console.log(JSON.stringify({advancedSourceCoordinates:checks,maxErrorYards:maxError}));
});


test('null-to-valid trajectory boundary is refined for short downhill shots', () => {
  const result=solveAdvanced({...input,distance:30,height:-80,wind:0,angle:0,spin:0});
  assert.equal(result.status,'Experimental');
  assert.ok(result.power<0.05);
  assert.ok(result.miss<=0.02);
});


test('Auto Spin evaluates integer candidates and selects a complete perturbation envelope', () => {
  const result=solveRobustShot(input,{percent:62.5,spin:10.311});
  assert.equal(result.status,'Experimental');
  assert.equal(result.integerCandidates,22);
  assert.equal(result.sensitivity.complete,true);
  assert.ok(result.spin>=1 && result.spin<=20);
  assert.ok(result.miss<=0.02);
});
