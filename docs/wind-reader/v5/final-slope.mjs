// Empirical candidate supplied by player community (2026-12-21).
// Right is positive; the shot drifts downhill, correction is uphill.
// NOT the workbook's B5 Slope.PX; units here are degrees and game yards.
const K = Object.freeze({'1W':0.31,'2W':0.30,'3W':0.30});
const EXP = Math.log(0.63)/Math.log(0.90);
export function finalSlopeCorrection({club,shot,ps,fullRange,powerPercent,tiltDegrees,legacySlope=0,currentSideYards=null,measuredCorrectionYards=null}) {
  const fail=reason=>({status:'unsupported',reason});
  if (!Number.isFinite(legacySlope)||legacySlope!==0) return fail('ตั้ง Slope เดิมเป็น 0 ก่อน เพื่อไม่ชดเชยซ้ำ');
  if (!Number.isFinite(tiltDegrees)||Math.abs(tiltDegrees)>=90) return fail('กรอกองศาเอียงจริงระหว่าง −90° ถึง +90° (ไม่รวมปลายช่วง)');
  if (currentSideYards!==null&&!Number.isFinite(currentSideYards)) return fail('ระยะด้านข้างเดิมต้องเป็นตัวเลข');
  if (tiltDegrees===0) return {status:'estimated',correctionYards:0,driftYards:0,finalSideYards:currentSideYards,notes:['พื้นราบ: ไม่เพิ่มค่าชดเชย']};
  // Only a user-supplied distance, in yards, can bypass a missing
  // empirical coefficient. The tilt sign still decides the uphill side.
  if (measuredCorrectionYards!==null) {
    if (!Number.isFinite(measuredCorrectionYards)||measuredCorrectionYards<0) {
      return fail('ระยะชดเชยที่วัดเองต้องเป็นขนาด 0y ขึ้นไป');
    }
    const correctionYards=measuredCorrectionYards===0 ? 0 : -Math.sign(tiltDegrees)*measuredCorrectionYards;
    return {status:'manual',driftYards:-correctionYards,correctionYards,
      finalSideYards:currentSideYards===null?null:currentSideYards+correctionYards,
      notes:['ใช้ระยะที่ผู้ใช้กรอกสำหรับช็อตนี้ · ไม่ได้คำนวณจากสัมประสิทธิ์ลูกเอียง']};
  }
  // Two reported integer Spins shared one 1W Tomahawk PS1 setup.
  // This is a separate lateral estimate, not the Dunk power curve.
  if (club==='1W' && shot==='tomahawk' && ps===1 && fullRange===338) {
    const driftYards=tiltDegrees*0.93;
    const correctionYards=-driftYards;
    return {status:'experimental',driftYards,correctionYards,
      finalSideYards:currentSideYards===null?null:currentSideYards+correctionYards,
      notes:['Experimental · 0.93y/° เฉพาะ 1W 338y Tomahawk PS1',
        'ผลยิงอ้างอิงจากชุดเดียว · ยังไม่ยืนยันผลของ Power หรือ Spin นอกชุดทดสอบ']};
  }
  if (Object.hasOwn(K,club) && shot==='tomahawk' && ps===1) {
    return fail('ยังไม่มีสูตรองศาลูกเอียงสำหรับไม้และระยะ Tomahawk PS1 นี้ · กรอกระยะที่วัดเองได้');
  }
  if (!Object.hasOwn(K,club)||!['normal','dunk'].includes(shot)) return fail('ยังไม่มีสูตรองศาลูกเอียงสำหรับไม้หรือท่านี้ · กรอกระยะที่วัดเองได้ในรายละเอียด');
  if (![0,1,2].includes(ps)||!Number.isFinite(fullRange)||fullRange<=0||!Number.isFinite(powerPercent)||powerPercent<=0||powerPercent>100) return fail('ต้องมีระยะไม้เต็มหลอดและแรงตี 0–100% จากผลคำนวณ');
  const powerFactor=(powerPercent/100)**EXP;
  const driftYards=tiltDegrees*(fullRange/100)*K[club]*powerFactor;
  const correctionYards=-driftYards;
  const notes=['สูตรประมาณจากข้อมูลสมาชิก ยังไม่ยืนยันกับช็อตจริงของ XLab'];
  if (powerPercent!==100&&powerPercent!==90) notes.push(powerPercent<90?'แรงตีต่ำกว่า 90%: ประมาณนอกจุดอ้างอิง':'แรงตีระหว่าง 90–100%: ประมาณจากเส้นโค้งสมมติ');
  if (club!=='1W') notes.push('2W/3W ใช้ K≈0.30 และสมมติรูปแบบแรงตีเดียวกับ 1W');
  if (ps!==0) notes.push('Power Shot: สมมติใช้ระยะเต็มหลอดรวม PS; ยังไม่ได้ยืนยัน');
  if (shot==='dunk') notes.push('Dunk: ยังไม่ยืนยันการใช้กับ Spin เฉพาะ');
  return {status:'estimated',driftYards,correctionYards,finalSideYards:currentSideYards===null?null:currentSideYards+correctionYards,powerFactor,notes};
}
