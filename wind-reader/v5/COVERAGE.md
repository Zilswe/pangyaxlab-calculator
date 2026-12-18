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
