// Source profiles use the effective distance in each Caliper formula.
export const profiles = [
  ['1W','dunk',0,11,320,'1-5'], ['1W','dunk',0,30,320,'9-5'],
  ['1W','dunk',0,11,300,'dunk300-s11'], ['1W','dunk',0,30,300,'dunk300-s30'],
  ['1W','dunk',1,30,338,'17-5'], ['1W','dunk',2,30,348,'25-5'],
  ['2W','dunk',0,11,300,'1-17'], ['2W','dunk',0,30,300,'9-17'],
  ['3W','dunk',0,11,280,'1-21'], ['3W','dunk',0,30,280,'9-21'],
  ['1W','tomahawk',1,7,338,'1-9'], ['1W','tomahawk',1,30,338,'17-9'],
  ['1W','tomahawk',2,7,348,'9-9'], ['1W','tomahawk',2,30,348,'25-9'],
  ['2W','tomahawk',1,7,318,'17-17'], ['3W','tomahawk',1,7,298,'17-21'],
  ['1W','spike',1,7,338,'1-13'], ['1W','spike',1,30,338,'17-13'],
  ['1W','spike',2,7,348,'9-13'], ['1W','spike',2,30,348,'25-13'],
  // new300 Home!R17 = "1w2p to s7", backed by sheet "1w D.toma s7".
  // It is a PS2 source (328y), not a PS1/318y source.
  ['1W','double-tomahawk',2,7,328,'double-toma'],
  ['1W','tomahawk',2,7,328,'double-toma'],
  // Its original AA19/AB19 Aim error is retained in the Exact evaluator;
  // the separate recovery tier may repair only that documented wrapper.
  ['1W','tomahawk',2,30,328,'toma328-s30'],
  ['6I','iron',0,6,158,'6i'], ['6I','iron',0,6,160,'6i'],
  ['2W','dunk',0,11,280,'dunk280-s11'], ['2W','dunk',0,30,280,'dunk280-s30'],
  ['3W','dunk',0,11,260,'dunk260-s11'], ['3W','dunk',0,30,260,'dunk260-s30'],
  ['1W','dunk',1,30,318,'dunk318-s30'], ['1W','dunk',2,30,328,'dunk328-s30'],
  ['1W','tomahawk',1,7,318,'toma318-s7'], ['1W','tomahawk',1,30,318,'toma318-s30'],
  ['2W','tomahawk',1,7,298,'toma298-s7'], ['3W','tomahawk',1,7,278,'toma278-s7'],
  ['1W','spike',1,7,318,'spike318-s7'], ['1W','spike',1,30,318,'spike318-s30'],
  ['1W','spike',2,7,328,'spike328-s7'], ['1W','spike',2,30,328,'spike328-s30'],
  // R266/R276/R280/R286 E/F/G/I/L columns distinguish the source
  // selector (Normal 1W) from each effective Caliper range.
  ...[266,276,280,286].flatMap(sourceDistance => {
    const card = sourceDistance === 266 ? 0 : 6;
    const psRange = sourceDistance + card + 10;
    return [
      ['1W','tomahawk',1,7,psRange,'legacy-toma-1w',sourceDistance],
      ['2W','tomahawk',1,7,psRange-20,'legacy-toma-2w',sourceDistance],
      ['3W','tomahawk',1,7,psRange-40,'legacy-toma-3w',sourceDistance],
      ['1W','double-tomahawk',2,7,psRange+10,'legacy-double-toma',sourceDistance],
      ['1W','spike',1,7,psRange,'legacy-spike',sourceDistance],
    ];
  }),
  ...[266,276,280,286].flatMap(distance => [
    ['1W','dunk',0,11,distance,'legacy-dunk-s11'],
    ['1W','dunk',0,30,distance,'legacy-dunk-s30'],
  ]),
].map(([club,shot,ps,spin,distance,id,sourceDistance]) => ({club,shot,ps,spin,distance,id,sourceDistance}));

// Index tail/head columns both take the acute angle. The head branch
// reverses the longitudinal cosine term itself.
export function excelWind(direction) {
  const bearing = ((direction % 360) + 360) % 360;
  const half = bearing % 180;
  return {side: bearing > 90 && bearing < 270 ? 'head' : 'tail',
    angle: Math.min(half, 180 - half), crosswind: half === 90,
    lateral: half === 0 ? null : bearing < 180 ? 'right' : 'left'};
}

export function candidates({club,shot,ps,spin}) {
  return profiles.filter(p => p.club === club && p.shot === shot && p.ps === ps &&
    (spin == null || p.spin === spin));
}

// Spin Group is a formula selector, not the character's actual Spin.
export function resolveSpinGroup(choice) {
  const family = candidates({...choice,spin:null});
  const groups = [...new Set(family.map(p=>p.spin))];
  const reset = choice.spin != null && !groups.includes(choice.spin);
  return {choice:{...choice,spin:reset || choice.spin == null ? null : choice.spin},groups,reset,
    requested:choice.spin ?? null,
    reason:reset ? `Spin Group ${choice.spin} ไม่รองรับ ${choice.club} / ${choice.shot} / PS${choice.ps} · ใช้ Auto` : null};
}

export function supportedPowerShots({club,shot}) {
  return [...new Set(profiles.filter(p=>p.club===club&&p.shot===shot).map(p=>p.ps))].sort();
}

export const RELEASE_MAX_SPIN = 21;
export function actualSpinLimit(profile = {}) {
  return Number.isInteger(profile.maxSpin) && profile.maxSpin>=0
    ? Math.min(RELEASE_MAX_SPIN,profile.maxSpin) : RELEASE_MAX_SPIN;
}

export function selectShot(models, choice, direction) {
  const list = candidates(choice);
  if (!list.length) return {reason:'ไม่มีสูตรสำหรับไม้ ท่าตี Power Shot และกลุ่ม Spin ที่เลือก'};
  const profile = list.find(p => p.distance === choice.distance);
  if (!profile) return {reason:'ระยะไม้ที่สูตรรองรับ: ' + [...new Set(list.map(p => p.distance))].join(' / ') + 'y'};
  const wind = excelWind(direction);
  const model = models.find(m => m.id === profile.id + '-' + wind.side);
  return model ? {model,profile,wind} : {reason:'ไม่มีสูตรสำหรับฝั่งลมที่เลือก'};
}
