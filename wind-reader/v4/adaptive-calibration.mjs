// Exact conditions are required. A different gauge, reference, or aim direction
// starts a separate calibration, even when the same club is selected.
export function calibrationContext(input, wind, result) {
  if (result.error || result.anchors || result.range != null ||
      (result.level && result.level !== 'Experimental · สูตร Excel')) return null;
  return JSON.stringify([input.club,input.normal,input.shot,input.mode,input.powerBonus,input.card,
    result.spin ?? null,input.distance,input.elevation,input.wind,wind.angle,wind.windSide,wind.dial,
    result.aim?.side ?? null,1,0,result.source,result.percent,result.caliper,result.pb,result.aim?.aimDegrees ?? null]);
}

const median = values => {
  const sorted = [...values].sort((a,b)=>a-b);
  const middle = Math.floor(sorted.length/2);
  return sorted.length%2 ? sorted[middle] : (sorted[middle-1]+sorted[middle])/2;
};
const signed = (angle,side) => side==='left' ? -angle : angle;
const policies = {
  caliper: {limit:5, floor:.1, resolution:.01},
  aim: {limit:1, floor:.02, resolution:.005},
  spin: {limit:3, floor:1, resolution:1},
  power: {limit:5, floor:.05, resolution:.01},
};
function errors(rows,key) {
  const days = new Map();
  for (const row of rows) {
    const {actual,predicted} = row;
    if (key!=='spin' && actual.spin!==predicted.spin) continue;
    const baseline = key==='power' ? predicted.percent : predicted[key];
    if (!Number.isFinite(actual[key]) || !Number.isFinite(baseline)) continue;
    if (key==='aim' && (!predicted.side || actual.side!==predicted.side)) continue;
    const delta = key==='aim'
      ? signed(actual.aim,actual.side)-signed(predicted.aim,predicted.side)
      : actual[key]-baseline;
    const day = new Date(row.at).toISOString().slice(0,10);
    if (!days.has(day)) days.set(day,new Set());
    days.get(day).add(delta);
  }
  return [...days].sort(([a],[b])=>a.localeCompare(b)).map(([,values])=>median(values));
}

function assess(values,policy) {
  if (values.length<7) return {count:values.length,train:0,validation:0};
  const split = Math.min(values.length-3,Math.floor(values.length*.7));
  const train = values.slice(0,split), validation = values.slice(split);
  const center = median(train);
  const cutoff = Math.max(policy.floor,3*1.4826*median(train.map(x=>Math.abs(x-center))));
  const kept = train.filter(x=>Math.abs(x)<=policy.limit && Math.abs(x-center)<=cutoff);
  const summary = {count:values.length,train:kept.length,validation:validation.length,rejected:train.length-kept.length};
  if (kept.length<4) return summary;
  const offset = median(kept);
  const average = arr=>arr.reduce((sum,x)=>sum+x,0)/arr.length;
  const baseline = average(validation.map(Math.abs));
  const adaptive = average(validation.map(x=>Math.abs(x-offset)));
  // Never remove poor validation results. Require improvement on every held-out day.
  const pass = baseline-adaptive>=policy.resolution && adaptive<=baseline*.85 &&
    validation.every(x=>Math.abs(x)<=policy.limit && Math.abs(x-offset)<Math.abs(x));
  return {...summary,offset,baseline,adaptive,pass};
}

export function evaluateCalibration(shots, context) {
  if (!context) return null;
  const ids = new Set();
  const rows = shots.filter(row=>{
    if (ids.has(row.id) || row.training?.context!==context || !row.training.confirmed ||
        row.outcome!=='holed' || !row.recording?.success || row.recording.failure!==0 ||
        row.input.club!==row.actual.club || row.input.normal!==row.actual.normal ||
        !row.predicted || row.predicted.anchorRange!=null || !Number.isInteger(row.predicted.spin)) return false;
    // Rebuild the key from the recorded baseline and input. An imported key
    // cannot relabel a different club, spin, bonus or set of conditions.
    const original = calibrationContext({...row.input,...row.training.settings},row.wind,{
      ...row.predicted,aim:{side:row.predicted.side,aimDegrees:row.predicted.aim},
    });
    if (original!==context) return false;
    ids.add(row.id);
    return true;
  });
  const metrics = Object.fromEntries(Object.entries(policies).map(([key,policy])=>
    [key,assess(errors(rows,key),policy)]));
  return {samples:rows.length,metrics};
}

export function correctedResult(result, input, evidence) {
  const caliper = result.caliper+(evidence?.metrics.caliper.pass ? evidence.metrics.caliper.offset : 0);
  const percent = result.percent+(evidence?.metrics.power.pass ? evidence.metrics.power.offset : 0);
  const corrected = {...result};
  if (caliper>0 && caliper<=input.power) corrected.caliper = caliper;
  if (percent>0 && percent<=100) corrected.percent = percent;
  if (result.aim?.side && evidence?.metrics.aim.pass) {
    const angle = signed(result.aim.aimDegrees,result.aim.side)+evidence.metrics.aim.offset;
    if (Math.sign(angle)===Math.sign(signed(result.aim.aimDegrees,result.aim.side)) && Math.abs(angle)<90) {
      corrected.aim = {...result.aim,aimDegrees:Math.abs(angle),
        lateralYards:input.distance*Math.tan(Math.abs(angle)*Math.PI/180)};
    }
  }
  // Spin changes the underlying formulas. Its errors are diagnostic only.
  return corrected;
}

// Descriptive cohorts can include measured misses. They never approve an offset.
export function calibrationDiagnostics(shots,input) {
  const groups = new Map(), ids = new Set();
  for (const row of shots) {
    if (ids.has(row.id) || row.input.club!==input.club || row.input.normal!==input.normal ||
        row.input.shot!==input.shot || row.input.mode!==input.mode ||
        row.actual.club!==input.club || row.actual.normal!==input.normal) continue;
    ids.add(row.id);
    const speed = row.input.wind;
    const angle = row.wind.angle;
    const height = row.input.elevation;
    const power = row.actual.power;
    const pin = Math.floor(row.input.distance/20)*20;
    const direction = row.actual.side;
    const key = [
      speed>=6?'ลม 6–9m':'ลม 0–5m',
      angle===90?'ขวาง 90°':row.wind.windSide+' '+(angle<30?'0–<30°':angle<60?'30–<60°':'60–<90°'),
      height<0?'ต่ำ':height>0?'สูง':'เสมอ',
      'หลุม '+pin+'–<'+(pin+20)+'y',
      'Power '+(Number.isFinite(power)?Math.floor(power)+'%':'—'),
      'Spin '+(row.actual.spin??'—'),
      direction==='left'?'เล็งซ้าย':direction==='right'?'เล็งขวา':'ทิศเล็งไม่ทราบ',
    ].join(' · ');
    const entry = groups.get(key) ?? {key,count:0,depth:[],side:[]};
    entry.count++;
    for (const axis of ['depth','side']) {
      if (row.training?.confirmed && Number.isFinite(row.training[axis])) entry[axis].push(row.training[axis]);
    }
    groups.set(key,entry);
  }
  return [...groups.values()].map(({key,count,depth,side})=>({
    key,count,depth:depth.length ? median(depth):null,side:side.length ? median(side):null,
    depths:depth.length,sides:side.length,
  }));
}
