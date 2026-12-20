# V5.6 height domain and saved club distance

The input window is −80 to +20m inclusive for all shot models. This is a
validation window. Excel formula errors, unreachable Power, and missing
formula branches still reject that particular shot. The Dynamic Engine uses
the existing same-club, same-shot anchors only when both evaluate on the
original conditions. Anchor failures identify the failing range and source
error. Neither Height nor a club constant is silently substituted.

## Workbook checks

The 3W case uses new300 Home O/P18:23, and the headwind branch uses P18:P22.
At 216.43y, +3.1m, wind 5m, 134.2° on the dial (Excel 45.8° headwind),
Lie 98%, Slope 0 and effective 278y, a Calc-recalculated copy of the full
workbook returns:

| Output | Exact worksheet |
|---|---:|
| Caliper | 211.588888888889y |
| Power | 76.1019757387304% |
| PB Excel | 10.1951275084627 |
| Aim Excel | 0.876169531291439 |
| Spin Excel | 6.91972241402117 |
| HWI | Blank in the headwind column |

This is Spin Group 7. V5.4's integer solver does not promote the
fractional worksheet output to a forced Spin 7.

The 320-8 1W Normal s11 sheet uses strict Height tests, including
`Index!B2>-80` and `Index!B2<20` in E/F16. In the reference conditions,
the dependent B8 coefficient errors at both limits. The same
300y new300 case can return a complete formula result at those heights.
This does not establish a valid 320y or intermediate estimate, since
one valid endpoint cannot calibrate the paired range model.

The validation matrix uses dependency slices from Calc-recalculated
workbook copies. The slices keep the original formulas and literal cells
in the existing Formula Map; only shot input cells are set. Run
`python tests/collect-v56-heights.py prepare <input-copy-directory> <converted-workbooks>`
to prepare copies, recalculate them in LibreOffice, and then run
`python tests/collect-v56-heights.py collect <Calc-output-directory>`.
Run `node tests/v56-height.test.mjs` against the resulting fixture.

## Distance source and persistence

- A club or PS change selects the current saved profile and computes
  base + Card + selected **total** PS bonus once using `effectiveDistance`.
- Saving the active club refreshes the main range. Saving a different
  club leaves the current range alone. A missing profile or PS bonus
  leaves an empty field with a manual-entry message.
- A manual edit or screenshot reading is already an effective range.
  The draft preserves its source and reloads it without adding bonuses.
  An explicitly selected club or PS mode takes a new value from the
  saved profile. A new screenshot clears the old range first and may
  fall back to a saved profile after OCR when both club and PS are known.
- V5.5 drafts still restore their existing effective values. No storage
  keys, user histories, source Workbook files, or OCR algorithms change.
