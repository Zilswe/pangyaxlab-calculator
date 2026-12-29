import {loadScreenshot} from '../image-loader.mjs';
import {effectiveDistance} from './club-engine.mjs?v=6.0.7-recovery';
import {hudLayout, pixelBounds} from '../v4/shot-hud.mjs';

// Only trim uniform black columns at the edges. In-game dark scenery is not
// enough: the bar must be continuous at every sampled height.
export function gameColumns({data,width,height}, originalAspect) {
  const dark = x => {
    for (let y=0;y<height;y++) {
      const i=(y*width+x)*4;
      if (Math.max(data[i],data[i+1],data[i+2])>22 && data[i+3]>100) return false;
    }
    return true;
  };
  let left=0, right=width;
  while (left<width*.22 && dark(left)) left++;
  while (right>width*.78 && dark(right-1)) right--;
  if (left<2) left=0;
  if (width-right<2) right=width;
  const aspect=originalAspect*(right-left)/width;
  return aspect>=1.55 && aspect<=2.55 ? {left,right} : {left:0,right:width};
}

const frames=new WeakMap();
const powerReadings=new WeakMap();

// Some landscape captures place the lower HUD higher despite using the
// standard phone aspect ratio. Require the actual gauge and silver rim before
// using the alternate text and ball-marker crops.
const raisedPhoneHud={
  name:'phone-raised-hud',
  gauge:[.30,.787,.71,.811],rim:[.30,.766,.71,.779],
  club:[.081,.658,.111,.705],range:[.074,.551,.128,.604],
  rangeGauge:[.735,.830,.776,.865],wind:[.881,.831,.923,.882],
  ballCentre:[.141,.787],whiteWindLabel:true,
};

function decodedFrame(image) {
  return {image,layout:readMainPower(image).layout,dispose(){}};
}
export function captureFrame(file) {
  if (!frames.has(file)) frames.set(file,decodeFrame(file));
  return frames.get(file);
}

async function decodeFrame(file) {
  const loaded=await loadScreenshot(file,()=>{});
  try {
    const original=loaded.image;
    const w=original.naturalWidth, h=original.naturalHeight;
    if (w<=h) return decodedFrame(original);
    const probe=Object.assign(document.createElement('canvas'),{width:240,height:64});
    const ctx=probe.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(original,0,0,probe.width,probe.height);
    const {left,right}=gameColumns(ctx.getImageData(0,0,probe.width,probe.height),w/h);
    if (!left && right===probe.width) return decodedFrame(original);
    // Round inward past the dark probe bins. Copy at native scale only when
    // an actual sidebar was found, so all existing ROIs use game coordinates.
    const x=Math.round(left*w/probe.width), width=Math.round(right*w/probe.width)-x;
    const image=Object.assign(document.createElement('canvas'),{width,height:h,naturalWidth:width,naturalHeight:h});
    image.getContext('2d').drawImage(original,x,0,width,h,0,0,width,h);
    return decodedFrame(image);
  } finally {
    loaded.dispose();
  }
}

const isRed=(r,g,b)=>r>59 && r>1.30*g && r>1.12*b;
const isBlue=(r,g,b)=>b>52 && b>1.30*r && b>.87*g;
const isSilver=(r,g,b)=>Math.min(r,g,b)>125 && Math.max(r,g,b)-Math.min(r,g,b)<53;

// Coordinates local to a single shallow strip containing the gauge and rim.
// Independent column blocks let short FX or characters cover part of the bar.
export function powerFromStrip({data,width,height}, gauge, rim, tolerance) {
  const results=new Set();
  for(let dy=-tolerance;dy<=tolerance;dy++) {
    const tally=[0,0], sized=[0,0];
    let frame=0;
    for(let block=0;block<9;block++) {
      const start=Math.floor(block*width/9), end=Math.floor((block+1)*width/9);
      const sample=([top,bottom],match)=>{
        let total=0, hits=0;
        for(let y=top+dy;y<bottom+dy;y+=2) for(let x=start;x<end;x+=3) {
          if(y<0||y>=height) continue;
          const i=(y*width+x)*4;
          hits+=Number(match(data[i],data[i+1],data[i+2]));
          total++;
        }
        return hits/(total||1);
      };
      frame+=Number(sample(rim,isSilver)>=.34);
      const red=sample(gauge,isRed),blue=sample(gauge,isBlue);
      const vote=red>=.44 && blue<.24 ? 0 : blue>=.41 && red<.18 ? 1 : -1;
      if(vote<0) continue;
      tally[vote]++;
      sized[vote]|=block<=2?1:block>=6?2:0;
    }
    for(const [index,mode] of ['power','normal'].entries()) {
      if(frame>=5 && tally[index]>=6 && sized[index]===3 && tally[1-index]<=1) results.add(mode);
    }
  }
  return results.size===1 ? [...results][0] : null;
}

export function readMainPower(image) {
  if (powerReadings.has(image)) return powerReadings.get(image);
  const primary=hudLayout(image.naturalWidth,image.naturalHeight);
  if (!primary) return {mode:null,reason:'POWER_LAYOUT'};
  const primaryMode=readPowerLayout(image,primary);
  const alternate=primary.name==='phone-landscape'&&!primaryMode
    ? {...primary,...raisedPhoneHud} : null;
  const alternateMode=alternate&&readPowerLayout(image,alternate);
  const mode=primaryMode||alternateMode;
  const result={mode,reason:mode?null:'POWER_UNCONFIRMED',layout:alternateMode?alternate:undefined};
  powerReadings.set(image,result);
  return result;
}

function readPowerLayout(image,layout) {
  const w=image.naturalWidth,h=image.naturalHeight;
  const gauge=pixelBounds(layout.gauge,w,h), rim=pixelBounds(layout.rim,w,h);
  const tolerance=Math.max(1,Math.round(h*.006));
  const y=rim.y-tolerance, height=gauge.y+gauge.height+tolerance-y;
  const canvas=Object.assign(document.createElement('canvas'),{width:gauge.width,height});
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,gauge.x,y,gauge.width,height,0,0,gauge.width,height);
  return powerFromStrip(ctx.getImageData(0,0,gauge.width,height),
    [gauge.y-y,gauge.y+gauge.height-y],[rim.y-y,rim.y+rim.height-y],tolerance);
}

// A number matching one other saved wood is a conflict, not a reason to
// infer that wood. Some HUD layouts show base range even while PS is active.
export function conflictingWoodRange(club,ps,range,profiles) {
  const woods=['1W','2W','3W'];
  if (!woods.includes(club) || !Number.isFinite(range) || !Number.isInteger(ps)) return false;
  const matches=woods.filter(key=>{
    const row=profiles[key]??{};
    return [row.base,effectiveDistance(row,ps)].some(y=>Number.isFinite(y)&&Math.abs(range-y)<=.5);
  });
  return matches.length===1 && matches[0]!==club;
}
