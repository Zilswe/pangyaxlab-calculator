import {ONE_WOOD_TARGET, parametricShot, WOOD_OFFSETS} from './parametric-engine.mjs?v=6.0.7-recovery';
import { solveWorkbookSpin } from './inverse-spin.mjs';
import { calculateModel } from './model-engine.mjs?v=5.6';
import { recoveredModel, formulaRank } from './formula-recovery.mjs';
import { candidates, excelWind, profiles, selectShot, resolveSpinGroup } from './shot-selection.mjs?v=6.0.7-recovery';

export const clubs = ['1W','2W','3W',...Array.from({length:9},(_,i)=>`${i+1}I`),'PW','SW'];
export {ONE_WOOD_TARGET};
export const fields = ['base','card','ps1','ps2','maxSpin'];
const storageKey = 'pangyaxlab.v5.clubSet.v1';
const interpolatedFields = ['caliper','percent','pbScreen','aimScreen'];

// Interpolation is enabled only for independently held-out profiles from the
// same workbook and formula family. Other clubs still use their exact sheets.
function familyFor(profile) {
  return profile.id.startsWith('legacy-dunk-') ? '280.xls' : null;
}

export function interpolateRange(lower, upper, at) {
  if (lower.distance >= at || upper.distance <= at) return null;
  const a = lower.result;
  const b = upper.result;
  if (a.status === 'Unsupported' || b.status === 'Unsupported' ||
      !Number.isInteger(a.spin) || a.spin !== b.spin ||
      !interpolatedFields.every(k=>Number.isFinite(a[k])&&Number.isFinite(b[k]))) return null;

  const t = (at-lower.distance)/(upper.distance-lower.distance);
  const result = Object.fromEntries(interpolatedFields.map(k=>[k,a[k]+(b[k]-a[k])*t]));
  return {...result,spin:a.spin,playableSpin:a.playableSpin===a.spin&&b.playableSpin===b.spin?a.spin:null,status:'Estimated',anchors:[lower.distance,upper.distance],
    source:'280.xls · interpolation',warning:'Interpolated between exact workbook outputs; Aim/PB remain in Excel units.'};
}

function evaluate(models, profile, wind, input, recover = false) {
  const model = models.find(row=>row.id===profile.id+'-'+wind.side);
  if (!model) return {status:'Unsupported',reason:'ไม่มีสูตรสำหรับฝั่งลมที่เลือก'};
  let source = model;
  if (profile.omitBrokenAim) {
    const {aimScreen:_,...roots} = model.roots;
    source = {...model,roots};
  }
  const conditions = {
    ...input,angle:wind.angle,
    ...(model.rangeInput || profile.club==='6I' ? {clubDistance:profile.sourceDistance ?? profile.distance} : {}),
    ...(profile.club==='6I' && input.spin===undefined ? {spin:6} : {}),
  };
  let result = calculateModel(source,conditions);
  if(recover && result.status==='Unsupported') {
    const repaired=recoveredModel(models,source);
    if(repaired) {
      const originalFailure=result.reason;
      const candidate=calculateModel(repaired,conditions);
      result={...candidate,recovery:repaired.recovery,originalFailure};
      if(candidate.status!=='Unsupported')result={...result,status:'Recovered',
        formulaTier:'Recovered',warning:'Recovered output wrapper; original source error retained in diagnostics. Game units remain unverified.'};
    }
  }
  return result.status==='Unsupported'
    ? {...result,source:result.source??model.source,model:result.model??model.id}
    : {...result,spinGroup:profile.spin ?? 6};
}

