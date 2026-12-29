// Research harness. Pass the original, pinned SuperSS-Dev App script as argv[2].
// This script is not imported by the calculator or packaged as a site asset.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const appPath=process.argv[2];
if(!appPath) throw new Error('Pass the path to SuperSS-Dev Smart Calculator App/smart_calculator.js');
const fields=new Map();
const field=name=>{
  if(!fields.has(name)) fields.set(name,{value:'',checked:false});
  return fields.get(name);
};
const app=runInNewContext(readFileSync(appPath,'utf8')+`
  ({calcMycella,getSlopeByResolution,checkValidInputSlope,slopeAt:(nx,nz,bearing)=>{
    const q=new QuadTree();
    q.ball=new Ball();
    q.ball.slope=new Vector3D(nx,1,nz);
    return [q.getSlope(bearing,0),q.getSlope(bearing,.9)];
  }})`,{document:{getElementById:field,querySelector:field}});

function mycella({height,width=1024,auto=true,raw=12,shot=60,align=0}={}) {
  field('rel-width').value=String(width);
  field('rel-height').value=String(height);
  field('auto-fit').checked=auto;
  for(const [name,value] of [['shot-degree',shot],['align-degree',align],['slope-break',raw]]) {
    field('#mycella>#'+name).value=String(value);
  }
  app.calcMycella();
  assert.equal(Number(field('degree').value),shot);
  return {r:app.getSlopeByResolution(),s:field('slope_break').value};
}

const projected=mycella({height:768});
assert.deepEqual(projected,{r:1.6,s:'3.750'});
assert.deepEqual(mycella({height:768,width:1600}),projected);
assert.deepEqual(mycella({height:768,auto:false}),{r:1,s:'6.000'});
assert.equal(mycella({height:768,raw:-12,shot:120}).s,'-3.750');
assert.equal(Number(mycella({height:768,shot:90}).s),0);
assert.equal(app.checkValidInputSlope('0.43°'),0); // upstream invalid-input fallback, not a conversion
const tuple=app.checkValidInputSlope('2,90,-3');
assert.ok(Math.abs(tuple.x-.0175)<1e-12 && Math.abs(tuple.y-Math.PI/2)<1e-12 && Math.abs(tuple.z+.02625)<1e-12);
for(const yaw of [-.6,0,.31]) for(const [nx,nz] of [[-.0175,0],[.0175,-.02625]]) {
  const expected=.5*(nx*Math.cos(yaw)+nz*Math.sin(yaw));
  assert.ok(app.slopeAt(nx,nz,yaw).every(value=>Math.abs(value-expected)<1e-12));
}
console.log('SuperSS App: height-only resolution, signed projection, degree parsing and getSlope trace verified.');
