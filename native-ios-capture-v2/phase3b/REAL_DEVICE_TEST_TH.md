# รับเครื่องจริงหลัง Sideloadly — ยังไม่เริ่มทดสอบบน iPhone

เป้าหมาย: iPhone 15 Pro Max / iOS 27.3, Windows 11, Sideloadly v0.80.0 แบบฟรี Native Source 1fb38cc / Packaging 95646c7 / Calculator V6.0.6

## Smoke test ก่อนทดสอบ 30 ครั้ง

1. จด hash ของ IPA ก่อน sign, app version/build, iOS, Sideloadly version และ Bundle ID ที่ติดตั้งจริง เก็บข้อมูล account/certificate ส่วนตัว ไม่แนบ GitHub
2. เปิดแอป Native ครั้งแรก รอเว็บภายในเครื่องพร้อม ตรวจ Caliper/Power/Spin/Aim/PB/HWI จาก input เดียวกับเว็บ V6.0.6 โดยไม่แก้สูตรหรือหน่วยเพื่อให้ตรง
3. เปิด Shortcuts สร้าง **XLab Native Capture**:
   - Take Screenshot
   - Screenshot → XLab Calculator (action ของ XLab)
   - ช่อง Screenshot ต้องต่อ Magic Variable จาก Take Screenshot โดยตรง
4. ไม่ใส่ Copy to Clipboard/Open URL/Open App/Choose File ใน Native Shortcut App Intent เป็น foreground อยู่แล้ว
5. ถ้าไม่พบ action ให้เปิด XLab ก่อน รอสักครู่/เปิด Shortcuts ใหม่ ตรวจ installation/profile/metadata ไม่ล้างข้อมูลหรือสร้าง entitlement ที่ไม่รองรับเพื่อบังคับให้ผ่าน
6. ผูก Settings → Action Button → Shortcut → XLab Native Capture แล้วกดค้างจากหน้าจอเกมที่ผู้ใช้เปิดเอง อนุญาต first-run prompts ตามที่ iOS แสดง
7. ตรวจภาพล่าสุดเข้า app โดยไม่เลือกไฟล์/วางเพิ่ม ทำซ้ำอย่างน้อย 2 ครั้ง ตรวจไม่มีหน้าต่างใหม่หรือหน้าเว็บ reload ทุกภาพ

การมี App Intent metadata ใน IPA เป็นเพียง structural check การปรากฏใน Shortcuts/ทำงานหลัง self-sign ต้องยืนยันจริง

## แผน 30 ภาพจริง

ใช้ [แผนเดิม](../phase3a/REAL_CAPTURE_TEST_PLAN_TH.md) และ [แบบฟอร์มว่าง 30 แถว](../phase3a/capture-30-template.csv) แต่เปลี่ยนวิธีติดตั้งจาก TestFlight เป็น Sideloadly/AltStore บัญชีฟรีตามเอกสารรอบนี้ ไม่สมัคร TestFlight

- 01–05: cold/warm launch และภาพรอ
- 06–15: รับภาพต่อเนื่อง สลับข้อมูล/มุมลม/ไม้ตามภาพจริง รอภาพก่อนหน้าจบก่อนกดถัดไป
- 16–20: orientation/ขนาดภาพและแก้ค่า manual
- 21–25: OCR, Wind Angle และ Ball Tilt ทั้งกรณีชัดเจน/อ่านไม่พอ ตรวจ confidence/crop/ไม่ใช้ค่าเก่า
- 26–30: foreground/background/offline/relaunch และ Profile/History

ทุกภาพต้องมี reference จริงสำหรับช่องที่วัด หากมุมลม/เส้นเขียวไม่มี reference เพียงพอให้ UNKNOWN ไม่เดา 0° และไม่ถือว่าอ่านสำเร็จ ตรวจ source Calculator 144/144 แยกจากความแม่นยำยิงในเกม

ตรวจว่าค่าชดเชย Ball Tilt ยังคงแยกจาก Caliper/Aim/PB หลัก ค่าที่เป็น Experimental ยังต้องมีป้ายเดิม เปรียบเทียบทั้ง inputs, PS/card, Lie/Slope, resolution และ Spin เหมือนกันก่อนเทียบผลกับเว็บ

## รักษาข้อมูลและ refresh

ก่อน/หลังทดสอบบันทึกจำนวน Profile/History/Library และตรวจรายการเดิม ปิดเปิด app, Import JSON ซ้ำแบบ Merge, Export backup และทดสอบ automatic/manual refresh โดยใช้บัญชี/Bundle ID เดิม ห้าม Delete App/Clear Data

fallback เลือกไฟล์/Clipboard ทดสอบเพิ่มต่างหากนอก 30 Native captures รวมถึง permission prompts จริง ไม่ใช้จำนวน PNG จำลองของ Phase 2 แทนผลนี้

สถานะปัจจุบัน: **ติดตั้งจริง 0 เครื่อง, ภาพจริง 0/30, Sideloadly/Auto Refresh/App Intent/Action Button บน iOS 27.3 ยังไม่ผ่านการยืนยัน** ตัว IPA พร้อมให้ผู้ใช้เริ่มทดลองโดยไม่มีค่าใช้จ่าย ไม่ได้อ้างว่าใช้ได้จริงครบ flow แล้ว
