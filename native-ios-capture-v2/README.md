# XLab Capture V2 — Phase 1 และแผน Phase 2–4

ฐานโค้ด V6.0.6 `ad80f75391ad8d275d59a59281ca817f3d474143`
สาขา `feature/ios-native-capture-v2`

## ผลประเมิน

มีเส้นทางที่เอกสาร Apple รองรับสำหรับ Shortcuts ส่งภาพเป็น `IntentFile`
เข้า App Intent ในแอป แล้วนำแอปขึ้น foreground ด้วย `supportedModes = .foreground`.
Shortcut เป้าหมายคือ `Take Screenshot → Receive Screenshot in XLab` โดยผูกกับ
Action Button แทนขั้นตอน Clipboard ของ Shortcut เว็บปัจจุบัน ซึ่งใช้ Open App → Chrome
เพื่อเรียก browser เดิมโดยไม่สั่งเปิด URL/แท็บใหม่ซ้ำ ดูคู่มือ phase3b/WEB_SHORTCUT_CHROME_TH.md
ตัวแอปต้องติดตั้งก่อนจึงจะพบ Action นี้ใน Shortcuts

ยังไม่ยืนยัน workflow หนึ่งครั้งบน iOS 27 เครื่องจริง การรับชนิด Image จาก Take Screenshot
เข้าสู่ IntentFile, การเปิด foreground, cold launch, และการอนุญาตครั้งแรกยังต้องทดสอบ
ใน Xcode/iPhone จริง ภาวะล็อกเครื่องหรือการยืนยันของระบบอาจต้องให้ผู้ใช้ดำเนินการ
หน้าจอที่เกมป้องกันการจับภาพอาจไม่มีพิกเซลให้ประมวลผล

## Phase 1 ที่ทำแล้ว

- `phase1/ReceiveScreenshotIntent.swift` เป็น source sketch สำหรับ app target ที่ใช้
  AppIntents, SwiftUI และ UIKit รับ `screenshot.data` ตรวจการ decode และอัปเดต
  store เดิมใน main actor รวม view แสดงภาพอย่างเดียว ยังไม่มี Xcode project หรือแอปเต็ม
- เลือก supportedModes ตามเอกสารปัจจุบัน Apple deprecated openAppWhenRun ใน iOS 26
  และระบุว่าการตั้ง true ใช้ไม่ได้เมื่อ Intent รันใน app extension ต้นแบบจึงตั้งใจอยู่ใน app target
- `phase1/image-handoff.mjs` ทดลองสัญญาข้อมูล PNG จาก native ส่งเข้า File input
  เดิมผ่าน DataTransfer/change โดยไม่แตะสมการ ไม่ใช้ Clipboard และไม่เรียกเครือข่าย
- WebKit browser test ผ่านภาพจำลอง 430×200 PNG สองครั้ง ใช้ input เดิมหนึ่งตัว
  ตรวจ decoded dimensions และปฏิเสธข้อมูลผิด signature ด้วย INVALID_PNG
- WebKit ที่ทดสอบเป็น browser runtime บน Linux ไม่ใช่ WKWebView ในแอป iOS
  การทดลองนี้ตรวจฝั่ง JavaScript ของ handoff เท่านั้น ไม่ได้พิสูจน์ App Intents
  การทำงานของ Swift, การใช้ซ้ำของ iOS scene หรือ OCR เต็มระบบ
- Environment ไม่มี swift, xcodebuild และ Apple SDK จึงยัง compile, sign หรือจำลอง iOS ไม่ได้
  Phase 1 มีผลสำเร็จเฉพาะ contract test และ feasibility จากเอกสาร ส่วน native acceptance ยัง pending

คำสั่งทดสอบ ใช้ WebKit ของ Playwright ที่ติดตั้งไว้ และ HTTP server สำหรับไฟล์ทดลอง

```sh
TEST_URL=http://127.0.0.1:3488/ node phase1/handoff.test.cjs
```

ไฟล์ทดลองไม่ได้เชื่อมเข้าหน้าเว็บที่เผยแพร่ ไม่มีข้อมูลผู้ใช้หรือภาพเกมจริงในชุดทดลอง

## Phase 2 — Architecture ที่เสนอ รออนุมัติ

