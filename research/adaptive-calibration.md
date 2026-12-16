# V4.13 · Adaptive Calibration

## Formula coverage reviewed at V4.12 e3de4cb

The V4.12 workbooks, formula graphs and range guards provide the baseline. The original workbook inventory and per-cell references are in [README.md](README.md). The imported runtime reads the following roots. Each VF/VB column pair is evaluated separately.

| Club and shot | Workbook and cells | Coverage |
| --- | --- | --- |
| 1W Dunk | My_ChoppeR Special 280/+8, Ultimate 286/+6 and 302/+8. `Calculadora!I3:I9` / `J3:J9`, `DUNK_1W!J13:J14` | Direct 280 and 286. The 302 Dunk knot participates in the existing Experimental path. The 280–302 estimate requires compatible inputs and Spin. |
| 1W Tomahawk | My_ChoppeR 280/+8 and 302/+8. `Calculadora!E3:E8` / `F3:F8` and `CC!J11:J12`. The 302 table uses `CC!E15:E16` and `Caliper!F291:F363`. | Direct 298y and 320y Power gauges within their individual table ranges. The recovered edges of the 302 table are Experimental. The 226.18y low-power case is Unsupported for 1W 302y. |
| 2W Dunk / Tomahawk | My_ChoppeR Special 280/+8. `Calculadora!I12:I15` / `J12:J15` with `CC!J83:J84` for Dunk. `Calculadora!E12:E14` / `F12:F14` with `CC!J47:J48` for Tomahawk. Ultimate 286/+6 and 302/+8 mappings in [woods.py](woods.py). | Direct 260y. Additional direct Excel branches labeled Experimental for 266/282y. |
| 3W Dunk / Tomahawk | My_ChoppeR Special 280/+8. `Calculadora!I19:I22` / `J19:J22` with `CC!J101:J102` for Dunk. `Calculadora!E19:E21` / `F19:F21` with `CC!J65:J66` for Tomahawk. Ultimate 286/+6 and 302/+8 CC mappings in [woods.py](woods.py) and [v412-three-wood.mjs](../manual-v1/v412-three-wood.mjs). | Direct 240y. Experimental 246/262y. 252y Dunk Spin 0–11 remains Unsupported. |
| 1W, 2W, 3W Renewal | Renewal Spin20 books. `Dunk Sp20!H:I` beginning at rows 17, 73, 129 and `Tomahawk!H:I` at 17, 54, 91. Each block contains PB, Power, Caliper and Spin. | Experimental at mapped profiles, including Tomahawk 2W/3W alternatives. Same-family Tomahawk Sp7 interpolation is Experimental. |
| 1W high Spin and Spike | Renewal `Dunk Sp30!H17:I20` / `H54:I57`, `Tomahawk!H128:I131`, `Spike!H17:I20` / `H54:I57`. Renewal Spin11 workbook `BackDoor!H17:I20` / `H54:I57`. | Experimental. Formula errors and out-of-range outputs remain Unsupported. |
| 6I Beam | Renewal first sheet `B13`, `A14:B16` and `6I!H18`, `V18`, `N17:N82`. | Experimental at mapped even Normal ranges 140–156y and supported pin range. The block provides no comparable Spin measurement. |

The complete per-workbook range, bonus, Spin and sheet mapping is encoded in [physics.json](../wind-reader/v4/physics.json), [woods.json](../wind-reader/v4/woods.json) and [compile.py](compile.py). PB and PB/4 remain Excel-derived. Estimated Aim is computed in JavaScript using PB magnitude. The player chooses left/right separately from VF/VB. OCR, wind-axis review, and the existing saved profiles feed the same baseline calculator.

## Sample quality and validation

- New records retain baseline results, actual input values and outcome, confirmation, and signed short/long and left/right misses in yards. The existing Shot History store and JSON schema preserve older records. New miss measurements are descriptive until there is evidence for a landing-error model.
- The calibration key includes club, Normal, shot and mode, bonuses, Spin, conditions, VF/VB, dial, signed Aim direction, ground 100%, slope 0, reference and exact baseline outputs. A user confirms the conditions at recording. Interpolated, unsupported and anchor comparison results stay outside training.
- One median residual per UTC day and metric limits repeats. Duplicate IDs and equal same-day residuals count once. A record must show confirmed matching equipment and a successful outcome with zero recorded misses. Spin must match for the continuous metrics. A signed Aim residual needs matching known sides.
- A chronological split uses at least four usable training days and three later validation days. Training residuals outside the metric cap or median absolute deviation bound are removed. All validation days remain in the score. Acceptance requires improvement on every validation day, an absolute gain at the metric resolution and at least 15% lower MAE.
- The checkbox defaults to off, and applying a correction requires explicit approval of the displayed validation result. Updated evidence is checked again. Rollback and reset change approval state. JSON export/import exchanges observations without active approvals. Power compares measured percentages, Caliper compares yards and Aim compares signed angles. Spin is reported as a diagnostic because a different Spin would require rerunning the original formula branch.
- No eligible real shots exist for the new matched training and validation process at delivery. Real baseline versus Adaptive MAE is unavailable. The regression dataset is synthetic and tests behavior only. Its seven-day fixture reduces Caliper MAE from 0.40y to 0, Power MAE from 0.125 or 0.20 percentage points to 0 depending on the fixture, and signed Aim MAE from 0.02° to 0.
