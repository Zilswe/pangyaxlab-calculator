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
