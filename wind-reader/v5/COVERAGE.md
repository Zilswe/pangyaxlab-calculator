# V5 workbook coverage

Distance is the effective Caliper scale, including PS where shown. The spin column
is the source formula group except 6I. Enabled profiles still require the source
workbook to return valid outputs for the chosen inputs.

| Workbook | Club | Shot | PS | Distance (y) | Spin group | Status |
|---|---|---|---|---|---|---|
| new300 | 1W / 2W / 3W | Dunk | Normal | 300 / 280 / 260 | 11, 30 | Enabled |
| new300 | 1W | Dunk | 1 / 2 | 318 / 328 | 30 | Enabled |
| new300 | 1W | Tomahawk | 1 | 318 | 7, 30 | Enabled |
| new300 | 2W / 3W | Tomahawk | 1 | 298 / 278 | 7 | Enabled |
| new300 | 1W | Tomahawk | 2 | 328 | 30 | Unsupported: Home AA19 and AB19 divide by text Z19, source #VALUE! |
| new300 | 1W | Double Tomahawk | 1 | 328 | 7 | Enabled |
| new300 | 1W | Spike | 1 / 2 | 318 / 328 | 7, 30 | Enabled in valid source power bands |
| 320-8 | 1W / 2W / 3W | Dunk | Normal | 320 / 300 / 280 | 11, 30 | Enabled |
| 320-8 | 1W | Dunk | 1 / 2 | 338 / 348 | 30 | Enabled |
| 320-8 | 1W | Tomahawk / Spike | 1 / 2 | 338 / 348 | 7, 30 | Enabled except Tomahawk 1 PS s7 headwind, Index K3 source #VALUE! |
| 320-8 | 2W / 3W | Tomahawk | 1 | 318 / 298 | 7 | Enabled |
| 320-8 | 6I | Source iron shot | Normal | 158, 160 | Fixed 6 | Enabled within reachable source Caliper bounds |
| 280 | 1W | Dunk | Normal | 266 / 276 / 280 / 286 | 11, 30 | Enabled using exact Home A20 selector and original integer-spin solver |
| 280 | 1W / 2W / 3W | Tomahawk | 1 | 276/292/296/302 · 256/272/276/282 · 236/252/256/262 | 7 (fixed) | Home H18:M23; R sheets F/I/L, 80–100% lookups |
| 280 | 1W | Spike | 1 | 276/292/296/302 | 7 (fixed) | Home H26:I31; R sheets F |
| 280 | 1W | Double Tomahawk | 2 | 286/302/306/312 | 7 (fixed) | Home N18:O23; R sheets G |
| 280 | 1W | Double Spike | 2 | R sheets G | 7 (fixed) | Unsupported: Home J29/K29 index Caliper from Home L3/M3 (Dunk PB), not Double Spike Power J28/K28. |

For 1W Dunk 300y, the compiler uses the original new300 Home outputs and the
nested 300/360 Caliper formulas. Auto selects s11 at 80.9° tailwind. With screen
multiplier 1, slope 0 and lie 100%, the reported 224.42y / −3.41m / wind 4 gives
257.50y, 85.73%, Spin 10.311, source Aim 1.039 and source PB 12.537.

Exact matches take priority. Estimates use the user’s effective club range, calculated with Card and the selected total PS bonus added once. No bonus is inferred for a different club. See ENGINE-UNITS.md for the source scale and Spin
limitations.

## Universal profiles and dynamic range

Per-club settings preserve base range, Card, total PS bonuses and maximum Spin
under the existing V5 club-set key. The Comparison view uses the current lie,
slope, wind, movement direction and screen settings. Exact workbook profiles
take priority. A workbook error at an exact range is surfaced rather than
masked by a fitted result.

The following domains are in **effective yards after Card and PS**. They
apply only to integer ranges and only if both source anchors pass the input,
reachability and quantization checks.

| Club | Shot | PS | Spin groups | Estimate domain | Anchors |
|---|---|---|---|---|---|
| 1W | Dunk | Normal | 11, 30 | 270–358 | 300 / 320 |
| 1W | Dunk | 1 / 2 | 30 | 288–376 / 298–386 | 318 / 338 · 328 / 348 |
| 1W | Tomahawk | 1 | 7, 30 | 288–376 | 318 / 338 |
| 1W | Tomahawk | 2 | 30 | 298–386 | 328 / 348 |
| 1W | Spike | 1 / 2 | 7, 30 | 288–376 / 298–386 | 318 / 338 · 328 / 348 |
| 2W | Dunk | Normal | 11, 30 | 250–338 | 280 / 300 |
| 2W | Tomahawk | 1 | 7 | 268–356 | 298 / 318 |
| 3W | Dunk | Normal | 11, 30 | 230–318 | 260 / 280 |
| 3W | Tomahawk | 1 | 7 | 248–336 | 278 / 298 |

For 6I, Index B11 provides a native range parameter for 140–156y (Normal,
fixed Spin 6), plus the existing 158/160y profiles. Double Tomahawk uses
exact ranges only. Other irons, PW, SW, Backspin, Normal Shot and Cobra
have no verified mapping in this engine.

For two-anchor groups, the calculation fits continuous power and the local
fractional Spin response separately. Each anchor must pass the 360-step
Caliper check. Target Caliper is derived from the fitted power and target
range with the original quantizer. Fractional Spin recomputes MOD at the
new power; it is not a blend of displayed Spin. Source PB is fitted before
screen scale, and Aim is recomputed as PB / (flag / 186) × 0.1. Raw HWI is
reported only when both corresponding source outputs are numerically
available with known scaling. Those coefficients are not game PB or Aim.

The model interpolates within the corresponding club’s anchor pair and marks extrapolation outside it as higher uncertainty. The 2W and 3W domains use the 20y and 40y offsets present in both sources. Each club still uses its own formulas. The reference test sweeps all 89 integer
ranges in both wind branches for the reported 224.42y condition. This does
not guarantee a valid result for every condition: source power, Spin
bounds, inconsistent Caliper branches, unreachable anchors and source
formula errors still restrict output. Group 7 Tomahawk Index K3 remains an error. For 2PS Tomahawk s30, the new300 Home AA19/AB19 Aim roots divide by text Z19. Only the estimate reads the remaining valid roots and derives Aim using the equation in Home W19/X19. The calculation exposes the source error in diagnostics.

The earlier same-workbook 280 interpolation remains the first estimate
when it can match integer Spin at adjacent ranges. Recalculated holdouts
had four comparable results with maximum Caliper error 0.112y. s11 tail
predicted Spin 11 vs. source 10 at 276y, so that **legacy interpolation**
branch stays disabled. The separate two-workbook fit is identified by
source and method. Independent workbook tests check anchor values and
re-evaluate the fit arithmetic at 291, 310 and 358y. The arithmetic check
does not turn those lengths into independently observed club formulas.

Uphill 1W Dunk s11 is checked through +20m on new300 and +3m on 320-8.
The 320-8 source returns DIV/0 at +20m under the reference conditions. The paired model stops at +3m and the separate exact 300y mapping remains available through +20m. A 300y result alone cannot establish an uphill range response for other lengths. Native integer Spin uses the joint outputs from 6I and 280. The fractional Spin equations describe a quantization residual, not the response to changing the actual Spin independently.
