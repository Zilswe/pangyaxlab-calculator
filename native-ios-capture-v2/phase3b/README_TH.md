# Phase 3B — Free Native Installation

สถานะ: ผู้ใช้อนุมัติให้ดำเนินการทดลองติดตั้งฟรีต่อ ไม่พักโครงการ Web Calculator V6.0.6 ยังเป็นระบบหลัก Native เป็นระบบเสริม ไม่อนุมัติ Developer Program/TestFlight/บริการเสียเงิน

## ไฟล์ส่งมอบ

- `XLab.ipa` — **unsigned** สำหรับให้ Sideloadly หรือ AltServer self-sign บน Windows ของผู้ใช้ ยังเปิดติดตั้งตรงจาก Files ไม่ได้
- `XLab.ipa.sha256` — ตรวจไฟล์ก่อน self-sign; หลังเซ็น hash เปลี่ยนเป็นปกติ
- `IPA-VERIFICATION.json` — โครงสร้าง/Source/ARM64/metadata/144 calculator hashes
- `READ-ME-FIRST.txt`

Source ที่ยึด:

| รายการ | ค่า |
|---|---|
| Native | `1fb38ccf01c9fda6b057fb3daa9bb148df8edd27` |
| Device packaging | `95646c7cb13d344a0591118c673740749cea08c6` |
| Original Device Build | [Run 51803651285](https://github.com/Zilswe/pangyaxlab-calculator/actions/runs/51803651285), artifact 17856005958 |
| Calculator release tree | `ad80f75391ad8d275d59a59281ca817f3d474143` — V6.0.6 |
| Bundle ID / Version | `com.zilswe.xlab.capture` / 0.3.0 (1) |
| Binary | arm64, iPhoneOS, minimum iOS 26.0, compiled SDK 26.5 |

IPA สร้างจาก Device Archive เดิมที่ผ่านแล้วโดยตรวจ SHA-256 ของ Archive ก่อน ไม่คอมไพล์หรือเขียนสูตรใหม่ ไม่แก้ไบต์ใน app bundle และคง executable permissions มีเพียงการเปลี่ยน container เป็น `Payload/XLabNativeCapture.app/...`

ตรวจหลังเขียน IPA จริง: ไม่ใช่ Simulator, Info.plist/Bundle ID/version ถูกต้อง, App Intent `ReceiveNativeScreenshotIntent` discoverable/foreground พร้อม parameter `screenshot`, Calculator 144/144 ตรง Git source และ native backup bridge ตรงต้นฉบับ ไม่มี signing profile/กุญแจ/บัญชี Apple อยู่ในไฟล์

## Sideloadly ที่ตรวจจากผู้พัฒนา

- [เว็บไซต์](https://sideloadly.io/) แสดง **v0.80.0**, Windows 7+ และ iOS 7–27+; Windows 11/iOS 27.3 อยู่ในช่วงที่โฆษณา
- เว็บไซต์ระบุ free download/no payment required และรองรับ free Apple ID
- [FAQ](https://sideloadly.io/faq) ระบุอายุ 7 วันสำหรับบัญชีฟรี; daemon refresh เมื่อพบอุปกรณ์ผ่าน Wi-Fi/USB คอมพิวเตอร์ต้องเปิดและ daemon ต้องทำงาน
- [Changelog 0.80.0](https://sideloadly.io/changelog) ระบุปรับปรุง 2FA/certificate handling และถามก่อน revoke certificate จากเครื่อง/แอปอื่น

นี่เป็น **คำยืนยัน compatibility จากผู้พัฒนา Sideloadly** ไม่ใช่ผลทดสอบติดตั้ง XLab บน iPhone จริงของเรา รอบนี้สร้าง/ตรวจ IPA และ CI เท่านั้น การรับภาพ/App Intent/Auto Refresh บน iOS 27.3 ยังต้องทดสอบจริง

## CI และการดาวน์โหลด

Workflow `.github/workflows/ios-native-free-ipa.yml` ใช้ Ubuntu standard runner ฟรีใน public repo ดาวน์โหลด unsigned archive ที่อนุมัติ ตรวจ source และแพ็ก IPA ไม่มี macOS signing, Apple account, certificate หรือ secret ของผู้ใช้ ไม่มีขั้น deploy เว็บไซต์

Artifact: **`XLab-free-install-unsigned-IPA`** อายุ 90 วัน ดาวน์โหลด ZIP จากหน้า GitHub Actions แล้ว Extract จะได้ `XLab.ipa` พร้อม checksum/report อย่านำ outer artifact ZIP ไปใส่ Sideloadly

ถ้า original Device artifact หมดอายุ Workflow จะหยุด ต้อง rebuild Device Archive ด้วย Source/Packaging เดิมผ่าน standard macOS CI ฟรี ตรวจ provenance ใหม่แล้วค่อยอัปเดต archive hash ห้ามลบ hash check เพื่อบังคับให้ไฟล์ไม่ทราบแหล่งที่มาผ่าน

## ขอบเขตและข้อมูลเดิม

- Web URL เดิม: https://zilswe.github.io/pangyaxlab-calculator/v5/
- ไม่เปลี่ยน Engine/OCR/ค่าชดเชย/Native Swift source ไม่แก้ Main ไม่ deploy ไม่ import/reset Profile หรือ History
- Native และ Chrome/Safari ใช้ sandbox แยกกัน เลือก JSON import แบบ Merge ด้วยตนเอง ไม่มีการย้าย/ทับอัตโนมัติ
- Signing ทำเฉพาะใน Sideloadly/AltServer บน Windows ของผู้ใช้ กุญแจ/Apple ID/password/2FA ห้ามส่งเข้า GitHub หรือแชต
- อนุมัติ Phase 3B รอบนี้คือ **Free Installation เท่านั้น** ไม่ใช่สิทธิ์เปิด workflow TestFlight เก่า ห้ามตั้ง `XLAB_TESTFLIGHT_APPROVED`

## คู่มือและแผนทดสอบ

- [ติดตั้ง Sideloadly และ Auto Refresh](SIDELOADLY_INSTALL_TH.md)
- [Shortcut เว็บ: Open App → Chrome](WEB_SHORTCUT_CHROME_TH.md)
- [ทดสอบ App Intent/Action Button บน iPhone](REAL_DEVICE_TEST_TH.md)

เริ่มด้วยบัญชีฟรีและ installation mode ปกติเท่านั้น ไม่ใช้ JIT, tweak injection, spoofing, เปลี่ยน minimum iOS หรือแก้ข้อจำกัดด้วย exploit หากเครื่องมือเสนอ paid feature ให้ไม่เลือกและลอง AltStore Classic แทน
