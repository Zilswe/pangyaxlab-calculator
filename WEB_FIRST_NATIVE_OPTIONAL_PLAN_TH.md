# PangyaXlab — Web First + Optional Native App

แผนปัจจุบันตามคำสั่งผู้ใช้ (อัปเดตหลังอนุมัติ Phase 3B Free Native Installation): งบประมาณ **0 บาท**, ไม่สมัคร Apple Developer Program, ไม่ใช้บริการเสียเงิน, ไม่ Jailbreak และไม่เปลี่ยนระบบหลักก่อนอนุมัติ แผนนี้แทนข้อเสนอเส้นทาง Developer Program/TestFlight แบบเสียเงินในเอกสาร Phase 3A เดิม ส่วนผลงานเดิมเก็บเป็นประวัติ ไม่ลบหรือเปิดใช้ Signing workflow

## ระบบหลัก: Web Calculator V6.0.6

URL คงเดิม: **https://zilswe.github.io/pangyaxlab-calculator/v5/**

- ใช้เป็นระบบหลักสำหรับ iPhone, iPad และ Windows
- คง Shortcut บน iPhone: Take Screenshot → Copy Screenshot to Clipboard → **Open App → Chrome** → ผู้ใช้กดนำเข้าภาพจาก Clipboard; เปิดแท็บ URL เดิมไว้ก่อน ไม่ใช้ Open URL ทุกครั้ง ดู [คู่มือ](native-ios-capture-v2/phase3b/WEB_SHORTCUT_CHROME_TH.md)
- ไม่สัญญาว่าเว็บจะวางภาพอัตโนมัติได้โดยไม่ใช้ user gesture/permission และไม่เปลี่ยน flow ที่ใช้งานได้อยู่
- การพัฒนาสูตร, Engine, OCR, Wind Reader, Ball Tilt และฟีเจอร์ในอนาคตต้องเกิดใน source ของ Web Calculator ชุดเดียว ผ่านการทดสอบและอนุมัติก่อนเผยแพร่
- เก็บ URL/origin/storage keys เดิม ไม่มี reset/migration/import ข้อมูลผู้ใช้ในรอบนี้

### สิ่งที่ตรวจจริงในรอบนี้

