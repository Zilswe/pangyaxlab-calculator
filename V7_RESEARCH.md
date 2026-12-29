# V7 High Precision & High Speed — research checkpoint

The standalone `/research/v7/` lab is based on the isolated Ball Tilt V2 checkpoint `e6373db`. No V6 source files, publishing branch, or site settings are changed. The lab uses the pinned [SuperSS-Dev Smart Calculator](https://github.com/Acrisio-Filho/SuperSS-Dev/tree/2ee616bac394814754a814099d27fa54d2836d9d/Smart%20Calculator%20App) flight implementation already in the repository. Its slope normal changes launch curve. Wind, Spin and slope then interact in one trajectory.

## Evidence and calibration

The three relevant units are optical HUD degrees, SuperSS scalar slope-break, and geometric aim degrees. The source's `0.00875` scales its slope-break input into a normal component. It does not calibrate a HUD angle. The lab accepts native slope explicitly, or a post-wind HUD reading plus an explicit signed scale. Nonzero HUD angles have no default conversion. Both the experimental and V6 slope inputs cannot be applied together.

The latest consolidated private set contains 21 attempts across nine setups (11 reported holed, 10 missed). Nine flat shots had enough controls to replay using supplied/displayed values. Six are existing V6.1.2 golden display controls. The audit keeps incomplete and aim-only comparisons separate. Flat replays produced a median model residual of 0.00455y and a maximum of 0.49744y; these are simulated errors at recorded controls, not observed landing errors. V7 and V6 found solutions for the same nine replayable setups. The older Case 001 and private successful control are covered by the unchanged baseline suite.

The two tilted shots share one setup. Back-solving the native slope to reproduce the reported lateral adjustment at fixed Power and Spin gives a negative signed HUD scale in both, conditional on the model, 100% Lie where absent, the displayed controls, and the assumption that the comparison preserves the baseline's lateral crossing. The angle was not independently surveyed. No distinct tilted setup exists to validate that scale. No fitted scale goes into the application. The local audit prints aggregate results only.

## Benchmark

`node scripts/v7-benchmark.mjs` compares the bounded warm secant search to the unchanged V6 coupled search, using the same flight equations and seeds. Cases span 1W–3W, three shots, four heights, eight wind angles, and both native slope signs. It excludes the cost of generating an already-available seed, and reports Node timings. If the fast path fails to achieve 0.0005y it calls the unchanged V6 search.

| 288 simulated cases | V6 search | V7 candidate |
| --- | ---: | ---: |
| Solved | 280 | 280 |
| Trajectory evaluations | 2,545 | 2,544 |
| Largest residual among solved cases | 0.001056y | 0.000466y |
| Median per search, one run | 0.169 ms | 0.166 ms |
| P95 per search, same run | 2.165 ms | 2.880 ms |

No coverage or 0.005y tolerance was lost in this matrix. These measurements do not establish a speed improvement, especially at P95. They do not establish better accuracy in the game.

The image lab uses the existing native-pixel ROI and robust green-line fitter. It invokes no text OCR for Ball Tilt, like V6, and shows an enlarged raw crop with adjustable reference angle and offset. On Chromium and WebKit at 430×932, a private reference image produced the same optical angle and confidence, and the full flow processed a shot in a cancellable web worker. Single-image Cloud timings are not iPhone benchmarks. Text HUD OCR remains in V6 and was not replaced by this checkpoint.

## Quick Shot candidate

The experimental checkout also exposes the candidate at its local `/v5/` path. The automatic OCR, wind-arrow, club/range, power-bar and tilt readers are the V6 production baseline. It marks unresolved inputs in the existing Quick Input drawer and keeps the proven V6 result on the page. A bounded V7 worker runs automatically for eligible 1W–3W Dunk Normal and Tomahawk PS1 cards with confirmed flat data. Non-zero optical readings remain blocked for combined V7 simulation; no private calibration coefficient is applied. Source-native slope and explicit hypotheses remain available in the separate research lab. The calculator and aim corrections from V6 are not rewritten by V7.
