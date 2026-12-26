# V6.0.8 — Real Shot Calibration & Aim Yards (candidate, not deployed)

The numerical baseline is the unchanged V6.0.7 source `c3d5175`. The intervening release/handoff commit only synchronized V6.0.7 metadata/documentation. Exact/Recovered/parametric equations, model JSON, units.mjs, OCR/Wind Reader, Clipboard, Ball Tilt, Profile, legacy History and Native sources remain unchanged. No main/publish branch update is made for this candidate.

## Unit trace and low-wind analysis

Targeted original formulas from the existing workbook copies are recorded in [source-trace.json](source-trace.json); no full Excel extraction was repeated and no original workbook was saved.

| Workbook | Source PB | Source Aim | Scale |
|---|---|---|---|
| 320-8 | Index!F2 = `'1w s11'!E29 / B7 × B9` | Index!F3 = `(F2 / (B1/186)) × 0.1` | B7=45, B9=screen |
| new300 | Home!G2 = `'1w s11'!E33 /45 × B25` | Home!G3 = `(G2 / (B1/186)) ×0.1` | B25=screen |

Thus `Aim Excel = PB Excel ×18.6 / original flag distance`. Both use the actual flag distance, not Caliper or height/wind-adjusted distance. Screen scales PB and Aim together; it must not be applied twice. The raw HWI display wrapper differs between these books and from the internally recovered coefficient; the existing units module is retained intact.

Inside each top Dunk band, lateral compensation uses a Power-dependent interpolation and crosswind, plus the source Slope term (1w s11!B22/B14 etc.). Displayed HWI is a band coefficient, not necessarily that entire effective Power-interpolated lateral coefficient. Weak crosswind makes a small absolute lateral bias large relative to the original Aim. This alone does not prove that the wind coefficient or Excel-to-game scale is wrong.

The user's supplied private case reproduces all six reported Excel outputs at reference Screen Multiplier1. That is an inference about the reference calculation, not confirmation of actual game resolution/zoom. The case stores this qualification. Existing original game-HUD evidence shows degree-labelled aiming consistent with flag-distance geometry at its displayed precision; it does not establish universal equality between screen-scaled **Excel Aim** and game degrees for every configuration.

No new PB/yard constant is introduced. The established `1 application PB =0.22 grid =0.33y` is not automatically assigned to Excel PB. A hypothetical degree conversion gives `total yards = flag distance × abs(tan(Aim ×π/180))`; this is explicitly labelled **Estimated**, with its degree/scale assumption visible. It is not promoted to a verified game conversion.

## Private Case 001 and local overlay

The real observation is kept in a **private JSON outside Git**, ready for the user to import once. Its complete numerical reproduction, measurement comparison and existing-image unit evidence are also in a private analysis JSON. Neither the real-shot dataset nor the image is bundled into the public application or committed. The user-provided total-yard observation is preserved as an approximate **total distance from the pin**, never an increment to add to a baseline distance.

The app now provides:

- A default-OFF, persistent Experimental Aim Calibration switch. No import automatically enables it.
- Separate **Aim Excel**, **Aim Correction**, **Aim Final**, **total Aim Yards**, and confirmed direction (otherwise unknown) in the primary result grid.
- When an enabled, confirmed local observation matches, `Correction = actual successful Aim − full-precision current Excel Aim`; Final equals the observed target. The original Excel output object, PB, HWI, Caliper, Power and Spin are never changed. Display rounding does not become an internal constant.
- Reported total yards are shown only when Final Aim equals that matching observation's actual Aim. They replace the hypothetical estimate for that condition; they are never added to it. No single-point yard/Aim ratio is learned for another flag distance or club.
- Exact matching on Club, shot, PS, normal/effective range, course/hole, flag distance, Height, Wind, full bearing, Lie, input Slope, reference screen multiplier, requested-Spin mode, baseline model, Spin Group and recorded source outputs. Zero/360 wind bearings are equivalent. There is no unverified nearby-condition interpolation or global correction.
- Rounded reported baseline values are checked only within their displayed rounding intervals. Current input geometry is not widened into an empirical neighborhood. A source/model/scale/condition change returns to the original output automatically.
- Conflicting confirmed targets revert to the original output rather than being averaged. Unconfirmed, incomplete or missed shots are retained as records but never tune the Aim.

