# V6.1.3 Quantized Inverse Solver candidate

The December 27 private JSON is an external golden fixture. The test reads it via `V613_GAME_REFERENCE` and checks the existing Auto Spin options in the comparison worker. All six reported successful recommendations match at displayed precision, including Caliper, Power, Spin, geometric Aim, Aim side, Aim Yards and delta from Raw Excel. The associated Excel Raw fields also match. Neither the fixture nor the empirical outputs are bundled in the application or committed.

The fixture preserves the author's screenshot inspection and the user's reported outcomes as separate evidence. The named IMG_1699–1702 and IMG_1721–1728 originals were not found in the available attachments, project fixtures or archive listings. The attached exhibit confirms what was transcribed in JSON. It does not independently verify wind calibration, exact in-game input increments or a landing location. The older longer-distance misses and the reported Excel misses have no complete actual controls and are excluded from trajectory fit. The manual Aim variation lacks confirmation of unchanged controls.

## Search and release behavior

The Worker evaluates candidate integer Spins from the existing solver. For each converged continuous root, it searches nine nearby primary control ticks. At each tick it re-aligns geometric Aim by finite differences, then replays the closest Aim tick and its neighbours. It retains the nearest-rounded replay as a fallback and compares landing error at the downward intersection. The same stock trajectory equations and wind conventions are used throughout. The local search has at most 82 replays per grid and root. Its failure status is local to the neighbourhood around that root.

Each replay has one launch fraction. A Caliper-entry grid uses 0.1y and derives equivalent Power. A Power-entry grid uses 0.01 percentage points and derives equivalent Caliper. They are two different entry hypotheses. Cross-checks use card Aim at 0.0001° and a separate hypothetical 0.01° Aim step. These grids describe the known display precision and a coarser entry scenario; the game has not independently been shown to accept these increments. Values from different entry grids cannot be combined as a shot.

The existing cards, selection policies and storage keep their original outputs. The worker returns the bounded search as `Experimental` diagnostics in the existing collapsed comparison panel. The main cards never take numbers from this grid. No parameters were fitted to the private data and no switch is introduced for a particular wind or hole.

## Evidence and interpretation

The successful reports span both tailwind and headwind and include stronger wind than either studied unsuccessful direction. All six successful cards retain the same displayed numbers. The unrounded decrease in model Caliper per extra Spin varies within the three pairs, and the Aim change also varies. A fixed compensation would discard these distinctions.

The existing 32 Exact branches are protected by the original regression. The new golden test checks both original recommendations and additive quantized results at the real Worker serialization entry point. A separate synthetic test checks bounded integer Spin, grid integrity, replay determinism and fallback to the best available replay. Exact source calculations, native application, OCR, Auto Lie Reset, Profile and History did not require edits.

```sh
V613_GAME_REFERENCE=/private/real-game-reference.json \
node --test --test-isolation=none tests/v613-quantized.test.mjs
```

## Replay results

The synthetic run covered 1,080 continuous roots per grid, stratified across three woods, five heights from −80m to +20m, three wind strengths, eight bearings and Spin 0/10/21. Counts below use the 0.02y **model** threshold.

| Primary control / Aim grid | Nearest rounding | Local search |
| --- | ---: | ---: |
| Caliper 0.1y / 0.0001° | 530 / 1,080 | 530 / 1,080 |
| Power 0.01% / 0.0001° | 1,056 / 1,080 | 1,059 / 1,080 |
| Caliper 0.1y / 0.01° | 458 / 1,080 | 460 / 1,080 |
| Power 0.01% / 0.01° | 1,010 / 1,080 | 1,027 / 1,080 |

The grid search lowers some model residuals and leaves each rounded baseline available. The observed misses can already pass model tolerance, while some reported successful shots fall outside that threshold when simulated from rounded Caliper. This prevents substituting model residual for game outcome, and provides no justification for a correction based on direction alone. Mirroring the five observed bearings in the flat, zero-curve model preserved model Caliper and reversed geometric Aim at the precision tested. It verifies model symmetry, not the camera/HUD axis in the live game.

Node regression passed 100/100 with the private fixture, exact parity and independent source reference. Chromium and WebKit passed the local 430×932 check of default Hybrid/Auto Spin, two-card output, collapsed diagnostics and horizontal overflow. Candidate changes remain local.
