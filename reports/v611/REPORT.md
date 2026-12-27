# V6.1.1 Precision candidate

Base source 320d17b (published V6.1.0). Local candidate only, no push or deployment. The new user-confirmed observation, source image identifiers, private recalculated workbook copies and detailed validation data stay outside the repository.

## Caliper/Power trace

The existing compiled Formula Map is reused. The targeted audit covers 130 registered 1W/2W/3W formula mappings, all their shot/PS/spin groups and both wind branches, with 1040 endpoint calculations. 637 are numeric source results; 259 numeric results exceed release Spin 21 and are not accepted as playable. Missing Cobra/Double Spike or other unregistered Club/Shot/PS branches are explicitly listed in the family matrix as Unsupported.

73 mappings have a directly recognizable Caliper 360-step formula in the root closure. A larger set of 129 contains rounding operators somewhere in the dependency closure; that count alone does not establish a direct Caliper quantizer. Other source expressions remain separately listed, without assuming identical quantization across every family.

For example, 320-8 Index!G4/G5/G6 route to 1w s11!G30/G31/G32. Their headwind power band selects B124, B125 and B126. B125 = (360 − ROUNDDOWN((1 − B124/100) × 360,0)) × 320/360. For legal positive Power this represents an upward dial-step quantization, while B124 retains the continuous polynomial Power result. B126 uses MOD(−360 × B124/100,1) and a distance-dependent gain to provide a linked fractional Spin compensation. This explains why the reported Caliper is not always range × Power/100. It also means that multiplying Power by range and independently rounding Spin does not solve the landing constraint.

No original root or coefficient is rewritten. The UI adds a labeled arithmetic-only continuous Caliper diagnostic and keeps source outputs in collapsed Excel Raw details. The same relationship is traced for each mapped family rather than changing every club using the 1W rule. 79 valid screen-multiplier pairs (1 versus 1.125, flat slope) have zero changes in Caliper, Power or Spin. Screen scaling therefore does not explain the studied discrepancy under those conditions. PB/Aim screen units remain separate.

## Joint integer alternatives and Hybrid

precision-engine.mjs uses the existing joint flight solver for floor/ceil Spin neighbors within the profile's maximum and 21. Each alternative re-solves Power and geometric Aim and reports new continuous-model Caliper, Power, Aim, Aim Yards, total X/Z miss and differences from Raw Caliper/Power. It deliberately omits an Aim difference against Excel because those units have not been identified as equivalent. Native integer Excel solutions retain their original values and source-unit labels.

For deep-height fractional-Spin risk, Auto Hybrid compares the neighboring model solutions rather than returning an arbitrary distant Spin from a full-range robustness ranking. The advisory policy boundary −60m is a requested study/domain boundary, not a fitted physical coefficient or a true physical discontinuity. The risk flag is based on a class of conditions, not the private shot's numeric fingerprint. Native Exact calculations at ordinary conditions remain unchanged, including the existing 32-branch test. Explicit Excel mode continues to expose its untouched values. No single-point global calibration or corrected physical constants are introduced.

## Physics investigation

The model uses the same permitted SuperSS equations. Source gravity, velocity-dependent drag, vertical spin-lift approximation, wind force, club loft and Lie launch-speed response remain in source simulation units. Positions divide by 3.2 for yards; height uses source 1.094 yards/metre. Exact SI conversion is approximately 1.0936133 yards/metre. The source approximation is preserved to retain parity, rather than silently substituting SI physics. Its absolute height difference at an 80m drop is about 0.031y, which by itself is not an explanation of an observed Aim discrepancy.

The modeled event is the interpolated descending intersection with the hole-height plane. There is no bounce/roll in the Dunk calculation. No terrain mesh or actual recorded flight-time measurement is available. The source's vertical spin-lift approximation is not an independently measured full Magnus vector law. Spin-to-rpm, current-game launch/drag/wind scales, game Power granularity, camera Aim units and Ball Tilt conversion remain unverified. Input Slope 0 is not confirmation of physical Ball Tilt 0.

