import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {simulate} from '../docs/physics.mjs';
import {flightInput, solvePhysicsShot, TARGET_YARDS} from '../docs/wind-reader/v5/physics-solver.mjs';

const base = {club:'1W', range:320, shot:'dunk', ps:0, distance:225.48, height:-79.53,
  wind:3, angle:137.3, lie:100, slope:0, maxSpin:21};
const clubs = [['1W',320],['2W',300],['3W',280]];
const near = (a,b,tolerance=1e-9) => assert.ok(Math.abs(a-b)<=tolerance, `${a} vs ${b}`);

test('Chronicle finds legal solutions for all three woods with or without Excel seeds', () => {
  const seeds = [{percent:62.49648,spin:10.97453},{percent:68.67692,spin:9.62287},{percent:75.38067,spin:9.84211}];
  clubs.forEach(([club,range], index) => {
    const input = {...base,club,range};
    for (const seed of [{}, seeds[index]]) {
      const result = solvePhysicsShot(input, seed);
      assert.equal(result.status,'Experimental');
      assert.ok(result.percent <= 100 && result.percent > 0);
      assert.ok(Number.isInteger(result.spin) && result.spin >= 0 && result.spin <= 21);
      assert.ok(result.miss <= TARGET_YARDS && result.aimDegrees < 0);
      assert.ok(result.evaluations <= 22001);
      const path = result.path;
      assert.ok(path.at(-2).y > path.at(-1).y);
      near(path.at(-1).y, base.height * 1.094);
      near(result.miss, Math.hypot(result.landing.x, result.landing.z-input.distance));
      near(result.caliper, range * result.percent / 100);
    }
  });
});

test('matrix across woods, height and Lie endpoints, full bearings, and every integer Spin', () => {
  let solved = 0;
  let noSolution = 0;
  for (const [club,range] of clubs) {
    for (const height of [-80,0,20]) {
      for (const lie of [75,100]) {
        for (let spin=0; spin<=21; spin++) {
          const input = {...base,club,range,height,lie,spin,
            wind:spin%10,angle:spin*360/21,distance:60+spin*10};
          const result = solvePhysicsShot(input);
          assert.ok(result.evaluations > 0 && result.evaluations <= 22001);
          if (result.status === 'No solution') {
            noSolution++;
            assert.ok(result.reason);
            continue;
          }
          solved++;
          assert.equal(result.status,'Experimental');
          assert.equal(result.spin,spin);
          assert.ok(result.miss <= TARGET_YARDS);
        }
      }
    }
  }
  assert.ok(solved > 0 && noSolution > 0);
  console.log(JSON.stringify({matrix:solved+noSolution,solved,noSolution}));
});

test('wind direction mirrors correctly; slope input is independent; limits are explicit', () => {
  const right = solvePhysicsShot({...base,angle:90,spin:10});
  const left = solvePhysicsShot({...base,angle:270,spin:10});
  near(right.aimDegrees,-left.aimDegrees);
  near(right.percent,left.percent);
  const zero = solvePhysicsShot({...base,angle:0,spin:10});
  const turn = solvePhysicsShot({...base,angle:360,spin:10});
  assert.deepEqual(zero,turn);
  assert.equal(solvePhysicsShot({...base,shot:'tomahawk'}).status,'Unsupported');
  assert.equal(solvePhysicsShot({...base,spin:22}).status,'Unsupported');
  assert.equal(solvePhysicsShot({...base,spin:10,maxSpin:9}).status,'Unsupported');
  assert.equal(solvePhysicsShot({...base,height:20.01}).status,'Unsupported');
  assert.equal(solvePhysicsShot({...base,slope:2}).status,'Unsupported');
  const flat = solvePhysicsShot({...base,wind:0,spin:10});
  const sloped = solvePhysicsShot({...base,wind:0,spin:10,slope:2,physicsSlope:2});
  assert.equal(sloped.status,'Experimental');
  assert.notEqual(sloped.aimDegrees,flat.aimDegrees);
  assert.equal(solvePhysicsShot({...base,distance:2000}).status,'No solution');
});

test('held-out flight vectors match pinned upstream QuadTree for all woods', {
  skip: !process.env.PANGYA_REFERENCE_JS,
}, () => {
  const source = readFileSync(process.env.PANGYA_REFERENCE_JS,'utf8');
  const original = vm.runInNewContext(source + `
  (i, fraction, aim) => {
    const c = new Club(); c.init(CLUB_INFO['_'+i.club]);
    const b = new Ball(); b.slope = new Vector3D(-i.slope * slope_break_to_curve_slope,1,0);
    const wind = new Wind(); wind.wind = i.wind; wind.degree = i.angle;
    const qt = new QuadTree(); const bonus = i.range - c.power_base;
    qt.initShot(b,c,wind,{
      position:new Vector3D(0,0,0),distance:i.distance,percentShot:fraction,ground:i.ground,
      mira_rad:aim,slope_mira_rad:0,shot:SHOT_TYPE.DUNK,ps:0,spin:i.spin/30,curva:0,
      power:{pwr:15,options:{auxpart:bonus,mascot:0,card:0,total:()=>bonus}},
    });
    const plane = i.elevation * 1.094 * 3.2;
    for (let count=0;count<3000;count++) {
      const prev=b.position.clone();
      qt.ballProcess(0.02);
      const p=b.position;
      if (p.y<prev.y && prev.y>=plane && p.y<=plane) {
        const t=(plane-prev.y)/(p.y-prev.y);
        return [prev.x+(p.x-prev.x)*t,plane,prev.z+(p.z-prev.z)*t];
      }
    }
    return null;
  }`);
  let maxError = 0;
  let checks = 0;
  for (const [club,range] of clubs) {
    for (const [distance,height,wind,angle,lie,spin,physicsSlope,power,aim] of [
      [40,1,9,8,75,21,2,0.83,-0.013],
      [135,15,5,254,88,3,-4,0.91,0.01],
      [192,-65,8,92,98,17,0,0.74,-0.02],
      [230,0,0,360,100,0,7,0.66,0.03],
    ]) {
      const input = {...flightInput({...base,club,range,distance,height,wind,angle,lie,physicsSlope}),spin};
      const expected = original(input,power,aim);
      const result = simulate(input,power,aim);
      assert.ok(expected && result, JSON.stringify({club, distance, height, expected: Boolean(expected), result: Boolean(result)}));
      ['x','y','z'].forEach((axis,index) => {
        const delta = Math.abs(result[axis]-expected[index])/3.2;
        maxError = Math.max(maxError,delta);
        checks++;
        near(delta,0,1e-8);
      });
    }
  }
  console.log(JSON.stringify({upstreamFlightCoordinateChecks:checks,maxErrorYards:maxError}));
});
