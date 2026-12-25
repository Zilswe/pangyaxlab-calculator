# แผนรับภาพจริง 30 ครั้ง — ยังไม่ดำเนินการ

อุปกรณ์: iPhone 15 Pro Max / iOS 27.3 ของผู้ใช้ หลังอนุมัติ Phase 3B และมี signed TestFlight build เท่านั้น

`capture-30-template.csv` เป็นแบบฟอร์มว่าง ไม่ใช่ Shot History/ผลยิงจริง/Training Data ค่าเริ่มต้นทุกแถวเป็น PENDING จำนวนที่ทดสอบเครื่องจริงใน Phase 3A คือ **0/30** ไม่รวม PNG จำลองของ Phase 2

## ก่อนทดสอบ

- บันทึก iOS version, app version/build, Bundle ID, native source `1fb38cc`, Calculator V6.0.6 source และ CI run
- Export Profile/History/Special Shot Library ไปยัง Files ส่วนตัว จดจำนวน/ข้อมูลสำคัญก่อนทดสอบ ห้ามแนบ backup หรือ screenshots ส่วนตัวลง public CI/repository
- ภาพอ้างอิงแต่ละภาพต้องมาจากเกมจริง ผู้ใช้เปลี่ยนเงื่อนไขในเกมเอง ไม่มี automation ควบคุมเกม ไม่มี overlay/อ่าน memory
- จด ground truth ที่เห็นจริง: Distance, signed Height, Wind, Club, displayed range และ PS ที่เห็น หากไม่เห็นให้ UNKNOWN
- Wind Angle ต้องมี reference อิสระพร้อมช่วงความไม่แน่นอน ไม่ใช้ค่าที่ Reader อ่านมาเป็น expected ของตัวเอง ไม่อ้างว่าผ่าน angle หากอ่านไม่ได้
- Ball Tilt: ตรวจ crop อยู่ในวงลูก แยกเส้นเขียวจาก 100%/จุดน้ำเงิน วัดเส้นจากภาพอ้างอิงอิสระ หากแนวเส้นไม่พอให้ UNKNOWN/manual ไม่เดา 0° คะแนน confidence ไม่ใช่ error tolerance หรือหลักฐานเกมจริง

## ลำดับ 30 ครั้ง

| Capture | สภาพทดสอบ |
|---|---|
| 01–05 | เปิดครั้งแรก/force-quit แล้วรับผ่าน Shortcut สลับ cold start กับการกลับเข้าแอป ตรวจภาพรอและไม่ต้องเลือกไฟล์ |
| 06–15 | warm imports ต่อเนื่อง สลับ 1W/2W/3W, range, wind quadrants และค่าความสูงที่มีในภาพจริง รอผลภาพปัจจุบันก่อนกดครั้งถัดไป |
| 16–20 | เปลี่ยน orientation/ขนาดภาพที่เกิดจริง ตรวจ crop, preview, OCR และ Keyboard/manual sign โดยไม่บังคับเลขที่ภาพไม่แสดง |
| 21–25 | มีภาพที่เส้นเขียว/ลูกศรอ่านได้และอ่านไม่พอ ตรวจ confidence, เหตุผล, crop, manual correction และไม่มีค่าภาพก่อนหน้าปน |
| 26–30 | foreground/background/relaunch รวมโหมด offline ตรวจ Profile/History เดิมไม่ถูกทับ และผลคำนวณยังคงเดิม |

ทุกครั้งใช้ **Action Button → Take Screenshot → XLab IntentFile** จริง รอให้ pipeline ของภาพนั้นจบก่อนเริ่มครั้งต่อไป หากต้องเปลี่ยนกลุ่มเพราะยังไม่มีภาพที่ตรงเงื่อนไข ให้บันทึกสิ่งที่ได้ทดสอบจริง ห้ามสร้างผลแทน

## สิ่งที่บันทึกทุกครั้ง

