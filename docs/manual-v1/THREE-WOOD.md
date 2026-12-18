# 3W Normal Dunk • V4.12

V4.11 d84e316d03d3 (feature/wind-reader-v2-ios) calls dunkNormal in
wind-reader/v4/integration.mjs before calculation. workbookFor compares the
Normal value against clubReferences['3W'].normal (240). Only 280-8-woods
was imported. The 1W estimation path does not apply. Replaying 181.14y,
−0.30m, 4m, 128.6° (51.4° VB) reproduced the rejection at 252y.

| Workbook | 3W Normal | raw and adjusted pin (y) | Calculadora VF/VB | use |
|---|---:|---:|---|---|
| Special 280/+8 | 240 | 118.15–216.97 | I19:J22 | existing exact path |
| Ultimate 286/+6 | 246 | 121.10–222.40 | I18:J21 | lower comparison |
| My_ChoppeR 302/+8 | 262 | 133.37–237.60 | I19:J22 | upper comparison |

Full Normal is Caliper!K363. Check CC!B93 and D96 for pin bounds,
J101:J102 for compensated pin. Power must be 60–100%. Inputs B1:B7
use distance, elevation, wind, Excel angle, zero slopes and full terrain.
Generate the additional tables with tools/extract.py using --model
286-6-3w or 302-8-3w and the matching xlsx. No macros required.

Renewal 292/+8 has Dunk Sp20!A113 = 252, but My_ChoppeR!AF14:AG17
uses the Spin 20 model (H132:I132), not the player's 0–11 range.
Do not clamp or scale its Spin. The different bonuses on the two xlsx
references are not inputs to Dunk Normal.

Only opt-in comparison is available at 252y. Each row retains the source
Caliper, PB and Spin. Power shown is Caliper / 252 × 100, with the source
percentage in Advanced. Aim is the existing PB-based estimate. Neither row
is a calibrated prediction. Even when Spin agrees, no blending is applied.
A matching low-spin workbook or independent 252y observations are needed.

tools/three-wood-calc.json contains LibreOffice Calc results from separate
xlsx copies of the dependency cells for each input. For each workbook, copy
all referenced cells without relocating them, override Calculadora!B1:B4,
recalculate, then read the four cells above in order [PB, %, Caliper, Spin]
for I (VF) and J (VB). Four input sets × two directions × three profiles.
