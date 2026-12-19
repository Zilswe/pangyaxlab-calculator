# PangyaXlab V5.4 Inverse Spin Solver

## Sources and method

For 1W Dunk Normal s11 at over 80% power, new300 and 320-8 calculate
tailwind Power in `1w s11!B23` and headwind Power in `B28`, from the
corrected flag target `B12` and that branch's calibration points. `B24/B29`
quantize Caliper to the 360-step scale. `B25/B30` calculate:

```
gain = (B12 - B19) / (B12 - B20)
spin = 11 - gain * MOD(-360 * power / 100, 1)
```

The inverse sets phase to `(11 - requestedSpin) / gain`, then enumerates
`power = (tick - phase) * 100 / 360` in the same power band. A phase outside
[0, 1) has no root. The solver reports the nearest root, root count,
spin-equation residual and residual against the original Power equation.
A zero spin residual alone does not satisfy the Power equation. The sheet
offers no validated forward landing equation covering an independently
chosen Spin under the original wind, height, slope and Lie. The Spin 10
entries in new300 D19:D21 and the corresponding 320-8 spin calibration
points contribute to the phase gain. They do not provide an independent
matching PB/HWI and landing model for the whole input space.

With a native integer worksheet, V5.4 evaluates the entire solution for
each available same-club, same-range, same-shot and same-PS source branch.
Explicit Spin Group limits the search to that group. Auto with multiple
native solutions chooses the integer nearest the original Excel spin,
subject to the saved club maximum. Ties retain the source priority.
Manual picks only an exact integer match within the cap. All outputs are
from the selected full solution. The original fractional or integer
baseline remains in Diagnostics. Without a native solution, Auto shows
the reference shot with an unsupported integer status. Manual abstains.
A 280 range estimate retains its existing estimate label and is not
promoted to a validated inverse solution.

## Calc counterfactual at 1W 300y

Flag 224.42y, height −3.41m, wind 4m at bearing 80.9°, slope 0,
Lie 100%, scale 1. In two copies of the independently recalculated
new300 workbook, only B23 was replaced by the nearest inverse root.
LibreOffice then recalculated the descendant cells. These probes
deliberately sever B23 from the flag-power equation.

| Result | Spin | Power % | Caliper y | HWI coefficient | PB Excel | Aim Excel | Power residual pp |
|---|---:|---:|---:|---:|---:|---:|---:|
| Excel baseline, kept in V5.4 | 10.3112659 | 85.7293456 | 257.500 | 143.460634 | 12.536555 | 1.039034 | 0 |
| Spin-phase-only probe, rejected | 10 | 85.6823494 | 257.500 | 143.460634 | 12.515203 | 1.037264 | −0.0469961 |
| Spin-phase-only probe, rejected | 11 | 85.8333333 | 257.500 | 143.460634 | 12.583964 | 1.042963 | +0.1039878 |

There are 72 phase-only roots per requested integer in this power band.
Both nearest roots have a Spin equation residual below 1e-9 in Calc.
Their nonzero Power residual excludes them as supported settings. It is a
residual in percentage points, not a measured landing error.

## Native integer coverage

| Club | Shot and PS | Effective yards | Integers |
|---|---|---|---|
| 1W | Dunk Normal, workbook 280 | 266, 276, 280, 286 | Native outcome from s11 or s30, typically 10/11 or 29/30 |
| 1W | Tomahawk PS1 or Spike PS1, workbook 280 | 276, 292, 296, 302 | 7 |
| 2W | Tomahawk PS1, workbook 280 | 256, 272, 276, 282 | 7 |
| 3W | Tomahawk PS1, workbook 280 | 236, 252, 256, 262 | 7 |
| 1W | Double Tomahawk PS2, workbook 280 | 286, 302, 306, 312 | 7 |
| 6I | Normal Iron, workbook 320-8 | 140–156 at integer steps, and 158/160 | 6 |

The table lists branches whose source supplies an integer output. A listed
range can still return an Excel error under particular conditions.
Other exact source outputs and the V5.3 dynamic coverage remain available
as reference results or estimates. V5.4 does not infer an integer setting
across 270–358y, other groups, altitudes, or shot families without source
support. Double Spike remains unsupported. No game landing test was used.

Run `node tests/v54-inverse-spin.test.mjs` to reproduce the comparisons.
`tests/collect-v54-spin-references.py` extracts the fixture values
from recalculated copies; it does not alter original workbooks.
