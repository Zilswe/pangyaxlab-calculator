# V6.0.7 Special Shot Formula Coverage

Reproduce: `node scripts/v607-coverage.mjs`. Synthetic probes, not real gameplay. Exact registered ranges only; no estimation in this matrix. Wind 3m, bearings 0/60/90/120/180/240/270/300/360, flag 160/220/280y, height −6/0/+6m, Lie100%, Slope0, screen1, Actual Spin cap21. Missing families receive 9 direction probes only. Not a claim of full continuous domain support.

| Club | Shot | PS | Exact effective ranges (y) | Formula groups | Numeric Excel-reference results / probes | Native integer results | Unsupported |
|---|---|---|---|---|---|---|---|
| 1W | tomahawk | 1 | 276, 292, 296, 302, 318, 338 | 7, 30 | 242/486 | 115 | 244 |
| 1W | tomahawk | 2 | 328, 348 | 7, 30 | 138/162 | 0 | 24 |
| 1W | spike | 1 | 276, 292, 296, 302, 318, 338 | 7, 30 | 209/486 | 95 | 277 |
| 1W | spike | 2 | 328, 348 | 7, 30 | 98/162 | 0 | 64 |
| 1W | double-tomahawk | 1 | — | — | 0/9 | 0 | 9 |
| 1W | double-tomahawk | 2 | 286, 302, 306, 312, 328 | 7 | 198/405 | 117 | 207 |
| 1W | double-spike | 1 | — | — | 0/9 | 0 | 9 |
| 1W | double-spike | 2 | — | — | 0/9 | 0 | 9 |
| 1W | cobra | 1 | — | — | 0/9 | 0 | 9 |
| 1W | cobra | 2 | — | — | 0/9 | 0 | 9 |
| 2W | tomahawk | 1 | 256, 272, 276, 282, 298, 318 | 7 | 259/486 | 114 | 227 |
| 2W | tomahawk | 2 | — | — | 0/9 | 0 | 9 |
| 2W | spike | 1 | — | — | 0/9 | 0 | 9 |
| 2W | spike | 2 | — | — | 0/9 | 0 | 9 |
| 2W | double-tomahawk | 1 | — | — | 0/9 | 0 | 9 |
| 2W | double-tomahawk | 2 | — | — | 0/9 | 0 | 9 |
| 2W | double-spike | 1 | — | — | 0/9 | 0 | 9 |
| 2W | double-spike | 2 | — | — | 0/9 | 0 | 9 |
| 2W | cobra | 1 | — | — | 0/9 | 0 | 9 |
| 2W | cobra | 2 | — | — | 0/9 | 0 | 9 |
| 3W | tomahawk | 1 | 236, 252, 256, 262, 278, 298 | 7 | 230/486 | 93 | 256 |
| 3W | tomahawk | 2 | — | — | 0/9 | 0 | 9 |
| 3W | spike | 1 | — | — | 0/9 | 0 | 9 |
| 3W | spike | 2 | — | — | 0/9 | 0 | 9 |
| 3W | double-tomahawk | 1 | — | — | 0/9 | 0 | 9 |
| 3W | double-tomahawk | 2 | — | — | 0/9 | 0 | 9 |
| 3W | double-spike | 1 | — | — | 0/9 | 0 | 9 |
| 3W | double-spike | 2 | — | — | 0/9 | 0 | 9 |
| 3W | cobra | 1 | — | — | 0/9 | 0 | 9 |
| 3W | cobra | 2 | — | — | 0/9 | 0 | 9 |

Every failed probe, exact source attempt and reason is retained in [coverage-cases.csv](coverage-cases.csv); aggregated exact reasons are in [coverage-summary.json](coverage-summary.json). Numeric reference results with fractional Spin are NOT certified integer playable shots. All successful outputs retain Unverified/Estimated game status.

## Source limitations

- `320-8 Index!K3` (1W Tomahawk PS1 s7 headwind) remains source/compiler Unsupported. Auto does not repair the comma-union expression. s30 may be evaluated, but rejected if actual Spin exceeds21.
- `new300 Home!AA19/AB19` (Tomahawk PS1 s30) depend on text Z19 and remain an explicit source error.
- `new300 Home!R17` labels the S18:S23/T18:T22 outputs `1w2p to s7`; backing sheet `1w D.toma s7`. Correct registration is PS2 effective328y, accessible as Tomahawk PS2 and Double Tomahawk. Head branch has no HWI root; none is invented.
- 2W/3W Spike and Tomahawk PS2 have no registered model in the existing map. No 1W substitute is used.
- No distinct Cobra or Double Spike sheet/Home output was identified among the existing66 sheets in the three source workbooks. Spike PS2 is not assumed to mean Double Spike.
- Additional 280.xls Spin30 Spike roots exist but are not yet a verified executable mapping: Home!H35:H38 → `286+6สไป 30!B9:B12`; Home!L35:L38 → `280+6 สไป 30 !B42:B45`; Home!N27:N30 → `สไป 30 276+6!B9:B12`. Profile/PS/output-unit validation is missing; they are not falsely marked absent or enabled.
- FALSE/non-numeric table results, power outside0–100%, source errors and actual Spin outside0–21 remain Unsupported. This matrix does not certify integer inverse solutions where none exists.
- Dynamic/interpolated ranges remain the existing model only, with their uncertainty labels; this fix does not extend coefficients or physics.
