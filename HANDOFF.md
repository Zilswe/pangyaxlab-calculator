# PangyaXlab V6.0.7 — release handoff

- Live URL: https://zilswe.github.io/pangyaxlab-calculator/v5/
- Approved runtime source:`c3d5175e0ec739a1aa7568817d21d0d02a3ead23`.
- Published commit:`c359ce3f099bdb44b2cd07fdd6a2ccd1260b625a` (only build metadata added to that source).
- Page title:`PangyaXlab V6.0.7`; marker:`Build · c3d5175e0ec7`.
- GitHub Pages remains `publish/v5:/docs`; do not switch it to main.
- Successful run:[51869948243](https://github.com/Zilswe/pangyaxlab-calculator/actions/runs/51869948243).

## Rollback

Remote tag `restore/v6.0.6-before-v6.0.7` preserves the previous complete published commit `ad80f75391ad8d275d59a59281ca817f3d474143`, whose application source was `e7fd4900a4a9bd6d7d7ea88fb3a5c7c8a99d3859`.

If rollback is authorized/needed, use a clean publishing worktree, fetch the current `publish/v5`, restore only `/docs` from the tag, commit the rollback as a descendant and push normally to `publish/v5`. Monitor Pages and verify the V6.0.6 marker. Keep main and all user browser storage untouched. No force push or Pages-source setting change is required.

The static archive `/workspace/v607-deployment-evidence/v6.0.6-ad80f75391ad.tar.gz` has SHA256 `2f23febbd9859d4f63848eece1a8008515dc186c9f22038f5c81749e6faa4869`. It is code backup, not a backup of private client storage.

## Storage and acceptance

Origin and `/v5/` route are unchanged. No Profile/History/Library schema migration or reset ran. Users retain the existing JSON export/import tools; never commit personal exported history. If a cached page is shown, reload and check both the V6.0.7 title and Build marker; do not clear site data as a deployment step.

[Live test evidence](reports/v607-deployment/REPORT.md) distinguishes expected Unsupported outcomes from test failures. Chromium functional QA used a strict-TLS API relay with a process-only Cloud proxy CA; WebKit used direct validated HTTPS. No physical iPhone or actual-game accuracy test is claimed. Source units and fractional-Spin limitations remain visible.

## V6.0.8 boundary

[Smart Shot Fallback study](studies/v608/README.md) categorizes existing synthetic diagnostics and outlines a joint Power/Spin feasibility investigation. It does not implement a new solver, UI or data system. Wait for actual gameplay evidence and further approval before V6.0.8 implementation/deployment. Preserve the live V6.0.7 Exact models, OCR, Clipboard, Ball Tilt, Profile, History and separate Native work.

## Unpublished V6.0.8 Real Shot Calibration / Aim Yards

The user separately authorized this Aim-only candidate after supplying a private real observation. It does not implement Smart Shot Fallback or change any Exact/Recovered/parametric/Spin equations. Do not deploy until approved. Candidate header/title are V6.0.8; the existing V6.0.7 marker is explicitly labelled as the unpublished build base.

The real-case JSON and detailed reproduction stay outside Git. The user can import their private JSON in the new local Real Shot panel, explicitly load its conditions, then enable Experimental Calibration. Import itself does not change inputs or enable correction. Aim Yards is TOTAL distance from the pin; reported total yards are not added to a geometric baseline. All unverified degree conversions are labelled Estimated. Do not commit private exports, images or shot records.

[Candidate evidence](reports/v608/REPORT.md) distinguishes actual supplied data from synthetic software tests and source parity from gameplay validation. The live `/v5/` remains V6.0.7 until a separate approved release.
