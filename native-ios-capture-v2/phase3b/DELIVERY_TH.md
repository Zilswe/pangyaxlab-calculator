# ส่งมอบ XLab.ipa — Phase 3B Free Native Installation

- Branch: `feature/ios-native-capture-v2-phase3b-free`
- Packager commit ที่ผ่าน CI: `52fe62147905b5a67e7bc205c607acdab59d4d0b`
- [GitHub Actions Run 51854288763](https://github.com/Zilswe/pangyaxlab-calculator/actions/runs/51854288763): **success**, packaging tests **5/5 ผ่าน**
- Artifact: **XLab-free-install-unsigned-IPA**, ID `17874574188`, เก็บถึง `2027-03-25T22:00:37Z`
- ชื่อไฟล์ที่นำเข้า Sideloadly: **XLab.ipa** ขนาด **5,521,333 bytes** ไม่ใช่ outer artifact ZIP
- Version 0.3.0 (1), Bundle ID `com.zilswe.xlab.capture`, ARM64/iPhoneOS, minimum iOS 26.0, SDK ที่คอมไพล์เดิม 26.5

SHA-256 ของ IPA ก่อน self-sign:

```text
cea4beb90cb96429c40920a472d75d95d01fd5170e1cd10ff4ec26538db7c5c5
```

ดาวน์โหลด Artifact จาก GitHub และตรวจไฟล์ส่งมอบซ้ำแล้ว:

| รายการ | ผล |
|---|---|
| โครงสร้าง `Payload/XLabNativeCapture.app/` และ executable permissions | ผ่าน |
| ARM64 / iPhoneOS ไม่ใช่ Simulator | ผ่านจาก Mach-O load commands |
| Info.plist / Bundle ID / version | ผ่าน |
| App Intent discoverable/foreground และ screenshot parameter | ผ่านการตรวจ metadata |
| Calculator จาก Git source | **144/144 SHA-256/bytes ตรงต้นฉบับ** |
| ไฟล์ app ทั้งหมดเทียบ Device Archive ที่อนุมัติ | **153/153 ไฟล์ byte-identical** |
| Hash ไฟล์ที่ดาวน์โหลดเทียบ checksum/CI report | ตรงกัน |
| Apple account/password/signing keys ใน CI | ไม่ใช้/ไม่มี ผู้ใช้ self-sign บน Windows เอง |
| Self-sign/install/App Intent/Action Button บน iPhone จริง | **ยังไม่ได้ทำ** |
| ภาพจริง/Auto Refresh บน iOS 27.3 | **0/30, ยังไม่ยืนยัน** |

Source Native ยังคง `1fb38cc`, Packaging เดิม `95646c7`, Calculator V6.0.6 release tree `ad80f75391ad8d275d59a59281ca817f3d474143` ไม่มีการเปลี่ยนไบต์ใน app ระหว่างแปลง container เป็น IPA ไม่มีการเซ็นใน GitHub

Sideloadly v0.80.0 จาก [ผู้พัฒนา](https://sideloadly.io/) ระบุ Windows/iOS 27+ และ free Apple IDs จริง แต่การรองรับที่ผู้พัฒนาระบุไม่ใช่ผลทดสอบ XLab บน iPhone ของผู้ใช้

อ่าน [คู่มือติดตั้ง/Developer Mode/Auto Refresh/AltStore fallback](SIDELOADLY_INSTALL_TH.md) แล้วเริ่ม self-sign ด้วยบัญชีฟรีบน Windows ของตนเอง ใช้ [แผนทดสอบ Native](REAL_DEVICE_TEST_TH.md) เก็บผลจริง ไม่ต้องรออนุมัติแผนใหม่ แต่ไม่ใช้เงิน/ไม่ Jailbreak/ไม่เปลี่ยนสูตร

คู่มือ Shortcut เว็บแก้เป็น **Take Screenshot → Copy to Clipboard → Open App → Chrome** แล้ว ตาม [คู่มือนี้](WEB_SHORTCUT_CHROME_TH.md) ต้องเปิดแท็บ `/v5/` เดิมไว้ก่อน เพราะ Open App ไม่ได้เลือก URL ให้เอง ไม่มีการแก้ Shortcut บนเครื่องหรือ deploy เว็บไซต์แทนผู้ใช้

Main, `publish/v5`, Engine/OCR และข้อมูล Profile/History ไม่ถูกแก้ไข ไม่มี Apple Developer Program/TestFlight หรือบริการเสียเงิน
