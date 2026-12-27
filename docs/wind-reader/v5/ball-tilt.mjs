import {hudLayout} from '../v4/shot-hud.mjs';
import {loadScreenshot} from '../image-loader.mjs';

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

function fit(points) {
  const mx=points.reduce((s,p)=>s+p.x,0)/points.length;
  const my=points.reduce((s,p)=>s+p.y,0)/points.length;
  const xx=points.reduce((s,p)=>s+(p.x-mx)**2,0);
  const slope=points.reduce((s,p)=>s+(p.x-mx)*(p.y-my),0)/xx;
  return {slope,intercept:my-slope*mx};
}

// Fit the visible HUD line in image coordinates. Positive means right-low.
export function measureGreenLine(image) {
  const {width,height} = image;
  const fail = (reason,confidence=0)=>({angle:null,confidence,reason});
  const green = components(image,(r,g,b,a)=>a>200 && g>100 && g>r*1.35 && g>b*1.12);
  const fragments = [];
  for (const pixels of green) {
    const columns = new Map();
    let top = height, bottom = 0;
    for (const {x,y} of pixels) {
      const column = columns.get(x) ?? [];
      column.push(y);
      columns.set(x,column);
      top = Math.min(top,y);
      bottom = Math.max(bottom,y);
    }
    if (columns.size<Math.max(4,width*.04) || columns.size<(bottom-top)*1.4) continue;
    fragments.push([...columns].map(([x,ys])=>({x,y:ys.reduce((s,y)=>s+y,0)/ys.length})));
  }
  if (!fragments.length) return fail('GREEN_LINE_INCOMPLETE');
  const points = fragments.flat();
  const tolerance = Math.max(1.5,height*.028);
  const seeds = fragments.map(fit);
  const anchors = fragments
    .sort((a,b)=>b.length-a.length).slice(0,12)
    .flatMap(fragment=>{
      const sorted = [...fragment].sort((a,b)=>a.x-b.x);
      return [sorted[0],sorted[Math.floor(sorted.length/2)],sorted.at(-1)];
    });
  for (const a of anchors) for (const b of anchors) {
    if (b.x-a.x<width*.29) continue;
    const slope = (b.y-a.y)/(b.x-a.x);
    seeds.push({slope,intercept:a.y-slope*a.x});
  }

  const candidates = [];
  for (const seed of seeds) {
    if (!Number.isFinite(seed.slope) || Math.abs(seed.slope)>.6) continue;
    const columns = new Map();
    for (const point of points) {
      const error = Math.abs(point.y-seed.intercept-seed.slope*point.x);
      if (error<=tolerance && (!columns.has(point.x) || error<columns.get(point.x).error)) {
        columns.set(point.x,{...point,error});
      }
    }
    const inliers = [...columns.values()].sort((a,b)=>a.x-b.x);
    if (inliers.length<width*.34) continue;
    const left = inliers[0], right = inliers.at(-1);
    if (right.x-left.x<width*.52 || left.x>width*.38 || right.x<width*.62) continue;
    // Both sides must be supported. A single green texture edge does not
    // become a tilt just because its projected line crosses the centre.
    if (inliers.filter(p=>p.x<width*.45).length<width*.07 ||
        inliers.filter(p=>p.x>width*.55).length<width*.07) continue;
    const line = fit(inliers);
    const angle = Math.atan(line.slope)*180/Math.PI;
    if (Math.abs(angle)>30 || Math.abs(line.intercept+line.slope*width/2-height/2)>height*.15) continue;
    const rms = Math.sqrt(inliers.reduce((s,p)=>s+(p.y-line.intercept-line.slope*p.x)**2,0)/inliers.length);
    if (rms>Math.max(1,height*.018)) continue;
    const confidence = Math.round(100*Math.min(1,inliers.length/(width*.48))*
      Math.max(0,1-rms/(height*.065)));
    candidates.push({angle,confidence,rms,support:inliers.length,
      line:{x1:left.x,y1:line.intercept+line.slope*left.x,x2:right.x,y2:line.intercept+line.slope*right.x}});
  }
  candidates.sort((a,b)=>b.confidence-a.confidence || b.support-a.support || a.rms-b.rms);
  const best = candidates[0];
  if (!best) return fail('GREEN_LINE_AMBIGUOUS');
  if (best.confidence<75) return fail('GREEN_LINE_LOW_CONFIDENCE',best.confidence);
  if (candidates.some(other=>other.confidence>=best.confidence-3 && other.support>=best.support*.9 &&
      Math.abs(other.angle-best.angle)>4)) return fail('GREEN_LINE_MULTIPLE',best.confidence);
  return {...best,reason:null};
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

export async function readBallTilt(file) {
  const loaded = await loadScreenshot(file,()=>{});
  try {
    const image=loaded.image,w=image.naturalWidth,h=image.naturalHeight;
    const layout=hudLayout(w,h);
    if (!layout) return {angle:null,confidence:0,reason:'BALL_HUD_LAYOUT'};
    const phone=layout.name==='phone-landscape';
    const cx=w*(phone?.117:.040), cy=h*(phone?.839:.862), size=Math.max(32,Math.round(w*.057));
    const crop=document.createElement('canvas');
    crop.width=crop.height=Math.min(size,192);
    const ctx=crop.getContext('2d',{willReadFrequently:true});
    const draw=(x,y)=> {
      ctx.clearRect(0,0,crop.width,crop.height);
      ctx.drawImage(image,Math.round(x-size/2),Math.round(y-size/2),size,size,0,0,crop.width,crop.height);
      return ctx.getImageData(0,0,crop.width,crop.height);
    };
    const nominal=draw(cx,cy);
    const marker=markerCentre(nominal);
    const original=measureGreenLine(nominal);
    let reading=original;
    let source='HUD layout';
    if (marker) {
      const x=cx+(marker.x/crop.width-.5)*size;
      const y=cy+(marker.y/crop.height-.5)*size;
      const centred=measureGreenLine(draw(x,y));
      if (centred.angle!==null && (reading.angle===null ||
          (centred.confidence>reading.confidence && Math.abs(centred.angle-reading.angle)<3))) {
        reading=centred;
        source='HUD spin marker';
      } else {
        ctx.putImageData(nominal,0,0);
      }
    }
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
    return {...reading,crop:crop.toDataURL(),source};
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
