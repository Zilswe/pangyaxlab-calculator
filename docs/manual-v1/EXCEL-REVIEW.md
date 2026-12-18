# การตรวจ My_ChoppeR ทั้ง 19 ไฟล์

ตรวจชื่อชีต เส้นทางเซลล์ที่คำนวณ Dunk/Tomahawk ระยะ 1W สปินที่ระบุ และผล cached ของชีตหน้าแรก โดยอ่าน .xlsx/.xlsm เป็นข้อมูลผ่าน openpyxl ซึ่งไม่มีการเรียก VBA ตรวจเฉพาะชุด My_ChoppeR ที่ขอจากไฟล์แนบ

- Special 280/8 ใช้ `Calculadora!I3:J9` จาก `DUNK_1W` สำหรับ Dunk Normal และ `Calculadora!E3:F8` จาก `CC` กับ `Caliper` สำหรับ Tomahawk สูตรระยะ Caliper ของ Tomahawk ใช้ `Caliper!F363` ซึ่งเป็น 280 + 10 + 8
- Ultimate 286/6 ใช้ `Calculadora!I3:J6` กับ `DUNK_1W` สำหรับ Normal ส่วน Tomahawk ในตัวอย่างเดิมให้ค่าต่ำกว่า 80% และ Caliper เป็น error จึงไม่เปิดชุดนี้
- 302/8 ใช้ `Calculadora!E3:F6` กับ `CC` และ `Caliper` สำหรับ Tomahawk 320y ส่วน Dunk ตัวอย่างเดิมเกิน 100% และ Caliper มี `#REF!` จึงไม่เปิดชุด Dunk
- 338/8 รุ่น xlsx มีช่องพื้นตัวอย่างเป็น 0 และ Tomahawk Caliper เป็น error จึงยังไม่เปิดผลคำนวณ รุ่น 254/0 และ 272/0 มีการจัดพิกัดช่องผลต่างจากชุดที่เปิดใช้
- Renewal Spin20 แยกชีต Tomahawk Sp7, Dunk Sp20 และ Dunk Sp30 รวมถึง Sp20_v2 ใน 338/8 บางรุ่นใช้ตัวเลือกบนชีตหน้าหลักและบางตัวอย่างให้ผลเกิน 100% หรือค่า FALSE รุ่นเหล่านี้ยังไม่ได้ถอดครบหรือเปิดใช้
- Renewal Spin11 ระบุช่วง 230–276 ที่ `BackDoor!A1` สำหรับฐานไม้และเพิ่ม 10y ใน Tomahawk ช่วงนี้ไม่ถึงฐาน 281y และไม่มีโบนัสการ์ด 8y ในสูตรนั้น

ชุดที่เปิดใช้ถอด AST จากสูตรจริงและค่าตารางที่เซลล์เป้าหมายอ้างถึง ใช้รูปแบบเดิมของสูตร SIN/COS, Lagrange, การปรับตามความสูงและพื้น, LOOKUP/VLOOKUP กับการปัด Caliper ตามแต่ละไฟล์ ข้อมูล 3 ชุดแยกคนละไฟล์และเลือกตามโปรไฟล์ตรงชุด ค่าเทียบใน `tools/*cache.json` ใช้ในชุดทดสอบ ส่วนเว็บประมวลผลสูตรตามค่าที่ผู้ใช้กรอก

