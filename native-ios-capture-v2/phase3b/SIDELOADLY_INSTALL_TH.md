# ติดตั้ง XLab ด้วย Sideloadly บน Windows 11 — งบ 0 บาท

สิ่งที่ทดสอบแล้ว: IPA structure/source/ARM64/metadata ส่วนการติดตั้งบน Windows/iPhone ของผู้ใช้ยังไม่ได้ทำ คู่มือนี้ไม่ขอให้ส่งบัญชีหรือรหัสผ่านมาทางแชต

## 1. สำรองและตรวจไฟล์

1. Export Profile/History/Library ที่มีอยู่จาก browser/app เดิม เก็บไว้ส่วนตัว อย่าลบข้อมูลเพื่อเริ่มใหม่
2. ดาวน์โหลด GitHub Artifact `XLab-free-install-unsigned-IPA` แล้ว Extract ZIP ลงโฟลเดอร์บน Windows
3. ต้องเห็น **XLab.ipa**, **XLab.ipa.sha256**, **IPA-VERIFICATION.json** อย่าโหลด outer ZIP ลง Sideloadly
4. เปิด PowerShell ในโฟลเดอร์นั้นแล้วตรวจ:

```powershell
Get-FileHash .\XLab.ipa -Algorithm SHA256
Get-Content .\XLab.ipa.sha256
```

ค่า hex ต้องตรงกัน ไม่สนตัวพิมพ์เล็ก/ใหญ่ ถ้าไม่ตรงให้ดาวน์โหลดใหม่ก่อนทำต่อ ค่า hash นี้เป็นของไฟล์ unsigned ก่อน Sideloadly เพิ่ม signature/profile

## 2. ติดตั้ง Sideloadly/Apple drivers

