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

// Recover the source coefficient before the workbook's display wrapper.
// Keep 280 and Spike families separate. The source equations use different
// terms, and the coefficient is not an in-game HWI or lateral distance.
export function workbookHwi(model, hwi, screen) {
 if (!Number.isFinite(hwi) || !model.source) return null;
 if (model.source.startsWith('3-280.')) return { value:hwi/screen, basis:'280' };
 const spike = /spike/i.test(model.label);
 if (model.source.startsWith('320-8')) return { value:hwi*screen, basis:spike?'320-8 Spike':'new300/320-8' };
 if (!model.source.startsWith('2-new300.')) return null;
 if (spike) return { value:hwi*45, basis:'new300 Spike' };
 const raw = ['dunk300-s30-tail','dunk260-s30-tail'].includes(model.id);
 return { value:raw?hwi:hwi*45/screen, basis:'new300/320-8' };
}

// Conversion stops at the workbook's reference screen scale. Signed
// source outputs do not establish the direction of a movement in the game.
export function aimPbPresentation(result, screenMultiplier) {
 if (![result.pbScreen,result.aimScreen,screenMultiplier].every(Number.isFinite) ||
     screenMultiplier<=0) return null;
 const reference = sourceScreenToBase({...result,screenMultiplier});
 return {
   workbook:{pb:result.pbScreen,aim:result.aimScreen,screenMultiplier},
   reference:{pb:reference.sourcePb,aim:reference.sourceAngle,screenMultiplier:1},
   signs:{pb:Math.sign(result.pbScreen)||0,aim:Math.sign(result.aimScreen)||0},
   game:{status:'unverified',pb:null,aim:null,compensationSide:null},
 };
}
