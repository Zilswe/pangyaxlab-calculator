# V5 workbook coverage

Distances below are the effective Caliper scales from the source, including PS where shown. Spin denotes the workbook formula group, not a requested integer spin. Enabled entries still depend on the workbook returning a valid result for the input.

| Workbook | Club | Shot | PS | Distance (y) | Spin group | V5 |
|---|---|---|---|---|---|---|
| new300 | 1W | Dunk | Normal | 300 | 11, 30 | Enabled, Home G2:H7 and G10:H15 |
| new300 | 2W / 3W | Dunk | Normal | 280 / 260 | 11, 30 | Source sheets found, not linked |
| new300 | 1W | Dunk | 1 / 2 | 318 / 328 | 30 | Source sheets found, not linked |
| new300 | 1W | Tomahawk | 1 / 2 | 318 / 328 | 7, 30 for 1 PS; 30 for 2 PS | Not linked |
| new300 | 2W / 3W | Tomahawk | 1 | 298 / 278 | 7 | Not linked |
| new300 | 1W | Double Tomahawk | 1 | 328 | 7 | Enabled, Home S18:T23 |
| new300 | 1W | Spike | 1, 2 | Not validated for V5 | 7, 30 | Not linked |
| 320-8 | 1W / 2W / 3W | Dunk | Normal | 320 / 300 / 280 | 11, 30 | Enabled |
| 320-8 | 1W | Dunk | 1 / 2 | 338 / 348 | 30 | Enabled |
| 320-8 | 1W | Tomahawk / Spike | 1 / 2 | 338 / 348 | 7, 30 | Enabled except Tomahawk 1 PS s7 headwind, Index K3 source #VALUE! |
| 320-8 | 2W / 3W | Tomahawk | 1 | 318 / 298 | 7 | Enabled |
| 320-8 | 6I | Source iron shot | Normal | 158, 160 | Fixed 6 | Enabled within reachable source Caliper bounds |
| 280 | 1W | Dunk | Normal | 266, 276, 280, 286 | Home DUNK / DUNK30 | Home selects sheets by A20; not linked |
| 280 | 1W / 6I | Tomahawk, Spike / source iron shot | Source dependent | Separate Home outputs | Source dependent | Identified; mapping, range and parity not verified |

For 300y the compiler uses the existing Formula Map plus workbook constants. The source formulas for `1w s11!B24/B29` and `1w s30!B24/B29` use 300/360. This code does not scale or reuse the 320y outputs. North-aligned dial 80.9° selects the tail column (acute source angle 80.9°). With screen multiplier 1, slope 0 and lie 100%, Auto picks s11 and returns 257.50y, 85.73%, Spin 10.311, source Aim 1.039 and source PB 12.537. Reference results come from LibreOffice recalculation of the converted `new300.xls` copy, Home inputs B1:B6 and B25. No image matching the reported iPhone case was supplied for OCR rerun.
