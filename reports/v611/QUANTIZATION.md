# V6.1.1 quantization and integer compensation follow-up

Base candidate 3ebd0b360bdf. This follow-up is local and awaits deployment approval. No original Excel, original Exact calculation, physical coefficient or user storage is rewritten.

## Three distinct quantities

1. Raw Excel Caliper is the workbook output under its original quantizer and Spin compensation rule.
2. Continuous Power Caliper is R × p /100. It is a diagnostic representation of the source continuous Power, not proof of a game shot at a newly chosen Spin.
3. Actual-integer-Spin Caliper requires an additional landing solution. The existing Physics model provides a jointly solved Power/Aim result labeled Experimental. A newly exposed local source-phase relaxation is labeled Estimated and has no validated Aim or landing guarantee.

For an actively matched quantizer, let u = 360 p/100 and q = ceil(u) under ideal arithmetic. Then C_raw = R q/360, C_continuous = R u/360 and the excess phase phi = MOD(−u,1) = q−u away from floating-point boundaries. The source Spin expression is accepted only when it has exactly one matching MOD node, no Power dependence outside that node, and an affine relation S = S0 − g phi. Every g and S0 is read independently from that active club/shot/PS/band expression.

This yields C_raw − C_continuous = (R/360) phi and S = S0 − g phi. It does not establish that the game's actual gauge has exactly 360 steps. The code traces native expressions and rejects different structures rather than applying this identity to every club.

## Two inverse interpretations

Keeping q fixed and solving for p at integer S gives phi*=(S0−S)/g and p_phase=(q−phi*)100/360. This solves the source phase but changes the continuous Power target away from the original distance polynomial. Its output is Source phase only, never a full landing solution or a new game-control Power recommendation.

Keeping original p fixed and relaxing q to a real coordinate gives C_estimated = C_continuous + (R/360)(S0−S)/g. This is a local algebraic extension of the phase relation. Because the original quantizer emits an integer q, the extension is Estimated rather than Exact. Its implied control percentage C_estimated/R×100 is explicitly distinguished from Raw Excel Power. No Aim is supplied for it, because phase algebra does not validate flight time or lateral compensation at a changed control setting.

The two inverses can have Power deltas of opposite signs because they hold different variables fixed. Reporting both simply as Power adjustment would be incorrect. Source phase values outside 0≤phi<1, unsupported gains, changed branches or numerical boundary mismatches are reported Unsupported. Candidate roots are checked against the actual floating-point quantizer and Spin expression; no epsilon snapping or silent Spin rounding is used to change source outputs.

## Coverage at the study controls

| Club | Native mappings examined | Quantizer and affine phase traced | Unsupported phase diagnostics |
| --- | ---: | ---: | ---: |
| 1W | 90 | 39 | 51 |
| 2W | 20 | 11 | 9 |
| 3W | 20 | 12 | 8 |
| 6I | 4 | 0 | 4 |

The 134 mappings are native profile/wind-branch mappings at synthetic study conditions, not 134 distinct sheets. Results are input-band specific. Unsupported entries retain their exact reason and model provenance in phase-audit.json. 6I remains available through its existing engine where supported; its separate formula is not treated as a 1W-style phase quantizer. Other Iron numbers, PW and SW have no registered native branch in the available map and receive no borrowed wood coefficients.

## Integer options and confidence

Neighboring integer options still re-solve Power and geometric Aim jointly in the permitted model. The UI now reports signed Caliper/Power changes from Raw, and signed Caliper/Power/Aim changes from a clearly identified integer-model reference Spin. It continues to omit a direct Excel-Aim-to-degree delta.

The modeled difference in Aim can be smaller than the solver's declared lateral alignment tolerance. The UI therefore reports a conservative angular comparison resolution of 2 atan2(alignment tolerance, flag distance), and warns when the reported delta lies below that resolution. Many printed digits are retained internally without claiming corresponding game-input precision.

Original Raw values, source-phase-only values, locally relaxed Source Estimated values and complete Physics Experimental options are displayed separately. Source Estimated values have Aim Unsupported rather than reusing the old Aim without evidence. None of these diagnostics is written to calibration/history automatically.

## Reported successful observation

The one complete successful user observation remains in private held-out validation, with zero calibration/fitting samples. At that point, the source phase for the reported integer Spin has an algebraic root, but it is not the game's successful Caliper and does not solve the old target-distance condition. The relaxed-source estimate and the Physics estimate both still differ from the successful game controls. No game-accuracy improvement is claimed and no correction factor is fitted.

The original source workbook's rounding and phase formulas explain its internal Raw/continuous discrepancy. They do not by themselves explain the successful game shot. The private report lists all distinct Caliper/Power meanings, the local gain, both inverse interpretations and the observed discrepancies. Actual Power and Ball Tilt were not recorded and remain unknown.

## Images and reference-frame study

All accessible attachment archives and image inventories were inspected. The available Chronicle images are the older different-wind/different-shot controls. They do not form the wind-4 before-aim/after-aim pair requested here. Another inspected image is Ice Cannon with different conditions, and a JPEG is a conversation screenshot. No current source/after-Aim pair matching this successful shot is accessible. Therefore its 179.5° OCR cannot be independently verified from the current files. No new shots or records were requested.

For a fixed world wind vector and a rotating shot/camera frame, relative angle may shift by the aim rotation with a sign determined by the actual HUD convention. Both signs are studied privately, rather than selecting a sign to force a fit. At the reported small aiming rotation, neither sign alone brings the current model close to the reported successful Aim. This is a conditional frame calculation, not a measurement from missing pixels. The before/after comparison remains blocked on the unavailable existing images.

Previously tested raw images and synthetic full-circle arrows retain their regression outputs. Absolute-image-angle accuracy, centroid/crop effects and frame conventions remain distinct from passing synthetic tests. The older manual IMG_1063 annotation differs from the detector baseline, so that absolute reference remains unresolved. OCR algorithms, thresholds, axis settings and recrop behavior are unchanged.

## Elevation and physics

The prior 2,268-case −80..+20m elevation study is retained. Its descending-plane event, source metre/yard conversion, drag, spin lift and wind terms are unchanged. Dunk is evaluated at the first downward crossing of hole height; rolling and bounce are excluded. Phase gain is a table/formula coefficient and is not a substitute for measured Magnus, trajectory or Ball Tilt conversion. Actual Spin is preserved as reported; input Slope 0 is not treated as proof of a physically level ball.

## Validation

Final regression has 96 passing tests, zero failed or skipped, with the optional pinned source and private validation supplied locally. This includes the unchanged 32 working Exact branches and five new quantization/meaning tests. Chromium and WebKit passed the updated Precision UI, source diagnostic display and model-delta tests at 430×932. Three original project images and 864 synthetic bearings per browser passed their unchanged regression checks. Physical iPhone testing was not available.

The analysis introduced no fitted physical parameters, global Caliper/Aim offsets, private public-repository records, source Excel edits, user-data migrations, Main changes or Native App edits. No push or deployment was performed.
