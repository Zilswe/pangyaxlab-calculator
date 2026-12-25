# V6.0.7 — Formula Recovery & Calibration

Base/restore source: `ef3ede3e97fbde090aec3b964a90cd3bc4c6a950`. Candidate only; not deployed. No new engine, original workbook edits, user-history import, calibration storage or gameplay samples.

## Root cause and narrow repairs

`320-8 Index!K3` is `=(K2,K2/(B1/186))*0.1`, a comma union that returns `#VALUE!`. Its actual headwind trajectory roots `1w toma s7!B27:B30` are available in the existing dependency closure. `K2=B27/45×screen` is valid. The corresponding tailwind `Index!J3`, PS2 `K11`, 2W `S19` and new300 `Home!H19/L19/T19` all use the same scalar output wrapper:

`Aim Excel = PB Excel / (Flag Distance / 186) × 0.1`

The recovery layer applies that wrapper to K2, retaining the original headwind B27:B30 coefficients, power, spin and 360-step Caliper. It does **not** substitute tailwind or another club. Original K3 and the original compiled Unsupported model remain untouched; recovery is a separate immutable model view with its original error and citations in diagnostics.

`new300 Home!AA19/AB19` divide by text heading `Z19`. Their valid PB roots and neighboring `W19/X19/S19/T19`, plus `320-8 Index!R11/S11`, support the same narrow wrapper repair. The original models still error. The PS2 s30 formula is now registered for source recovery, but its actual Spin in the reference cases is above21 and remains unusable with this character limit. Recovery never means overriding the Spin cap.

The existing 1W Tomahawk PS2 parametric family lacked the s7 pair: new300 `Home!S18:S23/T18:T22` (`1w D.toma s7`, effective328y) ↔ 320-8 `Index!J10:J15/K10:K15` (`1w 2ps toma s7`,348y). It is now connected to the existing condition-dependent Power/fractional-Spin-gain/Caliper-step mechanism. Only interpolation328–348y is newly enabled for that pair; no new extrapolation is enabled. Existing valid estimates are tried first and retained. Recovered PS1 anchors may fill318–338y; new extrapolation from recovered anchors is refused.

Priority is **Exact → Recovered → Calibrated → Estimated → Unsupported**, including club-comparison ordering. There is **no new Calibrated model activated**: only two primary range anchors are available for this new interpolation, without an independent interior-range reference to establish calibration accuracy. Interpolation remains Estimated; it is never promoted to Calibrated or Exact. Exact results always win, including an alternate valid Exact Spin Group.

## Numerical example — synthetic diagnostic input

1W Tomahawk PS1 effective338y; flag220y, height0m, wind3m, dashboard120° (head branch, source acute60°), Lie100%, Slope0, screen1, MaxSpin21. This is a test input, not a newly claimed real shot.

| Output | Original workbook cells | Recovered candidate |
|---|---:|---:|
| Caliper y | 220.638888888889 | 220.638888888889 |
| Power % | 65.050307055299 | 65.050307055299 |
| Excel Spin | 4.418361622529 | 4.418361622529 |
| PB Excel | 5.459597983663 | 5.459597983663 |
| Aim Excel | `#VALUE!` in K3 | 0.461584193164 |
| HWI | K7 empty | Unavailable, not synthesized |

Before recovery the engine rejected the entire result because of K3. After recovery the numerical reference result is available, explicitly Recovered. Fractional Spin is **not** rounded into a claimed integer solution. Manual Spin without a complete native solution stays Unsupported. PB/Aim game-unit and compensation-direction verification remains unchanged; this repair does not establish a new game-unit conversion or prove gameplay accuracy.

## Independent worksheet recalculation

Used the existing source models/map and converted source copies. Only16 separate repaired copies were written (eight input scenarios × new300/320-8). No full66-sheet extraction was repeated. Source/original workbook SHA-256 hashes were verified unchanged. Targeted original root formulas and dependencies for72 primary models are in [SOURCE_EVIDENCE.json](SOURCE_EVIDENCE.json).

LibreOfficeDev26.8 recalculated the repaired copies independently of the JavaScript evaluator. The fixture includes24 repaired-model cases,123 numeric comparisons, and one preserved source-invalid case:1W headwind at height−80m/wind9/source angle0 returns `#DIV/0!` in its underlying trajectory, even after K3 is repaired. That case remains Unsupported.

| Output | Maximum absolute difference vs recalculated repaired copy |
|---|---:|
| Caliper | 3.410605131648481e-13 |
| Power | 1.8474111129762605e-13 |
| Spin | 1.9522161665008753e-12 |
| PB | 5.861977570020827e-14 |
| Aim | 5.329070518200751e-15 |
| HWI where originally present | 2.220446049250313e-15 |

