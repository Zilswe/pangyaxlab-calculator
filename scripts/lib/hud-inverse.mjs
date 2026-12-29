import {nativeCrossing} from '../../docs/research/v8/native-flight.mjs';

const RAD=Math.PI/180;
const SCALE=.00875; // SuperSS input scale, not a fitted HUD coefficient.

export function normalizedGeometry(line,diameter) {
  if (!line || ![line.x1,line.x2,line.y1,line.y2,diameter].every(Number.isFinite) || diameter<=0) return null;
  const span=(line.x2-line.x1)/diameter, rise=(line.y2-line.y1)/diameter;
  if (!(span>0)) return null;
  return {span,rise,grade:rise/span,angleDegrees:Math.atan2(rise,span)/RAD};
}

// Match a lateral crossing at fixed recorded Power, Spin and aim. Delta mode
// first replays the recorded wind-only aim and uses its model X as reference.
export function invertNativeSlope(config,{spin,power,aim,windAim},{mode='paired',bound=20}={}) {
  if (!Number.isInteger(spin) || ![power,aim,bound].every(Number.isFinite) || power<=0 || power>1 || bound<=0) return null;
  const baseline=mode==='paired' && Number.isFinite(windAim)?nativeCrossing({...config,nativeSlope:0,nativeSlopeYaw:0},spin,power,windAim):null;
  if (mode==='paired' && !baseline) return null;
  // Pair to the wind-aim frame if recorded. Its actual camera/aim yaw is an
  // assumption to audit, even when the reported change in aim is known.
  const referenceYaw=Number.isFinite(windAim)?windAim:0;
  const targetX=baseline?.x??0;
  const cross=slope=>nativeCrossing({...config,nativeSlope:slope,nativeSlopeYaw:referenceYaw},spin,power,aim);
  const value=slope=>{
    const landing=cross(slope);
    return landing?landing.x-targetX:NaN;
  };
  const roots=[];
  const add=slope=>{
    if(Math.abs(value(slope))<=.001 && roots.every(r=>Math.abs(r-slope)>1e-4)) roots.push(slope);
  };
  let prev=-bound, prevY=value(prev);
  if(Math.abs(prevY)<1e-10) add(prev);
  for(let i=1;i<=40;i++) {
    const next=-bound+2*bound*i/40, nextY=value(next);
    if(Math.abs(nextY)<1e-10) add(next);
    if(Number.isFinite(prevY)&&Number.isFinite(nextY)&&prevY*nextY<0) {
      let lo=prev,hi=next,loY=prevY;
      for(let j=0;j<30;j++) {
        const mid=(lo+hi)/2,midY=value(mid);
        if(!Number.isFinite(midY)) break;
        if(Math.sign(midY)===Math.sign(loY)) {lo=mid;loY=midY;}
        else hi=mid;
      }
      add((lo+hi)/2);
    }
    prev=next;prevY=nextY;
  }
  return {roots,root:roots.length===1?roots[0]:null,targetX,cross};
}

const features={
  angleRadians:row=>row.angleDegrees*RAD,
  normalizedGrade:row=>row.geometry?.grade??Math.tan(row.angleDegrees*RAD),
  diameterRise:row=>row.geometry?.rise??NaN,
  gradeTimesPower:row=>(row.geometry?.grade??Math.tan(row.angleDegrees*RAD))*row.power,
};

function fit(rows,feature) {
  let square=0,product=0;
  for(const row of rows) {
    const x=feature(row);
    if(!Number.isFinite(x)) return null;
    square+=x*x;product+=x*row.root*SCALE;
  }
  return square>1e-12?product/square:null;
}

export function compareMappingFamilies(rows) {
  const accepted=rows.filter(row=>Number.isFinite(row.root) && Number.isFinite(row.angleDegrees) && row.angleDegrees!==0);
  const groups=[...new Set(accepted.map(row=>row.group))];
  const candidates=Object.entries(features).map(([name,feature])=>{
    const gain=fit(accepted,feature);
    if(gain===null) return {name,status:'Unsupported',reason:'missing independent geometry or no identifiable signal'};
    const error=(row,k)=>{
      const crossing=row.cross(k*feature(row)/SCALE);
      return crossing?Math.abs(crossing.x-row.targetX):Infinity;
    };
    const fitMaxYards=Math.max(...accepted.map(row=>error(row,gain)));
    let heldOutMaxYards=null;
    if(groups.length>=2) {
      const errors=groups.flatMap(group=>{
        const k=fit(accepted.filter(row=>row.group!==group),feature);
        return accepted.filter(row=>row.group===group).map(row=>k===null?Infinity:error(row,k));
      });
      heldOutMaxYards=Math.max(...errors);
    }
    return {name,status:'Experimental',gain,fitMaxYards,heldOutMaxYards};
  });
  return {groups:groups.length,observations:accepted.length,candidates,
    usableForAutoAim:false}; // Research estimates are not release calibration.
}
