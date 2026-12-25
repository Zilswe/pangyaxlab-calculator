# คู่มือติดตั้ง XLab บน iPhone จาก Windows

> เอกสารประวัติ Phase 3A สำหรับ TestFlight ไม่ใช่เส้นทางปัจจุบัน อนุมัติ Phase 3B ล่าสุดเป็น **Free Installation เท่านั้น** ดู [คู่มือ Sideloadly](../phase3b/SIDELOADLY_INSTALL_TH.md) ไม่เปิด paid workflow

เอกสารเตรียมการเท่านั้น: **ยังไม่มี TestFlight invite/IPA ที่ติดตั้งได้ และยังไม่อนุมัติ Signing**

## หลังอนุมัติ Phase 3B

1. ยืนยัน Bundle ID ถาวร `com.zilswe.xlab.capture` ก่อนติดตั้งครั้งแรก ถ้ายังไม่ว่างกับ Apple ต้องเลือกใหม่ก่อนสร้าง profile
2. ผู้ใช้อนุมัติ Membership/ค่าใช้จ่ายและ Signing จัดการ Apple Developer กับ App Store Connect ผ่านเว็บบน Windows ไม่ต้องมี Mac ส่วนตัว
3. เตรียม Distribution identity, App Store profile และ API key ตาม README ใส่ GitHub Secrets ด้วยตนเอง เปิด environment approval เฉพาะหลังอนุมัติ ห้ามใส่ใน repository/issue/chat
4. จัดเตรียม App Icon, Beta information, Privacy และ Export compliance; ตรวจ SDK ที่ Apple ยอมรับ ณ วัน upload อีกครั้ง
5. หลังอนุมัติจึงเปิด Signing workflow โดยใช้ unique build number Workflow build/sign/upload บน standard macOS CI; ไม่มีการ deploy เว็บไซต์
6. ตรวจ Build processing และสถานะ TestFlight ใน App Store Connect การ upload สำเร็จยังไม่ได้แปลว่าเปิดติดตั้งได้ทันที
7. เพิ่มบัญชีเจ้าของเป็น Internal Tester ที่มีสิทธิ์ใน App Store Connect ก่อน ถ้าทดสอบ External อาจต้อง TestFlight App Review
8. บน iPhone ติดตั้ง TestFlight ของ Apple จาก App Store แล้วรับคำเชิญของ build ที่ตรวจสอบ source/Bundle ID ตรงกัน
9. กด Install เปิด XLab ครั้งแรก รอ Calculator พร้อม ตรวจเวอร์ชัน 0.3.0/build ที่ทดสอบ ดูข้อมูล Source จาก CI report คู่กัน

TestFlight เป็นทางทดสอบ ไม่ต้องเปิด Developer Mode เพียงเพราะใช้ TestFlight; หากเลือก Development/self-sign แทนอาจต้องเปิด Developer Mode/Trust ตามวิธีนั้น ห้ามทำตามคำสั่งให้ปิดระบบป้องกันเครื่องโดยไม่ทราบเหตุผล

## ย้ายข้อมูลโดยไม่ทับประวัติ

1. เปิดเว็บไซต์เดิมใน Safari แล้ว Export JSON ที่ต้องการไปยัง Files เก็บสำเนาส่วนตัวไว้ ไม่ส่งขึ้น GitHub
2. เปิด XLab Native แล้วกด **Import JSON** เลือกไฟล์จาก Files ระบบใช้ Merge ไม่ทับค่า scalar เดิมเมื่อชนกัน
3. ตรวจจำนวน Shot History / Special Shot Library, Profile ของแต่ละไม้, Notes และรายการตัวอย่างก่อน/หลัง Import
4. Import ไฟล์เดิมซ้ำหนึ่งครั้งเพื่อตรวจว่า ID เดิมไม่เพิ่มจำนวนซ้ำ ข้อมูลที่ไม่มีในไฟล์จะไม่ถูกสร้างขึ้นเอง
5. กด **Export JSON** จากแอปเพื่อสำรอง native data ก่อนทดสอบและก่อนอัปเดตแต่ละครั้ง
6. ปิดเปิดแอป ตรวจว่าค่าเดิมยังอยู่ ห้าม Delete App หรือ Clear Website Data เพื่อแก้ปัญหา