export function evaluateClubShot(models, choice, direction, input, allowEstimate = false) {
  if (!Number.isFinite(direction) || direction<0 || direction>360) {
    return {status:'Unsupported',reason:'มุมหน้าปัดต้องอยู่ระหว่าง 0° ถึง 360°'};
  }
  if (!Number.isFinite(input.height) || input.height < -80 || input.height > 20) {
    return {status:'Unsupported',field:'height',reason:'ความสูงต้องอยู่ในช่วง −80 ถึง +20m'};
  }
  const resolution = resolveSpinGroup(choice);
  choice = resolution.choice;
  const {spin:requested,maxSpin=30,...conditions} = input;
  if (!Number.isInteger(maxSpin) || maxSpin<0 || maxSpin>30) {
    return {status:'Unsupported',field:'maxSpin',reason:'Max Spin ต้องเป็นจำนวนเต็ม 0–30'};
  }
  if (requested !== undefined && (!Number.isInteger(requested) || requested<0 || requested>30)) {
    return {status:'Unsupported',reason:'Spin ที่ใช้ยิงต้องเป็นจำนวนเต็ม 0–30'};
  }
  if (requested !== undefined && requested > maxSpin) {
    return {status:'Unsupported',reason:'Spin ที่เลือกเกินค่า Spin สูงสุดของชุดไม้'};
  }
  const exact = selectShot(models,choice,direction);
  const finish = result => {
    if (result.status!=='Unsupported' && (result.spin<0 || result.spin>maxSpin ||
        (result.playableSpin!=null && result.playableSpin>maxSpin))) {
      return {status:'Unsupported',field:'spin',model:result.model,source:result.source,
        reason:`Spin จากสูตร ${result.spin} เกินขอบเขต Actual Spin 0–${maxSpin} · ไม่ปัดหรือชดเชยผลอื่น`,
        spinGroupResolution:resolution,referenceSpin:result.spin};
    }
    return {...result,spinGroupResolution:resolution};
  };
  if (!candidates(choice).length) {
    return {status:'Unsupported',field:'formula',reason:'ยังไม่มีสูตร Excel สำหรับ '+choice.club+' · '+choice.shot+' · PS '+choice.ps+' · Spin Group '+(choice.spin ?? 'Auto')};
  }
  const exactProfiles = candidates(choice).filter(p=>p.distance===choice.distance);
  if (exactProfiles.length) {
    const wind = excelWind(direction);
    const attempts = exactProfiles.map(profile => {
      const result = evaluate(models,profile,wind,conditions);
      const overLimit = result.status!=='Unsupported' && (result.spin<0 || result.spin>maxSpin);
      return {profile,result,usable:result.status!=='Unsupported'&&!overLimit,
        reason:overLimit ? `Actual Spin ${result.spin} อยู่นอกช่วง 0–${maxSpin}` : result.reason};
    });
    const options = attempts.filter(row=>row.usable).map(row=>row.result);
    const formulaSelection = {method:'exact',wind:wind.side,attempts:attempts.map(({profile,result,usable,reason})=>
      ({model:profile.id+'-'+wind.side,spinGroup:profile.spin,source:result.source,usable,reason}))};
    let failedSolution;
    if (options.length) {
      const solution=solveWorkbookSpin(options[0],options,requested,maxSpin);
      if(solution.status!=='Unsupported')return finish({...solution,formulaSelection});
      failedSolution=solution;
    }
    // Recovery is considered only after every working exact group. It must
    // never replace a valid original solution, even when its group differs.
    const recoveryAttempts=attempts.filter(row=>row.result.status==='Unsupported').map(row=>{
      const result=evaluate(models,row.profile,wind,conditions,true);
      return {...row,result,usable:result.status==='Recovered'&&result.spin>=0&&result.spin<=maxSpin};
    }).filter(row=>row.result.recovery);
    const recovered=recoveryAttempts.filter(row=>row.usable).map(row=>({...row.result,status:'Unverified'}));
    if(recovered.length){
      const solution=solveWorkbookSpin(recovered[0],recovered,requested,maxSpin);
      if(solution.status!=='Unsupported')return finish({...solution,status:'Recovered',formulaTier:'Recovered',
        formulaSelection:{...formulaSelection,method:'recovered',recoveryAttempts:recoveryAttempts.map(({profile,result,usable})=>
          ({model:profile.id+'-'+wind.side,spinGroup:profile.spin,source:result.source,usable,
            reason:usable?null:result.reason??`Actual Spin ${result.spin} อยู่นอกช่วง 0–${maxSpin}`,recovery:result.recovery}))}});
      // The wrapper is recovered, but an imposed integer Spin still has no
      // complete native solution. Report that constraint, not the old Aim error.
      return finish({...solution,field:'spin',source:recovered[0].source,model:recovered[0].model,
        recovery:recovered[0].recovery,originalFailure:recovered[0].originalFailure,formulaSelection});
    }
    if (failedSolution)return finish({...failedSolution,formulaSelection});
    {
      const failed = attempts[0].result;
      return finish({status:'Unsupported',field:attempts.some(row=>row.result.status!=='Unsupported')?'spin':failed.field,
        source:failed.source,model:failed.model,formulaSelection,
        reason:attempts.map(row=>`${row.profile.id} / s${row.profile.spin}: ${row.reason}`).join(' · ')+
          recoveryAttempts.map(row=>' · Recovered '+row.profile.id+': '+(row.result.reason??`Actual Spin ${row.result.spin} อยู่นอกช่วง 0–${maxSpin}`)).join(''),
        recoveryAttempts:recoveryAttempts.map(row=>({model:row.result.model,recovery:row.result.recovery,
          reason:row.result.reason??`Actual Spin ${row.result.spin} อยู่นอกช่วง 0–${maxSpin}`}))});
    }
  }
  const wind = excelWind(direction);
  if (choice.club==='6I' && choice.shot==='iron' && choice.ps===0 &&
      (choice.spin===null||choice.spin===6) && Number.isInteger(choice.distance) &&
      choice.distance>=140 && choice.distance<=156) {
    const result = evaluate(models,{...choice,id:'6i'},wind,conditions);
    return finish(result.status==='Unsupported' ? result
      : solveWorkbookSpin({...result,method:'workbook-parameter'},[{...result,method:'workbook-parameter'}],requested,maxSpin));
  }
  if (!allowEstimate) return {status:'Unsupported',reason:exact.reason};
  const groups = new Map();
  for (const profile of candidates(choice)) {
    const family = familyFor(profile);
    // The s11 tailwind holdout missed native Spin (estimated 11, source 10).
    if (!family || choice.distance < ONE_WOOD_TARGET[0] || choice.distance > ONE_WOOD_TARGET[1] ||
      (wind.side === 'tail' && profile.spin === 11)) continue;
    const key = family+':'+profile.spin;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(profile);
  }
  for (const group of groups.values()) {
    const ordered=group.sort((a,b)=>a.distance-b.distance);
    const lower=ordered.findLast(row=>row.distance<choice.distance);
    const upper=ordered.find(row=>row.distance>choice.distance);
    if (!lower || !upper) continue;
    const estimated=interpolateRange(
      {...lower,result:evaluate(models,lower,wind,input)},
      {...upper,result:evaluate(models,upper,wind,input)},choice.distance);
    if (estimated) return finish({...estimated,spinGroup:lower.spin,
      playableSpin:estimated.playableSpin<=maxSpin ? estimated.playableSpin : null});
  }
  const dynamic = parametricShot(choice,input,profile=>evaluate(models,profile,wind,input));
  if (dynamic && dynamic.status!=='Unsupported') return finish(dynamic);
  // Keep an already-working estimate unchanged. Recovered anchors are a
  // fallback only; the resulting interpolation is still Estimated.
  const recoveredDynamic=parametricShot(choice,input,profile=>evaluate(models,profile,wind,input,true));
  if(recoveredDynamic && recoveredDynamic.status!=='Unsupported' && recoveredDynamic.method!=='extrapolation')return finish(recoveredDynamic);
  if(dynamic)return finish(dynamic);
  return {status:'Unsupported',reason:input.spin !== undefined
    ? 'ระยะนี้ไม่มีสูตรที่ยืนยันผลสำหรับ Spin จำนวนเต็มที่เลือก'
    : exact.reason+' · ไม่มีช่วงประมาณที่ผ่านเงื่อนไขสำหรับช็อตนี้'};
}

