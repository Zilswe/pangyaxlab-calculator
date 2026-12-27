# PangyaXlab V6.1.0 Advanced Physics Candidate

Base source `7621eaa0c851` (V6.0.9). Candidate is local and unpublished. Published /v5/ remains V6.0.9. Restore source tag `restore/v6.0.9-before-v6.1.0`; published-build tag `restore/v6.0.9-pages-before-v6.1.0` points to `c2d616e0785f4691d11eac5391457897c8f5ddc2`. Static rollback archive SHA-256 `76c5f376dc85cd1dea52169458322a0109d4ba101fe18448ffb8ad6658a824d3`.

## Evidence and coverage

The source is the MIT-licensed SuperSS-Dev commit `2ee616bac394814754a814099d27fa54d2836d9d`. The vendored flight core is verbatim through QuadTree, followed by the original SHOT_TYPE enum and exports. License remains in docs/LICENSE. Original source is available at https://github.com/Acrisio-Filho/SuperSS-Dev/blob/2ee616bac394814754a814099d27fa54d2836d9d/Smart%20Calculator%20App/smart_calculator.js .

V6.0.9 exposed three Normal Dunk wood branches. V6.1.0 exposes 27 source-backed model branches: three woods × Dunk/Tomahawk/Spike × Normal/PS1/PS2. Each remains Experimental and game-unverified. The 32 working Exact branches, model data, OCR/Wind Reader, Clipboard, Ball Tilt, profile/history storage and Native sources are preserved.

ClubInfo provides separate launch/loft/spin/curve parameters for each wood. QuadTree supplies the special-shot launch multiplier, Spike lift/hover/descent stages and its distinct wind force. No special-shot constants were fitted to the workbook outputs or private history. The Excel layer supplies an optional seed and retains independent workbook parity fixtures; it does not supply the 3D equations.

Effective profile ranges use the existing helper: Normal = Base; PS1 = Base + PS1 Bonus + Card; PS2 = Base + PS2 Bonus Total + Card. For 320/300/280 bases with Card 8 and PS bonuses 10/20 this gives 320/338/348, 300/318/328, 280/298/308. The source-native PS factories 10/20 are subtracted from the inferred equipment range before the source adds them, while spin rotation excludes that factory. No Card is added by the flight adapter. Known custom PS bonuses other than 10/20 return Unsupported because the contribution to equipment versus PS-specific spin is unidentified. Manually entered effective ranges retain the source model interpretation and are Experimental.

Batch ranges cover Normal 300–340 (1W), 280–320 (2W), 260–300 (3W) at 10y spacing with PS offsets 18/28. These are tested source-model ranges, not game validation. The mathematical range input is continuous. Actual user profile distances outside those samples have no measured accuracy estimate.

| Family | Normal solved / cases | PS1 solved / cases | PS2 solved / cases |
| --- | ---: | ---: | ---: |
| 1W dunk | 237 / 372 | 246 / 372 | 250 / 372 |
| 1W tomahawk | 271 / 372 | 283 / 372 | 286 / 372 |
| 1W spike | 305 / 372 | 305 / 372 | 305 / 372 |
| 2W dunk | 233 / 372 | 246 / 372 | 247 / 372 |
| 2W tomahawk | 268 / 372 | 282 / 372 | 284 / 372 |
| 2W spike | 292 / 372 | 292 / 372 | 292 / 372 |
| 3W dunk | 218 / 372 | 227 / 372 | 235 / 372 |
| 3W tomahawk | 252 / 372 | 263 / 372 | 270 / 372 |
| 3W spike | 282 / 372 | 282 / 372 | 282 / 372 |

## Solver and ranking

Integer Spin candidates 0 through min(profile Max Spin,21) are each solved with Power and Aim. Excel Spin only orders the candidates and Excel Power provides a seed. Manual Spin solves that integer directly. The baseline engine never rounds Spin and retains the old Caliper. Auto mode compares all available integer solutions with a perturbation envelope. Auto Best Club uses the saved profile for each wood and all 27 family options. Missing profiles or bonus components report Unsupported.

The solver samples Power 0–100%, aligns geometric yaw, brackets forward error, and bisects. Null-to-valid descending-plane transitions are refined so low-power downhill solutions are not skipped. A finer Power grid is a bounded numerical fallback. The search caps yaw at 12 steps, bisection at 24 steps, transition refinement at 16, and 22,000 flight calls per grid attempt (two attempts maximum). It targets 0.005y and only accepts a result at or below 0.02y. No-solution diagnostics refer to the sampled model/search, not proof of game reachability.

Ranking first requires a valid source-backed model solution, then prefers a complete six-sided perturbation envelope, its lower worst simulated miss, and finally lower residual. All current model families have equal source-only reliability. Perturbations are Power ±0.1 percentage point, geometric Aim ±0.01°, Spin ±1. These are diagnostic increments chosen for comparison, not measured input errors or statistical game confidence. Illegal neighbors are flagged rather than assigned zero error.