Actual Spin used, actual Caliper/Power, game direction, game resolution/zoom and Ball Tilt must not be invented. Missing controls stay null. Qualitatively reported repeated success remains a single context record with no invented repetition count. Source decimal Spin is not assigned as actual integer Spin.

Slope input0 does not imply a flat ball. Unknown Actual Spin and Ball Tilt are shown as limitations. A confirmed current Ball Tilt cannot be treated as matching an unknown reference tilt; unconfirmed readings keep the overlay Experimental and warn against adding Ball Tilt compensation again. A known actual Caliper different from the current baseline also prevents attributing the observation to an Aim-only adjustment. The existing Ball Tilt code/geometry is not altered and its correction is never automatically added to Aim Final or Aim Yards.

## Recording and persistence

New, separate keys only:

- `pangyaxlab.v608.realShots.v1`
- `pangyaxlab.v608.aimSettings.v1`
- `pangyaxlab.v608.aimContext.v1`

Existing Profile, History, calibration and IndexedDB stores are neither migrated nor cleared. The new form records hole conditions, calculated outputs and actual controls separately; known inputs are retained even when the calculator lacks another required value. Unknown fields remain blank/null. Outcome defaults to unconfirmed and needs explicit user confirmation.

JSON import is transactional at the localStorage write boundary, merges rather than replaces, deduplicates observations independent of IDs/timestamps/notes, and preserves ID collisions under distinct suffixed IDs. Invalid, other-history-schema or corrupted imports do not overwrite existing data. Corrupted local data can be exported raw. Export/import operate locally without a network request carrying the history. No public dataset upload, training-count unlock or new general regression model is added.

Import alone does not replace the current numerical inputs. The explicit **Use these conditions** button can populate the recorded conditions without rewriting a saved club profile. A new photo invalidates the current calibration course/hole/tilt confirmation before the original importer clears its file input; stored observations remain. This listener-only fix leaves the original OCR/Clipboard/Ball Tilt pipeline intact.

## Version and verification

The stale visible h1 was still V6.0.6 while the existing document title was V6.0.7. Candidate h1/title now both say **V6.0.8**. Until deployment stamping, the existing V6.0.7 build marker is explicitly labelled as the **base of an unpublished development build**, not falsely presented as an approved V6.0.8 build.

Actual executed checks:

- **69 passed,0 failed,1 existing optional reference test skipped**, including the private supplied case. The source-only suite without that private file deliberately skips that one additional private-case test; synthetic tests remain available publicly. Prior workbook parity/boundary tests remain included.
- Chromium/WebKit at430×932: **both passed** import/save-button/dedup/export, exact-context ON/OFF/reload, total-vs-increment yards, unchanged original outputs, version labels, partial records, new-photo context invalidation and preserved legacy test keys/profile. The additional photo-state test found and fixed listener ordering: the old importer clears `photo.value` before bubble listeners, so the new context invalidation listener uses capture phase.
- The private supplied case's original outputs reproduce to the reported display precision. Its experimental Final/total yards match the supplied observations by construction; this is **not a held-out real-game accuracy result**. No global MAE, generalized accuracy improvement or fake confidence percentage is claimed.
- The UI upload-state check uses a synthetic tiny image. No fresh real-image OCR accuracy result is claimed. The OCR, Clipboard, Wind Reader and Ball Tilt modules themselves are byte-identical to the approved base. No physical iPhone test was performed.

Tests: [v608-aim-calibration.test.mjs](../../tests/v608-aim-calibration.test.mjs), [browser suite](../../tests/v608-calibration-ui.cjs), [executed log](regression.log), [browser results](browser-tests.txt). The real-case tests accept a user-private file via `REAL_CALIBRATION_CASE`; no private fixture is fetched from an external source or committed.

## Release boundary

**Not pushed or deployed.** Live `/v5/` remains V6.0.7. Smart Shot Fallback/joint Power–Spin solving from the earlier study is still not implemented. This candidate is the separately authorized local observation/Aim overlay and yards presentation, awaiting deployment approval.