1. เวลา/หมายเลข capture และภาพที่ได้เป็นภาพปัจจุบันจริง ไม่มี Clipboard/เลือกไฟล์ระหว่างทางหลัง setup
2. preview, crop, OCR รายช่อง/score/error; club และ range ต้องตรงภาพ ไม่มี profile เก่าทับ OCR
3. wind angle/read confidence/reference, ทิศลมและ VF/VB ตาม convention เดิม
4. Ball Tilt/ref/score/correction; ภาพใหม่ต้องล้างค่าของภาพก่อน หากแก้ทิศเล็งให้ยืนยันมุมตามระบบเดิม
5. Caliper, Power%, Spin, raw HWI/PB/Aim และหน่วย/สถานะเดิม เปรียบเทียบกับ V6.0.6 โดยใช้ input, resolution, PS/card, Lie/Slope, Spin Group และ actual Spin เหมือนกันทุกช่อง
6. main Caliper/Aim/PB ไม่ถูกรวม Ball Tilt correction; เปรียบเทียบค่าดิบก่อนปัดด้วย tolerance 1e-9 สำหรับเคสที่เหมือน baseline เดิม ไม่ใช้การยิงลงหลุมเป็น numerical oracle
7. แอปใช้หน้าเดิม ไม่เปิดหน้าต่างเพิ่ม ไม่ Reload Calculator ทุกภาพ; ไม่เปลี่ยน Bundle ID/origin
8. จำนวน/ตัวอย่างข้อมูล Profile, Shot History และ Library ก่อน/หลัง หากผู้ใช้ตั้งใจบันทึกใหม่ให้แยกจำนวนที่เพิ่มโดยเจตนา

## Acceptance

- รับภาพปัจจุบันครบ 30/30 โดยไม่เลือกไฟล์/วางภาพเพิ่มหลัง setup; บันทึก first-run prompts แยก
- ไม่มีภาพ/มุม/ลูกเอียงเก่าปน; ไม่ crash/เปิดหลายหน้าต่าง ไม่มีภาพถูกส่งไป remote endpoint ของแอป
- ช่องที่มี reference ชัดเจนอ่านได้ตามภาพ ช่องที่ไม่พอต้องแสดง unknown/error + manual fallback อย่างถูกต้อง แยกอัตราอ่านสำเร็จออกจากการผ่าน fallback
- ต้องรายงาน numerical angle/tilt error ตาม reference จริง ไม่กำหนดความแม่นยำจาก confidence score และไม่อ้างว่า crop/geometry ผ่านแล้วเท่ากับสเกลเล็งเกมผ่าน
- สูตร/หน่วยเดิมตรง V6.0.6 สำหรับ input เดียวกัน หาก Unsupported เดิมต้องไม่สร้างผลใหม่เพื่อให้ดูผ่าน
- Profile/History/Library ไม่ลด/ไม่เปลี่ยนแถวเดิม Import JSON ซ้ำไม่เพิ่ม ID ซ้ำ ปิดเปิดแอปแล้วข้อมูลยังอยู่

## ทดสอบสำรองเพิ่มเติมนอกจำนวน 30

- เลือกไฟล์จาก Files/Photo picker ที่ระบบให้ได้, Clipboard PNG และ permission prompts บนเครื่องจริง
- Import/Export JSON, duplicate import, existing profile conflict, restart และ TestFlight update โดยไม่ Delete App
- Optional burst: ส่งภาพใหม่ก่อน OCR เก่าจบ ตรวจ latest-wins แยกจากการรับ 30 ครั้งแบบ sequential ไม่แอบนับภาพที่ถูก supersede ว่า OCR สำเร็จ
- ทดสอบ network/offline บนเครื่องจริงแยกจากข้อเท็จจริงที่ source บล็อก remote HTTP/S; ไม่อ้างว่าตรวจ traffic จริงแล้วจาก static audit

ผลทั้งหมดต้องสรุปตามที่วัดจริง หากยังไม่ครบให้รายงานจำนวนที่ทำได้/ไม่ได้ ไม่ยืนยันความแม่นยำในการยิงจากการทดสอบซอฟต์แวร์นี้
