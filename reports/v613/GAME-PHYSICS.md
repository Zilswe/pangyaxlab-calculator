# Game Physics versus Simulator

Research branch based on `306205f`. This is a targeted replay of the existing private observations. The public source and candidate UI are unchanged.

## Wind reference frame

The image detector computes the arrow tip direction in image coordinates as `atan2(x,−y)`. `screenshotWind` preserves that image bearing in Aligned mode or reflects it in Mirrored mode. It cannot observe the pin-to-ball bearing or camera yaw. The V5 UI sends the resulting dial number directly. Excel folds it to an acute angle plus a head/tail branch. The Physics adapter reflects it once to match SuperSS. Inside Dunk, the launch yaw rotates the starting velocity and `windVector` remains a function of the dial only. This is independent of the iterative Aim adjustment. SuperSS uses the same separation between `wind.degree` and `mira_rad`. There is no extra aim-dependent rotation of the wind in this path. The optional image reflection is a separate image-axis convention.

The requested raw images could not be identified among the named attachments, fixtures or listed archive entries. The attached reference records a prior visual reading of recommendations and reported outcomes, not an independently measured before/after camera yaw or true wind direction. Neither pin-relative nor current-aim-relative HUD convention is established. The replay tests both bearing-shift signs under the explicit scenario that camera yaw differs by the reported Aim angle. Larger or unrelated capture yaw is outside that scenario. It does not select a corrected bearing to make any observation fit.

## Control and physics evidence

| Quantity | Supported by current evidence | Still unverified |
| --- | --- | --- |
| Caliper | Calculator cards render 0.1y. Some 320-8 Excel rows quantize their own source dial into 360 steps. | Actual game input step, effective range mapping and whether Excel’s dial describes the current game client. |
| Power | Calculator displays 0.01 percentage points and the simulator maps fraction × club range to model Caliper. | Actual Power pressed for a reported shot, the game's discretization and correspondence to displayed Caliper. |
| Aim | A reported game HUD example is consistent with the pin-distance tangent relation. The comparison lets Excel Aim remain in workbook units. | Minimum Aim increment, internal precision, HUD rounding and the frame linking the screenshot arrow to the pin. |
| Spin | The reference reports paired consecutive integer Spins for this setup. | Actual Spin in older Excel misses, client-wide limits/steps and a mapping from Spin to physical rotation. |

The pinned SuperSS-Dev reference is `2ee616bac394814754a814099d27fa54d2836d9d`. In the grounded long-wood Dunk case, the model has constant gravity, velocity-opposing drag proportional to speed times velocity, a wind force tied to the HUD value and a time-evolving vertical spin-lift term. The `34.295295715332` acceleration in internal units corresponds to about 9.8 m/s² under the model's conversion of 3.2 internal units per yard. The spin state uses Spin/30 and the source angular-rate decay, without a verified live-game RPM correspondence. The model integrates at 0.02 s and truncates the final position step at the descending crossing of `height × 1.094 × 3.2`. The reference follows the same source-unit structure. Parity with SuperSS is a source consistency check and does not identify the equations in the currently played game build. Its matched client physics, actual trajectories, impact telemetry, cup capture and authoritative control increments are absent.

The private audit replays the rounded Caliper and reported Aim, an alternative replay using displayed Power when supplied, a separate 0.01° Aim hypothesis, and the exact SI height conversion without altering the integrator. It records the X and Z residuals separately, with positive X right and positive Z long relative to the pin. The −60m run holds launch controls fixed to isolate time to the descending plane. Its X/Z result is counterfactual, since moving the plane does not reproduce any measured shot. The one Aim-only change is also counterfactual because identical control inputs were not confirmed.

## Reproduce

```sh
node scripts/v613-game-physics-audit.mjs /private/real-game-reference.json /private/replay.json
```

No measured landing X/Z is present in the reported misses. An apparently accurate model replay in a missed shot and a poor model replay in a successful shot rule out using modeled miss alone as a proxy for game outcome. They cannot isolate one corrective coefficient. The model's current frames, formula selection, control grids and coefficients stay at the `306205f` baseline.

Full baseline regression passed 100/100 with the external private fixture and pinned source, including all six Golden cases and the 32 Exact branches. The targeted investigation found a source-level frame convention but no independently confirmed game-to-model discrepancy mechanism that warrants changing the runtime. Before/After results are the isolated replay hypotheses in the private report. Production output Before/After is identical by construction.
