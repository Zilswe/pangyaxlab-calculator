# PangyaXlab V5.3 calculation coverage

## Units and integer Spin

| Source | HWI display wrapper in the workbook | V5.3 coefficient |
|---|---|---|
| new300 Dunk and Tomahawk | Home G7 = numerator × B25 / 45; direct E37 links in Home G15/W15 | Remove the display wrapper where present |
| 320-8 | Index F7 = numerator / B9 | Multiply by B9 |
| 280 | Home H2 = O36 × B23 in the selected sheet | Divide by B23 and retain the 280 basis |
| new300 Spike | The selected B8/J8 coefficient already includes /45 | Recover the polynomial numerator and retain the new300 Spike basis |

HWI is a diagnostic coefficient, grouped by formula family. The original
Excel cell output remains available in Diagnostics. Blank cells stay blank.
V5.3 does not interpolate between the two Spike HWI bases. PB and Aim retain
the workbook's screen scale. In the matched wood groups the Aim equation is
`PB / (flag distance / 186) × 0.1`. Neither that equation nor the workbook
screen conversion establishes a relationship to a game grid.

The engine preserves the native 280 selectors. For example, at 280y the
Normal Dunk s11 branch uses H40/H41 and s30 uses H169/H170. With Auto
Spin Group, an explicit integer may select another exact worksheet
solution for the same club, range, shot and PS mode. With a selected group,
only that group may satisfy the request. Caliper, Power, PB, Aim and HWI all
come from the matched solution. A fractional Spin result in new300 or
320-8 is displayed separately. These source equations do not give a
forward solution for altering that Spin alone. 6I has native Spin 6.

## Effective club ranges in yards

Card and PS contribute to the effective range once. The estimate domains are
integer ranges. Between anchors the model interpolates. Outside anchors it
extrapolates with high uncertainty. Both anchors must return valid results
under the current inputs.

| Club | Shot | PS | Spin Group | Exact range | Estimate domain |
|---|---|---|---|---|---|
| 1W | Dunk | Normal | 11, 30 | 266, 276, 280, 286, 300, 320 | 270–358; parametric anchors 300/320 |
| 1W | Dunk | PS1 / PS2 | 30 | 318/338 and 328/348 | 288–376 / 298–386 |
| 1W | Tomahawk | PS1 | 7, 30 | 318/338; s7 also 276/292/296/302 | 288–376 |
| 1W | Tomahawk | PS2 | 7, 30 | 348 | s30 298–386, including an estimated Aim at 328 when the source Aim cell returns VALUE |
| 1W | Spike | PS1 / PS2 | 7, 30 | 318/338 and 328/348; PS1 s7 also 276/292/296/302 | 288–376 / 298–386 |
| 1W | Double Tomahawk | PS1 / PS2 | 7 | 328 / 286,302,306,312 | — |
| 2W | Dunk | Normal | 11, 30 | 280/300 | 250–338 |
| 2W | Tomahawk | PS1 | 7 | 256,272,276,282,298,318 | 268–356 |
| 3W | Dunk | Normal | 11, 30 | 260/280 | 230–318 |
| 3W | Tomahawk | PS1 | 7 | 236,252,256,262,278,298 | 248–336 |
| 6I | Iron | Normal | 6 | 158/160; source parameter 140–156 | — |

Exact ranges remain subject to each source sheet's power, height, Lie and
formula guards. The 1W Normal s11 source allows up to +20m in the 300y
profile and +3m in the 320y profile under the tested domain. Double Spike,
other irons and wedges have no verified calculation mapping in this app.
The 280 Double Spike Caliper index refers to Dunk PB.

## Reproducing the accuracy checks

Run `node tests/v53-engine.test.mjs`. The fixtures were extracted using
`tests/collect-v53-references.py` from independently recalculated LibreOffice
copies. The new300 case uses 224.42y, −3.41m, wind 4, 80.9°, zero slope, Lie
100%, and scale 1.5. The 320-8 case uses the same inputs at 320y and scale
1.5. The 280 case uses selector 280, 236y, −7m, wind 2, 75.8°, slope −0.15,
Lie 100%, and scale 1. The test also checks their scale-1 equivalents and
sweeps 89 integer ranges per wood on one reachable reference condition.

These checks establish formula parity and the display unit conversion.
They do not establish the landing error of an estimated range or the
accuracy of Excel's estimates in the game.
