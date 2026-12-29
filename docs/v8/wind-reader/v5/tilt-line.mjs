// Image coordinates: y grows downward, so a positive slope means right-low.
const toDegrees=180/Math.PI;

function hsvWeight(r,g,b,a) {
  if (a<200 || g<95 || g<=r || g<=b) return 0;
  const min=Math.min(r,b), chroma=g-min;
  if (chroma/g<.36) return 0;
  const hue=60*(2+(b-r)/chroma);
  return hue>=90 && hue<=173 ? chroma : 0;
}

function columnRuns({data,width,height}) {
  const points=[];
  const top=Math.round(height*.27), bottom=Math.round(height*.73);
  for (let x=0;x<width;x++) {
    let start=0, weight=0, ySum=0;
    for (let y=top;y<=bottom;y++) {
      const i=(y*width+x)*4;
      const value=y<bottom ? hsvWeight(data[i],data[i+1],data[i+2],data[i+3]) : 0;
      if (value) {
        if (!weight) start=y;
        weight+=value;
        ySum+=value*y;
      } else if (weight) {
        // Thick vertical runs are usually text, reflections or scenery.
        if (y-start<=Math.max(4,height*.068)) points.push({x,y:ySum/weight});
        weight=0;
        ySum=0;
      }
    }
  }
  return points;
}

function linearFit(points, previous=null, cutoff=1) {
  let n=0,x=0,y=0,xx=0,xy=0;
  for (const p of points) {
    const residual=previous ? Math.abs(p.y-previous.slope*p.x-previous.intercept) : 0;
    const w=residual>cutoff ? cutoff/residual : 1;
    n+=w;
    x+=w*p.x;
    y+=w*p.y;
    xx+=w*p.x*p.x;
    xy+=w*p.x*p.y;
  }
  const slope=(xy-x*y/n)/(xx-x*x/n);
  return {slope,intercept:(y-slope*x)/n};
}

function pairSeeds(points,width) {
  // Deterministic sampling keeps UI and diagnostics repeatable.
  const seeds=[];
  const seen=new Set();
  const stride=Math.max(1,Math.floor(points.length/58));
  for (let i=0;i<points.length;i+=stride) for (let j=i+stride;j<points.length;j+=stride) {
    const a=points[i],b=points[j],dx=b.x-a.x;
    if (dx<width*.32) continue;
    const slope=(b.y-a.y)/dx;
    if (Math.abs(slope)>.5774) continue;
    const intercept=a.y-slope*a.x;
    const key=slope+':'+intercept;
    if (seen.has(key)) continue;
    seen.add(key);
    seeds.push({slope,intercept});
  }
  return seeds;
}

function houghSeeds(points,width,height) {
  const seeds=[];
  const buckets=new Uint16Array(height*4);
  for (let angle=-30;angle<=30;angle+=.25) {
    const slope=Math.tan(angle/toDegrees);
    buckets.fill(0);
    for (const p of points) {
      const bin=Math.round((p.y-slope*(p.x-width/2))*2);
      if (bin>=0 && bin<buckets.length) buckets[bin]++;
    }
    let best=0;
    for (let bin=1;bin<buckets.length;bin++) if (buckets[bin]>buckets[best]) best=bin;
    if (buckets[best]) seeds.push({slope,intercept:best/2-slope*width/2});
  }
  return seeds;
}

function follow(points,seed,columns,errors,tolerance) {
  columns.fill(null);
  errors.fill(Infinity);
  for (const p of points) {
    const error=Math.abs(p.y-seed.intercept-seed.slope*p.x);
    if (error<=tolerance && error<errors[p.x]) {
      columns[p.x]=p;
      errors[p.x]=error;
    }
  }
  return columns.filter(Boolean);
}

export function measureGreenLine(image, method='robust', {balanced=false}={}) {
  const {width,height}=image;
  const fail=(reason,confidence=0)=>({angle:null,confidence,reason});
  const points=columnRuns(image);
  if (points.length<width*.30) return fail('GREEN_LINE_INCOMPLETE');
  const seeds=method==='hough' ? houghSeeds(points,width,height) : pairSeeds(points,width);
  const tolerance=Math.max(1.15,height*.019);
  const candidates=[];
  const columns=new Array(width), errors=new Float64Array(width);
  for (const seed of seeds) {
    const inliers=follow(points,seed,columns,errors,tolerance);
    if (inliers.length<width*.33) continue;
    const left=inliers[0],right=inliers.at(-1);
    if (right.x-left.x<width*.50 || left.x>width*.39 || right.x<width*.61) continue;
    if (inliers.filter(p=>p.x<width*.46).length<width*.065 ||
        inliers.filter(p=>p.x>width*.54).length<width*.065) continue;
    let line=linearFit(inliers);
    if (method==='robust') for (let i=0;i<3;i++) line=linearFit(inliers,line,Math.max(.43,height*.0055));
    if (balanced) {
      const leftSide=inliers.filter(p=>p.x<width*.43),rightSide=inliers.filter(p=>p.x>width*.57);
      const span=side=>side.length ? side.at(-1).x-side[0].x : 0;
      if (span(leftSide)<width*.09 || span(rightSide)<width*.09 ||
          Math.min(leftSide.length,rightSide.length)<width*.09) continue;
      const slopeDifference=side=>Math.abs(Math.atan(linearFit(side).slope)-Math.atan(line.slope))*toDegrees;
      if ([leftSide,rightSide].some(side=>span(side)>=width*.18 && slopeDifference(side)>5)) continue;
    }
    const angle=Math.atan(line.slope)*toDegrees;
    if (!Number.isFinite(angle) || Math.abs(angle)>30 ||
        Math.abs(line.intercept+line.slope*width/2-height/2)>height*.15) continue;
    const rms=Math.sqrt(inliers.reduce((s,p)=>s+(p.y-line.intercept-line.slope*p.x)**2,0)/inliers.length);
    const confidence=Math.round(100*Math.min(1,inliers.length/(width*.49))*Math.max(0,1-rms/(height*.048)));
    const score=inliers.length/(1+rms/Math.max(.5,height*.012));
    candidates.push({angle,confidence,rms,score,support:inliers.length,
      line:{x1:left.x,y1:line.intercept+line.slope*left.x,x2:right.x,y2:line.intercept+line.slope*right.x}});
  }
  candidates.sort((a,b)=>b.score-a.score);
  const best=candidates[0];
  if (!best) return fail('GREEN_LINE_AMBIGUOUS');
  if (best.confidence<75) return fail('GREEN_LINE_LOW_CONFIDENCE',best.confidence);
  if (candidates.some(other=>other.score>=best.score*.96 &&
      (Math.abs(other.angle-best.angle)>3 ||
      Math.abs((other.line.y1+other.line.y2-best.line.y1-best.line.y2)/2)>height*.045))) {
    return fail('GREEN_LINE_MULTIPLE',best.confidence);
  }
  return {...best,reason:null};
}
