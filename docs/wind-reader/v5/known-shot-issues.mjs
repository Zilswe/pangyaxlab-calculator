// Minimal release advisory requested by the user. This contains no shot history,
// successful aim, private image, or fitted physical parameter.
const ranges = {'1W':320,'2W':300,'3W':280};
const same = (value, target) => Number.isFinite(value) && Math.abs(value-target)<1e-8;
const normalize = value => String(value??'').toLowerCase().replace(/\s+/g,'');

export function knownShotIssue(input) {
  if (input.shot!=='dunk' || input.ps!==0 || input.spin!=null ||
      !same(input.range,ranges[input.club]) ||
      !same(input.distance,225.48) || !same(input.height,-79.53) ||
      !same(input.wind,3) || !same(input.angle,137.3) ||
      !same(input.lie,100) || !same(input.slope,0) ||
      (input.physicsSlope!=null && input.physicsSlope!==0)) return null;
  const course=normalize(input.course),hole=normalize(input.hole);
  if (course && course!=='chronicle1chaos') return null;
  if (hole && !['2','hole2'].includes(hole)) return null;
  return {
    id:'chronicle-chaos-hole2-dunk-normal-reported-miss',
    source:'ผู้ใช้รายงานว่า Excel ยิงไม่ลง · Chronicle 1 Chaos Hole 2',
    confidence:'user-reported-miss / physics-game-unverified',
    locationConfirmed:Boolean(course&&hole),
    warning:'Actual Spin และ Ball Tilt ของช็อตเดิมยังไม่ทราบ · Physics ยังไม่ยืนยันกับเกมจริง',
  };
}
