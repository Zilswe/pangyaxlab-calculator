# Ball Tilt Physics V2 candidate

The simulator, Excel formulas, club profiles, history, and the computation and display of the original Wind Aim are unchanged. The comparison is explicit and read-only. It uses the same Power, Caliper basis, and integer Spin for each Physics card. Excel Aim does not enter the comparison because its screen scale is not established as game degrees or yards.

## Source and sign

[SuperSS-Dev Smart Calculator, pinned revision](https://github.com/Acrisio-Filho/SuperSS-Dev/blob/2ee616bac394814754a814099d27fa54d2836d9d/Smart%20Calculator%20App/smart_calculator.js) converts a scalar slope break to a vector `(-0.00875 × slope, 1, 0)` in `find_power`. `getSlope` projects it into the aiming frame and `initShot` subtracts the result from the curve before flight. `calcMycella` also projects a measured break into a shot direction and applies resolution scaling. These operations do not establish that the slope break equals the angle of the green HUD line, nor that a screenshot taken after wind aim supplies the same world-frame vector.

Image rows increase downward, so the optical fitter returns positive for a line descending right. The legacy convention treats this as right-low and adds leftward yards (negative). The enlarged raw crop shows an independently adjustable reference line with this sign convention. Use a post-wind frame or explicitly confirm a manual reading; a main frame by itself is not an aim adjustment. Missing and ambiguous lines remain blank.

## Experimental differential

The candidate reuses the pinned flight adapter. It can take a native slope-break value, or test the hypothesis `slopeBreak = tan(HUD angle) / 0.00875`. It compares two flights at the same Power and Spin, matching their lateral crossing at hole elevation by adjusting only aim. The difference in along-shot crossing (ΔZ) remains visible rather than being eliminated by changing Power. The model reports failure if it cannot find that crossing. Both Excel and Physics slope values must be zero for a post-wind comparison.

For example, with a synthetic 1W shot at 200y, height −8m, Power 66%, Spin 5 and a +1° line, the tested interpretation of SuperSS slope adds about 0.234y right for Dunk and 0.205y right for Tomahawk PS1. The legacy model points left. This is a disagreement in the tested model and axis mapping, not a confirmed cause of the reported misses. The interface flags the opposing direction rather than flipping it to match the legacy method. Additional Aim is the difference of two `atan2` bearings when the baseline is known; Final Aim is the bearing derived from the summed signed yards.
