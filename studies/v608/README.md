# V6.0.8 Smart Shot Fallback — preparatory study only

**Smart Shot Fallback is not implemented or deployed.** V6.0.7 remains the live calculator. This document concerns that earlier fallback proposal, not the subsequently authorized, unpublished Aim-only calibration candidate described in [its report](../../reports/v608/REPORT.md). Development/release must wait for actual gameplay test evidence and subsequent approval. The following is a research plan using existing formulas, not new shot predictions.

## Evidence and distinct causes

Source: the existing V6.0.7 structured matrix,6,804 synthetic cases,5,400 Unsupported. None are real shots. [classification-summary.json](classification-summary.json) records the source CSV hash; [unsupported-evidence.csv](unsupported-evidence.csv) indexes the unsupported source records (1-based, excluding the header) with diagnostic tags. Full original text remains in [the source matrix](../../reports/recovery/coverage-cases.csv).

| Diagnostic category | Cases containing that flag | Meaning / next investigation |
|---|---:|---|
| No registered Club/Shot/PS formula | 4,032 | A missing source model, not proof that the ball physically cannot reach the hole. Do not borrow a1W trajectory for2W/3W or change PS silently. |
| Actual Spin above21 | 458 | The calculated actual Spin exceeds this character limit.314 cases have only this flag;144 also have another blocking diagnostic. This does not mean314 cases are recoverable. |
| Source Power outside0–100% | 357 | This branch produces unusable Power. A different validated club/shot may work; do not clip to100% or scale the final output. |
| Unvalidated range or unusable anchor | 574 | Missing valid interpolation anchors/phase information or unsupported range. Preserve existing uncertainty bounds. |
| Source value/numerical error | 294 | Examples include FALSE/blank/non-numeric values, division and invalid dependencies. Trace exact Workbook/Sheet/Cell; do not replace with0. |
| Actual Spin below0 | 126 | Distinct from Spin above21; do not clamp or take its absolute value. |

Counts overlap and must not be summed as independent cases. Original K3/AA19/AB19 errors may remain in a diagnostic trace even after a recovered attempt; classification removes an original formula's failed segment only when its explicit Recovered-attempt diagnostic exists. The original text is never deleted from the source report. This text-based study is not a new runtime error-classification feature.

Other required categories, not sampled as main Unsupported results in this Auto-Spin matrix:

- Missing/uncertain OCR/manual inputs: ask for the specific missing value, never assume0 or reuse an old image's wind.
- Input outside verified Height/Wind/Lie/Slope domains: preserve source bounds and identify the actual variable.
- Forced integer Spin has no complete native solution: main output may otherwise be a fractional Excel reference. `status != Unsupported` alone does not imply that `playableSpin` is an available integer.
- Estimates disabled by the user: not a numerical failure.
- Missing HWI or unverified PB/Aim units: explicit diagnostic limitations, not automatically physical reachability failures. Do not synthesize units or a missing headwind HWI.

Spin Group and Actual Spin remain separate. Group30 can sometimes yield Actual Spin below21 (an existing3W Dunk regression demonstrates this); therefore Group30 must not be blacklisted just by name.

## Proposed investigation for Actual Spin >21

1. **Enumerate complete existing native solutions first.** Reuse registered models and existing selection/inverse-spin helpers. Keep Club, normal/effective range, Card, PS count, shot, wind branch, Height, Lie and Slope distinct. Prefer Exact → Recovered → genuinely validated Calibrated → Estimated. A candidate must satisfy the whole source system, not just a Spin equation. Preserve the current result whenever valid.
2. **Check actual usable Power semantics.** Distinguish the workbook's continuous Power recommendation from the Caliper's360-step quantized position and the Power actually used in the game. Verify each source branch before treating these as the same variable. Do not change Power display or Caliper in this study.
3. **Trace joint distance/Power/Spin constraints.** Start with1W Dunk, then other1W/2W/3W Dunk/Tomahawk/Spike branches only where source equations exist. Identify whether a forward distance equation or a verified inverse system really permits an independently imposed integer Spin. A table tied to one Spin group is not automatically a continuous Spin-response model.
4. **Analytic/numerical inversion only within proved branches.** The existing top1W Dunk s11 helper exposes a relation of the form

   `S = g − k × frac(−360 P / 100)`.

   If and only if `k` is verified constant for the relevant branch and conditions, set `θ=(g−S)/k`, require `0≤θ<1`, and inspect candidates `Pₙ=(n−θ)×100/360` within the source Power band. Handle the zero-gain/zero-phase cases using their actual equations. Do not apply this relation or one inferred gain globally to every Spin group, shot or club.
5. **Back-substitute every candidate into the complete source system.** Check Spin residual, source Power/distance constraint, branch/table selection, quantized Caliper, and freshly computed PB/Aim/HWI where available. Keep full internal precision. The existing [V5.4 tests](../../tests/v54-inverse-spin.test.mjs) already show that matching Spin10/11 through phase inversion can break the original Power constraint. A zero Spin residual alone is not a valid shot or a landing prediction.
6. **Prove infeasibility when possible.** Bounds on the verified Spin response over a valid Power band may show that no Spin≤21 is possible. Those bounds must include any dependence of gain/table branch on Power and conditions. Never infer a universal lower Spin bound from one sample's gain.
7. **If no joint forward/inverse relationship exists, stop at Unsupported.** Parameter interpolation may be investigated only using enough same-club/same-shot/same-PS evidence and independent validation. Do not round Spin, leave old Caliper in place, invent a compensation constant, substitute a different club's coefficients or silently project to a nearby Power.
8. **Alternatives are explicit recommendations.** A supported different shot/club/PS may be offered with all outputs recalculated and its source/status shown. Changing game club or PS requires a visible user choice; never pretend a PS1 formula is Normal or PS2 merely because effective distances match.

HWI absent from the source remains unknown. The post-wind Final Manual Slope/Ball Tilt angle is not the Excel Slope input and must not be applied a second time. No new screen/PB/yard multiplier is part of this work.

## Gameplay evidence required before implementation/release

Use existing private Shot History/Library records or user-controlled test results without publishing them. Preserve calculated and actually used values separately. A useful record needs Club/normal/effective range, shot/PS/Card, actual integer Spin, actual Power/Caliper used, hole distance/Height, Wind/bearing, Lie/Slope, calculation source and observed result. Unknown values stay unknown.

An Aim-only success does not validate a new Power/Spin trade-off. A holed shot does not prove zero numerical error in every output. For any eventual model, separate unique fitting examples from independent validation conditions; do not count duplicate records or synthetic/Excel predictions as real shots. No new fixed5+3-shot unlock rule or recording system is proposed. Evidence requirements depend on the branch and observed variability, with weak-wind regressions retained.

Future acceptance must separately report (a) original Excel parity, (b) recovered-formula/solver residuals, (c) estimated-model held-out error and (d) actual gameplay observations. Until that evidence is available, **Smart Shot Fallback has no runtime implementation or deployment authorization**.
