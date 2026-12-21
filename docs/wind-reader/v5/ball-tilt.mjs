import {hudLayout} from '../v4/shot-hud.mjs';
import {loadScreenshot} from '../image-loader.mjs';

// Measure the visible HUD line. This is an image angle, pending game calibration.
export function measureGreenLine({data,width,height}) {
  const fail=reason=>({angle:null,confidence:0,reason});
  const mask=new Uint8Array(width*height);
  for(let i=0;i<mask.length;i++) {
    const r=data[i*4],g=data[i*4+1],b=data[i*4+2];
    mask[i]=Number(data[i*4+3]>200 && g>100 && g>r*1.35 && g>b*1.12);
  }
  const components=[];
  for(let i=0;i<mask.length;i++) {
    if(!mask[i])continue;
    const queue=[i],columns=new Map();mask[i]=0;
    for(let at=0;at<queue.length;at++) {
      const index=queue[at],x=index%width,y=Math.floor(index/width);
      const ys=columns.get(x)??[];ys.push(y);columns.set(x,ys);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) {
        const nx=x+dx,ny=y+dy,next=ny*width+nx;
        if(nx>=0&&nx<width&&ny>=0&&ny<height&&mask[next]) {mask[next]=0;queue.push(next);}
      }
    }
    const points=[...columns].map(([x,ys])=>({x,y:ys.reduce((sum,y)=>sum+y,0)/ys.length})).sort((a,b)=>a.x-b.x);
    const ys=queue.map(index=>Math.floor(index/width));
    const verticalSpan=Math.max(...ys)-Math.min(...ys);
    const horizontalSpan=points.at(-1).x-points[0].x;
    if(points.length>=width*.08 && horizontalSpan>verticalSpan*1.5)components.push(points);
  }
  components.sort((a,b)=>b.length-a.length);
  const seed=components[0];
  if(!seed)return fail('GREEN_LINE_INCOMPLETE');
  // Narrow upright glyphs are excluded by component shape. Pool the
  // horizontal pieces across the occluding blue marker.
  const points=components.flat();
  if(points.length<width*.55)return fail('GREEN_LINE_INCOMPLETE');
  const span=Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x));
  const start=Math.min(...points.map(p=>p.x)),end=start+span;
  const left=points.filter(p=>p.x<start+span*.35),right=points.filter(p=>p.x>end-span*.35);
  const fit=rows=>{
    const mx=rows.reduce((s,p)=>s+p.x,0)/rows.length,my=rows.reduce((s,p)=>s+p.y,0)/rows.length;
    const xx=rows.reduce((s,p)=>s+(p.x-mx)**2,0);
    const slope=rows.reduce((s,p)=>s+(p.x-mx)*(p.y-my),0)/xx;
    return {slope,intercept:my-slope*mx};
  };
  const line=fit(points);
  const rms=Math.sqrt(points.reduce((s,p)=>s+(p.y-line.intercept-line.slope*p.x)**2,0)/points.length);
  const angle=Math.atan(line.slope)*180/Math.PI;
  // The ball projects a curved line: endpoint tangents can differ even
  // when the fitted overall direction has a small residual.
  const disagreement=Math.abs(Math.atan(fit(left).slope)-Math.atan(fit(right).slope))*180/Math.PI;
  if(!Number.isFinite(angle)||rms>Math.max(1,height*.018)||Math.abs(angle)>30)
    return {...fail('GREEN_LINE_AMBIGUOUS'),rms,disagreement,candidateAngle:angle,pointCount:points.length};
  if(Math.abs(line.intercept+line.slope*width/2-height/2)>height*.14) return fail('GREEN_LINE_OFF_CENTRE');
  const confidence=Math.round(100*Math.min(1,points.length/(width*.65))*Math.max(0,1-rms/(height*.06)));
  if(confidence<75) return {angle:null,confidence,reason:'GREEN_LINE_LOW_CONFIDENCE'};
  // Positive means the right end is lower in the image (canvas Y points down).
  return {angle,confidence,reason:null,rms,disagreement};
}

export async function readBallTilt(file) {
  const loaded=await loadScreenshot(file,()=>{});
  try {
    const image=loaded.image,w=image.naturalWidth,h=image.naturalHeight;
    const layout=hudLayout(w,h);
    if(!layout) return {angle:null,confidence:0,reason:'BALL_HUD_LAYOUT'};
    const phone=layout.name==='phone-landscape';
    const cx=w*(phone?.117:.040),cy=h*(phone?.839:.862),size=Math.round(w*.057);
    const crop=document.createElement('canvas');crop.width=crop.height=size;
    const ctx=crop.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,Math.round(cx-size/2),Math.round(cy-size/2),size,size,0,0,size,size);
    return {...measureGreenLine(ctx.getImageData(0,0,size,size)),crop:crop.toDataURL(),source:'HUD green line'};
  } finally {loaded.dispose();}
}

export function lateralAngle(correctionYards,flagDistance,currentSideYards=0) {
  return [correctionYards,flagDistance,currentSideYards].every(Number.isFinite)&&flagDistance>0
    ? (Math.atan2(currentSideYards+correctionYards,flagDistance)-Math.atan2(currentSideYards,flagDistance))*180/Math.PI : null;
}
