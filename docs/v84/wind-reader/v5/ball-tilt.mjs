import {hudLayout} from '../v4/shot-hud.mjs';
import {loadScreenshot} from '../image-loader.mjs';
import {locateBall,measureBallLine} from './ball-vision.mjs?v=8.2';
import {measureGreenLine} from './tilt-line.mjs?v=8.2';
import {fitSphereLine,spherePoints} from './sphere-slope.mjs?v=8.3.1';
export {measureGreenLine} from './tilt-line.mjs?v=8.2';

function nativeCrop(image,x,y,width,height=width) {
  const canvas=Object.assign(document.createElement('canvas'),{width,height});
  const context=canvas.getContext('2d',{willReadFrequently:true});
  context.drawImage(image,x,y,width,height,0,0,width,height);
  return {canvas,pixels:context.getImageData(0,0,width,height)};
}

const shiftLine=(line,x,y)=>line ? {x1:line.x1+x,y1:line.y1+y,x2:line.x2+x,y2:line.y2+y} : null;

export async function readBallTilt(file,loadImage=loadScreenshot) {
  const loaded=await loadImage(file,()=>{});
  try {
    const image=loaded.image,w=image.naturalWidth,h=image.naturalHeight;
    if(w<=h) return {angle:null,confidence:0,reason:'BALL_HUD_LAYOUT'};
    const layout=loaded.layout??hudLayout(w,h);
    const phonePriors=[layout?.ballCentre??[.117,.839],[.141,.787]];
    const priors=layout?.name==='desktop' ? [[.040,.862]] :
      layout ? phonePriors : [...phonePriors,[.040,.862]];
    const nominal=Math.max(32,w*.057);
    const candidates=[];
    let diagnostic;
    for(const [px,py] of priors) {
      const cx=w*px,cy=h*py;
      const x=Math.max(0,Math.round(cx-nominal*1.5)),y=Math.max(0,Math.round(cy-nominal*1.43));
      const width=Math.min(w-x,Math.round(nominal*3)),height=Math.min(h-y,Math.round(nominal*2.86));
      const tile=nativeCrop(image,x,y,width,height);
      diagnostic??=tile.canvas;
      const ball=locateBall(tile.pixels,{x:cx-x,y:cy-y},nominal);
      if(!ball) continue;
      const expected=Math.round(nominal);
      const previousFit=measureGreenLine(nativeCrop(image,Math.round(cx-expected/2),Math.round(cy-expected/2),expected).pixels);
      const minimum=previousFit.angle!==null && previousFit.confidence>=82 && ball.marker?82:88;
      const centreX=x+ball.x,centreY=y+ball.y;
      // At least 15% and at most 25% on each side where native bounds permit.
      const diameter=Math.round(2*ball.r);
      const ratio=Math.min(1.4,2*Math.min(centreX,w-centreX,centreY,h-centreY)/diameter);
      const size=Math.floor(diameter*ratio);
      if(size<Math.ceil(diameter*1.3)) continue;
      const cropX=Math.round(centreX-size/2),cropY=Math.round(centreY-size/2);
      const {canvas,pixels:fullBall}=nativeCrop(image,cropX,cropY,size);
      const centre={x:centreX-cropX,y:centreY-cropY,r:ball.r};
      const markerInCrop=ball.marker&&{...ball.marker,x:ball.marker.x+x-cropX,y:ball.marker.y+y-cropY};
      const sphereCandidates=spherePoints(fullBall,centre,markerInCrop);
      const sphere=fitSphereLine(sphereCandidates,ball.r);
      const reads=[diameter,Math.round(diameter*.96)].map(scale=>{
        const sx=Math.round(centreX-scale/2),sy=Math.round(centreY-scale/2);
        const {pixels}=nativeCrop(image,sx,sy,scale);
        const marker=ball.marker && {...ball.marker,x:ball.marker.x+x-sx,y:ball.marker.y+y-sy};
        const result=measureBallLine(pixels,marker,minimum);
        return {...result,line:shiftLine(result.line,sx-cropX,sy-cropY)};
      });
      let reading=reads[0];
      if(previousFit.reason==='GREEN_LINE_MULTIPLE' || reads.some(r=>r.reason==='GREEN_LINE_MULTIPLE') ||
         (reads.every(r=>r.angle!==null) && Math.abs(reads[0].angle-reads[1].angle)>3)) {
        reading={angle:null,confidence:Math.max(...reads.map(r=>r.confidence)),reason:'GREEN_LINE_MULTIPLE'};
      }
      // The full-diameter view must support the detection. A tighter view
      // is a cross-check, not an opportunity to clip a contradictory line.
      candidates.push({...reading,sphere,sphereCandidates,centre,imageCentre:[centreX,centreY,ball.r],canvas,referenceY:centre.y,rim:ball.score,diameter});
    }
    candidates.sort((a,b)=>Number(b.angle!==null)-Number(a.angle!==null) || b.rim-a.rim);
    const best=candidates[0];
    if(!best) return {angle:null,confidence:0,reason:'BALL_HUD_LAYOUT',crop:diagnostic?.toDataURL()};
    const conflict=best.angle!==null && candidates.some(r=>r.angle!==null && r.rim>=best.rim*.90 &&
      Math.abs(r.angle-best.angle)>3);
    const {canvas,...reading}=best;
    const sphereConflict=candidates.some(r=>r.sphere&&best.sphere&&r.rim>=best.rim*.90&&Math.abs(r.sphere.a-best.sphere.a)>.035);
    const ambiguous=conflict||sphereConflict||reading.reason==='GREEN_LINE_MULTIPLE';
    return {...reading,...(conflict?{angle:null,line:null,reason:'BALL_HUD_MULTIPLE'}:{}),
      ...(conflict||sphereConflict?{sphere:null}:{}),
      ...(ambiguous?{sphereCandidates:[]}:{}),
      crop:canvas.toDataURL(),cropSize:canvas.width};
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
