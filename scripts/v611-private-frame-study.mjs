// This study is private and never fits a replacement bearing or coefficient.
import {readFileSync,writeFileSync,chmodSync} from 'node:fs';
import {solveAdvanced} from '../docs/wind-reader/v5/advanced-solver.mjs';
const row=JSON.parse(readFileSync(process.env.PRECISION_PRIVATE_CASE));
const input=row.environment,rotation=Math.abs(row.actual.aimDegrees);
const rows=[];
for(const offset of [-rotation,0,rotation]){
 const angle=(input.angle+offset+360)%360;
 const crosswind=input.wind*Math.sin(angle*Math.PI/180),longitudinal=input.wind*Math.cos(angle*Math.PI/180);
 const result=solveAdvanced({...input,angle,spin:row.actual.spin});
 rows.push({assumedRelativeBearing:angle,offset,crosswind,longitudinal,modelAim:result.aimDegrees,modelCaliper:result.caliper,modelTime:result.time});
}
const out={private:true,provenance:'Both camera-frame sign hypotheses only, not actual before/after pixel measurements',sourceImagesFound:false,
 actualAim:row.actual.aimDegrees,rows,fit:false};
const path='/workspace/private-calibration/v611-frame-study.json';writeFileSync(path,JSON.stringify(out,null,2));chmodSync(path,0o600);console.log('Private frame hypotheses stored; no bearing replaced');
