# ผลส่งมอบ Phase 3A — 25 ธันวาคม 2026

## สิ่งที่ทำเสร็จ

- สาขา `feature/ios-native-capture-v2-phase3a`
- Packaging source ที่ผ่าน Device Build: `95646c7cb13d344a0591118c673740749cea08c6`
- Native Swift/JS source ยังคง `1fb38ccf01c9fda6b057fb3daa9bb148df8edd27` 9 ไฟล์ ไม่มีการเปลี่ยนสูตร/OCR
- Calculator V6.0.6 source `ad80f75391ad8d275d59a59281ca817f3d474143`
- [Unsigned Device Build Run 51803651285](https://github.com/Zilswe/pangyaxlab-calculator/actions/runs/51803651285) สำเร็จ ใช้ Intel Standard Runner ฟรีสำหรับ public repository; คอมไพล์เป็น arm64 สำหรับ iPhone ไม่ใช่ Simulator
- Packaging/safety tests **10/10 ผ่าน** บน CI; XCTest **4/4** ของ Native source อ้างอิง [Run 51239052668](https://github.com/Zilswe/pangyaxlab-calculator/actions/runs/51239052668) ไม่ได้อ้างว่ารันทดสอบเครื่องจริงเพิ่ม

## ผลจากไฟล์ Archive จริง

| ค่า | ผลที่อ่าน/ตรวจได้ |
|---|---|
| Proposed Bundle ID | `com.zilswe.xlab.capture` — ยังไม่จดทะเบียนกับ Apple |
| Version/build ใน Info.plist | **0.3.0 / 1** |
| Platform / architecture | iPhoneOS / arm64 |
| Xcode / SDK ที่ใช้จริง | 26.6 / iOS 26.5 |
| MinimumOSVersion | 26.0 |
| Original Calculator resources | **144/144 SHA-256 ตรงกับ source** หลังดาวน์โหลดและเปิด Archive จริง |
| Extra Calculator files | มีเฉพาะ `native/backup.mjs` จาก source เดิมตามที่ออกแบบ ไม่มีไฟล์อื่นแปลกปลอม |
| App Intents metadata | มี `Metadata.appintents/version.json` และ `extract.actionsdata` |
| App signature / embedded profile | **ไม่มี** |
| ติดตั้งได้ / TestFlight upload | **ยังไม่ได้ / ไม่มีการ upload** |
| ทดสอบภาพบน iPhone จริง | **0/30**; CSV ทุกแถวเป็น PENDING |

Artifact ชื่อ `xlab-phase3a-unsigned-device`, ID `17856005958`, ขนาดที่ GitHub รายงาน 5,888,882 bytes เก็บ 7 วันจากวัน Build มี `XLab-UNSIGNED-NOT-INSTALLABLE.zip`, build log, SDK inventory, source verification และ device-build-info ไม่มี P12/P8/provisioning profile หรือประวัติส่วนตัว

Cloud CLI ดาวน์โหลดผ่าน Azure redirect ได้ HTTP 403 จึงใช้ GitHub connector ดาวน์โหลดสำเร็จแล้วตรวจเนื้อหา Archive จริง ผลตรวจสรุปใน [ARCHIVE_VERIFICATION.json](ARCHIVE_VERIFICATION.json) ไม่ได้ถือว่าการมีชื่อ Artifact อย่างเดียวคือการตรวจไฟล์สำเร็จ

Run 51803173392 ซึ่งเป็น source เดียวกันรอคิว arm64 ถูกยกเลิกหลังรอบ Intel ผ่าน ไม่ได้นับเป็นผลทดสอบผ่าน ส่วน [TestFlight workflow Run 51802961097](https://github.com/Zilswe/pangyaxlab-calculator/actions/runs/51802961097) ถูก skipped ตาม gate ไม่มีการใช้ Signing credentials

## ข้อจำกัดและการตัดสินใจถัดไป

1. Apple เผยแพร่ Xcode/SDK 27.3 แต่ Runner ที่ใช้ยังมี SDK 26.5 จึงยังไม่ผ่านการยืนยันกับ SDK 27.3 หรือ iPhone iOS 27.3 จริง ค่าขั้นต่ำ upload ที่ Apple ระบุ ณ วันตรวจคือ Xcode/SDK 26+ ซึ่งรอบนี้ผ่านเฉพาะเงื่อนไข SDK ดังกล่าว ไม่ใช่หลักประกันว่า Apple จะรับ upload
2. ยังไม่สร้าง/จดทะเบียน Bundle ID, App record, Signing Certificate, Provisioning Profile หรือ API key และไม่มีการสมัครบริการ/ชำระเงิน
3. ยังต้องอนุมัติวิธีติดตั้งและ Bundle ID ก่อน Phase 3B รวมถึงเตรียม App Icon, Beta/Privacy information และคำตอบ Export compliance แล้วจึงตั้งค่า credentials/environment approval
4. Workflow Signing/TestFlight เตรียมไว้และทดสอบ guard/profile validation ด้วยข้อมูลสังเคราะห์เท่านั้น ยังไม่เคย Sign, export signed IPA หรือ upload จริง
5. ทางฟรี Apple Personal Team มีอายุ provisioning 7 วันและต้องใช้ Xcode/Mac ตามวิธีทางการ; Windows third-party self-sign ยังไม่ยืนยัน iOS 27.3 ทางที่เสนอสำหรับ Windows คือ Developer Program/TestFlight **US$99 ต่อปี** ตาม Apple รวมข้อกำหนดภาษี/ราคาท้องถิ่นที่ต้องดูตอนสมัคร ไม่ได้ซื้อบริการแล้ว
6. Main และ `publish/v5` ไม่ถูกแก้ เว็บไซต์เดิมยังเป็น build เดิม ไม่มีการ import/export/reset ข้อมูลจริงของผู้ใช้ในรอบนี้

พร้อมให้พิจารณาอนุมัติ Phase 3B โดยใช้ [คู่มือภาษาไทย](INSTALL_ACTION_BUTTON_TH.md), [ข้อกำหนด/ค่าใช้จ่าย](README_TH.md) และ [แผนรับภาพจริง 30 ครั้ง](REAL_CAPTURE_TEST_PLAN_TH.md) เป็นเอกสารประกอบ