Model X is positive right, Z toward the pin, Y upward. Raw source positions divide by 3.2 for yards and elevation uses the pinned source conversion 1.094 yards/metre. All XYZ path coordinates include the interpolated descending elevation crossing. Aim Yards is flag-distance-plane distance × tan(geometric aim); modeled Caliper is effective range × Power fraction. Excel PB/Aim screen units are not used as geometric yaw. No screen multiplier from the browsing device is applied to flight.

Slope is the separate Smart Calculator scalar. A nonzero Excel Slope requires a manual simulator scalar. Nonzero simulator slope requires confirmation after wind/aim setup; main-input or Ball Tilt angle changes invalidate confirmation. Ball Tilt image angles are not converted because no verified scale exists. Only the simulator slope affects the model path, and its correction is never added to the Exact Aim or the final manual Ball Tilt output.

## Batch, failure analysis and independent reference checks

Final stratified batch: 10,044 cases; 7,235 simulated solutions; 2,809 explicit no-solution outcomes; zero unsupported inputs within the selected source-backed strata. All solution residuals ≤0.02y; maximum 0.006237954y. Heights −80 through +20, wind 0–9, bearings 0–360, Lie 75–100, Spin 0–21, short/58y boundary/mid/long distances and club range strata are exercised. Spin is fixed per stratum to ensure coverage of every integer. Separate tests exercise automatic enumeration.

No-solution categories: sampled Power upper bound 2,379; sampled Power lower bound 363; no descending height intersection 67. These include intentionally short/long/unreachable model inputs. No convergence or iteration-limit failure occurred in this batch. Special-shot/PS missing-reference combinations remain explicitly Unsupported outside the registered families.

Of the exact 86 V6.0.9 fixed-Spin failures, 23 now solve after numerical transition/grid recovery. Keeping the same fixed Spin leaves 42 lower-bound and 21 upper-bound search outcomes. Allowing Auto Spin solves two more, isolating them as Spin-limited controls. The remaining 61 are 41 sampled lower-bound and 20 upper-bound cases. Their complete synthetic input and diagnostics are retained in batch-results.json. No physical constants were changed for this recovery.

The independent original-source VM check compares 324 coordinates across 108 held-out shots covering every Club/Shot/PS branch, nonzero signed slopes, lie, wind and height. Maximum implementation difference is 1.07e-13y. This establishes source implementation parity. It does not provide independent empirical validation of the underlying game model, because both implementations use the same published equations. No game-accuracy improvement is inferred.

Continuity probes include 81 cases per axis for bearing, club range, height, Lie and Power. Maximum landing changes were approximately 0.000026965y for 0.0001° bearing, 0.000080456y for 0.0001y club range, 0.000114599y for 0.0001m height, 0.000087597y for 0.0001 Lie point, and 0.000347219y for 0.000001 Power fraction. No height intersection was lost in those probes. These local probes do not assert global smoothness across the source Spike phase boundaries or discrete Spin switches.

Batch runtime was 74.61s on the Cloud executor under concurrent load, with observed worst individual solve 538.50ms and maximum 464 calls in these fixed-Spin strata. This is not a physical iPhone benchmark.

## Browser responsiveness and data preservation

Flight, integer enumeration and club recommendations run in a module Web Worker. Changing inputs, switching to Excel, uploading a new image or pressing Cancel terminates the worker. Results are accepted only from the current worker instance. Each selected-shot job has a 20-second wall-clock limit; club comparison has a 60-second limit. Web Workers preserve main-thread input handling even if the search reaches its limit. Complete Auto Spin/club enumeration can still time out on slower devices and reports that limit explicitly.

File Upload, Clipboard and Paste retain the existing shared import path and reset Lie/lieValue to 100. Reload and club changes preserve the current Lie. Browser tests at 430×932 exercise all import paths, worker cancellation, stale-result rejection, profile effective distances, 27 ranked rows, slope confirmation, Exact-result isolation and horizontal overflow. Physical iPhone testing remains unavailable.

## Remaining uncertainty

Gravity/drag/spin/wind and special-shot phase constants belong to the permitted reverse-engineered source. Their agreement with the current game, Power/Caliper quantization, aim control scale, unknown PS equipment decomposition, Ball Tilt conversion, terrain, obstructions, bounce and roll remain unverified. The model intersects a hole-height plane and predicts a point, not confirmed Hole-in-One gameplay. No calibration or simulated observations are written into Shot History. Original private data is excluded from candidate artifacts.

## Final test results

- Existing V6.0.9 baseline: 74 passing Node tests from the previous release.
- Final candidate: 80 passing Node tests, zero failures and zero skips with the pinned original reference and private Case 001 supplied locally. Exact branch regression reports 32 working branches unchanged.
- Targeted advanced-model tests: 6 passing tests including all 27 branches, PS bonus validation, source parity, narrow low-power recovery, and robust integer selection.
- Chromium and WebKit: passed the 430×932 browser suite with module workers, all 27 recommendation rows, cancellation/stale-result rejection, nonzero signed slope confirmation, old Exact result isolation, Auto Lie Reset, reload/club preservation and no horizontal overflow.
- The legacy UI VM harness was updated to replace all module URL occurrences and supply timer globals after the Worker integration. Its actual UI-handler assertions are preserved and pass.
- No push, deployment or remote branch/source setting change was performed. The published website, Main and Native App remain at their existing versions.
