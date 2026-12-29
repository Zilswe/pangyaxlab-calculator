import {DEFAULT_PLAYER} from './native-flight.mjs';

// The V6 club row describes a PS-only card, unlike SuperSS's normal card field.
// Use it only when no native character profile exists and the full range agrees.
export function shotPlayer(input,nativeProfile,hasNativeProfile) {
  const profile={...DEFAULT_PLAYER,...nativeProfile};
  const row=input.activeClubProfile;
  if (!hasNativeProfile && input.ps===1 && row && [row.base,row.card,row.ps1].every(Number.isFinite) &&
      row.card>=0 && row.ps1>=10 && Math.abs(input.range-(row.base+row.card+row.ps1))<=.01) {
    profile.psCard=row.card;
    profile.psAuxpart=row.ps1-10;
  }
  if (Number.isInteger(input.maxSpin) && input.maxSpin>=0) profile.maxSpin=Math.min(profile.maxSpin,input.maxSpin);
  return profile;
}
