import {nativeCrossing,prepareNative} from './native-flight.mjs?v=8.4';

const TARGET=.005;
const rad=Math.PI/180;
const clamp=value=>Math.max(0,Math.min(1,value));

// A bounded second pass for Iron. Centre each descending crossing on the
// pin line, then bracket the remaining distance error independently of Aim.
function scanIron(config,spins,shoot,addSolution) {
  let furthest;
  function centred(spin,power,aim=0) {
    for(let i=0;i<12;i++) {
      const row=shoot(spin,power,aim);
      if(!row) return null;
      if(Math.abs(row.x)<=.001) {
        if(!furthest || row.z>furthest.z) furthest=row;
        return row;
      }
      aim+=Math.atan2(row.x,config.distance+row.z);
      if(Math.abs(aim)>=Math.PI/2) return null;
    }
    return null;
  }
  for(const spin of spins) {
    let previous;
    for(let step=0;step<=32;step++) {
      const current=centred(spin,step/32,previous?.aim);
      if(current && current.miss<=TARGET) {addSolution(current);break;}
      if(previous && current && previous.z*current.z<0) {
        let lower=previous,upper=current,found;
        for(let i=0;i<24;i++) {
          const row=centred(spin,(lower.power+upper.power)/2,(lower.aim+upper.aim)/2);
          if(!row) break;
          if(row.miss<=TARGET) {found=row;break;}
          if(Math.sign(lower.z)===Math.sign(row.z)) lower=row;
          else upper=row;
        }
        if(found) {addSolution(found);break;}
      }
      previous=current;
    }
  }
  return furthest;
}

export function solveNative(input,player) {
  const config=prepareNative(input,player);
  if (config.status) return config;
  let evaluations=0;
  const solutions=[];
  const shoot=(spin,power,aim)=>{
    evaluations++;
    const point=nativeCrossing(config,spin,power,aim);
    if (!point || point.z<=0) return null;
    const x=point.x,z=point.z-config.distance;
    return {spin,power,aim,x,z,miss:Math.hypot(x,z)};
  };
  const initial=clamp(config.distance/config.range);
  // Start near the centre of the legal Spin interval, then reuse neighboring roots.
  const middle=(config.spins[0]+config.spins.at(-1))/2;
  const spins=[...config.spins].sort((a,b)=>Math.abs(a-middle)-Math.abs(b-middle));
  for (const spin of spins) {
    const neighbor=solutions.reduce((best,row)=>!best || Math.abs(row.spin-spin)<Math.abs(best.spin-spin)?row:best,null);
    const seeds=neighbor?[[neighbor.power,neighbor.aim]]:[];
    for (const power of [initial,.5,1,.25,.05]) seeds.push([power,0]);
    let solution;
    for (const [power,aim] of seeds) {
      let p=shoot(spin,power,aim);
      for (let iteration=0;p && iteration<13;iteration++) {
        if (p.miss<=TARGET) {solution=p;break;}
        const dp=p.power>.9998?-.0002:.0002, da=.0002;
        const a=shoot(spin,p.power+dp,p.aim), b=shoot(spin,p.power,p.aim+da);
        if (!a || !b) break;
        const xx=(a.x-p.x)/dp,xz=(b.x-p.x)/da,zx=(a.z-p.z)/dp,zz=(b.z-p.z)/da;
        const det=xx*zz-xz*zx;
        if (!Number.isFinite(det) || Math.abs(det)<1e-8) break;
        const u=(xz*p.z-zz*p.x)/det, v=(zx*p.x-xx*p.z)/det;
        let next;
        for (const damping of [1,.5,.25,.125,.0625]) {
          const aim=p.aim+v*damping;
          if (Math.abs(aim)>=Math.PI/2) continue;
          const candidate=shoot(spin,clamp(p.power+u*damping),aim);
          if (candidate && candidate.miss<p.miss) {next=candidate;break;}
        }
        p=next;
      }
      if (solution) break;
    }
    if (!solution) continue;
    addSolution(solution);
  }
  const furthest=!solutions.length && input.club==='6I' ? scanIron(config,spins,shoot,addSolution) : null;
  if(!solutions.length && input.club==='6I') {
    const profile=`Power Slot ${config.power.pwr} · Spin ${config.spins[0]}${config.spins.length>1?'–'+config.spins.at(-1):''}`;
    const reach=furthest?{yards:config.distance+furthest.z,power:furthest.power,spin:furthest.spin}:null;
    const reason=reach
      ? `6I ไม่พบคำตอบ · ไกลสุดที่ตรวจ ${reach.yards.toFixed(2)}y จากเป้า ${config.distance.toFixed(2)}y (Power ${(100*reach.power).toFixed(1)}% · Spin ${reach.spin})`
      : '6I ไม่พบจุดตัดระดับหลุมขาลงที่เล็งเข้าหาพินในช่วงที่ตรวจ';
    return {status:'Unsupported',reason:reason+' · '+profile,evaluations,reach};
  }
  function addSolution(solution) {
    const {spin,power,aim}=solution;
    const probes=[[-.001,0,0],[.001,0,0],[0,-.01*rad,0],[0,.01*rad,0],[0,0,-1],[0,0,1]]
      .map(([dp,da,ds])=>power+dp<0||power+dp>1||spin+ds<0||spin+ds>config.spinProbeLimit?null:shoot(spin+ds,power+dp,aim+da));
    const worst=probes.every(Boolean)?Math.max(...probes.map(row=>row.miss)):null;
    solutions.push({...solution,caliper:power*config.range,aimDegrees:-aim/rad,aimYards:config.distance*Math.tan(-aim),worst});
  }
  solutions.sort((a,b)=>(a.worst??Infinity)-(b.worst??Infinity) || a.miss-b.miss || a.spin-b.spin);
  return solutions.length?{status:'Experimental',best:solutions[0],alternatives:solutions.slice(1,2),
    solvedSpins:solutions.length,evaluations,rangeSource:config.rangeSource,windBySpin:Object.fromEntries(solutions.map(r=>[r.spin,r.aimDegrees]))}:
    {status:'Unsupported',reason:'ตัวค้นหาไม่พบช็อตในช่วง Power และ Spin ที่ตรวจ',evaluations};
}
