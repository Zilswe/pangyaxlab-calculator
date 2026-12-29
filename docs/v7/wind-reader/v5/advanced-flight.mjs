import {simulate as normalFlight} from '../../physics.mjs';
import {Vector3D, Ball, Club, Wind, QuadTree, CLUB_INFO, SHOT_TYPE, getPowerShotFactory} from './vendor/superss-flight.mjs';

export const SHOTS = ['dunk', 'tomahawk', 'spike'];
export const WOODS = ['1W', '2W', '3W'];

// The input range is already effectiveDistance. Native PS factory is removed
// from inferred equipment here because Club.getPower/getRange adds it again.
// PS rotation uses only equipment plus card, excluding the native PS factory.
export function simulateAdvanced(input, fraction, aim = 0, record = false) {
  if (input.shot === 'dunk') {
    const factory = getPowerShotFactory(input.ps);
    // Normal integration and coefficients match the pinned source. Keep the
    // equipment contribution distinct from the source Power Shot factory.
    return normalFlight({...input, range:input.range - factory, powerShot:factory}, fraction, aim, record);
  }
  const club = new Club();
  club.init(CLUB_INFO['_' + input.club]);
  const ball = new Ball();
  ball.slope = new Vector3D(-input.slope * 0.00875, 1, 0);
  const wind = new Wind();
  wind.wind = input.wind;
  wind.degree = input.angle;
  const tree = new QuadTree();
  const bonus = input.range - club.power_base - getPowerShotFactory(input.ps);
  tree.initShot(ball, club, wind, {
    position:new Vector3D(0, 0, 0), distance:input.distance,
    percentShot:fraction, ground:input.ground, mira_rad:aim, slope_mira_rad:0,
    shot:SHOT_TYPE[input.shot.toUpperCase()], ps:input.ps, spin:input.spin / 30, curva:0,
    power:{pwr:15, options:{auxpart:bonus, mascot:0, card:0, ps_card:0, total:() => bonus}},
  });
  const plane = input.elevation * 1.094 * 3.2;
  const path = record ? [{x:0, y:0, z:0}] : undefined;
  for (let step = 1; step <= 3000; step++) {
    const previous = ball.position.clone();
    tree.ballProcess(0.02);
    const position = ball.position;
    if (![position.x, position.y, position.z].every(Number.isFinite)) return null;
    if (position.y < previous.y && previous.y >= plane && position.y <= plane) {
      const ratio = (plane - previous.y) / (position.y - previous.y);
      const landing = {x:previous.x + ratio * (position.x - previous.x), y:plane,
        z:previous.z + ratio * (position.z - previous.z)};
      if (path) path.push(landing);
      return {...landing, time:(step - 1 + ratio) * 0.02, path};
    }
    if (path && step % 4 === 0) path.push({x:position.x, y:position.y, z:position.z});
  }
  return null;
}