- GET URL หลักได้ HTTP 200 โดยไม่ใช้ login/cookies; HTML title เป็น `PangyaXlab V6.0.6`
- พบ input `photo`, ปุ่ม `clipboard-image` และโมดูล `clipboard-image.mjs?v=6.0.6` ใน HTML เดิม
- [build-info ที่หน้าเว็บอ้างผ่าน base URL](https://zilswe.github.io/pangyaxlab-calculator/wind-reader/v5/build-info.json) ระบุ version `6.0.6`, source commit `e7fd4900a4a9bd6d7d7ea88fb3a5c7c8a99d3859`
- สาขาเผยแพร่ `publish/v5` ยังอยู่ที่ `ad80f75391ad8d275d59a59281ca817f3d474143` ซึ่งเป็น deployment tree ที่ Native prototype ใช้ bundle

นี่เป็นการตรวจ HTTP/ไฟล์อ้างอิง ไม่ใช่การทดสอบ Safari บน iPhone/iPad หรือ Windows เครื่องจริงรอบใหม่ ไม่มีการแก้เว็บไซต์หรือรันสูตรใหม่เพื่ออ้างความแม่นยำ

## Native Capture V2: ทางเลือกทดลองเท่านั้น

สถานะ: **ACTIVE — Phase 3B Free Installation ผ่าน Sideloadly** ตามอนุมัติล่าสุด ไม่เดินหน้า TestFlight/paid signing และไม่แก้สูตร/OCR ดู [ไฟล์ IPA และคู่มือล่าสุด](native-ios-capture-v2/phase3b/README_TH.md)

สถานะ PAUSED ในแผนก่อนหน้าถูกแทนด้วยคำสั่งอนุมัติให้เดินหน้าติดตั้งฟรี เริ่มสร้าง IPA/ทดสอบโครงสร้างและเตรียมเครื่องจริงได้ทันที แต่ผล self-sign/App Intent/Action Button บน iOS 27.3 ยังต้องทดสอบจริง ไม่ใช้คำโฆษณาของเครื่องมือแทนผลทดสอบ XLab

### เก็บผลงาน Phase 1–3A เดิม

| สาขาเดิม | Commit ที่ตรวจพบ |
|---|---|
| `feature/ios-native-capture-v2` | `2b6f2c752d3ae66bddd0c6f3da8d1ff303676520` |
| `feature/ios-native-capture-v2-build` | `dce6e39ebd74e0bb8f333ddd1b368d10cecb75c0` |
| `feature/ios-native-capture-v2-phase2` | `4d6f09ede2fa2fcffda07d6f57c4f2a1c6d4d039` |
| `feature/ios-native-capture-v2-phase3a` | `1ec522dd27185ebf3f28d146e8377f070964eb46` |

ไม่ reset/rebase/ลบสาขาเหล่านี้ Source แอปที่ผ่าน Simulator เดิมคือ `1fb38cc`; Device Archive ที่ผ่านมาเป็น unsigned SDK 26.5 ไม่ใช่หลักฐานว่าลง iOS 27.3 ผ่าน AltStore แล้ว

## ผลศึกษาทางฟรีผ่าน Windows 11 — อัปเดต Phase 3B

Sideloadly v0.80.0 ระบุรองรับ Windows/iOS 27+ และ free Apple ID พร้อม Auto Refresh ตาม [เว็บไซต์](https://sideloadly.io/) / [FAQ](https://sideloadly.io/faq) จึงอนุมัติเดินหน้าสร้าง IPA และทดลองได้ โดยยังไม่ถือว่าทดสอบ XLab บน iOS 27.3 สำเร็จ

อ้างอิงเอกสาร AltStore Classic/AltServer และ Apple ที่อ่านได้โดยตรง:

| ประเด็น | ผลตรวจ | สถานะสำหรับ XLab |
|---|---|---|
| Windows 11 | เว็บไซต์ AltStore ระบุ AltServer Windows ต้องใช้ Windows 10 ขึ้นไป | อยู่ในช่วง OS ที่ผู้พัฒนาระบุ แต่ยังไม่ได้ติดตั้งบน Windows ของผู้ใช้ |
| ค่าใช้จ่าย Apple | ใช้ Apple Account/Personal Team แบบฟรีได้ ไม่ต้องสมัคร Developer Program รายปี | เป็นทางเลือก $0 สำหรับ sideload; ยังไม่สร้าง certificate/login |
| อายุแอปฟรี | AltStore ระบุแอปหมดอายุหลัง 7 วัน ต้อง refresh; เพดาน 3 sideloaded apps | ต้องมี AltServer/การเชื่อมต่อสำหรับ refresh ตามวิธีที่เลือก และตรวจ slot โดยไม่ลบแอป/ข้อมูลเดิม |
| ขั้นตอน Windows | คู่มือล่าสุดระบุ iTunes จาก Microsoft Store; iCloud ไม่จำเป็นแล้ว; pair/trust iPhone และตั้ง Wi-Fi sync | เป็นข้อมูลคู่มือปัจจุบัน ไม่ใช่ขั้นตอนที่ได้ทำบนเครื่องผู้ใช้ |
| Jailbreak | วิธีติดตั้งใช้ personal development signing และ Developer Mode ตามคู่มือ ไม่ใช้ Jailbreak | ไม่ใช้ exploit หรือปิดระบบความปลอดภัยนอกขั้นตอนทางการที่ผู้ใช้อนุมัติ |
| iOS 27.3 | Release notes AltStore Classic 2.3 ที่พบกล่าวถึง iOS 26 และ minimum iOS 17.4 ไม่ใช่คำยืนยัน iOS 27.3 แบบครบ flow | **ยังไม่ยืนยัน** ห้ามใช้เลข minimum OS เป็นหลักฐานว่าทุกเวอร์ชันใหม่ทำงานแน่นอน |
| App Intent | Source XLab เป็น foreground IntentFile ใน app target ไม่มี App Group/Intent extension เพิ่ม; เดิมทดสอบบน Simulator 26.5 | ยังไม่พิสูจน์ discovery/สิทธิ์หลัง AltStore re-sign บน iOS 27.3 |
| Action Button | ต้องให้ XLab action ปรากฏใน Shortcuts และรับ Take Screenshot ได้จริงก่อนผูกปุ่ม | การทำงานของ Shortcut เว็บเดิมไม่ใช่หลักฐานว่า Native Intent ทำงานแล้ว |
| ไฟล์ติดตั้ง | Phase 3A เป็น `.xcarchive` แบบ unsigned | Phase 3B เตรียม XLab.ipa จาก Archive เดิมแล้ว ให้ Sideloadly/AltServer self-sign บน Windows ของผู้ใช้ ไม่เซ็นใน CI |

ใช้เฉพาะ AltServer บน Windows ในเครือข่ายของผู้ใช้ ไม่เลือก Remote AltServer/Patreon/beta ที่ต้องจ่ายเงิน ไม่สมัครบริการหรือเช่า Mac หากขั้นตอนใดต้องจ่ายเงิน ให้หยุด Native และกลับมาใช้เว็บต่อ

การ self-sign แบบฟรียังเกี่ยวข้องกับ certificate/provisioning ของ Personal Team และการ sign in Apple Account ไม่ใช่การลงแอปโดยไม่มี signing รอบนี้ศึกษาข้อมูลเท่านั้น **ไม่ติดตั้ง AltServer, ไม่ล็อกอิน Apple, ไม่สร้าง/นำเข้า certificate และไม่ติดตั้งแอป** ผู้ใช้ต้องอนุมัติการทดลองและกรอกข้อมูลบัญชีบนอุปกรณ์ของตนเอง ห้ามส่งรหัสผ่าน/กุญแจลงแชตหรือ public repository

### Gate ก่อนจะพัฒนา Native ต่อ

ได้รับอนุมัติการทดลองฟรีใน Phase 3B แล้ว ให้ดำเนินการตามคู่มือ Sideloadly โดยคง gate ด้านคุณภาพ/ข้อมูล:

1. ตรวจ AltServer/AltStore Classic stable รุ่นที่ใช้และความเข้ากันได้กับ iOS 27.3 โดยไม่ซื้อ beta/service
2. เตรียม unsigned IPA จาก source ที่ตรวจสอบได้ ใช้ standard macOS CI ฟรีตามเงื่อนไข public repository ไม่มีสูตรใหม่ใน Native
3. ผู้ใช้ติดตั้ง/re-sign บน Windows 11 + iPhone ของตนเองด้วย free account ตรวจ Developer Mode/pairing/slot โดยไม่ลบข้อมูลเพื่อให้ติดตั้งผ่าน
4. เปิดแอปและตรวจว่า `Screenshot → XLab Calculator` ปรากฏใน Shortcuts หลัง signing จริง Bundle ID/Team ที่ติดตั้งต้องบันทึกไว้เพื่อป้องกันการเปลี่ยน sandbox ระหว่าง refresh
5. ทดสอบ cold/warm capture, Action Button, OCR/มุมลม/Ball Tilt, ผลคำนวณเดียวกับเว็บ และ Profile/History ตามแผน 30 ภาพเดิม โดยไม่อัปโหลดภาพส่วนตัวขึ้น CI
6. ทดสอบ refresh ก่อนครบ 7 วันและข้อมูลหลังเปิดใหม่ ห้ามนับเพียงติดตั้งครั้งแรกว่าใช้งานฟรีระยะต่อเนื่องได้แล้ว

หากติดตั้ง/refresh/App Intent มีปัญหา ให้ตรวจ root cause และลองทางฟรีสำรอง AltStore ตามอนุมัติล่าสุด ไม่ซื้อ TestFlight/บริการเสียเงิน ไม่ Jailbreak และไม่ให้การทดลองกระทบเว็บหลัก

รอบนี้ไม่มี Windows 11/iPhone 27.3 เชื่อมต่อให้ทดสอบ จึงยังไม่มีผล real-device pass และไม่ยืนยันว่าจะติดตั้งฟรีสำเร็จ

## แนวทาง Source of Truth ชุดเดียวในอนาคต — ยังไม่เปลี่ยน implementation

โค้ด `native-ios-capture-v2/phase2/bundle.py` ปัจจุบันใช้ `git archive` ดึง `docs` จาก Web release commit แล้วตรวจ hash อยู่แล้ว ไม่ได้เขียนสมการ Swift ใหม่ แต่ยังตรึง V6.0.6 เพื่อรักษาผลทดสอบเดิม

เมื่อ Native ผ่าน free-install gate และได้รับอนุมัติจึงค่อยปรับ packaging:

1. Web release ที่ผ่านการอนุมัติระบุ version, source/release commit, asset manifest และ regression results
2. Native build รับ **Web release commit ที่อนุมัติแล้ว** เป็น input ดึง Engine/OCR/UI/assets ชุดเดียวกัน ตรวจ hash ก่อนและหลัง bundle ห้ามดึง latest branch แบบไม่ระบุ revision
3. Swift มีหน้าที่รับภาพ/เปิด WebView/จัดการไฟล์เท่านั้น ไม่เพิ่มสมการ ค่าชดเชย การปัด Spin หรือสูตรแปลงหน่วยแยกจากเว็บ
4. Native แสดง provenance ของ Web release ที่บรรจุไว้ และทดสอบผลจาก input เดียวกันกับเว็บ ไม่มี release ที่ผลคำนวณต่างเพราะเป็น iPhone/Windows
5. Native แบบ bundle/offline ต้อง rebuild/re-sign เมื่อเปลี่ยน Web release ไม่ได้อัปเดตเองทันทีเพียงเพราะเว็บไซต์เปลี่ยน การให้เว็บเป็น Source of Truth ไม่ใช่การสัญญาว่า binary เก่าจะมีสูตรใหม่โดยไม่ Build
6. ใช้ schema/กติกา merge จากระบบเว็บเดิม Safari และ Native ยังเป็นคนละ sandbox ไม่อ่านหรือทับ Profile/History ข้ามกันอัตโนมัติ

ยังไม่เปลี่ยน pin, workflow, Source Map, Engine, OCR, storage keys, website deployment หรือ Main ในรอบนี้

## แหล่งอ้างอิง

- [AltStore: เว็บไซต์และ Windows minimum OS](https://altstore.io/)
- [AltStore: คู่มือติดตั้ง Windows](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows)
- [AltStore: refresh 7 วันและเพดานแอป](https://faq.altstore.io/altstore-classic/your-altstore)
- [AltStore Classic 2.3 release notes](https://github.com/altstoreio/AltStore/releases/tag/v2.3)
- [Apple: Personal Team และข้อจำกัดบัญชีฟรี](https://developer.apple.com/help/account/basics/about-your-developer-account/)
- [Apple: Action Button](https://support.apple.com/guide/iphone/use-and-customize-the-action-button-iphe89d61d66/ios)
- [แผนรับภาพจริงเดิม — ยังไม่ได้ทำบน iPhone](native-ios-capture-v2/phase3a/REAL_CAPTURE_TEST_PLAN_TH.md)

## ขอบเขตการเปลี่ยนแปลงรอบนี้

แผนรอบแรกมีเฉพาะเอกสาร ต่อมา Phase 3B อนุมัติสร้าง unsigned IPA/CI Artifact บนสาขา Native แยกแล้ว ยังคงไม่มีการเปลี่ยนระบบหลัก ไม่รัน Apple Signing/Deploy ไม่เพิ่มข้อมูลยิงจริง และไม่แตะ Profile/History รออนุมัติก่อนเปลี่ยนระบบหลัก ส่วน free-device pilot ได้รับอนุมัติใน Phase 3B แล้ว
