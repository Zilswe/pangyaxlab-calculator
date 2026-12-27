# V6.1.0 release advisory

Approved base candidate is f0567a757f28. The release adds a scoped advisory for the user-reported Chronicle 1 Chaos Hole 2 miss at 225.48y, −79.53m, wind 3, dial 137.3°, Dunk Normal, Lie 100%, zero Excel slope and Auto Spin, with ranges 1W 320 / 2W 300 / 3W 280. This is a user-reported miss, not independent evidence that the replacement physics shot succeeds in-game.

Auto Hybrid recommends Physics Experimental for this exact numeric fingerprint. Known conflicting course or hole excludes the advisory. If course/hole is blank, the UI explicitly says it matched numeric conditions and location is not confirmed. An explicitly selected Actual Spin or a nonzero manual simulator slope excludes the advisory because the original shot's Actual Spin and Ball Tilt are unknown. Nearby inputs, PS, other shots and ranges keep the existing selection policy. Physics failure does not silently reselect the known problematic Excel result. Users can select Excel directly and receive the untouched raw Exact calculation.

The advisory contains only the authorized release predicate and source description. No private history exports, successful aims or images are embedded. The physics model itself and its constants are unchanged.

Predeployment regression: 87 passed, zero failed or skipped with the pinned reference and private Case 001 supplied locally. The scoped three-wood model cases have residuals 0.001400y, 0.001509y and 0.000850y. These are model results only. Chromium and WebKit pass the 430×932 Hybrid UI suite, including this three-wood predicate, explicit Excel comparison, general-case Exact priority, source labels, Actual Spin ≤21, Aim Yards/direction, profile PS bonuses and storage preservation. Existing Exact 32-branch checks pass unchanged.

V6.0.9 published rollback is c2d616e0785f4691d11eac5391457897c8f5ddc2, tagged restore/v6.0.9-pages-before-v6.1.0. Static archive SHA-256 is 76c5f376dc85cd1dea52169458322a0109d4ba101fe18448ffb8ad6658a824d3. Deployment packaging retains the same GitHub Pages source and origin. Physical iPhone testing is not claimed.
