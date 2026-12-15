// Shared, immutable expression graph. A cache lives for exactly one input vector.
function floorIndex(values,x) {
  const i=values.findLastIndex(v=>v<=x);
  if(i<0) throw RangeError('lookup');
  return i;
}
const operators={
  '+':(a,b=0)=>a+b, '-':(a,b)=>b===undefined?-a:a-b,
  '*':(a,b)=>a*b, '/':(a,b)=>a/b, '^':Math.pow,
  '<':(a,b)=>a<b, '>':(a,b)=>a>b, '=':(a,b)=>a===b,
  ABS:Math.abs, SIN:Math.sin, COS:Math.cos, PI:()=>Math.PI, RADIANS:x=>x*Math.PI/180,
  MOD:(x,y)=>x-y*Math.floor(x/y),
  CEILING:(x,y)=>Math.ceil(x/y-1e-12)*y,
  ROUND:(x,n)=>Math.sign(x)*Math.round(Number((Math.abs(x)*10**n).toPrecision(15)))/10**n,
  ROUNDUP:(x,n)=>Math.sign(x)*Math.ceil(Math.abs(x)*10**n)/10**n, NA:()=>NaN,
  ROUNDDOWN:(x,n)=>Math.trunc(x*10**n)/10**n,
  MEDIAN:(x,y)=>(x+y)/2, AVERAGE:(x,y)=>(x+y)/2,
  MATCH:(x,v,type)=>type===0?v.flat().indexOf(x)+1:NaN,
  INDEX:(v,i)=>v[i-1]?.[0],
  LOOKUP:(x,v,w)=>w.flat()[floorIndex(v.flat(),x)],

};
export function equations({nodes},params){
  const cache=new Map();
  function read(id){
    if(cache.has(id))return cache.get(id);
    const [op,a,b,c]=nodes[id];
    let v;
    if(op==='value') v=a;
    else if(op==='input') v=params[a];
    else if(op==='IF') v=read(a)?read(b):c===undefined?0:read(c);
    else if(op==='VLOOKUP'){
      // Unselected result cells can contain #DIV/0! in the Beam table.
      const [kind,width,...ids]=nodes[b],col=read(c);
      if(kind!=='range'||col<1||col>width)throw RangeError('lookup');
      const keys=ids.filter((_,i)=>i%width===0).map(read);
      v=read(ids[floorIndex(keys,read(a))*width+col-1]);
    }else if(op==='range'){
      v=[];
      for(let i=2;i<nodes[id].length;i+=a)v.push(nodes[id].slice(i,i+a).map(read));
    }else v=operators[op](...nodes[id].slice(1).map(read));
    if(v===undefined || (typeof v==='number'&&!Number.isFinite(v)))throw RangeError(op);
    cache.set(id,v);
    return v;
  }
  return read;
}
export function evaluate(data,m,input) {
  const read=equations(data,{...input,terrain:1,slope:0});
  const iron=m.club==='6I',back=input.windSide==='VB';
  const n=iron?3:4, start=back?n:0;
  const [pb,percent,caliper,spin]=m.ids.slice(start,start+n).map(read);
  if(iron){
    const pin=read(m.ids[back?7:6]);
    if(pin<read(m.ids[8])||pin>read(m.ids[9]))throw RangeError('6I lookup');
  }
  if(![pb,percent,caliper].every(Number.isFinite)||percent<=0||percent>100||caliper<=0||
      (!iron&&(!Number.isFinite(spin)||spin<0||spin>30)))throw RangeError('outside');
  return {pb,percent,caliper,spin,source:m.source+' · '+m.sheet+' '+(iron?(back?'B':'A'):(back?'I':'H'))+m.start};
}
