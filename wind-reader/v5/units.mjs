// Only application PB is covered by the user's established conversion.
export function applicationPbToAim(pb,flagDistance){
 if(!Number.isFinite(pb)||!Number.isFinite(flagDistance)||flagDistance<=0)throw Error('Invalid PB/distance');
 const squares=pb*.22,sideYards=squares*1.5;
 return {pb,squares,sideYards,aimDegrees:Math.atan2(sideYards,flagDistance)*180/Math.PI};
}
export function sourceScreenToBase({pbScreen,aimScreen,screenMultiplier}){
 if(![pbScreen,aimScreen,screenMultiplier].every(Number.isFinite)||screenMultiplier<=0)throw Error('Invalid source scale');
 return {sourcePb:pbScreen/screenMultiplier,sourceAngle:aimScreen/screenMultiplier,status:'Source units only; equivalence to application PB/Aim remains unverified'};
}
