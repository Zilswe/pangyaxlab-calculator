# PangyaXlab V6.0.9 Physics Simulation

The Web /v5/ simulator is experimental and opt-in. It consumes the current form and leaves the Exact output, calibration and saved profiles untouched. It accepts Normal Dunk for woods 1W, 2W and 3W with positive range and flag distance, elevation −80 to +20 m, wind 0 to 9, bearing 0–360°, Lie 75–100%, and integer Spin bounded by the profile and 21. The search only uses 0–100% Power. Special shots and PS are outside this release.

## Evidence and equations

The three workbooks were traced through their existing dependency maps and checked against the converted source tabs. The 280 workbook uses Home and its 1w276 formula family. new300 includes the 1W/2W/3W s11 sheets and wraps outputs with Home formulas such as G2/G3. 320-8 includes independent wood-specific s11 sheets and exposes PB, Aim, Power, Caliper, Spin and HWI through Index. These polynomial/table models give endpoint guidance. They do not supply a time-resolved 3D launch, spin or atmosphere model. Existing independently recalculated workbook fixtures verify the Excel layer.

The flight equations extend the repository's earlier MIT-licensed SuperSS-Dev adaptation. Reference source at commit [2ee616bac394814754a814099d27fa54d2836d9d](https://github.com/Acrisio-Filho/SuperSS-Dev/blob/2ee616bac394814754a814099d27fa54d2836d9d/Smart%20Calculator%20App/smart_calculator.js), specifically ClubInfo, Club.getPower/getPower2, Wind.getWind, QuadTree.initShot and ballProcess/applyForce. License is in docs/LICENSE.

| Club | Base range | Loft | Launch factor | Spin lift | Curve factor |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1W | 230 | 10° | 236 | 0.55 | 1.61 |
| 2W | 210 | 13° | 204 | 0.50 | 1.41 |
| 3W | 190 | 16° | 176 | 0.45 | 1.26 |

For Normal woods, source launch power is launchFactor × (1 + 1.5 × (selectedRange − baseRange) / baseRange). Launch speed uses square roots of Power fraction and Lie fraction. The selected range determines only the sum of equipment and character Power contributions. Long shots apply the source Spin lift and decay terms, and short shots apply the source Spin adjustment to loft. The vertical spin term is a source lift approximation, rather than a measured vector Magnus law. Gravity (34.295295715332), mass, velocity-dependent drag, wind force and the 0.02 time step are all source simulation units. The horizontal source units divide by 3.2 for yards, and the input elevation uses the source conversion of 1.094 y/m. There is no SI wind inference.

The V5 convention is 0° tailwind, 90° wind toward right, 180° headwind and 270° wind toward left. The adapter mirrors the V5 bearing to match the older simulator. X is positive right and Z positive toward the flag. The path includes XYZ and the interpolated first descending intersection with the target elevation. It does not include terrain intersections, bounce or roll.

Slope uses the separate Smart Calculator scalar. There is no verified conversion from the Excel Slope or the Ball Tilt camera reading. With Excel Slope zero and blank simulator Slope the model explicitly assumes flat. With nonzero Excel Slope it requires a separately supplied scalar. Curve is zero. Numeric Aim Yards is the intersection of the aim ray with the flag-distance plane, signed distance × tan(geometric Aim). Simulated Caliper is range × Power fraction. These quantities have no verified conversion to game controls or Excel PB/Aim screen units.

## Search and validation

Excel Power is the initial trial when available, and Excel Spin orders integer candidates by closeness. Excel Aim is in a different, unverified screen scale, so the simulator initializes yaw geometrically. For each allowed Spin, a 5% Power grid plus the Excel seed brackets forward error. A fixed-point yaw step minimizes lateral error at each power. Bisection refines each valid bracket. The solver stops at the first candidate in priority order with miss ≤0.005y, or uses the best evaluated candidate if miss ≤0.02y. It caps alignment at 12 iterations, bisection at 24 iterations per bracket and total search at 22,000 evaluations. Failure reports what happened in the bounded search. A narrow feasible interval missed by the grid, convergence failure and a physically unreachable shot are distinct.

No coefficients were fit to Chronicle or private history. Twelve separate held-out input vectors were run through the original source VM, comparing 36 landing coordinates including near/far, height, wind, independent slope and Lie cases. Maximum difference was 1.07e-13y using the same linear crossing convention. This is implementation parity with an external reference, not validation of the game physics. An additional 396-case solver sweep spanning all three woods, all actual Spin values, elevation endpoints, wind speeds and bearings, and Lie endpoints returned 310 simulated solutions and 86 explicit no-solution outcomes.

## Chronicle 1 Chaos Hole 2

Input 225.48y, −79.53m, wind 3, dial 137.3° (Excel 42.7° headwind branch), Lie 100%, zero modeled slope, Dunk Normal, Max Spin 21.

| Club / range | Simulated Caliper y | Power % | Spin | Aim | Aim Yards | X residual y | Z residual y |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| 1W / 320 | 198.958944 | 62.174670 | 11 | 0.659015° left | 2.593581 left | −0.000003 | −0.002342 |
| 2W / 300 | 205.621413 | 68.540471 | 10 | 0.771587° left | 3.036664 left | +0.000514 | −0.000015 |
| 3W / 280 | 210.999260 | 75.356878 | 10 | 0.908661° left | 3.576215 left | −0.000020 | +0.002817 |

An independent LibreOffice recalculation of the converted 320-8 copy used Index B1:B6 = 225.48, −79.53, 3, 42.7, 0, 1 and screen multiplier B9 = 1. The original workbook was left untouched.

| Club | Index column | Excel Caliper y | Excel Power % | Excel Spin | Excel PB | Excel Aim (screen) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1W | G | 200.000000 | 62.496482 | 10.974534 | 8.008410 | 0.660619 |
| 2W | S | 206.666667 | 68.676919 | 9.622875 | 9.504807 | 0.784058 |
| 3W | W | 211.555556 | 75.380670 | 9.842114 | 11.013749 | 0.908532 |

The user reports misses with Excel for this case. No independent successful game input or tracked flight is available for this case. The game's gravity, air and spin scale, slope mapping, launch conditions, quantization and directional controls remain unvalidated. Game error cannot be estimated from solver residuals.

Regression baseline 70/70 and candidate 74/74 with the optional pinned source and private Case 001 supplied locally. The 32 existing working Exact branches remain unchanged. Chromium and WebKit passed the isolated 430×932 UI check, including all three import paths and Lie preservation after reload or club selection. No deployment was made.