1. App target SwiftUI หนึ่ง scene และ WKWebView instance เดิม รับภาพผ่าน App Intent
   ไม่เรียกเปิด URL ใหม่ทุกครั้ง ใช้ foreground intent ให้ระบบนำแอปขึ้นหน้า
2. เก็บ capture ID และไฟล์ภาพชั่วคราวใน sandbox ของแอป ส่งต่อเมื่อ view และ Engine พร้อม
   มี native ready/ack protocol ลบไฟล์หลังรับสำเร็จ และกำหนด latest-wins สำหรับภาพซ้ำระหว่างกำลังอ่าน
   ทดลอง cold launch และ warm launch เป็นคนละเกณฑ์ตรวจรับ
3. Bundle สำเนา assets V6.0.6 ที่ระบุ commit แน่นอนและตรวจ checksum ไว้ในแอป
   รวม module, OCR worker, WASM และภาษา ใช้สูตรเดิมและเลือกไฟล์เดิมต่อได้
   ไม่โหลด calculator จาก GitHub Pages เป็นเงื่อนไขการคำนวณ
4. โหลด bundle ด้วย WKWebView และใช้ callAsyncJavaScript พร้อม arguments แบบมีโครงสร้าง
   จาก native แทนการต่อ JavaScript string แทรกภาพ ตัวอย่างใน Phase 1 ใช้ base64 ขนาดเล็ก
   ต้องประเมินหน่วยความจำภาพ iPhone เต็มขนาดและพิจารณาไฟล์ sandbox สำหรับตัวจริง
5. ทดลอง loadFileURL/read access ก่อน ยังไม่ถือว่า ES module, fetch, Worker และ WASM
   ทำงานบน file origin ได้ครบ หากติดข้อจำกัดให้ทดลอง WKURLSchemeHandler หรือ packaged origin
   ที่รองรับ worker จริง ต้องทดสอบ CORS, CSP, MIME และ secure-context ก่อนเลือกวิธีสุดท้าย
6. จำกัด navigation และ network ของ packaged app ให้ใช้ทรัพยากรภายใน ตรวจ request log
   และทดสอบ airplane mode เพื่อยืนยันว่าภาพไม่ออกนอกเครื่อง
7. ใช้ WKWebsiteDataStore.default แบบ persistent เก็บประวัติ/ชุดไม้ภายใต้ origin ที่คงที่
   Safari กับ WKWebView มีพื้นที่จัดเก็บแยกกัน ประวัติจากเว็บจะไม่ปรากฏในแอปเอง
   ให้ผู้ใช้ Export JSON จากเว็บและ Import แบบ Merge ในแอปโดยสมัครใจ
   การอัปเดต binary ต้องรักษา bundle ID, origin และ data store เดิม
8. เพิ่ม manual photo/file import ใน native host เป็นสำรอง ใช้ bridge เดียวกัน

เกณฑ์ตรวจรับก่อนแอปจริง

- PNG จาก Take Screenshot ในเกมเข้าสู่ IntentFile โดยไม่ต้องเลือกไฟล์หรือ Clipboard
- Action Button หนึ่งครั้งเปิดแอปและแสดงผล ทั้ง cold/warm launch หลังตั้งค่าครบ
- ส่งภาพติดกันสามครั้ง ใช้ scene เดิมและผลของภาพล่าสุด ไม่มีค่าเก่าปะปน
- OCR, wind reader และผล Engine เทียบกับ V6.0.6 และ fixtures เดิม
- ประวัติอยู่หลังปิด/เปิดแอปและอัปเดตแอป Import JSON ซ้ำไม่เพิ่มรายการซ้ำ
- Airplane mode และ network log ยืนยัน pipeline ภายในเครื่อง
- ทดสอบ permission denied, locked device, invalid image และภาพขนาด 2796×1290

## Phase 3 — Build และติดตั้งจาก Windows 11

Windows ใช้เขียนโค้ดและสั่ง CI ได้ แต่การ Build แอปที่ใช้ UIKit/AppIntents/WKWebView
ต้องใช้ Xcode กับ Apple SDK บน macOS ตาม compatibility matrix ของ Apple
ต้องตรวจรุ่น Xcode/SDK ที่รองรับ iOS 27 เป้าหมายจริงอีกครั้งก่อนสร้าง project
ข้อมูลที่อ่านวันนี้ยังไม่ใช้เป็นหลักฐานว่า build iOS 27 ได้ใน environment นี้

