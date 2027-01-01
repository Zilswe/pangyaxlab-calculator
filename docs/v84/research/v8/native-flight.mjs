// SuperSS-Dev MIT flight core, pinned 2ee616bac394814754a814099d27fa54d2836d9d.
// Only this adapter translates UI bearings and units. No Excel/V6 coefficients.
import {Ball, Club, CLUB_INFO, getPowerShotFactory, QuadTree, SHOT_TYPE, Vector3D, Wind}
  from '../../wind-reader/v5/vendor/superss-flight.mjs';

export const NATIVE_MAX_POWER=80;
export const NATIVE_MAX_SPIN=30;

export const DEFAULT_PLAYER=Object.freeze({power:15,maxSpin:21,curve:0,lie:100,card:0,psCard:0,psAuxpart:0,auxpart:0,mascot:0,
  ranges:Object.freeze({'6I':144}),rangeMode:'hud'});

export function supportsNativeShot({club,shot,ps}) {
  const wood=['1W','2W','3W'].includes(club);
  return (wood || club==='6I') && ((shot==='dunk' && ps===0) ||
    ((shot==='tomahawk' || (wood && shot==='cobra')) && ps===1));
}

function nativePowerShotBonus(profile,ps) {
  return getPowerShotFactory(ps)+(ps?profile.psCard+profile.psAuxpart:0);
}

export function ironProfileRange(profile,ps) {
  return (profile.ranges?.['6I']??DEFAULT_PLAYER.ranges['6I'])+nativePowerShotBonus(profile,ps);
}

