import {readFileSync} from 'node:fs';
import {calculateModel} from './model-engine.mjs';
const models=JSON.parse(readFileSync(new URL('./models.json',import.meta.url)));
const refs=JSON.parse(readFileSync(new URL('./model-references.json',import.meta.url)));
let passed=0,unsupported=0,failed=[],maxError=0;
for(const ref of refs){
 const m=models.find(m=>m.id===ref.model),r=calculateModel(m,ref.input);
 if(r.status==='Unsupported'){unsupported++;continue;}
 for(const [k,v]of Object.entries(ref.expected)){
  const err=v===null&&r[k]===null?0:typeof v==='number'?Math.abs(r[k]-v):Infinity;
  if(err>1e-8)failed.push({model:m.id,label:m.label,field:k,expected:v,actual:r[k]});else{passed++;maxError=Math.max(maxError,err);}
 }
}
console.log(JSON.stringify({cases:refs.length,passed,unsupportedCases:unsupported,failed,maxError},null,2));
if(failed.length)process.exitCode=1;
