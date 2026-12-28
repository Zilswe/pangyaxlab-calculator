import {readFileSync,writeFileSync} from 'node:fs';
import {advancedInput} from '../docs/wind-reader/v5/advanced-solver.mjs';
import {simulateAdvanced,SHOTS,WOODS} from '../docs/wind-reader/v5/advanced-flight.mjs';

const [output] = process.argv.slice(2);
if (!output) throw Error('Usage: node scripts/v616-slope-source-audit.mjs OUTPUT');
const models=['models','extra-models','1w-toma-s7'].flatMap(name=>
  JSON.parse(readFileSync(new URL('../docs/wind-reader/v5/'+name+'.json',import.meta.url))));
const excel=[];
for (const model of models.filter(model=>model.id)) {
  const sheet=model.sheet??'Index';
  const slopeCell=sheet+'!B5';

  // Walk direct dependencies from the original workbook output roots, not
  // cached output values. Inspect each output separately.
  function slopeInClosure(root) {
    const seen=new Set();
    function visit(node) {
      if (!Array.isArray(node)) return false;
      if (node[0]==='ref') {
        const ref=node[1];
        if (ref===slopeCell) return true;
        if (seen.has(ref)) return false;
        seen.add(ref);
        return visit(model.cells?.[ref]);
      }
      return node.some(visit);
    }
    return visit(['ref',sheet+'!'+root]);
  }
  excel.push({id:model.id,source:model.source,status:model.status,
    ...(model.status==='compiled' ? {directSlopeOutputs:Object.entries(model.roots)
      .filter(([,cell])=>slopeInClosure(cell)).map(([name])=>name)} : {})});
}

const physics=[];
for (const [index,club] of WOODS.entries()) for (const shot of SHOTS) for (const ps of [0,1,2]) {
  const base={club,shot,ps,range:320-index*20+[0,18,28][ps],
    distance:210,height:-6,wind:4,angle:140,lie:100,slope:0,physicsSlopeConfirmed:true,maxSpin:21};
  const variants=[
    ['baseline',{},.70,10],['power',{},.85,10],['spin',{},.70,20],
    ['range',{range:base.range+20},.70,10],['distance',{distance:145},.70,10],
    ['height',{height:-75},.70,10],['lie',{lie:85},.70,10],
  ];
  for (const [dimension,override,power,spin] of variants) {
    const input={...base,...override};
    const replays=[-1,0,1].map(scalar=>{
      const flight=advancedInput({...input,physicsSlope:scalar});
      if (flight.status) return null;
      const hit=simulateAdvanced({...flight,spin},power,0);
      return hit && {x:hit.x/3.2,z:hit.z/3.2,time:hit.time};
    });
    const [left,flat,right]=replays;
    physics.push({club,shot,ps,dimension,power,spin,range:input.range,height:input.height,distance:input.distance,
      state:left&&flat&&right?'Experimental scalar replay':'No intersection',
      ...(left&&flat&&right?{negativeScalarDeltaX:left.x-flat.x,positiveScalarDeltaX:right.x-flat.x,
        positiveScalarDeltaZ:right.z-flat.z,time:flat.time}:{})});
  }
}
writeFileSync(output,JSON.stringify({
  scope:'Excel root dependencies and paired model replays in native simulator scalar units only. No Ball Tilt degrees conversion.',
  excel,physics,
},null,2)+'\n');
