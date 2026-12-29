import {hudLayout} from '../v4/shot-hud.mjs';
import {loadScreenshot} from '../image-loader.mjs';
import {measureGreenLine} from './tilt-line.mjs?v=6.1.8';
export {measureGreenLine};

function components({data,width,height}, matches) {
  const mask = new Uint8Array(width*height);
  for (let i=0;i<mask.length;i++) mask[i] = Number(matches(data[i*4],data[i*4+1],data[i*4+2],data[i*4+3]));
  const found = [];
  for (let i=0;i<mask.length;i++) {
    if (!mask[i]) continue;
    const queue = [i];
    const points = [];
    mask[i] = 0;
    for (let at=0;at<queue.length;at++) {
      const index = queue[at], x = index%width, y = Math.floor(index/width);
      points.push({x,y});
      for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
        const nx=x+dx, ny=y+dy, next=ny*width+nx;
        if (nx>=0 && nx<width && ny>=0 && ny<height && mask[next]) {
          mask[next]=0;
          queue.push(next);
        }
      }
    }
    found.push(points);
  }
  return found;
}

function markerCentre(image) {
  const {width,height} = image;
  const blue = components(image,(r,g,b,a)=>a>220 && b>125 && b>r*1.5 && b>g*1.08);
  const candidates = [];
  for (const points of blue) {
    if (points.length<width**2*.001 || points.length>width**2*.025) continue;
    const x=points.reduce((s,p)=>s+p.x,0)/points.length;
    const y=points.reduce((s,p)=>s+p.y,0)/points.length;
    const dx=Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x))+1;
    const dy=Math.max(...points.map(p=>p.y))-Math.min(...points.map(p=>p.y))+1;
    const distance=Math.hypot(x-width/2,y-height/2);
    if (distance>width*.20 || Math.min(dx,dy)<Math.max(dx,dy)*.55 || points.length<dx*dy*.45) continue;
    candidates.push({x,y,distance});
  }
  candidates.sort((a,b)=>a.distance-b.distance);
  return candidates[0] ?? null;
}

// Measure a dark circular rim across sectors, allowing the gauge and text
// to occlude part of the circle. Coordinates are in native pixels.
function rimSupport({data,width,height}) {
  const centre=(width-1)/2;
  let strongest=0;
  for (const scale of [.43,.46,.49]) {
    let sectors=0;
    for (let i=0;i<24;i++) {
      const angle=i*Math.PI/12;
      for (const offset of [-.025,0,.025]) {
        const radius=(scale+offset)*width;
        const x=Math.round(centre+radius*Math.cos(angle));
        const y=Math.round(centre+radius*Math.sin(angle));
        if (x<0||x>=width||y<0||y>=height) continue;
        const index=(y*width+x)*4;
        if (data[index+3]>180 && Math.max(data[index],data[index+1],data[index+2])<66) {
          sectors++;
          break;
        }
      }
    }
    strongest=Math.max(strongest,sectors/24);
  }
  return strongest;
}

export async function readBallTilt(file,loadImage=loadScreenshot) {
  const loaded = await loadImage(file,()=>{});
  try {
    const image=loaded.image,w=image.naturalWidth,h=image.naturalHeight;
    if (w<=h) return {angle:null,confidence:0,reason:'BALL_HUD_LAYOUT'};
    const layout=loaded.layout??hudLayout(w,h);
    const priors=layout ? [layout.name] : ['phone-landscape','desktop'];
    const size=Math.max(32,Math.round(w*.057));
    const crop=document.createElement('canvas');
    crop.width=crop.height=size;
    const ctx=crop.getContext('2d',{willReadFrequently:true});
    const draw=(x,y)=> {
      ctx.clearRect(0,0,size,size);
      ctx.drawImage(image,Math.round(x-size/2),Math.round(y-size/2),size,size,0,0,size,size);
      return ctx.getImageData(0,0,size,size);
    };
    const candidates=[];
    for (const prior of priors) {
      const phone=prior==='phone-landscape';
      const [priorX,priorY]=layout?.ballCentre??(phone?[.117,.839]:[.040,.862]);
      const cx=w*priorX, cy=h*priorY;
      const nominal=draw(cx,cy);
      const marker=markerCentre(nominal);
      const consider=(pixels,source,requiresRim,minimum=82)=>{
        const rim=rimSupport(pixels);
        if (requiresRim && rim<.5) return;
        const fit=measureGreenLine(pixels);
        const reading=fit.angle!==null && fit.confidence<minimum
          ? {angle:null,confidence:fit.confidence,reason:'GREEN_LINE_LOW_CONFIDENCE'} : fit;
        candidates.push({pixels,reading,source,rim});
        return reading;
      };
      const nominalReading=(layout || marker) && consider(nominal,'HUD layout',!layout);
      if (marker) {
        const centred=draw(cx+marker.x-size/2,cy+marker.y-size/2);
        // Moving the crop must not settle competing directions by clipping
        // an alternative out of view, especially beside the green lie text.
        if (nominalReading?.reason!=='GREEN_LINE_MULTIPLE') {
          // A shifted crop without agreement needs stronger evidence. A text
          // edge can otherwise look continuous after the crop removes context.
          const minimum=Number.isFinite(nominalReading?.angle) ? 82 : 88;
          consider(centred,'HUD spin marker',!layout,minimum);
        }
      }
    }
    const usable=candidates.filter(item=>item.reading.angle!==null);
    usable.sort((a,b)=>b.reading.score-a.reading.score || b.rim-a.rim);
    const best=usable[0]??candidates[0];
    if (!best) return {angle:null,confidence:0,reason:'BALL_HUD_LAYOUT'};
    const {pixels,source}=best;
    let {reading}=best;
    if (usable.some(item=>item.reading.score>=reading.score*.90 &&
        Math.abs(item.reading.angle-reading.angle)>3)) {
      reading={angle:null,confidence:reading.confidence,reason:'BALL_HUD_MULTIPLE'};
    }
    ctx.putImageData(pixels,0,0);
    const rawCrop=crop.toDataURL();
    if (reading.line) {
      const {x1,y1,x2,y2}=reading.line;
      ctx.strokeStyle='#ffcf59';
      ctx.lineWidth=1.4;
      ctx.setLineDash([5,3]);
      ctx.beginPath();
      ctx.moveTo(x1,y1);
      ctx.lineTo(x2,y2);
      ctx.stroke();
    }
    return {...reading,crop:reading.line ? crop.toDataURL() : rawCrop,rawCrop,source};
  } finally {
    loaded.dispose();
  }
}

export function lateralAngle(correctionYards,flagDistance,currentSideYards=0) {
  return [correctionYards,flagDistance,currentSideYards].every(Number.isFinite)&&flagDistance>0
    ? (Math.atan2(currentSideYards+correctionYards,flagDistance)-Math.atan2(currentSideYards,flagDistance))*180/Math.PI : null;
}

export function sideToAimDegrees(sideYards,flagDistance) {
  return Number.isFinite(sideYards) && Number.isFinite(flagDistance) && flagDistance > 0
    ? Math.atan2(sideYards,flagDistance)*180/Math.PI : null;
}
