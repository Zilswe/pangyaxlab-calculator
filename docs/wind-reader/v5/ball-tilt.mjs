import {hudLayout} from '../v4/shot-hud.mjs';
import {loadScreenshot} from '../image-loader.mjs';

// Measure the visible HUD line. This is an image angle, pending game calibration.
export function measureGreenLine({data,width,height}) {
  const points=[];
  for(let x=0;x<width;x++) {
    const ys=[];
    for(let y=0;y<height;y++) {
      const i=4*(y*width+x),r=data[i],g=data[i+1],b=data[i+2];
      if(data[i+3]>200 && g>100 && g>r*1.35 && g>b*1.12) ys.push(y);
    }
    if(ys.length && ys.length<height*.12) points.push({x,y:ys.reduce((a,b)=>a+b,0)/ys.length});
  }
  const fail=reason=>({angle:null,confidence:0,reason});
  if(points.length<width*.35) return fail('GREEN_LINE_INCOMPLETE');
  const left=points.filter(p=>p.x<width*.35),right=points.filter(p=>p.x>width*.65);
  if(left.length<width*.1||right.length<width*.1) return fail('GREEN_LINE_ONE_SIDE');
  const fit=rows=>{
    const mx=rows.reduce((s,p)=>s+p.x,0)/rows.length,my=rows.reduce((s,p)=>s+p.y,0)/rows.length;
    const xx=rows.reduce((s,p)=>s+(p.x-mx)**2,0);
    const slope=rows.reduce((s,p)=>s+(p.x-mx)*(p.y-my),0)/xx;
    return {slope,intercept:my-slope*mx};
  };
  const line=fit(points);
  const rms=Math.sqrt(points.reduce((s,p)=>s+(p.y-line.intercept-line.slope*p.x)**2,0)/points.length);
  const angle=Math.atan(line.slope)*180/Math.PI;
  const disagreement=Math.abs(Math.atan(fit(left).slope)-Math.atan(fit(right).slope))*180/Math.PI;
  if(!Number.isFinite(angle)||rms>Math.max(1,height*.018)||disagreement>2||Math.abs(angle)>30)
    return fail('GREEN_LINE_AMBIGUOUS');
  if(Math.abs(line.intercept+line.slope*width/2-height/2)>height*.14) return fail('GREEN_LINE_OFF_CENTRE');
  const confidence=Math.round(100*Math.min(1,points.length/(width*.75))*Math.max(0,1-rms/(height*.06)));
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
