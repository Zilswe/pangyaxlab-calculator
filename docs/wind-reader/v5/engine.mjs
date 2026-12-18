// Isolated V5 formula execution. No legacy calibration is applied.
import { excel } from '../v4/calculator-v1.5/excel.mjs';
export function calculateSource(model, input) {
  const {distance,height,wind,angle,slope=0,lie=100}=input;
  if (![distance,height,wind,angle,slope,lie].every(Number.isFinite) || distance<=0 || wind<0 || wind>9 || lie<75 || lie>100 || height<=-80 || height>0) {
    return {status:'Unsupported',reason:'Unverified input domain: this source branch requires -80 < height <= 0, wind 0–9, lie 75–100%'};
  }
  const read=excel(model.cells, {'Index!B1':distance,'Index!B2':height,'Index!B3':wind,'Index!B4':angle,'Index!B5':slope,'Index!B6':lie/100});
  const c=angle*Math.PI/180, tail=Math.cos(c)>=0;
  const roots=tail?['B22','B23','B24','B25']:['B27','B28','B29','B30'];
  try {
    const [sourceC,percent,caliper,spin]=roots.map(cell=>read(model.sheet+'!'+cell));
    if (![sourceC,percent,caliper,spin].every(v=>typeof v==='number'&&Number.isFinite(v)) || percent<0 || percent>100) return {status:'Unsupported',reason:'Source output invalid or unreachable'};
    return {status:'Unverified',source:model.source,sheet:model.sheet,roots,sourceC,percent,caliper,spin,
      warning:'Raw Excel branch outputs. C is not yet mapped to application PB/Aim units. Fixed source club distance only; no inferred spin rounding or distance scaling.'};
  }catch(e){return {status:'Unsupported',reason:e.message};}
}
