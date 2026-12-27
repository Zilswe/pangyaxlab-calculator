# V6.1.3 Physics Accuracy Investigation

This local research candidate starts at V6.1.2 source commit `c8b09ed183de`. The Web Calculator retains its V6.1.2 runtime and UI. The new audit runs the existing simulator without changing coefficients, browser behavior, or the 32 Exact branches. Private shot inputs, original images, detailed observed-shot results, and any workbook copies belong outside the repository.

## Wind path and model units

| Stage | Convention and evidence |
| --- | --- |
| Wind Reader | The detector segments the arrow, estimates its axis, distinguishes head from tail, and uses image coordinates `atan2(x,-y)`. Up is 0°, right 90°, down 180°, and left 270°. The existing Aligned/Mirrored control either preserves the image bearing or uses `(360−bearing) mod 360`. Rejection leaves the field unknown. |
| Excel adapter | Folds the bearing to 0–90°. It selects head for bearings strictly between 90° and 270°, otherwise tail, with 90°/270° marked as crosswind. Lateral direction is tracked separately from the acute angle. |
| Physics adapter | Mirrors the application bearing to the pinned source convention. After the source's `(-wind·sin(angle), wind·cos(angle))` calculation, application +X is right and +Z is away from the tee toward the pin. In the source-model output, UI Aim is the negative of internal yaw, converted from radians to geometric degrees. |
| Excel height and wind | Workbook B2 receives metres and B3 receives the HUD wind number. The sheet owns the subsequent per-formula transformations. In 320-8's 1W Dunk s11 family, Index F/G2 divides the source term by B7 = 45 and multiplies by B9 (screen scale). F/G3 multiplies that PB by `0.1 × 186 / distance`. Those wrappers establish workbook display units, not game degrees or yards. |
| Excel Power, Caliper, Spin | Index F/G4–6 use the original s11 E/G30–32 roots. Power is percent. The traced source quantizer uses a 360-step dial and can produce a different Caliper than continuous Power × range. Its Spin includes a fractional dial-phase term. This source phase does not give a landing solution for an independently chosen integer Spin. |
| Physics distance and height | The source position scale is 3.2 per yard. Height enters the descending intersection as `metres × 1.094 × 3.2`. Using exact SI yards instead would move the numerical plane by 0.0309y at an 80m drop. That arithmetic difference does not measure an error in the current game's height scale. |
| Physics Power and Spin | Power is a launch fraction. Launch speed depends on its square root, Lie, club loft and inferred equipment from range. Model Caliper equals range × fraction. The source passes Spin/30 and uses it in the spin-rate/flight equations. There is no verified Spin-to-RPM or live-game click/Power mapping. |
| Physics wind and flight | Wind is the HUD value passed into the pinned source force term. It is not established as an SI anemometer reading. The 0.02s step incorporates gravity, speed-proportional drag coefficient, spin lift and wind force. Dunk ends at the interpolated descending intersection. Ground bounce, roll, terrain and cup capture are absent. |

The inverse search integrates a trajectory for each trial Power/Aim and accepted integer Spin. The workbook supplies a numerical seed and candidate ordering. The model never sets its landing coordinates to the workbook solution. A small residual establishes that an inverse solution exists in the model. The independent source parity tests establish agreement with the pinned SuperSS-Dev implementation, whose applicability to the current game remains unverified.

## Reproduce

```sh
node scripts/v613-physics-investigation.mjs synthetic /tmp/v613-synthetic.json
node scripts/v613-physics-investigation.mjs private /private/output.json /private/input.json
```

The synthetic run uses Dunk Normal, ranges 320/300/280y, pin 215y, Lie 100%, slope 0. It checks all 360 integer wind directions at 1–9 for each wood at −80m. The search tries legal integer Spins in seed order and accepts a joint Power/Aim solution. A second pass enumerates Spin 0–21 at 15° intervals, every wind strength, two heights and three woods. The separate depth study computes a descending-plane intersection at every integer metre from 0 to −80m. It compares tail, head and lateral displacements against calm with controls held constant within each height, and also keeps the level-ground Power constant across heights to isolate the effect of descending farther.

Each solution is replayed under two distinct interpretations of the UI. One uses Caliper rounded to 0.1y and maps it back to model Power through range. The other uses Power rounded to 0.01 percentage point. Both are checked against card Aim rounded to 0.0001° and a separate 0.01° Aim hypothesis. These are display/entry scenarios rather than certified game increments.

