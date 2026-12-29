# V8 Tomahawk PS1 slope candidate

Base candidate: `fe6fd01`. The Dunk flight, legacy Ball Tilt implementation, engine formulas, OCR and the default V8 wind-only cards are unchanged. The Quick Shot page labels legacy Excel/Physics and V8 SuperSS separately. The optional comparison only runs for Tomahawk PS1, with a successful post-wind capture bound to the exact shot and profile used at capture. Changing shot inputs or Profile invalidates the comparison. The browser does not store experimental results.

## Units and evidence

The legacy Tomahawk adjustment is exactly `−0.93 × optical degrees` in signed yards, restricted to 1W 338y PS1. It never checks Power in that branch. The independent Dunk estimate uses a Power-dependent curve, and is untouched. The two reported Tomahawk outcomes with the same setup supported the old adjustment at two neighboring Spin/Power settings; they cannot show that it holds across a broad Power range. Unrelated screenshot and shot records are not used as paired observations.

SuperSS-Dev uses scalar slope-break in the source normal, `X = −0.00875 × slopeBreak`, and subtracts the projected slope from curve inside launch initialization. The view is relative to `mira_rad − slope_mira_rad`. The candidate uses the V8 card's wind-only yaw as the *assumed* reference for the post-wind image, in native radians. Simulator X is reported as right-positive yards at the descending hole-height crossing. Positive optical degrees mean the screen line falls to the right. Because the HUD-to-ground relationship is unknown, the two experiments use `slopeBreak = ±tan(opticalDegrees) / 0.00875`. Neither is promoted to an automatic correction. The vertical component of the ground grade cannot be recovered from just this optical line. Source: [SuperSS-Dev Smart Calculator](https://github.com/Acrisio-Filho/SuperSS-Dev/blob/2ee616bac394814754a814099d27fa54d2836d9d/Smart%20Calculator%20App/smart_calculator.js).

## Findings

The reproduction preserved club, shot, Spin, wind and distance across comparisons. The two post-wind axis hypotheses predicted about 0.106y of opposite-signed Aim changes on each Tomahawk reference, while the legacy adjustment was about 0.4005y in the reported successful direction. Neither hypothesis reproduced that magnitude. Fixing Power and Aim exposes the independent changes in X and Z; re-solving both controls with the same Spin also changed Power by about 0.022 percentage points in this model. Missing Lie in the archived record is treated as 100% only for that sensitivity reproduction. These are simulated deltas, not measured misses in the game.

On synthetic Tomahawk controls with identical wind, Spin, aim and native slope-break, the absolute lateral change at 50%, 65% and 80% Power was about 0.065y, 0.118y and 0.214y respectively. This supports Power sensitivity inside the source model; it does not establish the game's calibration curve. The reported Tomahawk source image pair was unavailable as original files and its sign and frame could not be independently verified from unrelated screenshots. Only the local reports were used for that comparison. No private originals or shot records are in this candidate.

The seven accessible original image attachments were audited optically on Chromium and WebKit. Both returned angles on the same four and abstained on three (two HUD layout failures, one low-confidence line). Identical results across browser engines are not independently measured ground truth. These images were not substituted for the missing paired Tomahawk source shots.

## V8.1 release checks

The upstream JavaScript was executed as a reference for both signs of native slope and three reference yaws at fixed controls. Its normal-X sign, yaw subtraction and descending crossing match the V8.1 adapter. This establishes the original source convention only. The game HUD line still has no validated mapping to that convention.

V8.1 uses the shot's actual effective range and the existing Native Player Profile automatically. Without a saved native profile, it can use PS-only Card and bonus values from an existing wood profile when that profile exactly accounts for the shot range. It does not add the Card a second time or apply it to Dunk Normal. When components are unknown, it retains the existing inferred-equipment label. The club and native profile share the existing V8 storage namespace; this release introduces no new storage.

The earlier 122 combined 114 baseline, five V7-side and three V8 tests. The 120 reported by the V8 slope candidate counted the same 114 baseline and three V8 tests plus three slope tests, with the five V7-side checks out of scope. V8.1 restores all five checks to the combined run and adds two native/profile checks, for 127 total.
