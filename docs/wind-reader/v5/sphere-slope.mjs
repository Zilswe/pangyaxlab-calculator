// XlabSnap's front-hemisphere model, written for normalized mobile ROIs.
// Coordinates are screen-right, screen-down, and outward from the sphere.
const depth=({x,y})=>Math.sqrt(Math.max(0,1-x*x-y*y));

export function spherePoints({data,width,height}, ball, marker) {
  const {x:cx,y:cy,r}=ball;
  const points=[];
  for(let px=Math.max(0,Math.ceil(cx-r*.95));px<Math.min(width,Math.floor(cx+r*.95));px++) {
    let weight=0,ySum=0,count=0,blocked=false;
    const flush=()=>{
      if(count && count<=Math.max(3,r*.10) && !blocked) {
        const x=(px-cx)/r,y=(ySum/weight-cy)/r;
        if(x*x+y*y<.98*.98) points.push({x,y});
      }
      weight=ySum=count=0;blocked=false;
    };
    for(let py=Math.max(0,Math.ceil(cy-r*.65));py<Math.min(height,Math.floor(cy+r*.65));py++) {
      const i=4*(py*width+px),red=data[i],green=data[i+1],blue=data[i+2];
      const strength=Math.min(green-red,2*(green-blue),2.4*(blue-red-20));
      if(data[i+3]<200 || strength<=70) {flush();continue;}
      weight+=strength;ySum+=strength*py;count++;
      if(marker && Math.hypot(px-marker.x,py-marker.y)<marker.r*1.25) blocked=true;
    }
    flush();
  }
  return points;
}

function fit(points) {
  let xx=0,xz=0,zz=0,xy=0,zy=0;
  for(const {x,y,z} of points) {xx+=x*x;xz+=x*z;zz+=z*z;xy+=x*y;zy+=z*y;}
  const det=xx*zz-xz*xz;
  if(det<1e-9) return null;
  return {a:(xy*zz-zy*xz)/det,b:(zy*xx-xy*xz)/det};
}

export function fitSphereLine(points,radius) {
  if(!Number.isFinite(radius)||radius<15||points.length<22) return null;
  const pool=points.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x*p.x+p.y*p.y<1)
    .map(p=>({...p,z:depth(p)}));
  const left=pool.filter(p=>p.x<-.18),right=pool.filter(p=>p.x>.18);
  if(Math.min(left.length,right.length)<6) return null;
  const stride=list=>list.filter((_,i)=>i%Math.max(1,Math.ceil(list.length/24))===0);
  const tolerance=Math.max(.009,1.0/radius);
  // A column gets at most one vote. Repeated captures or glyphs cannot
  // artificially inflate consensus by piling pixels on the same x position.
  const column=p=>Math.round(p.x*radius);
  const residual=(m,p)=>Math.abs(m.a*p.x+m.b*p.z-p.y);
  const inliers=(m,t=tolerance)=>{
    const best=new Map();
    for(const p of pool) {
      const error=residual(m,p),key=column(p),old=best.get(key);
      if(error<t && (!old||error<old.error)) best.set(key,{p,error});
    }
    return [...best.values()].map(row=>row.p);
  };
  const sufficient=list=>{
    const l=list.filter(p=>p.x<-.18),r=list.filter(p=>p.x>.18);
    const span=side=>side.length?Math.max(...side.map(p=>p.x))-Math.min(...side.map(p=>p.x)):0;
    return Math.min(l.length,r.length)>=Math.max(6,radius*.12) && Math.min(span(l),span(r))>=.20 &&
      Math.max(...r.map(p=>p.x))-Math.min(...l.map(p=>p.x))>=1.04;
  };
  const models=[];
  for(const l of stride(left)) for(const r of stride(right)) {
    const model=fit([l,r]);
    if(!model || Math.abs(model.a)>.65 || Math.abs(model.b)>.6) continue;
    const selected=inliers(model);
    if(sufficient(selected)) models.push({...model,score:selected.reduce((sum,p)=>sum+1-(residual(model,p)/tolerance)**2,0)});
  }
  models.sort((a,b)=>b.score-a.score);
  let model=models[0];
  if(!model || models.some(m=>m.score>=model.score*.95 && (Math.abs(m.a-model.a)>.04||Math.abs(m.b-model.b)>.05))) return null;
  for(let i=0;i<3;i++) model=fit(inliers(model))??model;
  const selected=inliers(model);
  const support=selected.length/new Set(pool.map(column)).size;
  if(!sufficient(selected)||support<.48) return null;
  const {a,b}=model;
  const rms=Math.sqrt(selected.reduce((sum,p)=>sum+residual(model,p)**2,0)/selected.length);
  return {a,b,rms,support,nativeSlope:-114.28*a/Math.hypot(1,a,b),points:selected.map(({x,y})=>({x,y}))};
}

export function combineSphereFrames(frames) {
  if(frames.length<2 || frames.some(f=>!f?.sphere||!Number.isFinite(f.radius))) return null;
  const reference=frames[0].sphere;
  if(frames.some(({sphere})=>Math.abs(sphere.a-reference.a)>.018||Math.abs(sphere.b-reference.b)>.024)) return null;
  return fitSphereLine(frames.flatMap(f=>f.sphere.points),Math.min(...frames.map(f=>f.radius)));
}

export function sphereOverlay({a,b}) {
  const points=[];
  const norm=1+a*a+b*b;
  for(let i=0;i<=36;i++) {
    const x=(i/18-1)*.94*Math.sqrt((1+b*b)/norm);
    const z=(-a*b*x+Math.sqrt(Math.max(0,1+b*b-norm*x*x)))/(1+b*b);
    if(z>=0) points.push({x,y:a*x+b*z});
  }
  return points;
}