export function saveClubSet(storage, set) {
  const clean = {};
  for (const club of clubs) {
    const row = set[club];
    if (!row) continue;
    const values = Object.fromEntries(fields.filter(k=>row[k]!==''&&row[k]!=null).map(k=>[k,Number(row[k])]));
    if (!Object.keys(values).length) continue;
    for (const [key,value] of Object.entries(values)) {
      if (!Number.isFinite(value)||value<0||(key==='base'&&value===0)||
          (key==='maxSpin'&&(!Number.isInteger(value)||value>30))) throw Error('ค่าชุดไม้ไม่ถูกต้อง: '+club+' '+key);
    }
    clean[club]=values;
  }
  storage.setItem(storageKey,JSON.stringify(clean));
  return clean;
}

export function loadClubSet(storage) {
  try { return JSON.parse(storage.getItem(storageKey)) ?? {}; } catch { return {}; }
}

export function effectiveDistance(row, ps) {
  const bonus = ps === 0 ? 0 : ps === 1 ? row.ps1 : ps === 2 ? row.ps2 : undefined;
  return Number.isFinite(row.base) && Number.isFinite(bonus)
    ? Math.round((row.base+(ps === 0 ? 0 : row.card??0)+bonus)*1000)/1000 : null;
}

export function withRelatedWoods(set) {
  const rows = {...set};
  const normal = effectiveDistance(rows['1W']??{},0);
  // The common 20y intervals are observed in new300 and 320-8 only.
  if (normal===null || normal<ONE_WOOD_TARGET[0] || normal>ONE_WOOD_TARGET[1]) return rows;
  for (const [club,offset] of Object.entries(WOOD_OFFSETS).slice(1)) {
    const existing=rows[club]??{};
    if (!Number.isFinite(existing.base)) {
      rows[club]={...existing,base:Math.round((normal-offset)*1000)/1000,
        inferred:true,relation:normal===300||normal===320?'Workbook relationship':normal<300||normal>320
          ?'Extrapolated relationship':'Estimated relationship'};
    }
  }
  return rows;
}

export function recommendClubs(models, set, direction, input, allowEstimate = false) {
  const options=[];
  const unique=new Map(profiles.map(p=>[JSON.stringify([p.club,p.shot,p.ps,p.spin]),p]));
  for (const profile of unique.values()) {
    const row=set[profile.club];
    if (!row) continue;
    const distance=effectiveDistance(row,profile.ps);
    if (!Number.isFinite(distance)) continue;
    const choice={...profile,distance};
    // A user-forced spin for the current shot has no bearing on other clubs.
    const {spin:_,...conditions}=input;
    const result=evaluateClubShot(models,choice,direction,{...conditions,maxSpin:row.maxSpin??input.maxSpin??30},allowEstimate);
    if (result.status==='Unsupported' || result.percent<=0 ||
        (row.maxSpin!==undefined&&Math.abs(result.spin)>row.maxSpin)) continue;
    options.push({choice,result,inferred:row.inferred,relation:row.relation});
  }
  // Compare exact outputs first, then available power margin. This is not
  // a claim that lower required power yields better on-course accuracy.
  return options.sort((a,b)=>formulaRank(a.result)-formulaRank(b.result) ||
    a.result.percent-b.result.percent);
}
