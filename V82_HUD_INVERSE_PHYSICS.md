# V8.2 normalized geometry and inverse physics

This research extends `1a33605` without reopening the source search. It reads the consolidated private shot archive in place and prints only aggregate diagnostics. No shot records, images, training coefficients or new data collection enter the calculator. The Crop, UI and flight model are untouched.

## Method

- For a fitted line and a detected ball diameter `D` in native pixels, compute `span=(x₂−x₁)/D`, `rise=(y₂−y₁)/D` and `grade=rise/span`. These quantities are invariant under translating a crop or uniformly scaling it in ideal geometry. The detector can still change its measured endpoints under real resampling. The normalized grade equals `tan(optical angle)` when the same line gives both measurements.
- Reconstruct each eligible tilted shot at recorded Spin, displayed Power, and reported total yaw from the base Aim plus the observed lateral change. The model uses the base wind aim as a conditional slope frame. A bracketed search in both signs of native slope-break matches the tilted model X to the wind-only model X. A separate pin-aligned search targets X=0. Both use the SuperSS trajectory with all other inputs fixed and inspect Z independently. Multiple roots are excluded from fitting. A root is a model equivalent, not a measurement of ground slope.
- Compare zero-intercept signed gain on angle in radians, normalized grade, whole-ball-normalized rise, and normalized grade multiplied by Power fraction as an explicitly experimental alternative. The rise model needs both the actual matched frame and diameter. In the absence of those native pixels the grade trial can use only `tan(reported angle)`, and is labeled accordingly. Error is evaluated by forwarding the prediction through the trajectory. Held-out comparisons exclude complete setup groups, not neighboring Spins from the same shot setup.

## Existing observations

The consolidated set had 21 attempts, 11 reported holed. Seven holed flat controls were directly replayable, two tilted controls could be inverted conditionally, and two lacked comparable exact controls. Case 001 is one further reported holed case without confirmed integer Spin and native slope controls. The earlier V6.1.1 version of the successful headwind case matches a row already in the consolidated table and is counted once.

The two tilted records share one 1W Tomahawk PS1 setup, Spin 5 and 6, with displayed Power 66.25–66.36%. The original matched ball pixels are absent and Lie is assumed 100% only for replay. Paired inverse slope-break values are about **−3.2403 to −3.2398**. The pin-aligned variant also has negative roots, but the paired replay still misses in Z by **0.211–0.228y** at the recorded Power. Direction is a model result under the reconstruction assumptions, not independent confirmation of a general sign conversion. On seven confirmed flat controls, forcing the model's lateral result onto the pin could produce a false slope-break as large as **−1.422**. This is why flat roots are never used as positive slope-training examples.

| Hypothesis | Largest fitted lateral error | Independent validation |
| --- | ---: | --- |
| Optical radians | 0.000031y | None |
| Normalized grade, reconstructed from the reported angle | 0.000031y | None |
| Grade × displayed Power fraction | 0.000306y | None |
| Rise ÷ ball diameter | — | Missing geometry in the paired shots |

The angle and grade columns are almost identical at this small angle. The narrow variation in Spin/Power and absence of any second tilted setup cannot distinguish the mappings or establish transfer across Club, Shot, or Power. The model comparisons are **Experimental** and the release mapping stays disabled. For non-zero HUD-only input V8.2 keeps Wind Aim and the legacy dropdown available. The existing Final Aim path remains available when a source-native slope is already known or the flat condition is explicitly confirmed.

## Experimental release behavior

The −3.24 result remains a local, same-setup reference. A missing original paired image means the archived optical report does not provide a verified same-frame mapping, even for the recorded setup. The reference is not embedded in the public application as a lookup or default. The primary SuperSS results contain at most two cards from one solve. A rejected native solve opens the legacy fallback and displays only its results. Opening the legacy panel also hides the native cards until that panel is closed. Neither path combines outputs from different engines.

## Reproduce

Run `node scripts/audit-hud-inverse.mjs <consolidated-private-reference.json> <optional-case-001.json>`. `node --test --test-isolation=none tests/v82-hud-inverse.test.mjs` checks crop/scale invariance, known signed native slope recovery, and the grouped validation guard. The private inputs stay on the local machine.
