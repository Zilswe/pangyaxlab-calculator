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

Club profiles are kept in the new local key pangyaxlab.v5.clubSet.v1. Each
club can store its own base, Card, total 1 PS/2 PS bonuses and maximum Spin.
A missing PS bonus makes that PS option ineligible for the recommendation
engine. The comparison uses the current flag, elevation, dial angle, wind,
lie, slope and screen settings. It shows valid results only, ranks exact
results above estimates, and then sorts by available power margin. The user
chooses which result to use.

| Club and shot group | Exact | Estimated | Limit |
|---|---|---|---|
| 1W Dunk Normal | Workbook profiles above | 280.xls only, between validated anchors, inside 270–286y | s11 head, s30 both sides only; adjacent anchors must produce the same integer Spin |
| 1W other supported shots or PS | Workbook profiles above | None | Fewer than three compatible same-family anchors or missing source outputs |
| 2W / 3W | Dunk and Tomahawk profiles above | None | At most two compatible ranges per shot, PS and group |
| 6I | 158y and 160y, fixed Spin 6 | None | Two effective ranges only and source table errors for some flags |
| 1I–5I, 7I–9I, PW, SW | None | None | No independently mapped formula; editable club profiles only |
| Backspin, Normal Shot, Cobra, Double Spike | None | None | No independently verified mapping in the three workbooks |

The available 1W range target is 270–358y, with existing exact results (such
as 266y) retained. The estimation engine never extrapolates to 358y. It only
interpolates directly between exact output values for the same club, shot,
PS, spin group, wind branch and workbook family. Different integer results
are a discontinuity; those neighbors are rejected. Aim/PB are in workbook
units. No fitted universal coefficients are applied.

## Range holdout

Leave-one-range-out uses the independently recalculated 280 reference rows
for 266, 276, 280 and 286 under the same shot inputs. Of 16 checks across
groups and wind sides, 8 endpoints lacked a bracket, 3 interior checks had
different adjacent Spin values, 1 interior check predicted the wrong Spin
and 4 were comparable. The maximum Caliper error in comparable checks was
0.112y, maximum power difference 0.050 percentage points, maximum Aim
difference 0.00183 Excel units and maximum PB difference 0.02195 Excel
units. s11 tail predicted Spin 11 vs. source 10 at 276y, so that entire
branch stays exact-only. These are limited holdouts at one shot condition,
not field accuracy. 2W, 3W, 6I and every other listed club are explicitly
reported as having too few compatible ranges to estimate.

Only new300 and 320-8 both show 2W/3W Normal effective distances at offsets
of −20/−40 from 1W. The optional fill uses that relationship only between
the two documented 1W configurations (300–320y), labels interior values
estimated, and respects individually entered club profiles. No iron,
wedge or PS bonus is inferred.