The new elevation-focused synthetic batch has 2268 cases, 2213 model solutions and 55 no-solution outcomes, with maximum accepted residual 0.005213546y and longest modeled flight 8.568448s. Heights include −80, −79, −70, −60, 0, +10, +20m across all 27 source-backed families, Lie 75/100, wind 0/4/9, near-cardinal directions and integer Spin 9/10. Source-defined Spin groups and unsupported formulas are not invented. The two requested Chronicle environments are separately evaluated privately; only the latest complete successful observation is counted as empirical validation.

## Independent game validation and privacy

Training/calibration samples = 0. Held-out complete user-confirmed successful shots = 1. The earlier reported-miss environment has no confirmed successful inputs, so it is not counted as a second positive validation sample. The private held-out source workbook copy was independently recalculated by LibreOffice and matches the evaluator's Raw Power, Caliper, Spin and Aim.

The continuous Power-derived Caliper agrees closely with the one reported successful Caliper, but this arithmetic agreement does not validate integer-Spin compensation. The physics model does not reproduce the held-out successful geometric Aim and its integer-Spin Caliper is also in error. No claim of improved game MAE is made. No coefficients are fitted on this held-out example. Detailed errors and sensitivity outputs are in the private study artifact supplied to the user, not this public repository.

The game's geometric Aim/yard relationship is consistent at that one observation. This does not identify the workbook's screen Aim as geometric degrees. Actual Power and Ball Tilt were not recorded and are kept unknown. Sensitivity sweeps retain the user's OCR bearing as the nominal input and vary angles only as diagnostic scenarios. They do not choose another angle to force agreement.

## Wind Reader check

The OCR/Wind Reader algorithms and thresholds are unchanged. The arrow detector uses segmented arrow pixels, a PCA axis, tip/tail orientation and image atan2(x,−y), with native-circle recrops and confidence/consensus checks. V5 applies the existing aligned/mirrored image-axis setting, Excel classifies head/tail plus left/right, and the physics adapter mirrors to the original source convention. Synthetic checks exercise the principal axes, full 360°, doubled resolution and translated arrow centroids. The current successful shot's original image and an independently measured bearing are unavailable; its reported OCR angle is neither rejected nor corrected.

Three original project images are checked for regression on Chromium and WebKit. The old IMG_1063 detector baseline differs from the project's approximate manual annotation by about 6.68°. This is retained as unresolved absolute-angle validation uncertainty. Passing archived-output regression or synthetic arrows does not establish accuracy of that real-image angle or of the current shot's reported bearing.

## Final verification

- Local regression: 91 passed, zero failed/skipped with pinned source references and the private held-out case supplied by environment variable. Public CI can skip the private case without needing private data.
- The 32 original working Exact branches retain their outputs. No original Excel, root AST, club/PS helper, physics coefficient, OCR/Wind Reader threshold, Ball Tilt formula or history/profile/calibration storage code was changed.
- Chromium and WebKit passed the mobile Precision/Raw UI separation and neighboring-integer recommendation test. The browser tests also processed three original project images without publishing them, and 864 synthetic arrow checks per browser at two scales and two translated centers. Maximum synthetic bearing error was 0.4°. IMG_1058 returned 62.4° / 62.3°, IMG_1063 returned 14.4° on both, and the original reference screenshot returned 288° on both. Real-image regression stability is distinct from absolute angle validation.
- The prior approximate manual IMG_1063 annotation remains inconsistent with detector output by 6.68°. The latest reported bearing has no available original pixels or independent angle measurement. Neither is force-corrected to match the game outcome.
- The private source workbook copy was independently recalculated, matching Raw Caliper, Power, Spin and Aim to within 1e-9. The actual Caliper/Power consistency and game-geometric Aim check pass for the one observation; the integer-flight model does not match that game's successful controls. Model-vs-game residuals are retained privately, so this candidate has no claim of improved empirical accuracy.
- Earlier browser attempts timed out loading the large local module graph under concurrent audit load. Increasing only the harness navigation deadline to 120 seconds allowed the final Chromium/WebKit runs to complete. Application OCR confidence thresholds were untouched.
- Physics and precision alternatives are experimental model suggestions. A valid source integer output keeps its native source scale labels. Fractional Raw Spin is no longer presented as an integer playable recommendation. Excel Raw is collapsed by default and remains inspectable in each engine mode.

Physical iPhone testing is not available. Candidate is local and awaits deployment approval. Nothing was pushed or deployed, and Main/Native App were not modified.
