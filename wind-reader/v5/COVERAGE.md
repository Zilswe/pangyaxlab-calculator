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
| 280 | 1W / 6I | Tomahawk, Spike / source iron shot | Source dependent | Separate Home outputs | Source dependent | Identified; mapping, range and parity not verified |
| All | — | Double Spike | — | — | — | No independently verified source mapping |

For 1W Dunk 300y, the compiler uses the original new300 Home outputs and the
nested 300/360 Caliper formulas. Auto selects s11 at 80.9° tailwind. With screen
multiplier 1, slope 0 and lie 100%, the reported 224.42y / −3.41m / wind 4 gives
257.50y, 85.73%, Spin 10.311, source Aim 1.039 and source PB 12.537.

Distances are exact profile matches. Selecting 302/282/262 does not select
nearby tables. PS is matched to the workbook ranges, and arbitrary Card/PS
bonuses are not inferred. See ENGINE-UNITS.md for the source scale and Spin
limitations.

## Universal profiles and dynamic range

Per-club settings preserve base range, Card, total PS bonuses and maximum Spin
under the existing V5 club-set key. The Comparison view uses the current lie,
slope, wind, movement direction and screen settings. Exact workbook profiles
take priority. A workbook error at an exact range is surfaced rather than
masked by a fitted result.

| Club | Dynamic coverage in addition to exact profiles |
|---|---|
| 1W | Dunk Normal, Dunk group 30 in supported PS modes, 1PS Tomahawk s7/s30 and Spike s7/s30 with 1/2 PS where both worksheets return valid results. Range target 270–358y effective Normal, plus the matched PS scale in the registry. |
| 2W / 3W | Dunk Normal s11/s30 and 1PS Tomahawk s7 between their separately verified source anchors. Thus 282y and 262y can be estimated for Normal Dunk when both endpoints are reachable. |
| 6I | Direct source parameter Home equivalent Index B11 for integer ranges 140–156y, using the original 6I table and fixed Spin 6. The previously checked 158/160 profiles remain available. Some flag distances still return source errors. |
| Double Tomahawk | Exact 328y from new300. A single source profile cannot establish a range response. |
| Other irons, PW, SW | Editable club profiles only, no verified Excel formula roots. |
| Backspin, Normal Shot, Cobra, Double Spike | No verified mapping across the three supplied workbooks. |

For two-anchor groups, the calculation fits continuous power and the local
fractional Spin response separately. Each anchor must pass the 360-step
Caliper check. Target Caliper is derived from the fitted power and target
range with the original quantizer. Fractional Spin recomputes MOD at the
new power; it is not a blend of displayed Spin. Source PB is fitted before
screen scale, and Aim is recomputed as PB / (flag / 186) × 0.1. Raw HWI is
reported only when both corresponding source outputs are numerically
available with known scaling. Those coefficients are not game PB or Aim.

Inside the matched anchors, results are estimates. For 1W only, the same
two-point model extrapolates within the target domain and explicitly labels
those results higher uncertainty. The reference test sweeps all 89 integer
ranges in both wind branches for the reported 224.42y condition. This does
not guarantee a valid result for every condition: source power, Spin
bounds, inconsistent Caliper branches, unreachable anchors and source
formula errors still restrict output. Group 7 Tomahawk Index K3 remains
an error, as does the new300 2PS Tomahawk Aim reference to text Z19.

The earlier same-workbook 280 interpolation remains the first estimate
when it can match integer Spin at adjacent ranges. Recalculated holdouts
had four comparable results with maximum Caliper error 0.112y. s11 tail
predicted Spin 11 vs. source 10 at 276y, so that **legacy interpolation**
branch stays disabled. The separate two-workbook fit is identified by
source and method. Independent workbook tests check anchor values and
re-evaluate the fit arithmetic at 291, 310 and 358y. The arithmetic check
does not turn those lengths into independently observed club formulas.

Uphill 1W Dunk s11 is checked through +20m on new300 and +3m on 320-8.
The 320-8 source returns DIV/0 at +20m under the reference conditions,
so the paired model stops at +3m. Forced integer Spin remains restricted to the source
6I/280 behavior. An intentional Spin override is not inferred.
