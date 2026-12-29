import {excel} from '../v4/calculator-v1.5/excel.mjs';
import {excelWind} from './shot-selection.mjs';

const isValue=(node,value)=>node?.[0]==='value'&&node[1]===value;
const unsupported=reason=>({status:'Unsupported',reason});

export function sourceQuantization(model,input,raw) {
  if (!model?.cells || model.status!=='compiled' || raw?.status==='Unsupported') return unsupported('ไม่มี dependency ที่คำนวณได้สำหรับสาขานี้');
  try {
    const sheet=model.sheet??'Index';
    const entries={B1:input.distance,B2:input.height,B3:input.wind,B4:excelWind(input.angle).angle,B5:input.slope,B6:input.lie/100};
    if(sheet==='Home')entries[model.screenInput??'B25']=input.screenMultiplier??1;
    else Object.assign(entries,{B7:45,B9:input.screenMultiplier??1});
    if(model.rangeInput)entries[model.rangeInput]=input.range;
    const inputs=Object.fromEntries(Object.entries(entries).map(([key,value])=>[sheet+'!'+key,value]));
    const cells={...model.cells};let serial=0;
    const read=excel(cells,inputs,{PI:()=>Math.PI});
    const evaluate=ast=>{const key='__quantization!Q'+serial++;cells[key]=ast;return read(key);};
    const active=(node,cell)=>{
      const seen=new Set();
      while(node?.[0]==='ref'||(node?.[0]==='call'&&node[1]==='IF')){
        if(node[0]==='ref'){
          cell=node[1];if(seen.has(cell))throw Error('Cyclic source branch');seen.add(cell);node=cells[cell];
        } else node=evaluate(node[2][0])?node[2][1]:node[2][2];
      }
      return {node,cell};
    };
    const root=name=>sheet+'!'+model.roots[name];
    if (![raw.caliper,raw.percent,raw.spin].every(Number.isFinite))return unsupported('Raw source outputs ไม่ครบ');
    for(const key of ['caliper','percent','spin']){
      if(Math.abs(read(root(key))-raw[key])>1e-8)return unsupported('ผล Raw ไม่ตรงกับสาขา native นี้ เช่นผล Interpolation');
    }
    const cal=active(['ref',root('caliper')]);
    const a=cal.node;
    if(a?.[0]!=='binary'||a[1]!=='/'||!isValue(a[3],360))return unsupported('Caliper ไม่ใช่รูปแบบ 360 ช่องที่ตรวจยืนยัน');
    const product=a[2],difference=product?.[2],rounder=difference?.[3];
    if(product?.[0]!=='binary'||product[1]!=='*'||difference?.[0]!=='binary'||difference[1]!=='-'||!isValue(difference[2],360)||
       rounder?.[0]!=='call'||rounder[1]!=='ROUNDDOWN'||!isValue(rounder[2]?.[1],0))return unsupported('โครงสร้างการปัดต่างจาก quantizer ที่รองรับ');
    const ticks=rounder[2][0],complement=ticks?.[2],ratio=complement?.[3];
    if(ticks?.[0]!=='binary'||ticks[1]!=='*'||!isValue(ticks[3],360)||complement?.[0]!=='binary'||complement[1]!=='-'||!isValue(complement[2],1)||
       ratio?.[0]!=='binary'||ratio[1]!=='/'||ratio[2]?.[0]!=='ref'||!isValue(ratio[3],100))return unsupported('ไม่พบ Power cell ในสมการปัด Caliper');
    const powerCell=ratio[2][1],range=evaluate(product[3]),power=read(powerCell);
    if(!Number.isFinite(range)||range<=0||Math.abs(power-raw.percent)>1e-8)return unsupported('ระยะหรือ Power cell ไม่ตรงกับ Raw');
    const spin=active(['ref',root('spin')]);
    const phases=[];
    const find=node=>{
      if(!Array.isArray(node))return;
      if(node[0]==='call'&&node[1]==='MOD')phases.push(node);
      for(const child of node)if(Array.isArray(child)){
        if(typeof child[0]==='string')find(child);else child.forEach(find);
      }
    };find(spin.node);
    const matches=phases.filter(node=>isValue(node[2]?.[1],1)&&JSON.stringify(node[2][0])===JSON.stringify(['binary','*',['binary','/',['ref',powerCell],['value',100]],['unary','-',['value',360]]]));
    const tickYards=range/360,continuous=range*power/100,phase=(power/100)*-360-Math.floor((power/100)*-360);
    const result={status:'Source equation verified',source:model.source,model:model.id,powerCell,caliperCell:cal.cell,spinCell:spin.cell,
      range,power,rawCaliper:raw.caliper,rawCaliperEquivalentPercent:raw.caliper/range*100,continuousCaliper:continuous,tickYards,phase,
      quantizationResidual:raw.caliper-continuous-tickYards*phase,landingVerified:false};
    if(matches.length!==1)return {...result,spinPhaseStatus:'Unsupported',spinPhaseReason:'ไม่พบ MOD phase ของ Power เดียวกันเพียงหนึ่งจุด'};
    const phaseNode=matches[0];
    const seen=new Set();
    const depends=node=>{
      if(!Array.isArray(node)||node===phaseNode)return false;
      if(node[0]==='ref'){
        if(node[1]===powerCell)return true;
        if(seen.has(node[1]))return false;seen.add(node[1]);return depends(cells[node[1]]);
      }
      return node.some(child=>Array.isArray(child)&&(typeof child[0]==='string'?depends(child):child.some(depends)));
    };
    if(depends(spin.node))return {...result,spinPhaseStatus:'Unsupported',spinPhaseReason:'Spin มี dependency ของ Power นอก MOD จึงไม่สมมติว่า gain คงที่'};
    const replace=(node,value)=>node===phaseNode?['value',value]:Array.isArray(node)?node.map(child=>Array.isArray(child)?replace(child,value):child):node;
    const base=evaluate(replace(spin.node,0)),gain=2*(base-evaluate(replace(spin.node,.5)));
    for(const value of [.25,.75,phase]){
      if(Math.abs(evaluate(replace(spin.node,value))-(base-gain*value))>1e-8)throw Error('Spin phase is not affine');
    }
    return {...result,spinPhaseStatus:'Source equation verified',baseSpin:base,gain,
      spinResidual:raw.spin-(base-gain*phase),dialTick:Math.round(raw.caliper/tickYards)};
  }catch(error){return unsupported(error.message);}
}

