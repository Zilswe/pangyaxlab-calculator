// These pairs share the 360-step Caliper and fractional-Spin dependency.
// Each row was mapped to its own club, shot, and PS worksheets.
const pairs = [
  ['1W','dunk',0,11,300,'dunk300-s11','1-5','scaled'],
  ['1W','dunk',0,30,300,'dunk300-s30','9-5','scaled'],
  ['1W','dunk',1,30,318,'dunk318-s30','17-5','scaled'],
  ['1W','dunk',2,30,328,'dunk328-s30','25-5','scaled'],
  ['2W','dunk',0,11,280,'dunk280-s11','1-17','scaled'],
  ['2W','dunk',0,30,280,'dunk280-s30','9-17','scaled'],
  ['3W','dunk',0,11,260,'dunk260-s11','1-21','scaled'],
  ['3W','dunk',0,30,260,'dunk260-s30','9-21','scaled'],
  ['1W','tomahawk',1,7,318,'toma318-s7','1-9','scaled'],
  ['1W','tomahawk',1,30,318,'toma318-s30','17-9','scaled'],
  ['1W','tomahawk',2,30,328,'toma328-s30','25-9','scaled'],
  ['2W','tomahawk',1,7,298,'toma298-s7','17-17','scaled'],
  ['3W','tomahawk',1,7,278,'toma278-s7','17-21','scaled'],
  ['1W','spike',1,7,318,'spike318-s7','1-13'],
  ['1W','spike',2,7,328,'spike328-s7','9-13'],
  ['1W','spike',1,30,318,'spike318-s30','17-13'],
  ['1W','spike',2,30,328,'spike328-s30','25-13'],
  // Same 1W/PS2/s7 source family: new300 Home S18:S23/T18:T22
  // and 320-8 Index J10:J15/K10:K15. No 2W/3W substitution.
  ['1W','tomahawk',2,7,328,'double-toma','9-9','scaled'],
].map(([club,shot,ps,spin,range,lowId,highId,hwiKind]) =>
  ({club,shot,ps,spin,range,lowId,highId,hwiKind,interpolationOnly:lowId==='double-toma'}));

export const ONE_WOOD_TARGET = [270,358];
export const WOOD_OFFSETS = {'1W':0,'2W':20,'3W':40};

const steps = 360;
function tickPhase(percent) {
  const phase = (-steps*percent/100) % 1;
  return (phase+1)%1;
}

function inspectAnchor(result, range, group, omitBrokenAim = false) {
  if (!result || result.status==='Unsupported' ||
      !['percent','caliper','spin','pbScreen'].every(key=>Number.isFinite(result[key])) ||
      (!omitBrokenAim && !Number.isFinite(result.aimScreen)) ||
      result.percent<=0 || result.percent>100 || result.spin<0 || result.spin>30) return null;
  const index = steps-Math.trunc((1-result.percent/100)*steps);
  // The source can export a different branch or a different table. Only
  // use anchors whose actual outputs agree with this group's dependency.
  if (Math.abs(result.caliper-index*range/steps)>1e-7) return null;
  const phase=tickPhase(result.percent);
  if (phase<1e-9) return null;
  const spinGain=(group-result.spin)/phase;
  return Number.isFinite(spinGain) ? {result,spinGain} : null;
}

function domainAllows(pair, at) {
  // The paired workbook rows have the same 20y separation in effective
  // Normal and PS range for these specific groups.
  const equivalent = at + WOOD_OFFSETS[pair.club] - [0,18,28][pair.ps];
  return Number.isInteger(equivalent) && equivalent>=ONE_WOOD_TARGET[0] && equivalent<=ONE_WOOD_TARGET[1];
}

export function parametricShot(choice, input, evaluate) {
  if (input.spin !== undefined) return null; // No forward imposed-Spin model.
  const screen = input.screenMultiplier ?? 1;
  if (!Number.isFinite(input.distance)||input.distance<=0||!Number.isFinite(screen)||screen<=0) return null;
  let anchorFailure;
  for(const pair of pairs) {
    if(pair.club!==choice.club||pair.shot!==choice.shot||pair.ps!==choice.ps||
      (choice.spin!==null&&choice.spin!==pair.spin)||!domainAllows(pair,choice.distance)) continue;
    const low=pair.range, high=low+20, at=choice.distance;
    if(pair.interpolationOnly && (at<low || at>high))continue;
    // Home!AA19/AB19 divide by the text heading Z19. Keep that error
    // in the exact evaluator. The estimate uses the independently valid
    // Power/Caliper/Spin/PB roots and the Aim dependency of adjacent groups.
    const sourceIssue = pair.lowId === 'toma328-s30'
      ? 'new300 Home!AA19/AB19: #VALUE!; estimated Aim derived from PB' : null;
    const lower = evaluate({...pair,id:pair.lowId,distance:low,omitBrokenAim:!!sourceIssue});
    const upper = evaluate({...pair,id:pair.highId,distance:high});
    const a=inspectAnchor(lower,low,pair.spin,!!sourceIssue);
    const b=inspectAnchor(upper,high,pair.spin);
    if(!a||!b) {
      const failed = !a ? lower : upper;
      const range = !a ? low : high;
      if (!anchorFailure && failed?.status==='Unsupported') {
        anchorFailure={status:'Unsupported',field:failed.field,anchors:[low,high],
          reason:'จุดอ้างอิง '+range+'y คำนวณไม่ได้: '+failed.reason};
      }
      continue;
    }

    // Fit the condition-specific continuous power solution and local
    // fractional-spin gain, before the original game-step quantization.
    const t=(at-low)/(high-low);
    const fit=(x,y)=>x+(y-x)*t;
    const percent=fit(a.result.percent,b.result.percent);
    const spin=pair.spin-tickPhase(percent)*fit(a.spinGain,b.spinGain);
    const pbScreen=screen*fit(a.result.pbScreen/screen,b.result.pbScreen/screen);
    const aimScreen=pbScreen/(input.distance/186)*0.1;
    if(percent<=0||percent>100||spin<0||spin>(input.maxSpin??30)||
        ![percent,spin,pbScreen,aimScreen].every(Number.isFinite)) continue;
    const caliper=(steps-Math.trunc((1-percent/100)*steps))*at/steps;
    const extrapolated=t<0||t>1;
    const aHwi = a.result.hwiCoefficient, bHwi = b.result.hwiCoefficient;
    const hwi = pair.hwiKind==='scaled' && aHwi?.basis==='new300/320-8' && bHwi?.basis===aHwi.basis
      ? fit(aHwi.value,bHwi.value) : null;
    return {
      status:'Estimated',method:extrapolated?'extrapolation':'interpolation',
      caliper,percent,spin,playableSpin:null,pbScreen,aimScreen,hwi,
      hwiCoefficient:hwi===null?null:{value:hwi,basis:aHwi.basis},
      ...(sourceIssue?{sourceIssue}:{}),
      ...([a.result,b.result].some(r=>r.recovery)?{recoveredAnchors:[a.result,b.result].filter(r=>r.recovery).map(r=>({model:r.model,recovery:r.recovery}))}:{}),
      spinGroup:pair.spin,anchors:[low,high],source:'new300 / 320-8 · parametric',
      anchorModels:[a.result,b.result].map(r=>({model:r.model,source:r.source})),
      warning:extrapolated?'Outside workbook anchors; higher uncertainty.':'Between workbook anchors; estimated.',
    };
  }
  return anchorFailure ?? null;
}