| ไฟล์ | ชีตหลัก | เซลล์อ้างอิงและชุดสปิน | ตัวอย่างผล cached ของเซลล์ | VBA |
| --- | --- | --- | --- | --- |
| 254_0 - My_ChoppeR.xlsx | Calculadora | CC 1w Toma; MAINZ 2.660863171639877 / 4.292862611413049 | E4=None, F4=None, I4=None, J4=None | — |
| 272_0 - My_ChoppeR.xlsx | Calculadora | CC 1w Toma | E4=80.71671207942842, F4=81.08693506616707, I4=94.8960406350622, J4=95.44477211692156 | — |
| 280_8 - My_ChoppeR (Special).xlsx | Calculadora | CC 1w Toma; DUNK_1W 280 / 10 / 11; Caliper 280 / 298 | E4=81.4665638074494, F4=83.41597283041511, I4=96.5813789969081, J4=99.72602181980008 | — |
| 286_6 - My_ChoppeR (Ultimate).xlsx | Calculadora | CC 1w Toma; DUNK_1W 286 / 11 / 11; Caliper 286 / 302 | E4=76.61684613466767, F4=78.89585682355727, I4=93.5778603528081, J4=96.61723201844661 | — |
| 302_8 - My_ChoppeR.xlsx | Calculadora | CC 1w Toma; DUNK_1W 302 / 10 / 10; Caliper 302 / 320 | E4=87.16406420177012, F4=87.65446218493584, I4=102.24009659615045, J4=103.0792192182769 | — |
| 338_8 - My_ChoppeR.xlsx | Calculadora | CC 1w Toma; DUNK_1W 338 / 11 / 11; Caliper 338 / 356 | E4=68.78264120983386, F4=68.91793513335443, I4=83.34695987251773, J4=83.53141336992776 | — |
| Excel 230-276 - My_ChoppeR - Renewal Spin11.xlsm | My_ChoppeR | BackDoor 286 / Tomahawk 1w Sp7 | E6=75.99075584910672, F6=75.99075584910672, I6=None, J6=None | มี |
| Excel 266_0 - My_ChoppeR - Renewal Spin20.xlsm | My_ChoppeR | Tomahawk 276 / Tomahawk 1w Sp7; Dunk Sp20 266 / Dunk 1w Sp20; Dunk Sp30 266 / Dunk 1w Sp30 | E6=105.30808372709029, F6=105.30808372709029, I6=116.0797233824153, J6=116.0797233824153 | มี |
| Excel 280_6 - My_ChoppeR - Renewal Spin20.xlsm | My_ChoppeR | Tomahawk 296 / Tomahawk 1w Sp7; Dunk Sp20 280 / Dunk 1w Sp20; Dunk Sp30 280 / Dunk 1w Sp30 | E6=122.98027093094868, F6=122.98027093094868, I6=135.52307129054452, J6=135.52307129054452 | มี |
| Excel 286_6 - My_ChoppeR - Renewal Spin20.xlsm | My_ChoppeR | Tomahawk 302 / Tomahawk 1w Sp7; Dunk Sp20 286 / Dunk 1w Sp20; Dunk Sp30 286 / Dunk 1w Sp30 | E6=118.82128763933494, F6=118.82128763933494, I6=131.27732117117057, J6=131.27732117117057 | มี |
| Excel 290_6 - My_ChoppeR - Renewal Spin20.xlsm | My_ChoppeR | Tomahawk 306 / Tomahawk 1w Sp7; Dunk Sp20 290 / Dunk 1w Sp20; Dunk Sp30 290 / Dunk 1w Sp30 | E6=105.24388792918357, F6=105.24388792918357, I6=117.57365128999902, J6=117.57365128999902 | มี |
| Excel 292_0 - My_ChoppeR - Renewal Spin20.xlsm | My_ChoppeR | Tomahawk 302 / Tomahawk 1w Sp7; Dunk Sp20 292 / Dunk 1w Sp20; Dunk Sp30 292 / Dunk 1w Sp30 | E6=97.94530062903974, F6=97.94530062903974, I6=108.90351788641158, J6=108.90351788641158 | มี |
| Excel 292_8 - My_ChoppeR - Renewal Spin20.xlsm | My_ChoppeR | Tomahawk 310 / Tomahawk 1w Sp7; Dunk Sp20 292 / Dunk 1w Sp20; Dunk Sp30 292 / Dunk 1w Sp30 | E6=95.80371094889932, F6=95.80371094889932, I6=108.90351788641158, J6=108.90351788641158 | มี |
| Excel 302_8 - My_ChoppeR - Renewal Spin20.xlsm | My_ChoppeR | Tomahawk 320 / Tomahawk 1w Sp7; Dunk Sp20 302 / Dunk 1w Sp20; Dunk Sp30 302 / Dunk 1w Sp30 | E6=93.2111777525301, F6=93.2111777525301, I6=106.28798783528862, J6=106.28798783528862 | มี |
| Excel 304_6 - My_ChoppeR - Renewal Spin20.xlsm | My_ChoppeR | Tomahawk 320 / Tomahawk 1w Sp7; Dunk Sp20 304 / Dunk 1w Sp20; Dunk Sp30 304 / Dunk 1w Sp30 | E6=93.2111777525301, F6=93.2111777525301, I6=105.77435496354764, J6=105.77435496354764 | มี |
| Excel 314_8 - My_ChoppeR - Renewal Spin20.xlsm | My_ChoppeR | Tomahawk 332 / Tomahawk 1w Sp7; Dunk Sp20 314 / Dunk 1w Sp20; Dunk Sp30 314 / Dunk 1w Sp30 | E6=90.22466272015522, F6=90.22466272015522, I6=103.25298515468347, J6=103.25298515468347 | มี |
| Excel 320_8 - My_ChoppeR - Renewal Spin20.xlsm | My_ChoppeR | Tomahawk 338.0 / Tomahawk 1w Sp7; Dunk Sp20 320.0 / Dunk 1w Sp20; Dunk Sp30 320 / Dunk 1w Sp30 | E6=88.78161398, F6=88.78161398, I6=101.7815212, J6=101.7815212 | มี |
| Excel 338_8 - My_ChoppeR - Renewal Spin20.xlsm | My_ChoppeR_338sc | Tomahawk 356 / Tomahawk 1w Sp7; Dunk Sp20 338 / Dunk 1w Sp20; Dunk Sp20_v2 338 / Dunk 1w Sp20; Dunk Sp30 338 / Dunk 1w Sp30 | E6=82.40581938908342, F6=82.40581938908342, I6=95.46771528446622, J6=95.46771528446622 | มี |
| Excel 342_8 - My_ChoppeR - Renewal Spin20.xlsm | My_ChoppeR | Tomahawk 360 / Tomahawk 1w Sp7; Dunk Sp20 342 / Dunk 1w Sp20; Dunk Sp30 342 / Dunk 1w Sp30 | E6=False, F6=False, I6=96.67740771450437, J6=96.67740771450437 | มี |

