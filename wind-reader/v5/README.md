# V5 Excel source audit (work in progress)

This branch starts at OCR commit `c79a0406d03afa7634dcd353a7c6ff50132cfd90`. No V5 calculation model is enabled. The calculation and storage code is unchanged.

The three supplied files were inspected by content type. `320-8.xls` is OOXML despite its extension. `new300.xls` and `280.xls` are OLE XLS and were converted from copies with LibreOffice for formula extraction. The original uploads were not modified. `workbook-source-map.json.gz` records sheets, visibility, every extracted formula with cell and direct references, defined-name keys, external link counts, and obvious formula/error tokens. Regenerate with `audit_workbooks.py` and the converted OOXML copies. Converted formulas require manual cross-check against original XLS semantics before numerical use; a zero count of error tokens is not proof of correct evaluation.

| Source | Sheets | Formula cells | Important coverage visible from sheet names |
|---|---:|---:|---|
| 320-8 | 22 | 12,024 | 1W, 2W, 3W, 6I; spin groups 7, 11, 30; Tomahawk and Spike branches |
| new300 | 21 | 2,577 | 1W, 2W, 3W; spin groups 7, 11, 30; Tomahawk, double Tomahawk, Spike, 1PS and 2PS |
| 280 | 23 | 60,414 | Multiple 1W distances, 6I and special references |

These are sheet inventories, not verified club/mode support. A formula cell may reference incomplete or incompatible inputs. The 75,015 extracted formulas have not been evaluated against independently calculated reference outputs. Therefore V5 currently has **no Excel-parity claim, no verified new shot coverage, and no 10,000-case acceptance**. No new engine should be enabled until input/output dependency paths, unit conversions, valid domains and reference results have been established per branch.

Legacy browser storage keys found in source: `pangyaxlab.windReader.inputHistory.v1`, `pangyaxlab.windReader.shotLearning.v1`, `pangyaxlab.manual.clubProfile.v1:<club>`, `pangyaxlab.adaptiveCalibration.v1`, `pangyaxlab.optionalAimModel.v1`, `pangyaxlab.oneShotAim.v1`, `pangyaxlab.greenGridYards`. IndexedDB names: `pangyaxlab.specialShots.v1` and `pangyaxlab-replays`. No schema migration or user-data write has been made. Local browser data is origin-scoped and cannot be counted or backed up from this workspace. Export/import and an origin-preserving Preview plan are prerequisites for any deployment.

The OCR regression PNGs `IMG_1058.PNG` and `IMG_1063.PNG` remain in `wind-reader/tests/fixtures/chronicle`; this commit does not alter OCR code.

## Implemented formula executor

`engine.mjs` executes independent compiled dependency closures for `320-8` sheets `1w toma s7`, `2w toma s7`, `3w toma s7`. Each closure contains 624 cells. It uses the existing expression evaluator without modifying legacy functions. `compile_tomahawk.py <OOXML-copy>` reuses the prior Formula Map for formulas and reads constants from the copy. No workbook-wide formula audit is repeated.

Inputs are source `Index!B1:B6` (distance, height, wind, source angle, slope, lie fraction). Result roots for the two source wind branches are `B22:B25` and `B27:B30`, respectively. Returned fields are source C, percent, caliper and fractional spin. They remain Unverified in application terms: source C to application PB/Aim conversion, arbitrary club-distance changes, PS/card bonus mapping, supported integer-spin adjustment and complete valid-distance domains are not established. The current guard conservatively rejects positive height, height <= -80, wind outside 0–9 and lie outside 75–100%; this is an implementation restriction, not a verified formula range. Do not present these results as gameplay-ready output or round spin alone.

`collect_references.py` reads reference outputs only from copies freshly recalculated by LibreOffice in a separate output directory. The checked-in references are 3 distinct hole/wind conditions × 3 clubs = 9 source calculations (36 numerical outputs). `node wind-reader/v5/parity.test.mjs` passed with maximum absolute error 3.268940673706311e-12. This demonstrates LibreOffice formula parity on those cases, not Microsoft Excel parity, full-domain validation or gameplay accuracy. No generated-engine output is used as an expected reference.

`node --test wind-reader/v5/engine.test.mjs` passes deterministic club separation, domain rejection and missing-source error checks. The two existing OCR parser/club test files also pass. Browser OCR has not been rerun in this change, since the OCR implementation and fixtures remain unchanged. No migration, user-storage operation, UI replacement or deployment is included.

## Shared multi-shot execution

`compile_models.py` uses the existing map and builds 36 source Index output branches for Dunk, Tomahawk and Spike groups. No universal club trajectory is inferred. 35 compile; `Index!K3 = (K2,K2/(B1/186))*0.1` contains a union operator and is explicitly Unsupported rather than silently rewritten. Batch `model-parity.mjs` compares the 3 freshly recalculated workbook conditions across those 36 branches: 108 cases, 630 matching numeric/blank fields, 3 explicitly Unsupported cases, 0 mismatches; maximum numerical error 1.5422330079672975e-11. Empty HWI outputs are preserved as null instead of being reported as zero.