Tolerance is `1e-7 × max(1,abs(reference))`. Valid K2/K4:K6 also agree with the earlier **unpatched** workbook fixture. These error figures measure implementation parity with the explicitly repaired-copy formulas; they are **not original Exact parity for the broken Aim cells**, a Microsoft Excel desktop run, or measured improvements in game accuracy.

The new PS2 s7 interpolation reproduces both independent worksheet endpoints for20 numeric checks with zero measured discrepancy in the chosen test conditions. **Interior-range accuracy is not measured** because no independent interior reference exists. Endpoint agreement alone is not validation of the interior model.

## Coverage before/after

The same6,804 inputs were evaluated on an unchanged, hash-checked `ef3ede3` snapshot and the candidate. They cover 1W base300/310/320 and each club's own20/40y offsets, PS0/1/2 with effective bonuses0/18/28, all three priority shots, multiple flag distances, height−80…+20, winds0/2/6/9, head/tail/crosswind and mirrored angles, Lie85/98/100, positive/negative/zero Slope and screen1/1.5. This is documented structured sampling, not the entire Cartesian domain.

| Family | Unsupported before | Unsupported after | Reduction |
|---|---:|---:|---:|
| 1W Tomahawk PS1 | 115 | 73 | 42 |
| 1W Tomahawk PS2 | 121 | 78 | 43 |
| All27 Club/Shot/PS families | 5,485 | 5,400 | **85** |

**Exact numerical results changed:0. Previously working cases lost:0.** The remaining families have unchanged coverage. Full per-club/shot/PS counts: [COVERAGE.md](COVERAGE.md). Each remaining failure and input is in [coverage-cases.csv](coverage-cases.csv); every changed result is in [changed-cases.json](changed-cases.json). Counts are synthetic software cases, not player shots or confidence scores.

## Tests and limitations

- `node --test --test-isolation=none tests/*.test.mjs`: **61 passed,0 failed,1 existing optional trajectory-reference test skipped** (`PANGYA_REFERENCE_JS` absent). Eight recovery tests include independent parity, original-model immutability,32 unchanged working Exact branches, native-Spin constraints, both interpolation endpoints, missing source families and confidence ordering. Prior1,117-value raw workbook parity and712-value height/boundary regression remain included and pass.
- `tests/recovery-ui.cjs` and updated `tests/v607-ui.cjs`, each on Chromium and WebKit: **4/4 runs passed** at430×932. Real formula files loaded; reference-value matching, Recovered/Estimated labels, Exact precedence, PS2, MaxSpin21, mirror angles, estimate OFF, reload, unchanged test-profile/history sentinels and no horizontal overflow checked. Initial browser-script failures were due to its checkbox being inside a second collapsed details panel; the test now opens the existing panel. Product layout was not changed.
- Browser emulation only, **no physical iPhone or real-game accuracy validation**. This round does not claim a fresh real-image OCR regression run. OCR/Wind Reader, Ball Tilt, Native App, raw Exact model engine/JSON, units and inverse-spin formulas are unchanged. Profile/History storage keys, schemas, save/restore and effective-distance functions are untouched. Tests used isolated synthetic browser storage, not user data.
- The previously documented V6.0.6/WebKit History-menu touch issue remains outside this formula-only change; it is not represented as fixed or silently hidden by the new test runs.
- 2W/3W Tomahawk PS2, 2W/3W Spike and PS Dunk families without a verified corresponding source branch remain Unsupported. Normal-mode Tomahawk/Spike are not fabricated. A source table returning FALSE, out-of-range Power, a trajectory error, or Actual Spin outside0–21 is not repaired by inventing a coefficient. Cobra/Double Spike are not extended.
- HWI is unavailable where the original headwind output cell is empty. Integer Spin is unavailable where only a fractional native result exists. Stored MaxSpin profiles are not rewritten; the existing web cap21 is retained.

## Reproduction and release state

`scripts/recovery-references.py --converted-dir <existing-converted-books>` creates only new temporary copies and a LibreOffice-derived fixture; no original or committed fixture is overwritten automatically. See [repaired-copy-references.json](../../tests/fixtures/recovery/repaired-copy-references.json) for exact original/recovered formulas, source hashes, inputs and outputs.

For before/after coverage, use an unchanged detached worktree at `ef3ede3`, then run:

```sh
node scripts/recovery-coverage.mjs before /tmp/xlab-recovery-evidence /path/to/baseline/docs/wind-reader/v5
node scripts/recovery-coverage.mjs after /tmp/xlab-recovery-evidence
```

The script checks the baseline module hashes to prevent measuring the candidate as “before.” Evidence was produced with this method. The live website, main, publish/v5 and Native branch were not changed. **No push or deployment in this round; await deployment approval.**
