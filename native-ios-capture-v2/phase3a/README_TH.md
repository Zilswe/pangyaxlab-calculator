# XLab Native Capture V2 — Phase 3A

สถานะ: เตรียม Device Build และทางติดตั้ง ยังไม่อนุมัติ Signing/TestFlight

- Native source: `1fb38ccf01c9fda6b057fb3daa9bb148df8edd27`
- ผล Simulator เดิม: [Run 51239052668](https://github.com/Zilswe/pangyaxlab-calculator/actions/runs/51239052668), XCTest 4/4, Xcode 26.6 / SDK iOS 26.5
- Calculator: V6.0.6 `ad80f75391ad8d275d59a59281ca817f3d474143`
- เสนอ Bundle ID ถาวร: **`com.zilswe.xlab.capture`** — ยังไม่จดทะเบียน/ตรวจความว่างกับ Apple
- เวอร์ชันแพ็กเกจต้นแบบ: 0.3.0, minimum deployment iOS 26.0 คงเดิม
- อุปกรณ์เป้าหมาย: iPhone 15 Pro Max / iOS 27.3

ไม่มีการเปลี่ยน Swift/JavaScript ของ Phase 2, สูตร, OCR, Wind Reader, Ball Tilt หรือเว็บไซต์ การเพิ่มรอบนี้อยู่ใน build/packaging/documentation เท่านั้น

## SDK และข้อกำหนดที่ตรวจจากต้นทาง 25 ธันวาคม 2026

| เรื่อง | หลักฐาน/ผลที่ตรวจ |
|---|---|
| SDK ปัจจุบันของ Apple | ตาราง Apple ระบุ Xcode 27.3 พร้อม iOS 27.3 SDK และต้องใช้ macOS 26.6 ขึ้นไป |
| ขั้นต่ำการอัปโหลด | หน้า Upcoming Requirements ระบุ ตั้งแต่ 28 เม.ย. 2026 ใช้ Xcode 26+ และ iOS 26 SDK+; ต้องตรวจซ้ำก่อนอัปโหลดจริง |
| Runner ที่มีอยู่ | รายการ GitHub macOS 26 arm64 ระบุ Xcode 26.6 / iOS 26.5 SDK; Workflow ตรวจเครื่องจริงอีกครั้ง ไม่ถือว่า SDK 27.3 มีเพียงเพราะ Apple เผยแพร่แล้ว |
| การติดตั้งบน iOS 27.3 | การคอมไพล์ arm64/ขั้นต่ำ iOS 26.0 ไม่ใช่หลักฐานว่าผ่านการทดสอบบน iOS 27.3 เครื่องจริง |
| TestFlight | ต้องมี App record, Bundle ID, Distribution signing/profile, processing และข้อมูลที่ Apple ขอ; External testing อาจต้อง Beta App Review |
| อายุ Beta | สูงสุด 90 วันต่อ build ต้องอัปเดตก่อนหมดอายุ |

ไม่มีการล็อกอิน Apple เพื่อดาวน์โหลด SDK เพิ่ม และไม่มีการสมัครบริการใด หาก SDK 27.3 ไม่อยู่บน Runner ให้รายงานตาม `device-build-info.json`; อย่าเปลี่ยนเลข SDK หรืออ้างว่าทดสอบ 27.3 แล้ว

แหล่งอ้างอิง:

1. [Apple: Xcode SDK/system requirements](https://developer.apple.com/xcode/system-requirements/)
2. [Apple: Upcoming requirements](https://developer.apple.com/support/upcoming-requirements/)
3. [Apple: Upload builds — รองรับ Xcode/altool/Transporter](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/)
4. [Apple: TestFlight overview](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)
5. [GitHub: macOS 26 arm64 image](https://github.com/actions/runner-images/blob/main/images/macos/macos-26-arm64-Readme.md)

## วิธีติดตั้งและค่าใช้จ่าย

| วิธี | ค่าใช้จ่ายที่ยืนยันได้ | ข้อจำกัด |
|---|---|---|
| Apple Personal Team | ค่า Apple Developer Program $0 | วิธีทางการใช้ Xcode บน Mac; provisioning หมดอายุ 7 วัน, สูงสุด 10 App IDs / 3 devices / 3 apps ต่อ device; ไม่มี TestFlight จึงไม่ใช่ทาง Windows-only ที่พร้อมใช้งาน |
| Self-sign บน Windows เช่น AltStore Classic/AltServer | ใช้ Apple Account แบบฟรี ไม่เสียค่าสมาชิก Apple Developer รายปี | เครื่องมือ Third-party เซ็นใหม่ด้วยบัญชีผู้ใช้และต้อง refresh; ต้องเชื่อถือเครื่องมือ/driver และตรวจ iOS 27.3 จริงก่อนเลือก ยังไม่ได้ทดลอง ไม่ใช่บริการติดตั้งที่ Apple รับรอง; ไม่ได้เริ่มใช้หรือสร้าง certificate |
| Apple Developer Program + TestFlight | **US$99/ปี** ตาม Apple; ราคาท้องถิ่นและภาษีดูหน้า enrollment ก่อนจ่าย | เหมาะกับ Windows + macOS CI ไม่ต้องมี Mac ส่วนตัว; Beta build 90 วัน; ต้องมี signing/App Store Connect และผ่าน processing |

ไม่เดายอดเงินบาท/ภาษี และไม่รวมบริการเช่า Mac ซึ่งไม่จำเป็นในแผนนี้ Standard GitHub-hosted runner ฟรีสำหรับ public repository; ไม่ใช้ larger runner หรือ Xcode Cloud แบบมีค่าใช้จ่าย

ข้อเสนอ: ใช้ TestFlight แบบ Internal Testing ของบัญชีเจ้าของก่อน หลังอนุมัติ Phase 3B และค่าใช้จ่ายแล้ว ไม่ต้องเผยแพร่แอปบน App Store สาธารณะเพื่อทดสอบภายใน

- [Apple: Personal Team limits](https://developer.apple.com/help/account/basics/about-your-developer-account/)
- [Apple: Enrollment ราคาและภาษี](https://developer.apple.com/help/account/membership/program-enrollment/)
- [AltStore: วิธี self-sign จากผู้พัฒนา Third-party](https://github.com/altstoreio/AltStore)
- [GitHub: Standard runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)

## Device Build ที่ทำได้ใน Phase 3A

Workflow `.github/workflows/ios-native-device.yml`:

1. Checkout สาขา Phase 3A; ตรวจ source hash เทียบ `1fb38cc` และ Calculator 144 ไฟล์เทียบ V6.0.6
2. เลือก Xcode stable สูงสุดที่ติดตั้งจริง ใช้ XcodeGen 2.49.1 พร้อม SHA-256 แบบตรึง
3. สร้าง project จาก spec เดิม เพิ่มเฉพาะ Bundle ID/เวอร์ชันและ privacy manifest สำหรับแพ็กเกจ
4. `xcodebuild archive -destination 'generic/platform=iOS' -sdk iphoneos` โดย `CODE_SIGNING_ALLOWED=NO` และ `CODE_SIGNING_REQUIRED=NO`
5. ตรวจว่าเป็น iPhoneOS/arm64, ไม่มี embedded provisioning profile และไม่มี App signature
6. เก็บ `xlab-phase3a-unsigned-device` 7 วัน: archive, build log, SDK inventory และ source verification

**ไฟล์ `XLab-UNSIGNED-NOT-INSTALLABLE.zip` ยังลง iPhone ไม่ได้** ไม่ใช่ IPA/TestFlight release และไม่ใช่การผ่าน device acceptance

สั่งจาก Windows (ติดตั้ง GitHub CLI และล็อกอินบัญชีที่มีสิทธิ์ repository ก่อน):

```powershell
gh workflow run ios-native-device.yml --repo Zilswe/pangyaxlab-calculator --ref feature/ios-native-capture-v2-phase3a -f runner=macos-latest
gh run list --repo Zilswe/pangyaxlab-calculator --workflow ios-native-device.yml
gh run download RUN_ID --repo Zilswe/pangyaxlab-calculator --name xlab-phase3a-unsigned-device
```

หาก arm64 Runner มีปัญหาคิว สามารถใช้ `-f runner=macos-26-intel` แบบ standard ได้ แต่ต้องอ่าน SDK report แยก ไม่มีการสลับไป larger/paid runner

## Workflow Signing/TestFlight — ปิดไว้

`.github/workflows/ios-native-testflight.yml` จะไม่เซ็น/อัปโหลดจาก push และไม่ทำอะไรจนมีครบ:

- อนุมัติ Phase 3B แยกจาก Phase 3A
- Repository variable `XLAB_TESTFLIGHT_APPROVED=true` ซึ่ง **ยังไม่ได้ตั้ง**
- Manual dispatch พร้อม `phase_approval=APPROVED_PHASE_3B`
- GitHub Environment `xlab-testflight-approval` พร้อม Required reviewers ก่อนใส่ secrets (ยังไม่ได้สร้าง)
- Bundle ID ที่ยืนยันแล้ว, App Store Connect app record, Membership, รูป App Icon ที่ผู้ใช้อนุมัติ
- ยืนยันข้อกำหนด SDK/Privacy/Export compliance ล่าสุดอีกครั้ง

Workflow **นำเข้า Certificate/Profile ที่มีอยู่แล้วเท่านั้น** ไม่มีการสร้าง Certificate, สร้าง Profile อัตโนมัติ หรือ `-allowProvisioningUpdates` ส่วน `security create-keychain` สร้างเพียงที่เก็บกุญแจชั่วคราวบน Runner หลังผ่าน gate ไม่ใช่สร้าง Signing Certificate

ข้อมูลที่ต้องจัดเตรียมภายหลังอนุมัติ ผ่าน GitHub Secrets โดยตรง ไม่ส่งกุญแจ/รหัสผ่านมาทางแชต:

| GitHub Secret | ความหมาย |
|---|---|
| `APPLE_TEAM_ID` | Team ของผู้ใช้ |
| `IOS_DISTRIBUTION_P12_BASE64` | Distribution identity พร้อม private key ที่ผู้ใช้อนุมัติ |
| `IOS_DISTRIBUTION_P12_PASSWORD` | รหัสผ่าน P12 |
| `IOS_APPSTORE_PROFILE_BASE64` | App Store distribution profile ตรง Bundle ID/Certificate |
| `ASC_API_KEY_P8_BASE64`, `ASC_KEY_ID`, `ASC_ISSUER_ID` | App Store Connect Team API key สำหรับอัปโหลด |

หลังอนุมัติ ผู้ใช้จัดการจาก Windows ได้: ลงทะเบียน/สร้าง App ID และ App record ผ่านเว็บ Apple, เตรียม CSR/private key และ P12 อย่างปลอดภัยบน Windows, สร้าง distribution profile แล้วใส่ Secrets ใน GitHub ไม่มีความจำเป็นต้องมี Mac ส่วนตัว แต่การสร้าง Certificate/CSR เหล่านี้ **ยังไม่ดำเนินการใน Phase 3A**

ต้องตั้ง variable `IOS_USES_NON_EXEMPT_ENCRYPTION` เป็น `true` หรือ `false` หลังตอบคำถาม export compliance แล้วเท่านั้น ระบบไม่เดาคำตอบให้ ผู้ใช้ต้องเตรียม `Packaging/Assets.xcassets/AppIcon.appiconset/Icon1024.png` เป็น PNG RGB 1024×1024 ไม่มี alpha และผ่านการอนุมัติ ชุดนี้ยังไม่มี icon จึงปิดการ Signing ไว้ด้วย preflight อีกชั้น

เวอร์ชัน/build number ต้องไม่ซ้ำกับที่เคยอัปโหลด; เริ่ม 1 และเพิ่มทุก upload รวมถึง rerun หลัง upload สำเร็จ ระบบตรวจ profile หมดอายุ, Team, App ID, wildcard และชนิด profile ก่อน import เมื่อเสร็จลบ P12/P8/profile/keychain/log ชั่วคราว ไม่เผยแพร่ signed IPA หรือ signing logs เป็น public artifact

ยังไม่ได้ทดสอบ Signing/export IPA/upload เพราะไม่มีการอนุมัติและยังไม่มี credentials; การผ่าน unsigned archive ไม่ได้ยืนยันว่า Apple จะรับ TestFlight build

## Privacy และข้อมูลเดิม

Privacy manifest ระบุไม่มี tracking/การส่งข้อมูลผู้ใช้ไปเก็บนอกเครื่อง ตาม source ที่ตรึง ไม่มี native third-party SDK เพิ่ม และยังต้องตรวจ network/Privacy labels บนเครื่องจริงก่อน submit ไม่มีการตอบ export-compliance อัตโนมัติ

Safari และ Native App เป็นคนละ sandbox จึงไม่ดึงข้อมูลเว็บไซต์มาเอง ใช้ JSON ที่ผู้ใช้เลือก Import เท่านั้น การ Merge คงค่าเดิมเมื่อชนกัน ไม่ลบข้อมูล ไม่ reset IndexedDB/localStorage คง loopback origin `http://127.0.0.1:18766` และ Bundle ID เดิมหลังเริ่มติดตั้งจริงเพื่อรักษาข้อมูลอัปเกรด **อย่าลบแอปเพื่อแก้ปัญหา** ให้ Export ก่อนเสมอ

- [คู่มือติดตั้ง/Action Button](INSTALL_ACTION_BUTTON_TH.md)
- [แผนทดสอบจริง 30 ครั้ง](REAL_CAPTURE_TEST_PLAN_TH.md)
- Signing assets, membership, icon, beta metadata/Privacy answers และผล iPhone จริง ยังเป็นสิ่งที่ต้องเตรียมหลังอนุมัติ ไม่ใช่สิ่งที่ทดสอบผ่านแล้ว
