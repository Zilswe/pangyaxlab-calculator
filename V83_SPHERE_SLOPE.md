# PangyaXlab V8.3 spherical Ball Tilt candidate

Base V8.2 Experimental, source `002121a`. The backup tag `restore/v8.2-before-v8.3` points to publishing commit `0ee8f65`. V6, V7, V8.1, and the deployed V8.2 remain intact. No new shot history, private input, XlabSnap HTML, font, game asset or UI is included.

## Attached source and adapter

The audit reads `XlabSnap.html` from the supplied ZIP. `readBall` and `leanOf` fit the visible hemisphere: `z = sqrt(R² − x² − y²)`, `y = a·x + b·z`. Their scalar output is `s = −114.28·a / sqrt(1 + a² + b²)`. The depth coefficient contributes to the normalization. The source does not submit it as a separate ground-axis input to the solver.

For Dunk and Tomahawk, XlabSnap `Sim.constructor` sets `slopeX = −0.00875·s`, and `Sim.init` subtracts `slopeX·cos(aim)/2` from shot curve before integration. SuperSS uses this same signed scalar input at zero reference yaw, with `getSlope` applied once. The two conversion factors multiply to 0.99995. V8.3 passes the scalar through the existing SuperSS solver. It never applies the optical 2D correction, a legacy yard adjustment, or the depth term separately. XlabSnap's Spike factor is out of scope. The `options` menu's 80% floor and `answer` quantization at 360 ticks are not used by the mobile candidate. It retains continuous Power, the current integer Spin limits, and the user's existing Player Profile and effective range.

## Mobile workflow

The detector uses the adaptive V8.2 inner-ball position, padded crop and radius in original pixels. A new robust fit uses normalized coordinates, a chroma mask, thin vertical runs, an explicit spin-marker exclusion, one vote per column, bilateral support and rejection when competing shapes remain plausible. It overlays the curved fit on the existing crop. One image can suffice. An optional two-to-four-image import refits pooled normalized inliers only when the individual fits have both sides and agree. Incomplete single-sided frames or conflicting shapes are rejected rather than averaged. The user selects frames of the same shot and pose. The software does not prove that two different uploaded scenes are the same shot.

The image result is labeled **Experimental** and only enters the main solve after the user confirms the frame was aimed straight at the pin. Post-wind capture has a different reference yaw and remains visual only. Changing the aim or the shot pose invalidates the earlier result. Re-selecting only Spin retains the confirmed slope and re-solves Power and Aim. When the fit fails or is unconfirmed, the existing Wind Aim and fallback remain. Confirmed 3D slope is transient and runs inside SuperSS alongside Wind, Power, Spin, Height, Lie, Curve and Club. Power, Caliper and Final Aim appear on the same Spin card.

## Evidence and limits

- Synthetic raster tests vary radius, both signs, depth, central blue occlusion and green digit-like clutter. They exercise one-sided rejection, aligned multi-frame fusion and contradictory-pose rejection.
- In the supplied XlabSnap implementation, three synthetic shapes gave `readBall` slope-break differences up to about 0.17 from ideal rasterization. On identical noise-free model points, `leanOf` and V8.3 agree to numerical precision. The adapter uses a separately written mobile detector rather than XlabSnap's PC positioning or interface.
- Across six 1W–3W Dunk Normal / Tomahawk PS1 simulation cells, XlabSnap and SuperSS agreed to below `3e-14y` at the same controls. SuperSS's residual was under 0.005y after its own joint solve. XlabSnap `solve` and `answer` use different convergence and display quantization rules. No 80% floor or ticks were added to V8.3.
- The current mobile archive yielded bilateral spherical fits on IMG_1301 and IMG_1810. Three other checked landscape originals abstained and the portrait calculator screenshots were rejected. Neither accepted image has independently measured same-frame native slope. Prior holed Tomahawk records cannot validate the new image mapping because the matched original images are unavailable and Power/Spin reports alone do not establish the camera pose.

These results verify source units and simulated/model behavior. They do not establish in-game accuracy, the equivalence of mobile and PC camera projection, or support for arbitrary camera rotations. No new game capture or shot log is required to use the fallback. No deployment is included.

To reproduce the source comparison, extract only `XlabSnap.html` locally and run `node scripts/audit-xlabsnap.mjs /path/to/XlabSnap.html`. This evaluates only the pure measurement/physics fragments. It does not run the attached application's capture flow.