The private input takes an array of rows with `environment`, `gameOutcome` and `controls`. Controls carry `spin`, `aimDegrees` and either explicit Power `percent` or `caliper` for an explicitly labelled back-calculation inside the model. Excel Aim is never replayed as game degrees. The missed trials only rule out the reported controls under the reported conditions. They do not reveal the successful controls or the real landing residual. Neither observation is used to fit any model parameter.

## Results

The full-bearing 0–359° pass found **9,720/9,720** continuous-model solutions. Every case accepted Spin 10, which was the first candidate under the common seed. This is evidence of feasible joint Power/Aim solutions at the chosen distance and depth, not proof of an optimal Spin or a result for every possible distance. Maximum continuous X/Z miss was 0.004998y.

| Model replay | Within 0.02y | Maximum miss |
| --- | ---: | ---: |
| Caliper 0.1y + card Aim 0.0001° | 5,942 / 9,720 | 0.03891y |
| Power 0.01 percentage point + card Aim 0.0001° | 9,720 / 9,720 | 0.01470y |
| Caliper 0.1y + hypothetical Aim 0.01° | 4,864 / 9,720 | 0.04151y |
| Power 0.01 percentage point + hypothetical Aim 0.01° | 9,458 / 9,720 | 0.02340y |

Rounding can matter in the model, and Power and Caliper entry are materially different under the tested assumptions. The available failed gameplay observations still pass the model after display rounding. Conversely, replay of the confirmed successful controls misses in the model under the stated Caliper-to-Power assumption. The evidence therefore establishes a model-to-game mismatch in the studied conditions, with no unique cause identified among input bearing, equipment/launch/force scale, unmeasured actual Power and Ball Tilt, or game-specific landing behavior.

The adapter checks passed for all 360 bearings, including mirrored axes, crosswind and head/tail conventions. Chromium ran the existing HUD OCR and Wind Reader against nine accessible images. No image could be identified as either reported trial. The existing Chronicle image whose distance and height match has different wind and displayed club range. Its legacy approximate manual bearing also differs from its current detector output. These findings preclude verification of the two reported bearings or estimation of their camera-frame offsets from pixels. The analysis retains both reported readings and computes small-angle sensitivity without fitting a correction.

Full Node regression with the pinned source and local private fixtures passed 98/98. The 32 Exact branches passed unchanged. The investigation adds only an offline audit and this report. The runtime/UI, Profile, History, OCR, Auto Lie Reset and Native App retain the V6.1.2 code. This candidate stays local.

The stratified pass solved **28,512/28,512** Power/Aim pairs for predetermined Spin 0–21 at the sampled directions and heights, with maximum continuous miss 0.00500y. Together the bearing and stratified passes exercised 38,232 inverse solves. The depth pass measured 243 one-metre slices, with separate matched-Power and fixed-Power trajectories. At fixed level-ground Power, dropping the landing plane to −80m produced the following changes. Wind columns are displacements from the calm landing on the same plane under identical controls at wind 4.

| Wood | Calm flight time, 0 → −80m | Tailwind Z, 0 → −80m | Headwind Z, 0 → −80m | Crosswind magnitude X, 0 → −80m |
| --- | ---: | ---: | ---: | ---: |
| 1W | 4.133 → 6.307s | +2.470 → +5.261y | −2.488 → −5.301y | 3.292 → 6.802y |
| 2W | 4.608 → 6.681s | +3.067 → +5.927y | −3.094 → −5.982y | 4.075 → 7.637y |
| 3W | 5.115 → 7.119s | +3.773 → +6.744y | −3.814 → −6.818y | 4.997 → 8.661y |

When the 1W is solved again for 215y at each elevation, time rises from 4.133 to 5.094s, and the wind-4 crosswind magnitude grows from 3.292 to 4.748y. Fixing the controls across elevations and re-solving to a fixed pin answer different questions. Both demonstrate increased wind displacement with a deeper landing plane in the source model, without validating the same magnitude in the game.

LibreOffice independently recalculated private copies of the 320-8 workbook for both trial conditions at screen multiplier 1. The web evaluator agreed on Raw PB, Aim, Power, Caliper and Spin. The largest numeric absolute difference across those ten displayed-source quantities was 2.28e−13. This verifies the workbook path at these inputs and does not establish in-game calibration.
