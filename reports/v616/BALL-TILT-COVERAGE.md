# V6.1.6 Ball Tilt coverage

## Formula evidence

- Workbook copies show `new300 Home!D13 = (D12/A10)*COS(RADIANS(D11))`. This is a PX measurement projected along an angle. No dependency inspected converts degrees of the green HUD line to this input or to lateral yards.
- The compiled formula archive contains 88 identified entries. Of 87 compiled entries, 85 depend on `Home!B5` or `Index!B5` in the displayed PB/Aim roots. The two 6I entries have no dependency on that input in their compiled output roots. The remaining entry is the existing unsupported Excel branch. Power and Caliper also depend on B5 in 83 entries, Spin in 75, and HWI in 18. These are structural dependencies, so they may be inactive for a specific input. Formula variants and spin groups in this archive are broader than the 32 Exact branches checked by release regression.
- The Simulator has a separate Slope input. Its Dunk adapter influences curve and launch; Tomahawk and Spike supply a vector to the underlying slope routine. Neither defines a conversion from HUD-line degrees. `node scripts/v616-slope-source-audit.mjs /tmp/v616-slope-audit.json` reproduces the dependency and forward-response study without shot images or private data.

## Sensitivity in native Simulator units

189 controlled configurations (567 trajectories) compare scalar −1, 0 and +1 across 1W/2W/3W × Dunk/Tomahawk/Spike × Normal/PS1/PS2. They vary power, spin, range, target distance, elevation and lie one at a time; all intersected the descending target plane. The baseline scalar +1 response varied between 0.1231y and 0.8621y laterally across the 27 configurations. For the illustrative 1W Tomahawk PS1 338y run, changing only one factor produced the following +1 versus 0 difference.

| Changed input | Lateral delta, y | Along-shot delta, y | Flight time at scalar 0, s |
| --- | ---: | ---: | ---: |
| Baseline | −0.1414 | +0.0718 | 4.0660 |
| Power 70% → 85% | −0.2649 | +0.0734 | 5.1947 |
| Spin 10 → 20 | −0.1490 | +0.0723 | 4.1839 |
| Range +20y | −0.1484 | +0.0728 | 4.2007 |
| Target distance 210 → 145y | −0.1414 | +0.0718 | 4.0660 |
| Elevation −6 → −75m | −0.2657 | +0.0713 | 5.8537 |
| Lie 100 → 85% | −0.1382 | +0.0706 | 3.9866 |

Changing target distance alone moves the target with launch controls fixed. Inverse calculations may change the controls. The samples use one wind/launch-aim configuration to isolate inputs. These are scalar responses in the Simulator and do not yield yards per degree measured by OCR.

## Coverage

| Club and shot | Automatic distance from nonzero tilt | User-entered measured magnitude |
| --- | --- | --- |
| 1W/2W/3W Normal and Dunk, PS0/1/2 | Existing Estimated range/power model. PS and wood-specific power curves remain unverified | Manual |
| 1W Tomahawk PS1 at 338y | Experimental 0.93y/degree. Two confirmed spins from one setup constrain this estimate | Manual |
| 1W other Tomahawk; 2W/3W Tomahawk; all Spike and remaining special shots | Unsupported | Manual |
| 1I–9I/PW/SW, all shots | Unsupported | Manual |

The legacy 0.93 for 1W at 300y and 100% is the product of 0.31 and three 100y units. The Tomahawk estimate agrees with the two private observations from one setup at different spins. These are distinct bases for the number, and the evidence does not establish a universal coefficient or its variation with height, distance, Lie, or Spin. Flat-tee reference shots test preservation with no tilt; they cannot determine a coefficient.

For manual measurements the tilt sign chooses the uphill direction. Both modes combine signed yards with the selected Physics Spin card's Aim Yards or with a manually entered signed baseline; an Excel Aim of unverified units cannot provide this baseline. Final Aim uses `atan2(signed_final_yards, distance)`. A nonzero active Excel or Simulator Slope blocks the overlay to prevent double compensation. The manual magnitude is per-shot and is cleared on a new image, shot-condition changes, selected Spin changes, or explicit reset.
