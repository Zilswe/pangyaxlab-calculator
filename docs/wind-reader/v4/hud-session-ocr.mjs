import {sha256} from './ocr-fingerprint.mjs';
import {pixelBounds} from './shot-hud.mjs';

const passCache=new Map();
const MAX_PASSES=2048;
const modes=new WeakMap();
const grammar={
  distance:/^\d{2,3}\.\d{2}y$/i,
  elevation:/^[+-]?\d{1,2}\.\d{2}m$/i,
  wind:/^\dm$/i,
};

export function sourceCrop(image, roi, halo = 0) {
  const bounds=pixelBounds(roi,image.naturalWidth,image.naturalHeight);
  if(bounds.x<0||bounds.y<0||bounds.x+bounds.width>image.naturalWidth||
      bounds.y+bounds.height>image.naturalHeight) return null;
  const {x,y,width,height}=bounds;
  const left=Math.max(0,x-halo), top=Math.max(0,y-halo);
  const right=Math.min(image.naturalWidth,x+width+halo), bottom=Math.min(image.naturalHeight,y+height+halo);
  const canvas=Object.assign(document.createElement('canvas'),{width:right-left,height:bottom-top});
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,left,top,canvas.width,canvas.height,0,0,canvas.width,canvas.height);
  return ctx.getImageData(0,0,canvas.width,canvas.height);
}

// An exact key contains only the pixels the legacy pass sees, at the same
// dimensions and with the same masking/recognition options. Changed pixels
// or options always go through the original OCR. Nothing is persisted.
export async function cropKey(image,roi,params) {
  // Include the neighboring pixels used by the browser's scaling filter.
  const bounds=pixelBounds(roi,image.naturalWidth,image.naturalHeight);
  const crop=sourceCrop(image,roi,2);
  if(!crop) return null;
  const region=[bounds.width,bounds.height,Math.min(2,bounds.x),Math.min(2,bounds.y)];
  return fingerprint(crop,['source',region,params]);
}

export function recognitionKey(canvas,params) {
  const {width,height}=canvas;
  const pixels=canvas.getContext('2d').getImageData(0,0,width,height);
  return fingerprint(pixels,['prepared',params]);
}

async function fingerprint(image,params) {
  const digest=await sha256(image.data);
  return digest ? JSON.stringify([image.width,image.height,params,digest]) : null;
}

export function readCachedPass(key) {
  if(!key || !passCache.has(key)) return null;
  const value=passCache.get(key);
  passCache.delete(key);
  passCache.set(key,value);
  return value;
}

export function rememberPass(key,reading) {
  if(!key) return;
  passCache.set(key,{text:reading.text,confidence:reading.confidence});
  if(passCache.size>MAX_PASSES) passCache.delete(passCache.keys().next().value);
}

export async function setRecognitionMode(worker,chars,psm,enabled=false) {
  const mode=chars+':'+psm;
  if(enabled&&modes.get(worker)===mode) return;
  await worker.setParameters({tessedit_char_whitelist:chars,tessedit_pageseg_mode:psm});
  if(enabled) modes.set(worker,mode);
  else modes.delete(worker);
}

const templateBanks=new Map();
const W=12,H=16;

function ink(red,green,blue,alpha,field) {
  if(alpha<150)return false;
  if(field==='distance')return red>135&&red>green*1.5&&red>blue*1.3;
  if(field==='wind')return green>=106&&blue>=green&&blue-red>=60&&blue-green<=105;
  return Math.min(red,green,blue)>175;
}

// Only use separable glyphs. A touching character, ambiguous background or
// missing sign/unit makes this experimental probe abstain.
export function segmentGlyphs({width,height,data},field) {
  const mask=new Uint8Array(width*height), columns=new Uint16Array(width);
  for(let x=0;x<width;x++)for(let y=0;y<height;y++){
    const p=(y*width+x)*4;
    if(!ink(data[p],data[p+1],data[p+2],data[p+3],field))continue;
    mask[y*width+x]=1;
    columns[x]++;
  }
  const runs=[];
  for(let i=0;i<width;i++){
    if(!columns[i])continue;
    const left=i;
    while(i+1<width&&columns[i+1])i++;
    let top=height,bottom=-1,area=0;
    for(let x=left;x<=i;x++) for(let y=0;y<height;y++) if(mask[y*width+x]){
      top=Math.min(top,y);bottom=Math.max(bottom,y);area++;
    }
    if(area<3)continue;
    runs.push({left,right:i,top,bottom});
  }
  if(runs.length<2||runs.length>7||runs.some(r=>r.left===0||r.right===width-1))return null;
  const span=Math.max(...runs.map(r=>r.bottom-r.top+1));
  if(span<5)return null;
  return runs.map(({left,right,top,bottom})=>{
    const glyph=new Uint8Array(W*H);
    const w=right-left+1,h=bottom-top+1;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      glyph[y*W+x]=mask[(top+Math.floor((y+.5)*h/H))*width+left+Math.floor((x+.5)*w/W)];
    }
    return {glyph,width:w/span,height:h/span};
  });
}

function difference(a,b) {
  let differing=0;
  for(let i=0;i<a.glyph.length;i++)differing+=Number(a.glyph[i]!==b.glyph[i]);
  return differing/a.glyph.length+.30*Math.abs(a.width-b.width)+.45*Math.abs(a.height-b.height);
}

export function probeNumericTemplates(image,roi,field,layout) {
  if(!grammar[field])return null;
  const pixels=sourceCrop(image,roi);
  const glyphs=pixels&&segmentGlyphs(pixels,field);
  if(!glyphs)return null;
  const key=layout+':'+field;
  const bank=templateBanks.get(key);
  let text='',maxDistance=0,minMargin=1;
  for(const glyph of glyphs){
    if(!bank){text='';break;}
    const neighbors=[...bank].map(([label,samples])=>[label,Math.min(...samples.map(sample=>difference(sample,glyph)))])
      .sort((a,b)=>a[1]-b[1]);
    if(neighbors.length<2){text='';break;}
    const [best,other]=neighbors;
    maxDistance=Math.max(maxDistance,best[1]);
    minMargin=Math.min(minMargin,other[1]-best[1]);
    text+=best[0];
  }
  const proposal=grammar[field].test(text)&&maxDistance<=.13&&minMargin>=.035 ? Number.parseFloat(text) : null;
  return {
    proposal,
    learn(result) {
      const label=result?.raw?.toLowerCase().replace(/\s+/g,'')??'';
      if(!result?.consensus||!grammar[field].test(label)||label.length!==glyphs.length)return;
      if(!templateBanks.has(key))templateBanks.set(key,new Map());
      const wanted=templateBanks.get(key);
      for(const [i,char] of [...label].entries()){
        const samples=wanted.get(char)??[];
        if(samples.some(sample=>difference(sample,glyphs[i])===0))continue;
        wanted.set(char,[...samples,glyphs[i]].slice(-6));
      }
    },
  };
}
