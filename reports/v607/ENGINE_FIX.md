# V6.0.7 — Special Shot Calculation Fix (not deployed)

Base: `ad80f75391ad8d275d59a59281ca817f3d474143` (V6.0.6). Work is isolated on `feature/pangyaxlab-v6-0-7-special-shots`; the original Native checkout, main and publish/v5 are preserved. Deployment requires user approval.

## Observed root causes and changes

1. `ui.mjs:selected()` passed the saved Spin Group11 unchanged; `shot-selection.mjs:candidates()` strictly filtered it. Tomahawk PS1 for 1W338/2W318 has Group7 (and Group30 for 1W), so the candidate list was empty. Formula groups now reset to Auto when club/shot/PS changes, and invalid legacy saved groups resolve to Auto on restore. Valid explicitly selected groups still work. Actual Spin remains a separate input.
2. `club-engine.mjs:evaluateClubShot()` previously used the first exact group's failed result as the inverse solver baseline, hiding a valid fractional result from another exact group. All same-range exact groups are now evaluated before existing estimation paths; diagnostics retain every attempted group, source and failure reason. No coefficients, source AST, wind folding or inverse-spin equations changed.
3. The old special-shot UI handler forced PS1 for every special shot. It now retains PS2 if a registered source supports it, otherwise chooses a supported PS mode. It never borrows a different club's formula. Missing families remain Unsupported.
4. `new300 Home!R17` explicitly labels `1w2p to s7`; S18:S23/T18:T22 depend on sheet `1w D.toma s7`. The existing `double-toma` profile was wrongly registered PS1 at328y. It is PS2, available under Double Tomahawk and the workbook's Tomahawk PS2 label. This is source metadata correction, not a new trajectory or bonus formula.
5. Web calculation and comparison paths cap Actual Spin at `min(saved maximum,21)` (default21), without editing stored profiles. Source results below0 or above this cap cannot be displayed as usable output; no rounding/substitution is performed. Formula Group30 may still be evaluated if its actual output is within21. The raw reference API retains its legacy max30 default for original Excel regression, including Spin30 tests; the web UI always passes the release cap explicitly.

## Numerical reproduction

The user supplied club/range/shot/PS but not complete hole/wind conditions. The following are **synthetic diagnostic inputs**, not additional real shots: flag220y, height0m, wind3m, dashboard60°, slope0, lie100%, screen multiplier1, maxSpin21.

| Input | Before (Group11) | Selected exact source after fix | Caliper y | Power % | Excel Spin | PB Excel | Aim Excel |
|---|---|---|---:|---:|---:|---:|---:|
| 1W Tomahawk PS1 338y | Unsupported, empty candidates | 320-8 Index!J2:J7, s7 | 218.761111111111 | 64.594973283216 | 5.555810871609 | 5.482894687363 | 0.463553823568 |
| 2W Tomahawk PS1 318y | Unsupported, empty candidates | 320-8 Index!R18:R23, s7 | 209.350000000000 | 65.749368260722 | 6.149894556431 | 6.335327518804 | 0.535623144772 |

These fractional Spin results are preserved as Excel reference outputs, with integer Spin Unsupported. They are not rounded or certified for gameplay. PB/Aim retain their existing unverified Excel-unit status. At120° the 1W338 headwind case remains Unsupported because Index!K3 errors and the s30 alternative exceeds21; 2W318 uses its own headwind branch successfully. Mirror directions retain existing wind convention and unit/sign warnings.

## Source recalculation and tests

- Used the existing compiled models and converted copies of all three original workbooks. Only nine independent input copies were written (three books × acute angles0/60/90). Original XLS/XLSX files were not saved or modified. No full formula extraction/audit was repeated.
- LibreOfficeDev26.8 recalculated workbook cells independently of JavaScript. [Fixture](../../tests/fixtures/v607/recalculated-workbooks.json) contains258 source cases:203 finite in-domain cases, **1,117 numerical comparisons**, maximum absolute error **4.941824727211497e-12**, tolerance `1e-7 × max(1,abs(reference))`;55 invalid-source/out-of-power-domain cases remain Unsupported. This is workbook-formula parity via LibreOffice, not a Microsoft Excel desktop run or real-shot accuracy validation.
- Existing V5.6 reference tests also pass:712 numerical checks, maximum absolute error8.242295734817162e-12. Earlier V5.3/V5.4/V5.5 references and inverse-spin checks remain included.
- `node --test --test-isolation=none tests/*.test.mjs`: **53 passed,0 failed,1 existing optional test skipped** (`PANGYA_REFERENCE_JS` external trajectory source not configured). All12 test files also pass with process isolation. Six new V6.0.7 tests cover stale/omitted group, exact retry, known errors/cap, PS2 mapping,722 direction/club evaluations and recalculated source outputs.
- `tests/v607-ui.cjs chromium` and `webkit`: **2/2 passed**, real model files loaded at430×932; invalid Group11 restore, Auto switching, Exact priority, PS2, cap21, source failures, reload, profile preservation and no horizontal overflow. Browser emulation only; no physical iPhone test.
- Existing `tests/v602-ui.cjs`: Chromium passed; **WebKit fails the History menu touch selection after typing**. The same test with the unmodified V6.0.6 UI and original PS expectations fails at the same History selection. The targeted V6.0.7 browser suites pass. History code is not changed to conceal this pre-existing issue; it remains a release limitation.
- Existing UI VM regression passes with the corrected supported-PS expectations. Its image-import tests use mock OCR (normal/power modes); this is not a new real-image OCR accuracy test. OCR, wind reader, Ball Tilt, units, raw model engine, dynamic equations, inverse-spin source and model JSON files are byte-identical to the base commit. No real user storage was read or modified by the tests.

## Coverage and remaining limitations

See [Formula Coverage Matrix](COVERAGE.md). All30 club/special-shot/PS combinations are accounted for across1W/2W/3W and PS1/PS2. The2,880 synthetic probes include1,374 finite reference outputs (534 native-integer results) and1,506 explicit Unsupported results. Those are coverage outcomes, not1,506 failed tests or real gameplay samples. Each failure has its own source/condition/reason in the CSV.

Known source errors remain: `320-8 Index!K3` and `new300 Home!AA19/AB19`. Distinct Cobra/Double Spike sources and some2W/3W PS2/Spike mappings are not established in the existing map/source headers. Additional280.xls Spike30 roots are documented in the matrix but require verified club/PS/unit mapping before enabling. No cross-club formula, fake zero, hidden error repair, new coefficient or guessed integer solution was added.

Reproduce source references with `python3 scripts/v607-reference-cases.py --converted-dir <existing-converted-workbooks>` (openpyxl/LibreOffice required). It writes only a new temporary directory and outputs a fixture there; it does not replace the committed expected values automatically. Source hashes and exact input cells are recorded in [provenance.json](../../tests/fixtures/v607/provenance.json).