## 2W / 3W จาก Special 280/8

Special 280/8 มีตารางของแต่ละไม้ในชีต `CC` และตาราง Caliper แยกคอลัมน์ ชุด `280-8-woods.json` ถอดเฉพาะเซลล์และการอ้างอิงของ 2W กับ 3W จากไฟล์นี้ด้วย `tools/extract.py --model 280-8-woods` ส่วน Ultimate และ Renewal มีโครงสูตรหลายไม้ของตนเองและยังไม่ได้เปิดใช้สำหรับ 2W/3W

| ช็อต | ระยะหลังชดเชย VF/VB | ผลใน Calculadora | Caliper | ช่วงระยะหลา |
| --- | --- | --- | --- | --- |
| 2W Dunk Normal 260y | `CC!J83:J84` | `I12:J15` | `H183:H363` | 125.12–234.10 |
| 2W Tomahawk Power Shot 278y | `CC!J47:J48` | `E12:F14` | `I291:I363` | 227.48–286.01 |
| 3W Dunk Normal 240y | `CC!J101:J102` | `I19:J22` | `K183:K363` | 118.15–216.97 |
| 3W Tomahawk Power Shot 258y | `CC!J65:J66` | `E19:F21` | `L291:L363` | 216.20–270.19 |

ระยะเต็มไม้ตรวจจาก `Caliper!H363/I363` สำหรับ 2W และ `K363/L363` สำหรับ 3W ส่วน Power Shot ทั้งสองชุดรวมการ์ด +8y แอปใช้ช่วงระยะจากจุดอ้างอิงใน `CC` ตรวจทั้งระยะก่อนและหลังชดเชย และจำกัด Dunk 60–100% กับ Tomahawk 80–100% หากออกนอกช่วงหรือค่าแรงตีหรือ PB จากเซลล์หลักผิดพลาด เว็บจะแสดงคำเตือน

ทดสอบสำเนา workbook ด้วย LibreOffice Calc โดยแก้เฉพาะ `Calculadora!B1:B7` และเก็บผลใน [ชุดเทียบผล VF/VB](tools/woods-calc-cache.json) รวม 16 กรณีจาก 2 อินพุตต่อชุด ความต่างสูงสุดของผลแรงตี, Caliper และ PB ต่ำกว่า `1e-9` ต่อค่า และ Spin ของ Dunk ตรงกันทุกกรณีที่ทดสอบ

