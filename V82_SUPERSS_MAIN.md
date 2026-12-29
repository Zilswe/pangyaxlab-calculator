# V8.2 SuperSS Native Ball Slope candidate

Base `9429c1b` (V8.2 full-ball crop). SuperSS is the primary display for Dunk Normal and Tomahawk PS1, 1W–3W. Legacy Excel/Physics and its separate Ball Tilt adjustment remain in closed disclosures. Nothing from the legacy engine is added to a SuperSS result. The crop, guide lines and 0.05° manual adjustment remain available.

## Source units and solve

[SuperSS-Dev, pinned original Smart Calculator](https://github.com/Acrisio-Filho/SuperSS-Dev/blob/2ee616bac394814754a814099d27fa54d2836d9d/Smart%20Calculator%20App/smart_calculator.js) defines these conventions:

| Source input | Normal passed to `getSlope` | Frame |
| --- | --- | --- |
| Scalar slope-break `s` | `(-0.00875 × s, 1, 0)` | Zero reference yaw, as in `find_power` |
| Native tuple `x, a, z` | `(0.00875 × x, 1, 0.00875 × z)` | `a` is a source reference in degrees, converted to radians |

`initShot` subtracts `getSlope(mira_rad − slope_mira_rad)` from curve. From the source matrix's middle row, this term is `0.5 × (Nₓ cos δ + N_z sin δ)` for that relative yaw `δ`. The adapter calls the source launch and flight implementation. Like source `find_power`, it evaluates the descending intersection at hole elevation. It uses the existing V8 joint solver for lateral and longitudinal residual within the legal Power bar and integer Spin limits, with Wind, Curve, Club, Height and Lie in the same trajectory.

With a confirmed source value the worker re-solves Power, Aim and allowed Spin, and the main card pairs Final Aim with the wind-only Aim for the **same Spin**. Source values are optional and transient. A confirmed flat reading makes Final Aim equal Wind Aim. An unknown or non-zero HUD-only reading leaves Final Aim blank. A changed shot or capture invalidates the correction. No control values are written to a new storage key.

## Why the HUD is not auto-converted

The line detector reads image-plane degrees (positive when the line drops to the right). `calcMycella` projects an already supplied slope-break and normalizes it by the desktop capture's vertical scale; it does not consume the mobile green-line angle. Recovering a 3D normal from a projected line would require the camera/HUD projection and an independent signed slope or equivalent reference. `tan(angle)` gives the image gradient only. The earlier paired Tomahawk attempts come from one shared setup. Their reported Aim change is not reproduced by the tested ± unit-grade hypotheses, so none is promoted to a shooting coefficient. The game screenshot audit and earlier failed/holed records are used as references without asking for additional captures.

The local archive comparison covers 21 attempts, nine with enough flat controls for matched model replay including six golden display cases. The other 12 are incomplete for matched replays or tilted without confirmed source units. The original script was loaded as an independent reference for scalar and vector launch/crossing parity. Agreement in the simulator does not validate a mobile-game calibration.
