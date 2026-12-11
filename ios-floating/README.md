# XLAB Floating Calculator · รุ่นทดลอง iPhone

**สถานะตามกฎที่ตรวจเมื่อ 11 ธันวาคม 2026:** ข้อกำหนด PangyaXlab ห้ามตัวช่วยเล็งหรือคำแนะนำที่แสดงบนเกม และห้ามดึงค่าจากเกมอัตโนมัติ โปรดใช้เครื่องคิดเลขแยกโดยพิมพ์ตัวเลขเองตามเงื่อนไขในข้อกำหนด งาน userscript ลอยนี้เก็บไว้เป็นต้นแบบสำหรับวิจัยและยังไม่ควรใช้กับเกมจริง ดู [รายงานการตรวจ](capture-research/FEASIBILITY.md) และ [ข้อกำหนดผู้พัฒนาเกม](https://pangyaxlab.com/terms/)

ต้นแบบ userscript แสดงเครื่องคำนวณลอยภายในหน้า `https://play.pangyaxlab.com/` เมื่อผู้ใช้ติดตั้งและเปิดส่วนขยาย Userscripts ของ Safari ด้วยตนเอง ใช้ไฟล์ `xlab-floating.user.js` ไฟล์เดียวโดยไม่โหลดไลบรารีจากภายนอก

## ติดตั้งบน iPhone

1. ติดตั้ง [Userscripts](https://apps.apple.com/app/userscripts/id1463298887) ของ quoid จาก App Store ต้องใช้ iOS 15.1 หรือใหม่กว่า เปิดแอปเพื่อเตรียมโฟลเดอร์สคริปต์ ค่าเริ่มต้นสร้างอัตโนมัติในรุ่นใหม่
2. เปิด Settings → Apps → Safari → Extensions หรือ Settings → Safari → Extensions ตามรุ่น iOS เปิด Userscripts และอนุญาตการเข้าถึง `play.pangyaxlab.com`
3. เปิดลิงก์ไฟล์ [xlab-floating.user.js](https://raw.githubusercontent.com/Zilswe/pangyaxlab-calculator/feature/ios-safari-floating-calculator/ios-floating/xlab-floating.user.js) ด้วย Safari จากนั้นเปิดเมนูส่วนขยาย Userscripts และกดติดตั้ง หรือบันทึกไฟล์นามสกุล `.user.js` ลงในโฟลเดอร์สคริปต์ที่แอปตั้งไว้
4. เปิดหรือรีเฟรช [หน้าเกม](https://play.pangyaxlab.com/) ใน Safari และตรวจว่าสคริปต์เปิดใช้งานในส่วนขยาย ลากแถบหัวหน้าต่างเพื่อย้าย กด − เพื่อย่อ กด + เพื่อขยาย และ × เพื่อปิด เมื่อปิดแล้วรีเฟรชหน้าเพื่อเปิดใหม่
5. กรอกข้อมูลด้วยตนเอง ใช้วงวัดลมเพื่ออ่านมุมภาพ หากกดคัดลอก มุมภาพจะถูกใส่ช่องมุม Engine โดยตรงเพื่อให้ตรวจทาน **การแปลงมุมระหว่างภาพกับเกมยังไม่ผ่านการยืนยัน** ให้ผู้ใช้ตรวจทิศและแก้ช่องก่อนคำนวณ

การติดตั้งวิธีนี้ใช้ Windows และ iPhone ได้ ไม่ต้องใช้ Mac หรือ Xcode แอป Userscripts และสิทธิ์ Safari จำเป็นสำหรับวิธีนี้ หากหน้าร้านไม่พร้อมให้บริการในภูมิภาคของคุณต้องเลือกส่วนขยาย userscript ที่รองรับ iOS แทน ขั้นตอนอาจต่างกัน [คู่มือ Userscripts](https://github.com/quoid/userscripts#usage)

## ข้อจำกัดของ Safari และเว็บไซต์

Safari Web Extension ที่พัฒนาเป็นแอปใหม่เองต้องมีโฮสต์แอปและกระบวนการสร้าง/ลงนามฝั่ง Apple โดยทั่วไปใช้ Mac และ Xcode Userscript ผ่านส่วนขยายที่ติดตั้งแล้วเป็นทางเลือกสำหรับทดลองจาก Windows และ iPhone ส่วน bookmarklet ต้องเรียกเองทุกครั้งและพึ่งข้อจำกัด URL/CSP ของหน้าเว็บ จึงเหมาะเพียงงานทดลอง

เว็บไซต์ GitHub Pages แยกโดเมนไม่สามารถวางหน้าต่างทับหน้าเกมเองได้ หน้าเกมมี CSP จำกัด script, `frame-ancestors 'none'` และ `X-Frame-Options: DENY` การฝังหน้าเกมใน iframe จึงถูกจำกัด การทำงานของ userscript จริงขึ้นกับการฉีดสคริปต์ของส่วนขยาย สิทธิ์ Safari และนโยบายของหน้าเกม ยังไม่ได้ทดสอบบนเกมจริงหรือ iPhone จริง

สคริปต์ไม่อ่าน process memory ไม่ควบคุมปุ่มเกม และไม่จำลองการตี หน้าต่างใช้ Shadow DOM และพื้นที่นอกหน้าต่างยังส่งการสัมผัสให้หน้าเว็บ ตำแหน่ง มุมวงวัด และค่าที่กรอกบันทึกใน localStorage เมื่อเบราว์เซอร์อนุญาต การปิดสคริปต์หรือปิดหน้าต่างไม่ได้เปลี่ยนข้อมูลของตัวคำนวณเดิม

## โปรไฟล์และฟิสิกส์

Kooh ใช้ Power 41, Control 34, Accuracy 18, Spin stat 11 และ Curve stat 6 ไม้ 1W ปกติ 281y เมื่อเลือก Power Shot ใช้โบนัสพื้นฐาน +10y และ Lolo SC +8y รวม 299y แยกโบนัสและคำนวณการหมุนจากการ์ดตาม `Club.getPower`, `getPower2`, `getRange` ของ SuperSS-Dev

ระยะ 1W จากสูตรฐานที่ Power 41 คือ 282y ต้นแบบอนุมานส่วนต่าง −1y เป็นโบนัสทั่วไปเพื่อให้ตรงกับระยะปกติ 281y ที่ระบุ รายการอุปกรณ์ที่ทำให้เกิดส่วนต่างยังไม่ได้ยืนยัน ผลคำนวณ Dunk สมมติ Ground 100% และ Ball Slope 0 คำนวณ 1W เท่านั้น ตัวเลือก Tomahawk, Spike และ Cobra แจ้งว่ายังไม่รองรับ ผลที่เกิน 100% แสดงเป็นค่าจำลองเพื่อวิเคราะห์ ไม่รับประกันผลในเกม

วงวัดใช้เรขาคณิตจาก `wind-angle/index.html` ใน repository ซึ่งระบุว่าใช้สเกล PC V3 โดยยังไม่พบซอร์ส Windows overlay ตัวจริงใน repository ที่ตรวจ จึงยังเทียบความเหมือนกับ PC V3 โดยตรงไม่ได้

ฟิสิกส์ปรับจาก [SuperSS-Dev Smart Calculator](https://github.com/Acrisio-Filho/SuperSS-Dev/blob/2ee616bac394814754a814099d27fa54d2836d9d/Smart%20Calculator%20App/smart_calculator.js) ภายใต้ MIT ดู `LICENSE` และประกาศใน userscript

## พัฒนาและทดสอบ

```sh
node ios-floating/build.cjs
PANGYA_REFERENCE_JS=/path/to/smart_calculator.js node ios-floating/tests/engine.test.mjs
python3 -m http.server 3000 --directory ios-floating
node ios-floating/tests/browser.cjs
```

เปิด `/preview.html` สำหรับทดลองบนหน้าแยก ชุด browser ใช้ Playwright กับ Chromium ที่ `/usr/bin/chromium` ตั้ง `BROWSER=webkit` เมื่อมี WebKit ของ Playwright พร้อมใช้งาน ชุด engine จะข้ามการเทียบต้นทางเมื่อไม่ได้กำหนด `PANGYA_REFERENCE_JS`

ผลทดสอบอัตโนมัติครอบคลุมเรขาคณิตและทิศ 0/90/180/270 การเทียบวิถีสองโหมดกับ SuperSS การย่อ/ขยาย/ปิด การลาก คลิกนอกหน้าต่าง แนวตั้ง/แนวนอน และการจำค่าบน Chromium กับ WebKit จำลอง ยังต้องตรวจบน iPhone Safari จริง รวมทั้งการอนุญาตส่วนขยายและการทำงานร่วมกับหน้าเกมจริง
