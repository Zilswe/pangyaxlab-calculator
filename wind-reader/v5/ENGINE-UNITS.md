# V5 workbook units and spin

The workbook output and the in-game grid conversion are separate measurements.
Values rendered as Aim/PB in V5 remain workbook outputs.

| Workbook | PB from source | Aim / ลายองศา | HWI example |
|---|---|---|---|
| new300 | Home G2 = 1w s11 E33 / 45 × B25 | G3 = G2 / (B1 / 186) × 0.1 | G7 = E37 / 45 × B25; s30 G15 instead links E37 directly |
| 320-8 | Index F2 = 1w s11 E29 / B7 × B9; B7 defaults to 45 | F3 = F2 / (B1 / 186) × 0.1 | Index F7 = E33 / B9 |
| 280 | Home H3 = selected distance sheet H38 / 0.2165 × B23 | H7 = H3 / (B1 / 186) × 0.1 | Home H2 = selected sheet O36 × B23 |

The player's game measurement is 1 PB = 0.22 grid and 1 grid = 1.5y, so 1 game PB
= 0.33y. The workbook formulas do not establish that a displayed Excel PB equals
a game PB, or that the displayed Aim is a physical bearing to enter in the game.
Even HWI uses distinct scaling rules. V5 applies neither the game conversion nor
a second screen factor to workbook outputs. Left/right in the wind UI describes
the arrow. The compensation sign still needs gameplay references for aligned and
mirrored axes with positive and negative slope.

## Slope and lie

new300 Home B20 sums B11:B19. D12 links to B20, A10 is 61.55/2, and
D13 is (D12/A10) × COS(RADIANS(D11)). Formula branches read the signed value
in Home B5. V5 accepts the original slope input and a calculation API with
slopePixels containing nine values and a direction for new300. Values from the
two input methods are mutually exclusive. Recalculation copies connect B5 to
D13 in the PX cases to verify the complete chain. The current screen is unchanged.

Screen factors are Home B25 in new300, Index B9 in 320-8, and Home B23 in 280.
For example, new300 1W s11 E29/E30 interpolate quadratically at 100%, 85% and
70% lie. Other sheets can use different anchors and thresholds. V5 passes the
lie fraction to the original formula; it does not apply a linear power discount.

## Spin

- new300 300y s11 has no requested-spin input. B23 solves power. B24
  quantizes Caliper through ROUNDDOWN on a 360-step scale. B25 applies MOD to
  the unquantized power and uses local response (B12−B19)/(B12−B20) to produce
  fractional spin. E35/E36 choose outputs from the applicable power band. These
  dependencies do not define a forward solution for a user-selected Spin 10 or
  11. V5 rejects a forced spin for this profile.
- The 280 workbook's native integer Spin is evaluated from the original source.
  On sheet 280, N51/N52 derive the fraction from H39; N53 selects the table
  rounding direction used by H40 for Caliper. N54/N55 choose 10 or 11 in s11
  and feed H41. Power and PB/Aim use the linked solutions in the same sheet.
  This is not a rounded new300 result. An explicit spin equal to the
  already-solved integer is accepted. Other overrides are unsupported.

## Reference procedure

For the 300y base case, set new300 Home B1:B6 to 224.42, −3.41, 4, 80.9, 0, 1
and B25 to 1. Slope variants set B5 to +0.25 and −0.25. Lie variants set B6 to
.98, .95, .90, .85 and .80. The screen scale variant sets B25 to 1.5. PX
variants set B11:B19 to [2,0,3,-1,4,0,1,0,0], direction to 60 or 120 degrees,
and B5 to D13. The 280 references use the base shot inputs, Home B23 = 1 and
the exact A20 selection 266/276/280/286. The Spike reference uses a 305y flag.
Results were taken after LibreOffice recalculated the converted workbook copies;
source errors, blanks in required output and out-of-range power are tested as
rejections. Home S32 of new300 contains text, not numeric HWI.