เว็บไซต์เดิมอาจแยก Export หลายรูปแบบ แปลงเฉพาะรูปแบบที่ Phase 2 รองรับ: Native wrapper, Shot History, Special Shot Library และ Smart Input History หากไม่มี export profile ในไฟล์เดิม ให้กรอก/ย้ายจากข้อมูลที่มีจริงเท่านั้น ห้ามเดา profile ที่หายไป

เลือก **On My iPhone** หากต้องการเก็บ backup ในเครื่องเท่านั้น ถ้าเลือก iCloud Drive ไฟล์จะ sync ตามการตั้งค่าที่ผู้ใช้เลือก แอปไม่ได้ส่งภาพไปยังเซิร์ฟเวอร์ของผู้พัฒนา

## สร้าง Shortcut แบบไม่ใช้ Clipboard

1. เปิด **Shortcuts** → สร้าง Shortcut ใหม่ ชื่อ **XLab Capture**
2. เพิ่ม **Take Screenshot** เป็น action แรก
3. เพิ่ม action ของ XLab ชื่อ **Screenshot → XLab Calculator**
4. ที่ช่อง **Screenshot** เลือก Magic Variable ที่เป็นผลจาก **Take Screenshot** โดยตรง ไม่เลือก Clipboard, Ask Each Time หรือไฟล์เก่า
5. ไม่ต้องเพิ่ม Copy to Clipboard, Open URL, Choose File หรือ Open App อีก แอปเปิดผ่าน foreground App Intent อยู่แล้ว
6. ลองกด Shortcut หนึ่งครั้ง อนุญาตเฉพาะคำขอที่ iOS แสดงจริง การตั้งค่าครั้งแรก/เครื่องล็อกอาจต้องยืนยันหรือปลดล็อก
7. ไป **Settings → Action Button → Shortcut → เลือก XLab Capture**
8. เปิดเกมด้วยตนเอง จัดหน้าจอที่ต้องการแล้ว **กดปุ่ม Action ค้าง** หนึ่งครั้ง ตาม gesture ของ iOS รอแอปแสดงภาพ/ผล ไม่ใช่กดแตะสั้นเพื่อรับประกันการทำงาน

เป้าหมายหลัง setup คือกดหนึ่งครั้งโดยไม่เลือกไฟล์/วางภาพเพิ่ม แต่ต้องทดสอบจริงบน iOS 27.3 ก่อนยืนยันว่าได้ครบ การอนุญาตครั้งแรกไม่ถือว่าเป็น zero-tap setup

## หากใช้งานผิดปกติ

- ไม่พบ action XLab: เปิดแอปครั้งแรกก่อน แล้วกลับมาค้นชื่อ action ใน Shortcuts ตรวจว่าเป็น build ใหม่ถูก Bundle ID
- รับภาพเก่า: ตรวจ Magic Variable ว่าต่อกับ Take Screenshot ครั้งปัจจุบัน ไม่ใช้ Clipboard/Select Photos/ไฟล์คงที่
- อ่านบางช่องไม่ได้: ดูเหตุผล/ภาพ crop และแก้เฉพาะช่องนั้น ไม่ใส่ค่า 0 เพื่อบังคับให้ผ่าน
- Ball Tilt ไม่มั่นใจ: ตรวจแนวเส้น/คะแนนและกรอกมุมเอง ค่าชดเชยต้องแยกจาก Caliper/Aim/PB หลักตาม V6.0.6
- ต้องส่งภาพก่อนหน้าเอง: ใช้ปุ่มเลือกไฟล์หรือ Clipboard เดิมเป็น fallback ตามสิทธิ์ที่ iOS อนุญาต ไม่อ้างว่าทดสอบ permission สำเร็จจนกว่าจะลองจริง
- ไม่ล้างประวัติ ไม่ลบแอป ถ้ามีปัญหาให้ Export JSON ส่วนตัวก่อนตรวจสอบ

## การอัปเดต

ติดตั้ง build ใหม่ด้วย TestFlight ทับ Bundle ID เดิม ห้ามเปลี่ยน Team/Bundle ID โดยไม่มีแผนย้ายข้อมูล Beta มีอายุไม่เกิน 90 วัน ควร Export ข้อมูลและอัปเดต build ใหม่ก่อนหมดอายุ

อ้างอิง [Apple: ตั้งค่า Action Button](https://support.apple.com/guide/iphone/use-and-customize-the-action-button-iphe89d61d66/ios) และ [Apple: TestFlight](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)
