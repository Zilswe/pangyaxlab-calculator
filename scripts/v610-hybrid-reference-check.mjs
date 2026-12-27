import {readFileSync,writeFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=readFileSync(process.env.PANGYA_REFERENCE_JS,'utf8');
const reference=vm.runInNewContext(source+`
 (i,found)=>{
  const c=new Club();c.init(CLUB_INFO['_'+i.club]);
  const b=new Ball();b.slope=new Vector3D(0,1,0);const w=new Wind();w.wind=i.wind;w.degree=(360-i.angle)%360;
  const bonus=i.range-c.power_base-getPowerShotFactory(i.ps),q=new QuadTree();
  q.initShot(b,c,w,{position:new Vector3D(0,0,0),distance:i.distance,percentShot:found.power,ground:i.lie,
   mira_rad:found.aim,slope_mira_rad:0,shot:SHOT_TYPE[i.shot.toUpperCase()],ps:i.ps,spin:found.spin/30,curva:0,
   power:{pwr:15,options:{auxpart:bonus,mascot:0,card:0,ps_card:0,total:()=>bonus}}});
  const plane=i.height*1.094*3.2;
  for(let n=0;n<3000;n++){const prev=b.position.clone();q.ballProcess(0.02);const p=b.position;
   if(p.y<prev.y&&prev.y>=plane&&p.y<=plane){const t=(plane-prev.y)/(p.y-prev.y);
    return Math.hypot((prev.x+t*(p.x-prev.x))/3.2,(prev.z+t*(p.z-prev.z))/3.2-i.distance);}}
  return null;
 }`);
const audit=JSON.parse(readFileSync('reports/v610/hybrid-spin-audit.json'));
const report={reference:'Original pinned SuperSS-Dev VM, independent of candidate integrator',checks:0,maxResidual:0,
 conclusion:'Implementation/root verification only; underlying game physics remains unvalidated'};
for(const row of audit.rows.filter(row=>row.found)){
 const residual=reference(row.input,row.found);
 assert.ok(residual!=null && residual<=0.02);
 report.maxResidual=Math.max(report.maxResidual,residual);report.checks++;
}
writeFileSync('reports/v610/hybrid-reference-check.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
