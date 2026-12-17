import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateSource } from './engine.mjs';
const models=['1w','2w','3w'].map(c=>JSON.parse(readFileSync(new URL(`./${c}-toma-s7.json`,import.meta.url))));
const input={distance:226.18,height:-2.5,wind:1,angle:75.8};
test('independent club closures have their own source dependencies',()=>{
 for(const m of models){assert.ok(Object.hasOwn(m.cells,`${m.sheet}!B24`));const result=calculateSource(m,input);assert.equal(result.status,'Unverified');assert.ok(result.caliper>0);assert.deepEqual(calculateSource(m,input),result);}
 assert.equal(new Set(models.map(m=>calculateSource(m,input).caliper)).size,3);
});
test('invalid and unverified domains produce no shot values',()=>{
 for(const change of [{height:-80},{height:20},{wind:10},{lie:70},{distance:NaN}]){
 const r=calculateSource(models[0],{...input,...change});assert.equal(r.status,'Unsupported');assert.equal(r.caliper,undefined);
 }
});
test('source map errors do not become zero results',()=>{
 const m={source:'test',sheet:'test',cells:{}};assert.equal(calculateSource(m,input).status,'Unsupported');
});