แนะนำเช่า/ใช้ Mac ระยะสั้นเพื่อตั้ง project, Bundle ID, capabilities และ Signing
จากนั้นใช้ macOS CI หรือ Xcode Cloud สำหรับ Build/Archive/Upload ซ้ำได้จากการ Push ของ Windows
Xcode Cloud ต้องตั้งค่าผ่าน Xcode และสิทธิ์ App Store Connect ก่อน ไม่ได้ทำ initial setup
ครบทุกอย่างจาก Windows อย่างเดียวได้

TestFlight เหมาะกับการติดตั้งและอัปเดตจาก Windows หลังมี signed build ใน App Store Connect
ผู้ใช้ติดตั้ง TestFlight บน iPhone แล้วรับ invitation หรือใช้สิทธิ์ internal tester ที่เหมาะสม
ผู้ทดสอบภายนอกอาจต้องผ่าน Beta App Review ตามเงื่อนไข Apple

Development signing ฟรีใช้ Xcode Personal Team ได้เพื่อทดสอบ แต่ provisioning หมดอายุ
ใน 7 วันและต้อง Build/ติดตั้งใหม่ จึงไม่เหมาะกับ Windows-only ที่ไม่มี Mac สำหรับต่ออายุ
Paid development/ad hoc เป็นทางเลือก แต่ยังต้อง provisioning ของอุปกรณ์และ signing
TestFlight ไม่ใช่การติดตั้งถาวร Build แต่ละชุดใช้ได้สูงสุด 90 วัน

## Phase 4 — ค่าใช้จ่ายและสิ่งที่ต้องจัดเตรียม

| ทางเลือก | ค่าใช้จ่ายที่ยืนยันจาก Apple | ข้อจำกัด |
|---|---|---|
| Personal Team / Xcode testing | ไม่ต้องซื้อสมาชิกเพื่อทดลองส่วนตัว | Mac/Xcode และติดตั้งซ้ำเมื่อครบ 7 วัน |
| Apple Developer Program + TestFlight | 99 USD/ปี ราคาท้องถิ่นอาจต่าง | มี signed builds, App Store Connect, ต่ออายุ beta build ภายใน 90 วัน |
| Xcode Cloud | รวม 25 compute hours/เดือนกับสมาชิก | ต้องตั้งค่าด้วย Xcode ก่อน เพิ่มชั่วโมงมีค่าใช้จ่าย |
| Mac/บริการ macOS CI | ต้องขอราคาจากผู้ให้บริการ | คิดแยกจากค่าสมาชิก Apple ไม่มีราคายืนยันในรอบนี้ |

ยังไม่สมัครบริการหรือสร้าง certificate/provisioning ใด ๆ
ก่อนลงมือ Phase 2 ต้องอนุมัติแผนแอป เลือกวิธีเข้าถึง macOS และยืนยันสิทธิ์ Apple Developer
ห้ามใส่ certificate private key, password หรือ App Store Connect API key ใน repository

## เอกสาร Apple ที่อ่านโดยตรง

- IntentFile และ data รับไฟล์เป็น Data
  https://developer.apple.com/documentation/appintents/intentfile
  https://developer.apple.com/documentation/appintents/intentfile/data
- พารามิเตอร์ App Intent รวม IntentFile
  https://developer.apple.com/documentation/appintents/adding-parameters-to-an-app-intent
- Foreground mode และการ deprecated API เดิม
  https://developer.apple.com/documentation/appintents/appintent/supportedmodes
  https://developer.apple.com/documentation/appintents/intentmodes/foreground
  https://developer.apple.com/documentation/appintents/appintent/openappwhenrun
- โหลดเว็บจาก local file
  https://developer.apple.com/documentation/webkit/wkwebview/loadfileurl(_:allowingreadaccessto:)
- Xcode/macOS compatibility
  https://developer.apple.com/support/xcode/
- ค่าโปรแกรมและ Personal Team limitations
  https://developer.apple.com/programs/enroll/
  https://developer.apple.com/support/compare-memberships/
- TestFlight 90-day build period
  https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/
- Xcode Cloud และโควตา compute
  https://developer.apple.com/xcode-cloud/