export function sourceIntegerPhase(trace,requested) {
  if(trace?.spinPhaseStatus!=='Source equation verified'||!Number.isInteger(requested)||requested<0||requested>21||!Number.isFinite(trace.gain)||trace.gain===0)return unsupported('ไม่มีสมการเฟสที่รองรับ Actual Spin นี้');
  const phase=(trace.baseSpin-requested)/trace.gain;
  if(phase<0||phase>=1)return unsupported('Spin ที่เลือกไม่มีคำตอบในเฟสของช่วงหน้าปัดนี้');
  const power=(trace.dialTick-phase)*100/360;
  if(power<0||power>100)return unsupported('Power ของรากสมการเฟสอยู่นอกช่วง 0–100%');
  const ticks=(power/100)*-360;
  const achievedPhase=ticks-Math.floor(ticks);
  const spinResidual=trace.baseSpin-trace.gain*achievedPhase-requested;
  const quantized=(360-Math.floor((1-power/100)*360))*trace.range/360;
  if(Math.abs(spinResidual)>1e-8||Math.abs(quantized-trace.rawCaliper)>1e-8)return unsupported('รากอยู่ใกล้ขอบ floating-point ของช่องหน้าปัด · ยังแทนค่าแล้วไม่คง Spin/Caliper เดิม');
  return {status:'Source phase only',requested,phase,power,powerMeaning:'equivalent-source-phase-power-not-new-control-power',rawCaliper:trace.rawCaliper,continuousCaliper:trace.range*power/100,
    deltaPower:power-trace.power,spinResidual,
    landingVerified:false,warning:'แก้สมการเฟสแล้ว แต่เปลี่ยน Power ออกจากคำตอบระยะเดิม จึงยังไม่ใช่คำตอบยิงถึงหลุม'};
}

// Local algebraic relaxation: retain the original continuous target power and
// phase gain, but allow the dial coordinate itself to be non-integer. The
// original ROUND rule does not emit this coordinate, so it is not Exact.
export function relaxedSpinCaliper(trace,requested) {
  if(trace?.spinPhaseStatus!=='Source equation verified'||!Number.isInteger(requested)||requested<0||requested>21||!Number.isFinite(trace.gain)||trace.gain===0)return unsupported('ไม่มี source phase ที่รองรับ Spin นี้');
  const phase=(trace.baseSpin-requested)/trace.gain;
  if(phase<0||phase>=1)return unsupported('Spin อยู่นอกเฟสที่ source group นี้ครอบคลุม');
  const dialCoordinate=trace.power*3.6+phase;
  const caliper=trace.continuousCaliper+trace.tickYards*phase;
  const controlPower=caliper/trace.range*100;
  if(controlPower<0||controlPower>100)return unsupported('Power หลังผ่อนช่องหน้าปัดอยู่นอกช่วง 0–100%');
  return {status:'Estimated',method:'local-source-phase-relaxation',requested,caliper,controlPower,dialCoordinate,
    sourceTargetPower:trace.power,deltaPowerFromRawExcel:controlPower-trace.power,deltaCaliperFromRaw:caliper-trace.rawCaliper,
    deltaControlPowerFromRaw:controlPower-trace.rawCaliper/trace.range*100,
    landingVerified:false,aim:null,aimStatus:'Unsupported',
    warning:'ผ่อนข้อจำกัดช่องหน้าปัดเป็นทศนิยม · ยังไม่ยืนยันว่าเกมรับสเกลนี้หรือว่าระยะตกคงเดิม · ยังไม่มี Aim ที่ยืนยันสำหรับค่านี้'};
}
