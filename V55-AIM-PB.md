# V5.5 Aim, PB and height

## Workbook evidence

| Workbook | Display PB and Aim | HWI |
|---|---|---|
| new300 | Home G2 = `'1w s11'!E33 / 45 × B25`; G3 = `G2 / (B1 / 186) × 0.1` | Home G7 divides the selected source coefficient by 45 and multiplies by B25. Some s30 cells link the coefficient directly. |
| 320-8 | Index F2 = `'1w s11'!E29 / B7 × B9`, where B7 is 45 in this application; F3 = `F2 / (B1 / 186) × 0.1` | Index F7 divides its source coefficient by B9. Some headwind HWI cells are blank. |
| 280 | Home H3 divides the selected sheet H38 by 0.2165 and multiplies by B23; H7 = `H3 / (B1 / 186) × 0.1` | Home H2 multiplies the selected source O36 by B23. Its HWI basis is kept separate. |

The formula families and guards from V5.4 remain in force. The displayed PB
and Aim retain their workbook units. Diagnostics report those values, their
individual signs, and the reference values obtained by removing the selected
display multiplier. The normalization changes neither the shot solution nor
the HWI calculation. 6I uses its source's fixed scale. The generic Aim
relationship above describes the mapped wood families, not a replacement
formula for other shots.

The source of the game-resolution presets is new300 Home A27:B41.
The numerator and denominator are taken from each source formula:

| Resolution | Source ratio |
|---|---|
| 800×600 | 45/36 |
| 1024×768, 1280×768, 1366×768 | 57.6/36 |
| 1280×960 | 72/72 |
| 1280×720 | 54/36 |
| 1280×800 | 60/36 |
| 1400×900, 1440×900, 1600×900 | 67.5/36 |
| 1440×990 | 74.34/72 |
| 1400×1050, 1440×1050, 1680×1050 | 78.66/72 |
| 1920×1080 | 81/72 |

These ratios do not establish a general conversion from resolution, aspect
ratio, zoom, camera angle, or screenshot dimensions. The calculator viewport
does not select a multiplier. The 45 in the PB cell and the 45 in the
800×600 preset are separate formula inputs. Neither establishes clicks,
pixels, yards, or a physical Aim bearing.

The workbook selector folds opposite lateral bearings to the same acute
angle. The wind direction and the signed source outputs are shown
separately. Even positive or negative source Aim cannot establish a
left/right game calibration when the lateral bearing is folded or slope is
applied. Verified in-game PB, Aim, and compensation side are therefore empty.
The user-provided game relationship 1 PB = 0.22 grid and 1 grid = 1.5y
requires independently establishing that Excel PB is the same quantity.

Four paired reference readings are a practical minimum to start verifying
the mapping: mirrored left/right conditions at each of two recorded game
resolutions, with club, power/Spin, wind, slope, camera and zoom documented
and signed in-game Aim or a measured grid/yard offset. Any independent
zoom or camera claim needs a further same-condition comparison with just
that setting changed.

## Height and regression

V5 accepts an explicit sign, zero and decimal input for height and slope.
The height ± button dispatches the same input handling as typing, including
recalculation and Auto Save. Each new import clears the previous height.
The new elevation-only OCR pass normalizes visible Unicode signs and decimal
punctuation, and retries a slightly wider crop for uncertain readings.
It preserves conflicting, low-confidence and missing-unit rejection. The
shared OCR implementation enables this retry only for V5. Verify on mobile
with the original Blue Lagoon image where available.

Run `node tests/v55-aim-pb.test.mjs`. The three source rows
were extracted from Calc-recalculated copies with `tests/collect-v55-scale.py`.
The browser test checks both iPhone viewport orientations, draft restore,
actual image import and a simulated elevation-only recognition failure.
