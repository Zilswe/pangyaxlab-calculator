const RAD=Math.PI/180;
const number=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

// Match the two unit conventions in SuperSS checkValidInputSlope/find_power.
// Reject invalid input explicitly, rather than the original UI's zero fallback.
export function parseSuperSSSlope(text) {
  if(typeof text!=='string') return null;
  const parts=text.trim().split(',').map(value=>value.trim());
  if(!parts.every(part=>number.test(part) && Number.isFinite(Number(part)))) return null;
  if(parts.length===1) return {nativeSlope:Number(parts[0])};
  if(parts.length!==3) return null;
  const [x,angle,z]=parts.map(Number);
  if(Math.abs(angle)>360) return null;
  return {nativeSlopeVector:{x,z},nativeSlopeYaw:angle*RAD};
}