export function prepareNative(input, player=DEFAULT_PLAYER) {
  const unsupported=reason=>({status:'Unsupported',reason});
  if (!supportsNativeShot(input)) return unsupported('SuperSS: 1W–3W / 6I Dunk Normal หรือ Tomahawk PS1 · Cobra PS1 เฉพาะ 1W–3W');
  if (input.slope!==0 || (input.physicsSlope!=null && input.physicsSlope!==0)) {
    return unsupported('Slope แบบ Excel/Physics เดิมใช้แทน slope-break ของ SuperSS ไม่ได้');
  }
  if ((input.hudTilt!=null && input.hudTilt!==0) || input.tiltNeedsReview) {
    return unsupported('เส้น HUD ที่ไม่ราบยังไม่มีการแปลง slope-break ที่ยืนยันได้');
  }
  const profile={...DEFAULT_PLAYER,...player};
  const lie=input.lie ?? profile.lie;
  if (![input.distance,input.angle,input.wind,input.height,lie,profile.power,profile.maxSpin,profile.curve,
      profile.card,profile.psCard,profile.psAuxpart,profile.auxpart,profile.mascot].every(Number.isFinite) || input.distance<=0 ||
      input.angle<0 || input.angle>360 || input.wind<0 || input.wind>9 || input.height< -80 || input.height>20 ||
      lie<75 || lie>100 || !Number.isInteger(profile.maxSpin) || profile.maxSpin<0 || profile.maxSpin>NATIVE_MAX_SPIN ||
      Math.abs(profile.curve)>30 || !Number.isInteger(profile.power) || profile.power<0 || profile.power>NATIVE_MAX_POWER ||
      [profile.card,profile.psCard,profile.psAuxpart,profile.auxpart,profile.mascot].some(value=>value<0)) return unsupported('ข้อมูลช็อตหรือ Player Profile อยู่นอกช่วงทดลอง');
  if (input.spin!=null && (!Number.isInteger(input.spin) || input.spin<0 || input.spin>profile.maxSpin)) {
    return unsupported('Spin อยู่นอกขีดจำกัดของ Player Profile');
  }
  const club=new Club();
  club.init(CLUB_INFO['_'+input.club]);
  const powerSlotRange=input.club==='6I'?0:(profile.power-15)*2;
  const sourceNormal=club.power_base+powerSlotRange+profile.auxpart+profile.mascot+profile.card;
  const profileRange=profile.ranges?.[input.club]??DEFAULT_PLAYER.ranges[input.club]??sourceNormal;
  const psBonus=nativePowerShotBonus(profile,input.ps);
  const useHud=profile.rangeMode!=='profile';
  const target=useHud?input.range:profileRange+psBonus;
  if (!Number.isFinite(target) || target<=0) return unsupported('ไม่พบระยะรวมจาก HUD หรือโปรไฟล์');
  const impliedAux=profile.auxpart+target-(sourceNormal+psBonus);
  if (impliedAux< -1e-8) return unsupported('ระยะรวมไม่สอดคล้องกับ Power Slot และโบนัสที่กรอก');
  const equipment={auxpart:Math.max(0,impliedAux),mascot:profile.mascot,card:profile.card,
    ps_card:profile.psCard,ps_auxpart:profile.psAuxpart,
    total(ps){return this.auxpart+this.mascot+this.card+(ps?this.ps_card+this.ps_auxpart:0);}};
  const power={pwr:profile.power,options:equipment};
  const range=club.getRange(equipment,profile.power,input.ps);
  const nativeSlope=input.nativeSlope ?? 0;
  const nativeSlopeYaw=input.nativeSlopeYaw ?? 0;
  const nativeSlopeVector=input.nativeSlopeVector;
  if (![nativeSlope,nativeSlopeYaw].every(Number.isFinite)) return unsupported('slope-break และแกนอ้างอิงต้องเป็นตัวเลข');
  if (nativeSlopeVector!=null && (nativeSlope!==0 || ![nativeSlopeVector.x,nativeSlopeVector.z].every(Number.isFinite))) {
    return unsupported('เลือก SuperSS slope-break แบบค่าเดียวหรือเวกเตอร์เพียงแบบเดียว');
  }
  return {...input,range,lie,power,club,spins:input.spin==null?Array.from({length:profile.maxSpin+1},(_,i)=>i):[input.spin],
    // Preserve existing sensitivity probes for legacy profiles of 21 or less.
    spinProbeLimit:Math.max(DEFAULT_PLAYER.maxSpin,profile.maxSpin),
    nativeSlope,nativeSlopeYaw,nativeSlopeVector,curve:profile.curve/30,rangeSource:Math.abs(impliedAux-profile.auxpart)>1e-8?'equipment inferred':'source profile'};
}

export function nativeCrossing(config,spin,fraction,yaw) {
  const {club,ps,power,distance,lie,shot,curve,nativeSlope,nativeSlopeYaw=0,nativeSlopeVector}=config;
  const ball=new Ball(), wind=new Wind(), tree=new QuadTree();
  wind.wind=config.wind;
  wind.degree=(360-config.angle)%360;
  ball.slope=nativeSlopeVector
    ?new Vector3D(nativeSlopeVector.x*.00875,1,nativeSlopeVector.z*.00875)
    :new Vector3D(-nativeSlope*.00875,1,0);
  tree.initShot(ball,club,wind,{position:new Vector3D(0,0,0),distance,percentShot:fraction,ground:lie,
    mira_rad:yaw,slope_mira_rad:nativeSlopeYaw,shot:SHOT_TYPE[shot.toUpperCase()],ps,spin:spin/30,curva:curve,power});
  const plane=config.height*1.094*3.2;
  for (let step=1;step<=3000;step++) {
    const prev=ball.position.clone();
    tree.ballProcess(.02);
    const {x,y,z}=ball.position;
    if (![x,y,z].every(Number.isFinite)) return null;
    if (y<prev.y && prev.y>=plane && y<=plane) {
      const part=(plane-prev.y)/(y-prev.y);
      return {x:(prev.x+(x-prev.x)*part)/3.2,z:(prev.z+(z-prev.z)*part)/3.2,
        time:.02*(step-1+part)};
    }
  }
  return null;
}