ทำซ้ำบนเว็บที่เผยแพร่แล้วพบว่า Tomahawk เริ่มด้วยโหมด Normal และเมื่อเปลี่ยนเป็น Power Shot โปรไฟล์ Kooh 281/299y ยังไม่มีสูตรอ้างอิง ตัวอย่าง Special 280/298y ที่ 242.35y คำนวณได้ ส่วน 230.83y ต่ำกว่าช่วงของชุด 298y อีกกรณีคือ 285y ลม 9 มุม 90° ซึ่งเว็บเดิมระงับผลทั้งหมดเพราะ `Calculadora!E6:E7/F6:F7` ให้ `#VALUE!` ผล PB, % และ Caliper จาก workbook ยังเป็นตัวเลข จึงแสดงผลที่คำนวณได้และเว้นเฉพาะจุดเล็งเสริมที่ผิดพลาด

## 1W 285y Normal / 303y Power Shot

ตรวจระยะไม้จาก Caliper และตาราง 1W ของ My_ChoppeR ทั้ง 19 ไฟล์ ยังไม่พบตารางสำหรับ 285y Normal หรือ 295y + การ์ด 8y = 303y Power Shot ที่ยืนยันได้

| ผล | เส้นทางสูตร Special 280/8 |
| --- | --- |
| Power % | Dunk ใช้ `DUNK_1W!F19:F20` และตารางระยะ `B:C` ของโปรไฟล์ ส่วน Tomahawk ใช้ `CC!F15:F16` และจุดอ้างอิง `CC!B4:B8` ที่แรง 80–100% |
| Caliper | Dunk ใช้ `DUNK_1W!X1:X307` ที่อ้างระยะ `D1` ส่วน Tomahawk ใช้ `Caliper!F291:F363` ซึ่งระยะเต็มมาจาก `Caliper!B1 + 10 + B3` |
| PB / PB/4 | `Calculadora!I3:J3` (Dunk) และ `E3:F3` (Tomahawk) ใช้สูตรชดเชยของ workbook แล้ว PB/4 หารจาก PB ก่อนปัดเศษ |
| Estimated Aim | ใช้ PB/4 ของชุดที่คำนวณได้และตัวคูณ 4.6/3.45 จาก Calibration #001 ตัวคูณนี้ไม่มีข้อมูลยืนยันสำหรับโปรไฟล์ 285/303y |

คำนวณสำเนา Special ด้วย LibreOffice Calc ที่ระยะหลุม 246y, สูง +1.46m, ลม 4, มุม 30°, พื้น 100%, ความเอียงลูกและกรีน 0 เมื่อเปลี่ยนเฉพาะ `DUNK_1W!D1` และ `Caliper!B1` จาก 280 เป็น 285 ผลฝั่ง VF ของ Dunk เปลี่ยน Caliper 274.5555556 → 279.4583333y โดย Power % คงที่ 98.0494809 และ PB คงที่ 8.9738479 ส่วน Tomahawk เปลี่ยน Caliper 247.5055556 → 251.6583333y โดย Power % คงที่ 82.8412084 และ PB คงที่ 5.3004293 ตัวเลขเหล่านี้เป็นผลทดลองเปลี่ยนเซลล์ในสำเนาเพื่อแยกการอ้างอิง เว็บงดใช้เป็นคำตอบสำหรับ 285/303y

ตรวจการประมาณเชิงเส้นกับแถวข้อมูล Renewal Spin20 ที่มีคำตอบจริงแล้ว เมื่อประมาณ Dunk Sp20 ที่ฐาน 286y จากฐาน 280y และ 292y ค่า `D34` ได้ 250.317y เทียบกับ 250.373y ในตารางจริง เมื่อประมาณ Tomahawk Sp7 ที่ 302y จาก 296y และ 306y ค่า `D27` ได้ 295.4062y เทียบกับ 295.443y ในตารางจริง ผลนี้แสดงความต่างในแถวข้อมูลต้นทาง ยังใช้รับรอง Power %, PB หรือ Estimated Aim ที่ 285/303y ไม่ได้ ต้องมีตารางตรงโปรไฟล์หรือสูตรที่ยืนยันการแปลงระยะ สปิน ลม และ HWI พร้อมข้อมูลเปรียบเทียบอิสระ

ดูผลทดสอบ Leave-One-Profile-Out และข้อมูล Hole-in-One ของ 285y ใน [รายงาน backtest](PROFILE-285-BACKTEST.md)