1. เปิด [sideloadly.io](https://sideloadly.io/) โดยตรง เลือก Windows 64-bit สำหรับ Windows 11 x64 ตรวจว่ารุ่นเป็น v0.80.0 หรือ stable ใหม่กว่าที่ระบุรองรับ iOS ที่ใช้
2. ตามคำแนะนำ Windows ของ Sideloadly ปัจจุบัน ใช้ **iTunes และ iCloud รุ่นเว็บ** ที่ลิงก์จากเว็บไซต์ Sideloadly อย่าสับสนกับคู่มือ AltStore ซึ่งปัจจุบันระบุ iTunes Microsoft Store และไม่ต้อง iCloud
3. หากต้องเปลี่ยนแพ็กเกจ iTunes/iCloud เดิม ให้สำรองข้อมูล/backup บน PC ก่อน ไม่ลบ backup, รูปภาพ หรือข้อมูล iPhone และไม่กด reset เครื่อง หากยังไม่พร้อมให้หยุดเฉพาะขั้น driver แล้วใช้ทางสำรองตามคู่มือที่ตรงกัน
4. ติดตั้งโปรแกรมจากแหล่งผู้พัฒนา/Apple และเปิดใหม่ตามที่ installer ขอ ไม่ต้องปิด antivirus หรือใช้ไฟล์ DLL จากแหล่งสุ่ม
5. ต่อ iPhone ด้วย USB ปลดล็อก แล้วกด **Trust This Computer** เมื่อ iOS ถาม ตรวจว่า iTunes และ Sideloadly เห็นอุปกรณ์ถูกเครื่อง

เราไม่ได้ติดตั้งหรือเปลี่ยนโปรแกรมบน Windows แทนผู้ใช้ในรอบนี้

## 3. Self-sign ด้วยบัญชีฟรี

1. เปิด Sideloadly เลือก iPhone 15 Pro Max ที่ต่อไว้
2. ลาก **XLab.ipa** ลงช่อง IPA
3. ใช้ installation/signing mode มาตรฐาน **Apple ID Sideload** ไม่เลือก paid developer features
4. ใส่ Apple Account ของตนเองใน Sideloadly บน Windows เท่านั้น และยืนยัน 2FA กับ Apple เมื่อถาม ไม่ใส่ข้อมูลเหล่านี้ใน GitHub Secrets/Actions/issue/chat
5. คง Bundle ID เดิม `com.zilswe.xlab.capture`, app name และ minimum iOS เดิม ไม่เปิด Change Bundle ID/duplicate install, tweak injection, JIT, Remove Restrictions, spoofing หรือแก้ไฟล์ app เพื่อบังคับ compatibility
6. ใช้การยืนยัน Apple ตามโหมดปกติที่ผู้พัฒนารองรับ ไม่ใช้การ bypass authentication หากเครื่องมือขอ helper สำหรับ Apple drivers ให้ตรวจว่าเป็นจากผู้พัฒนาโดยตรง
7. เปิดตัวเลือก **Automatic Refresh** สำหรับ XLab ตาม UI รุ่นที่ใช้ แล้วเริ่ม sideload
8. ถ้าถามให้ revoke certificate ที่สร้างจากแอป/คอมพิวเตอร์อื่น ให้หยุดก่อน อย่ากดยอมรับแบบสุ่ม เพราะอาจทำให้แอป sideload อื่นเปิดไม่ได้
9. รอจนติดตั้งสำเร็จ หากต้องใช้ unique Bundle ID ที่ Sideloadly กำหนดอัตโนมัติ ให้บันทึก ID ที่ติดตั้งจริงไว้ส่วนตัว และใช้ตัวเดิมทุกครั้ง ห้ามแก้ ID สลับไปมาเพื่อแก้ error

บัญชีฟรีมีเพดานแอป/อายุ provisioning ถ้า slot เต็ม **อย่าลบหรือ deactivate แอปที่มีข้อมูลเพื่อให้ผ่าน** ให้ตรวจรายการและสำรองก่อน ไม่มีการซื้อ Developer Program หรือ Patreon ในขั้นตอนนี้

## 4. Trust และ Developer Mode

1. บน iPhone ไป **Settings → General → VPN & Device Management** ชื่อเมนูอาจต่างเล็กน้อยตามภาษา/iOS
2. Trust developer profile ที่ตรงกับบัญชีตนเอง ไม่ใช่ profile จากบุคคลอื่น
3. ไป **Settings → Privacy & Security → Developer Mode** เปิดสวิตช์ แล้ว restart/ยืนยันตามข้อความของ iOS อาจต้องใส่รหัสปลดล็อกเครื่อง
4. เปิด **XLab Native Capture** หนึ่งครั้ง รอหน้า Calculator พร้อม ตรวจว่าไม่มีหน้าเลือกไฟล์บังคับก่อนใช้
5. การติดตั้งด้วย TestFlight ไม่อยู่ในขั้นตอนนี้ และไม่ต้องสมัครสมาชิกเสียเงิน

หากไม่พบ Developer Mode ให้ตรวจว่าสิ่งที่ sideload ถูกติดตั้ง/ตรวจพบจริงก่อน อย่าใช้ Jailbreak หรือวิธีลบข้อจำกัดอุปกรณ์

## 5. Auto Refresh ก่อนครบ 7 วัน

1. ตรวจว่า XLab ถูก enroll ใน Automatic Refresh ของ Sideloadly หลังติดตั้งสำเร็จ และ Sideloadly Daemon ทำงานอยู่
2. อนุญาตให้ daemon เริ่มพร้อม Windows ตามตัวเลือกที่ผู้ใช้ยอมรับ ถ้า daemon ไม่ทำงานก็ refresh อัตโนมัติไม่ได้
3. เริ่มจาก USB ให้สำเร็จก่อน ถ้าต้องการ Wi-Fi ให้ pair/enable Wi-Fi sync ตาม iTunes และให้ iPhone/PC อยู่เครือข่ายเดียวกัน Windows อาจต้องมี Bonjour ตาม FAQ
4. เปิด PC และเชื่อม iPhone ผ่าน USB หรือ Wi-Fi เป็นระยะ **ก่อนหมด 7 วัน** ให้ daemon ตรวจพบและ refresh ตรวจวันหมดอายุ/ผลล่าสุดใน daemon จริง ไม่ถือว่าตั้งสวิตช์แล้วจะต่ออายุได้เมื่อ PC ปิดตลอด
5. ทดสอบ refresh หนึ่งครั้งก่อนรอครบสัปดาห์ แล้วเปิด XLab ตรวจ Profile/History อีกครั้ง
6. อัปเดต IPA ในอนาคตโดยใช้ **Apple Account เดิม + Bundle ID ที่ติดตั้งจริงเดิม** และเปิด Automatic Refresh เหมือนเดิม ไม่ uninstall แอปก่อนอัปเดต
7. ถ้าหมดอายุจนเปิดไม่ได้ ให้ self-sign ทับแอปเดิมด้วยข้อมูลเดิม และตรวจ backup; ห้าม Delete App/Clear Data เป็นขั้นแก้แรก

การตั้ง/ทดสอบ Auto Refresh บน Windows และ iOS 27.3 ยังต้องทำจริง ไม่มีการรับประกันต่ออายุหากคอมพิวเตอร์/อุปกรณ์ไม่เชื่อมต่อ

## 6. Native Shortcut และการรับภาพ

ทำตาม [แผนทดสอบและ Shortcut Native](REAL_DEVICE_TEST_TH.md) โดยใช้ `Take Screenshot → Screenshot → XLab Calculator` ต่อ output ภาพโดยตรง ไม่ใช้ Clipboard/Open URL/Open App เพิ่มสำหรับ Native

Chrome/Safari และ Native เป็นคนละ sandbox ถ้า Native ยังว่างไม่ได้แปลว่าข้อมูลเว็บถูกลบ Import JSON ที่รองรับแบบ Merge ด้วยตนเองหลัง Export สำรอง ถ้าค่าบางอย่างไม่มีในไฟล์ ให้กรอกจากข้อมูลจริงเท่านั้น

## 7. AltStore Classic เป็นทางสำรอง

1. ถ้า Sideloadly ใช้ไม่ได้ ให้เก็บ error แบบปิดบัง Apple ID/UDID/ข้อมูลส่วนตัวก่อน ไม่ส่ง raw logs/บัญชีมาทาง GitHub
2. ใช้ [AltServer Windows จาก AltStore](https://altstore.io/) และ [คู่มือ Windows ล่าสุด](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows) โดยใช้บัญชีฟรี ไม่สมัคร Patreon/Remote paid service
3. คู่มือ AltStore ที่ตรวจระบุ **iTunes Microsoft Store** และ **ไม่ต้อง iCloud** จึงต้องจัดการ driver ตามวิธีนี้ อย่าผสมขั้นตอนกับ Sideloadly แบบสุ่ม
4. ต่อ USB/pair/trust จากนั้นเลือก Install AltStore ใน AltServer ใส่บัญชีบน Windows ของตนเองเท่านั้น เปิด Developer Mode/Trust ตามที่ iOS ขอ
5. ใน AltStore Classic ไป My Apps → ปุ่มเพิ่ม IPA → เลือก XLab.ipa จาก Files แล้วรอ self-sign/install ด้วย AltServer
6. ตรวจจำนวน sideloaded apps ก่อน AltStore เองก็เป็นแอปหนึ่งในระบบนี้ ห้ามลบข้อมูลเดิมเพื่อทำให้มี slot
7. เปิด AltServer บน Windows และให้อุปกรณ์เชื่อมต่อเพื่อ Refresh All ก่อนครบ 7 วัน รักษาบัญชี/Bundle ID ให้คงเดิม
8. เมื่อเปลี่ยนเครื่องมือ signing อาจเกิดการจัดการ certificate/ID ใหม่ ให้ Export ข้อมูลก่อน ห้าม uninstall Native เดิมเพื่อทดลองใหม่โดยไม่มี backup

AltStore fallback ยังไม่ได้ทดสอบบน iPhone iOS 27.3 ของผู้ใช้ ถ้าทั้งสองวิธีมีปัญหาให้ใช้เว็บเดิมต่อระหว่างแก้เฉพาะการติดตั้ง ไม่ซื้อบริการและไม่แก้สูตร/OCR เพื่อแก้ signing

อ้างอิง: [Sideloadly](https://sideloadly.io/), [FAQ](https://sideloadly.io/faq), [Changelog](https://sideloadly.io/changelog), [AltStore Windows](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows)
