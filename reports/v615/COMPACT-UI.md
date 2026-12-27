# V6.1.5 Compact UI Candidate

Base source `a9a546e`, published build `v6.1.4-a9a546e9a159`. This is a local UI-only candidate. The Directional Wind research is not an ancestor of this branch.

The main view contains image import, the primary shot inputs, shooting cards, a short units/reliability note and the Ball Tilt card. The collapsed **รายละเอียดการคำนวณและตั้งค่าขั้นสูง** disclosure contains Engine and formula status, Excel Raw, Spin/Quantized comparison, Physics, Aim Calibration, recorded shots, wind tools, profile and history settings. Existing nested disclosures retain their own state when the outer one is folded. Lie, Slope and manual Spin are in the same outer disclosure and use the same input, draft, history and calibration handlers. The outer disclosure has no calculation handler; folding does not unmount its children or cancel the Worker.

The original Excel, Physics, quantized Solver, OCR and Ball Tilt equations are unchanged. The display-only delta from Raw Excel is still available inside the Spin comparison instead of each shooting card. The old V6.1.4 package is backed up under local tag `restore/v6.1.4-before-v6.1.5` at `2024f2c`, and `/workspace/v615-evidence/v6.1.4-rollback.tar.gz` has SHA-256 `f84b8712954b8865ed302def164794109b4dca3648293f41468c5ce114dbed61`.

Full Node regression Before/After: 102/102 → 102/102, including all six Golden cards and all 32 protected Exact branches. Private fixtures and photos are loaded from local files during tests and are excluded from Git.

Chromium and WebKit passed at 430×932. The shooting summary began at 390px and 412px respectively in the tested complete form. Checks covered closed-while-computing, retained nested and computed state on open/close, restored Lie/Slope/Spin and club profile after reload, input history, default PS changes, OCR reset and Ball Tilt OCR on a real local image, manual overlay and sign reversal. No horizontal overflow was detected.