Source unit trace: `Index!J2 = '1w toma s7'!B22 / B7 * B9` and `Index!J3 = (J2 / (B1/186))*0.1`. Source PB is therefore C divided by source B7 (45 here), multiplied by screen B9; source angle display then uses flag-distance-dependent scaling. These are retained as `pbScreen` and `aimScreen`. They are **not** claimed equivalent to application PB (0.22 grid squares) or physical degree Aim. A false unit conversion would be unsafe.

An isolated `/wind-reader/v5/` compact two-column experimental screen reuses the original OCR module and original input-history module, with links back to all existing library/history functions. New image selection clears screenshot-dependent fields; manual edits made during OCR are preserved. Source angle remains manual. No storage schema change is introduced. It is a local source-comparison interface, not a completed gameplay replacement. Browser/mobile tests for this screen have not yet run.

Remaining work: 6I and Double Shot output mapping, other workbook source branches, proven adjustable-distance/bonus and integer-spin relationships, application-unit conversion, full smart-history ranking/pairs and mobile acceptance. No extrapolation or source coefficients are invented. No V5 gameplay accuracy claim or Preview deployment is made.

## Follow-up validation and smart input history

- The freshly recalculated `case-0.xlsx` source cell `Index!K3` is an error cell with `#VALUE!`. This corroborates retaining the comma-union branch as Unsupported; it does not establish Microsoft Excel's result on every version. No union expression was silently replaced with a scalar expression.
- `units.mjs` implements the user's application conversion PB × 0.22 × 1.5 yards, followed by atan2(sideYards, flagDistance). Source screen normalization is a separate function; it does not claim source PB equals application PB. Physical Aim mapping is still unresolved.
- `smart-history.mjs` adds a separate additive key `pangyaxlab.v5.smartInputHistory.v1`. It records frequency/recency and distance-height pairs, supports negative/decimal prefixes, and merges backups idempotently without replacing existing records. Invalid entry imports are atomic. Existing storage schemas and user data are untouched. Pair suggestions require a button tap; merely displaying suggestions never changes height.
- Mobile UI now has recent/frequent ordering and Input History JSON export/merge. Screenshot wind/angle are never restored automatically. Tests use isolated synthetic storage objects, not the user's IndexedDB. No production-origin user data could be inspected or backed up in this workspace.
- Executed: 108 source parity cases, 630 matched fields, 3 Unsupported source-error cases, zero mismatches, max error 1.5422330079672975e-11. Engine/history/unit and existing input-history tests pass (three test files). Chromium and WebKit mobile viewport checks pass calculation, no horizontal overflow, numeric entry, autocomplete and history after reload. Real OCR checks: 40/40 fields (Chronicle ×2, Ice Spa, Blue Lagoon); separately synthetic checks: 20/20 fields. No physical iPhone test has been performed.

V5 remains incomplete: 6I and Double Shot mappings, adjustable club distance and Card/PS bonus relationships, coupled integer Spin, validated application PB/HWI/Aim mapping and full-domain 10,000-case reference testing are not implemented/verified. These are outstanding engineering work, not missing files or an environment blocker. Preview is withheld because gameplay acceptance is not met. No claim of a completed V5 or improved shot accuracy is made.

## 6I and Double Tomahawk preview coverage

The existing source map now compiles four additional branches. The 6I roots are `320-8 Index!A12:A15 / B12:B15`. The source takes club distance from `Index!B11` and supplies fixed Spin 6. Recalculated examples cover 158y at a 75y flag and 160y at an 80y flag. Coefficient LOOKUP uses the native last lower-or-equal table entry, whose final key is 156y. This preserves the workbook's behavior at 158/160 rather than inventing new coefficients. Caliper errors at flags 110, 118, 130 and 142 are surfaced as Unsupported.

Double Tomahawk uses `new300 Home!S18:S23 / T18:T22`. Its source Caliper denominator uses a fixed 328y scale, and the source spin is fractional. It does not expose arbitrary Card/PS adjustment or prescribed integer Spin. The 280 workbook's Home selector chooses separate 266/276/280/286 source sheets. Those profiles do not establish continuous scaling or compatible interpolation for the new models. No Double Spike output mapping has been verified.

For Double Tomahawk, `Home!S18` divides source C by 45 and applies the screen factor `B25`; the aim cell uses that PB and flag distance. HWI is taken directly from the source cell when present. For 6I the PB expression is instead `H17/0.2165*1.1` (or the corresponding headwind cell) and the source provides no aim root. Source PB/HWI/Aim values remain distinct from the application conversion 1 PB = 0.33 yards. There is no evidence for treating these source values as application PB or applying an extra screen factor.

The added reference suite checks 16 cases (38 numeric outputs, 8 source errors), in addition to the unchanged Index batch with 630 matched fields. References come from freshly recalculated LibreOffice workbook copies. This preview is for inspecting and comparing source formulas. It does not establish general playable ranges, arbitrary bonus coupling, integer-spin re-solving or on-course accuracy.
