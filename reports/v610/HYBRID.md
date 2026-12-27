# V6.1.0 Auto Hybrid candidate review

Base candidate is 7840a5b7da9a. This follow-up is local and awaits deployment approval.

## Selection policy

Auto Hybrid is an additional selector option, with Excel still the initial mode. In this task the phrase Auto Hybrid was interpreted as preserving usable native Excel/source-parameter/Recovered results first, using Physics when a direct source result is unavailable, and retaining an explicitly Estimated Excel result only if Physics also fails. This priority is implemented in hybrid-selection.mjs and tested directly.

A usable direct Excel result is returned as the original object without rounding, correcting or reinterpreting Caliper, Power, Spin, HWI, PB or Aim. The original Unverified source status remains visible. Physics is Experimental and has its own geometric angle/yard outputs. Hybrid never combines Excel screen Aim/PB with simulated geometric Aim. All 32 working Exact branches pass the Hybrid selection test with a throwing Physics stub, proving that Physics is not invoked for them. Aim Calibration remains on the existing Excel path; its corrections are not applied to the simulator.

Hybrid re-evaluates automatically after complete input changes and uses the existing worker cancellation/deadline behavior. Changing a special shot in Hybrid no longer silently selects a different PS solely because the Excel family is missing. Auto Best Club remains a Physics comparison and is labeled as such.

## Profile and Spin evidence

| Club | Base / Normal | PS1 + Card 8 | PS2 total + Card 8 |
| --- | ---: | ---: | ---: |
| 1W | 320 | 338 | 348 |
| 2W | 300 | 318 | 328 |
| 3W | 280 | 298 | 308 |

Normal excludes the conditional Card. PS1 includes native 10 and Card 8 once. PS2 includes native total 20 and Card 8 once. The helper effectiveDistance is unchanged. A separate original-source VM test composes auxpart, ps_card and the native PS factory independently of effectiveDistance and compares all 27 flight branches. It also checks the source initial rotation formula directly. Known custom PS bonuses other than 10/20 remain Unsupported because their contribution to source rotation cannot be identified from a total range alone. No Spin coefficients were inferred or fitted.

## Numerical investigation

The previous 10,044-case synthetic strata were reconstructed from the same deterministic input rules. All 7,235 previously working fixed-Spin simulated outputs remain unchanged. Each of the 2,809 previous failures was additionally checked with bounded coupled Power/yaw Newton search, in addition to the original bracket/bisection search. This deep diagnostic search did not recover any of those cases with their original fixed Spin.

The remaining sampled categories are 2,379 upper-Power-envelope cases, 363 lower-envelope cases and 67 cases without a descending height intersection in the tested power samples. These labels describe numerical observations. There is no interval-arithmetic or analytic global nonexistence proof, so none is labeled as conclusively physically impossible. An unobserved narrow root or disconnected feasible region remains a numerical uncertainty.

All 61 legacy cases remaining after the previous candidate's Auto Spin check were also tested with the expanded coupled search. None gained a new root. They retain 41 sampled lower-Power and 20 upper-Power outcomes, with the same qualification about global feasibility.

The runtime numerical fallback uses a finite-difference 2×2 Jacobian for X/Z errors, a damped step, legal Power 0–1, and periodic yaw covering the full circle. Each accepted step reduces the residual. The fallback has at most nine seeds, 24 iterations per seed, seven line-search reductions and 1,500 flight evaluations per Spin. It is focused on short shots, a nearby residual or failed bracketing/alignment. The deep diagnostic forceCoupled option is used by the audit script rather than running that expensive investigation for every distant bound failure on mobile.

A separate short-shot control (1W Dunk Normal 320y, 10y remaining, −80m, wind 9 at 5°, Spin 0) was rejected by the previous sequential solver and is solved by the coupled fallback within 0.02y using the same source equations. Its extremely small Power is a model result with unverified game input resolution. This demonstrates numerical recovery outside the original batch, not practical game accuracy.

Yaw is normalized to ±180°. When a computed backward aim ray cannot intersect the forward flag-distance plane, Aim Yards is shown as unknown rather than a misleading zero or finite forward adjustment. The game mapping of such large aims is unverified.

## Evidence and limits

Regression and browser outputs are recorded with the final test totals below. The legacy UI VM harness needed a document.body stub for the new view-selection dataset. Its old numerical/input/history assertions remain intact.

Independent original-source parity verifies implementation of the permitted equations, including a separate equipment-composition test. It does not independently validate the equations against the running game. No new real-shot records, fitted physical constants, calibration data, profile writes or history migrations are part of this change. The exact formula/model datasets, OCR, Clipboard, Ball Tilt calculation, Native App and Main are unchanged. No push or deployment was performed.

Reproduction commands use the existing repository and references:

```sh
node scripts/v610-hybrid-audit.mjs
node scripts/v610-hybrid-spin-audit.mjs
PANGYA_REFERENCE_JS='/path/to/pinned/smart_calculator.js' node --test --test-isolation=none tests/*.test.mjs
```

The first audit extracts only the two baseline solver modules from commit 7840a5b into a temporary directory. It does not extract or re-audit the Excel workbooks.

## Verification totals

Final Node regression is 85 passing tests, zero failed and zero skipped with the permitted pinned reference and private Case 001 supplied locally. The Hybrid-specific suite has five passing tests, including the 32 Exact branches and independent equipment composition. Chromium and WebKit passed the Hybrid mobile viewport suite at 430×932. Physical iPhone testing was not available.

The existing V6.1.0 batch, source parity, OCR/storage and Auto Lie checks remain baseline evidence. This follow-up reruns only the changed Hybrid selection, its real UI paths and the requested solver investigation. Private user history and images are not included in any new report dataset. No deployment was performed.

## Complete alternative-Spin analysis

All 2,809 fixed-Spin no-solution controls were examined across the remaining legal integers 0–21, stopping after a valid replacement Spin was found for that case. This required 57,464 additional integer trials. There are 158 controls with a model solution at another legal Spin, and 2,651 for which no root was found in the bounded numerical searches. Thus at least those 158 were constrained by their requested Spin, rather than by missing flight coefficients. This ability was already part of the previous Auto Spin model; the investigation identifies it and Hybrid exposes the existing model automatically where direct Excel fails. It is not a claim of 158 new physical formulas or improved game accuracy.

All 158 alternative-Spin roots were independently substituted into the pinned original-source VM, bypassing the candidate integrator. Every one meets the 0.02y model tolerance. Maximum original-source residual is 0.017618406y. This supports implementation consistency; the underlying source equations still lack empirical validation for the current game.

None of the 2,651 remaining cases has a certified proof of physical impossibility. Their outcome remains bounded-search/model-envelope evidence. The same qualification applies to all 61 legacy cases with no recovered root, including full-circle Power/yaw diagnostics and integer Spin search. Game physics, game control quantization and the possibility of a narrow unobserved feasible interval remain unresolved.

The physical coefficients, integer Spin response, native Power Shot factories and Card contribution are unchanged throughout this investigation. The additional coupled solver only changes numerical search. Its one separate short-shot control demonstrates a numerical recovery outside the old strata with a model Power below known game-input resolution evidence, so its practical playability is not asserted.
