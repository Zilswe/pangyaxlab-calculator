import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateSource } from './engine.mjs';
const refs=JSON.parse(readFileSync(new URL('./references.json',import.meta.url)));
let max=0,count=0;
for(const ref of refs){
 const m=JSON.parse(readFileSync(new URL(`./${ref.model}.json`,import.meta.url)));
 const actual=calculateSource(m,ref.input);
 for(const [key,value] of Object.entries(ref.expected)){
 assert.equal(typeof value,'number',`${ref.sheet} ${key}: reference error`);
 const error=Math.abs(actual[key]-value);assert.ok(error<1e-9,`${ref.sheet} ${key}: ${actual[key]} != ${value}`);max=Math.max(max,error);count++;
 }
}
console.log(JSON.stringify({cases:refs.length,outputs:count,maxAbsoluteError:max}));
