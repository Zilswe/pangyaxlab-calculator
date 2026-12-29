import {measureGreenLine} from './tilt-line.mjs?v=8.2';

function blueMarkers({data,width,height},diameter) {
  const mask=new Uint8Array(width*height);
  for(let k=0;k<mask.length;k++) {
    const i=4*k,[r,g,b]=[data[i],data[i+1],data[i+2]];
    mask[k]=Number(data[i+3]>220 && b>125 && b>r*1.5 && b>g*1.08);
  }
  const markers=[];
  for(let k=0;k<mask.length;k++) {
    if(!mask[k]) continue;
    mask[k]=0;
    const queue=[k];
    let sx=0,sy=0,left=width,right=0,top=height,bottom=0;
    for(let j=0;j<queue.length;j++) {
      const index=queue[j],x=index%width,y=Math.floor(index/width);
      sx+=x;sy+=y;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      for(const [nx,ny] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]) {
        const next=ny*width+nx;
        if(nx>=0&&nx<width&&ny>=0&&ny<height&&mask[next]) {mask[next]=0;queue.push(next);}
      }
    }
    const w=right-left+1,h=bottom-top+1;
    if(Math.min(w,h)<diameter*.05 || Math.max(w,h)>diameter*.32 ||
      Math.min(w,h)<.65*Math.max(w,h) || queue.length<.42*w*h) continue;
    markers.push({x:sx/queue.length,y:sy/queue.length,r:Math.max(w,h)/2});
  }
  return markers;
}

const directions=Array.from({length:32},(_,i)=>[Math.cos(i*Math.PI/16),Math.sin(i*Math.PI/16)]);

// Look for a dark coherent rim with a brighter outside at multiple native radii.
// The blue centre only nominates candidates, it is never fitted as green line.
export function locateBall(image,prior,diameter) {
  const {data,width,height}=image;
  const luma=(x,y)=>{
    x=Math.round(x);y=Math.round(y);
    if(x<0||x>=width||y<0||y>=height) return -1;
    const i=4*(y*width+x);
    return (data[i]+2*data[i+1]+data[i+2])/4;
  };
  const rate=(x,y,r)=>{
    if(x-r<1||y-r<1||x+r>=width-1||y+r>=height-1) return 0;
    let score=0,left=0,right=0;
    for(const [dx,dy] of directions) {
      const dark=luma(x+r*dx,y+r*dy),out=luma(x+1.11*r*dx,y+1.11*r*dy);
      if(dark>=65 || out-dark<28) continue;
      score+=1+Math.min(1,(out-dark)/100);
      if(dx<-.2)left++;
      if(dx>.2)right++;
    }
    return left>=5&&right>=5?score:0;
  };
  const markers=blueMarkers(image,diameter).sort((a,b)=>Math.hypot(a.x-prior.x,a.y-prior.y)-Math.hypot(b.x-prior.x,b.y-prior.y));
  const candidates=[];
  const step=Math.max(2,Math.round(diameter*.035));
  for(const seed of [...markers.slice(0,7),prior]) {
    for(const dx of [-2,-1,0,1,2]) for(const dy of [-2,-1,0,1,2]) {
      const x=seed.x+dx*step,y=seed.y+dy*step;
      for(let r=diameter*.33;r<=diameter*.83;r+=step) {
        const score=rate(x,y,r);
        if(score>=25) candidates.push({x,y,r,score,marker:seed.r?seed:null});
      }
    }
  }
  candidates.sort((a,b)=>b.score-a.score);
  const best=candidates[0];
  if(!best) return null;
  let refined=best;
  for(const dx of [-1,-.5,0,.5,1]) for(const dy of [-1,-.5,0,.5,1]) for(const dr of [-1,-.5,0,.5,1]) {
    const x=best.x+dx*step,y=best.y+dy*step,r=best.r+dr*step;
    const score=rate(x,y,r);
    if(score>refined.score) refined={...best,x,y,r,score};
  }
  const marker=markers.find(m=>Math.hypot(m.x-refined.x,m.y-refined.y)<refined.r*.31);
  return {...refined,marker:marker??null};
}

export function measureBallLine(image,marker=null,minimum=82) {
  const {data,width,height}=image;
  const copy=new Uint8ClampedArray(data);
  const r=(width-1)/2;
  // Suppress background outside the inner ball and the spin marker's vicinity.
  // The line fitter already rejects thick vertical green runs from HUD glyphs.
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    if(Math.hypot(x-r,y-r)>r || (marker && Math.hypot(x-marker.x,y-marker.y)<marker.r*1.22)) copy[4*(y*width+x)+3]=0;
  }
  const result=measureGreenLine({data:copy,width,height},'robust',{balanced:true});
  if(result.angle!==null && result.confidence<minimum) {
    return {angle:null,confidence:result.confidence,reason:'GREEN_LINE_LOW_CONFIDENCE'};
  }
  return result;
}
