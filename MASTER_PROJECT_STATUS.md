# PangyaXlab — current project status

Web Calculator V6.0.7 is live at https://zilswe.github.io/pangyaxlab-calculator/v5/ without login.

| Item | Verified state |
|---|---|
| Approved runtime source | `c3d5175e0ec739a1aa7568817d21d0d02a3ead23` |
| Published packaging commit | `c359ce3f099bdb44b2cd07fdd6a2ccd1260b625a` |
| Build ID | `v6.0.7-c3d5175e0ec7` |
| Visible marker | `Build · c3d5175e0ec7` |
| Pages source | `publish/v5:/docs`, unchanged |
| Pages run | [51869948243 — success](https://github.com/Zilswe/pangyaxlab-calculator/actions/runs/51869948243) |
| Rollback tag | `restore/v6.0.6-before-v6.0.7` → `ad80f75391ad8d275d59a59281ca817f3d474143` |
| Main | Unchanged, `19d4648f7f8f6a9379459c30dad65a7d7d2bdddb` |

Predeploy regression:61 passed,0 failed,1 optional reference test skipped. Live Chromium/WebKit checks:81 conditions each,27 numerical results and54 expected Unsupported results per browser.18 public files match the released tree. Synthetic browser Profile/IndexedDB storage survived reload. No personal data was read, migrated or published.

Chromium used a process-scoped TLS-validating API transport for the Cloud proxy CA; WebKit tested HTTPS directly. No persistent trust change, physical iPhone test or game-accuracy validation is claimed.

Exact formulas, OCR, Clipboard, Ball Tilt, storage schemas and Native code are unchanged apart from the user-approved V6.0.7 formula selection/recovery changes. Other published versions and URLs remain intact. The old V5 Pages-settings blocker described in earlier revisions is no longer current; no settings change was needed for this release.

See [deployment evidence](reports/v607-deployment/REPORT.md) and [rollback handoff](HANDOFF.md).

V6.0.8 Smart Shot Fallback: [preparatory study only](studies/v608/README.md). No runtime changes or deployment. Actual gameplay evidence and further approval are required before implementation/release.

## Unpublished V6.0.8 candidate — separately authorized Aim work

Real Shot Calibration/Aim Yards is implemented on `feature/pangyaxlab-v6-0-8-real-shot-calibration`, using the unchanged c3d5175 numerical engine. It is **not pushed/deployed**. The old Smart Shot Fallback solver remains unimplemented. See [candidate report](reports/v608/REPORT.md). The real supplied observation/analysis are private files outside Git; no real-shot dataset is bundled publicly. New local records/settings use separate v608 keys and the switch defaults OFF. Live V6.0.7 remains unchanged pending approval.
