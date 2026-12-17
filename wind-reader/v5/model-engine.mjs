import { excel } from '../v4/calculator-v1.5/excel.mjs';
// Source Index outputs retain their screen-dependent units; no legacy corrections.
export function calculateModel(model,input){
 if(model.status!=='compiled')return {status:'Unsupported',reason:model.reason};
 const {distance,height,wind,angle,slope=0,lie=100,screenMultiplier=1}=input;
 if(![distance,height,wind,angle,slope,lie,screenMultiplier].every(Number.isFinite)||distance<=0||wind<0||wind>9||height<=-80||height>0||lie<75||lie>100||screenMultiplier<=0)return {status:'Unsupported',reason:'Input outside currently tested domain'};
 try{
 const read=excel(model.cells,{'Index!B1':distance,'Index!B2':height,'Index!B3':wind,'Index!B4':angle,'Index!B5':slope,'Index!B6':lie/100,'Index!B7':45,'Index!B9':screenMultiplier});
 const output=Object.fromEntries(Object.entries(model.roots).map(([name,cell])=>[name,model.cells['Index!'+cell]?.[0]==='value' && model.cells['Index!'+cell][1]==null ? null : read('Index!'+cell)]));
 if(Object.entries(output).some(([k,v])=>k!=='hwi'&&(typeof v!=='number'||!Number.isFinite(v))))return {status:'Unsupported',reason:'Source returned blank, FALSE or nonnumeric output'};
 if(output.percent<0||output.percent>100)return {status:'Unsupported',reason:'Source power outside reachable range'};
 return {status:'Unverified',...output,source:model.source,model:model.id,warning:'Excel screen units; application Aim/PB conversion and integer-spin adjustment not validated'};
 }catch(e){return {status:'Unsupported',reason:e.message};}
}
