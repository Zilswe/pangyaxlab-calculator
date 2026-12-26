# V6.0.7 — approved GitHub Pages deployment

Public URL: **https://zilswe.github.io/pangyaxlab-calculator/v5/** (HTTP200 without login).

| Item | Verified value |
|---|---|
| Version | V6.0.7 |
| Build ID | `v6.0.7-c3d5175e0ec7` |
| Visible page marker | `Build · c3d5175e0ec7` |
| Approved runtime source | `c3d5175e0ec739a1aa7568817d21d0d02a3ead23` |
| Published packaging commit | `c359ce3f099bdb44b2cd07fdd6a2ccd1260b625a` |
| Pages source | `publish/v5:/docs`, unchanged |
| Pages Actions run | [51869948243 — success](https://github.com/Zilswe/pangyaxlab-calculator/actions/runs/51869948243) |
| Pages build | `built`, commit `c359ce3`, no build error |
| Previous published V6.0.6 | `ad80f75391ad8d275d59a59281ca817f3d474143` |
| Previous application source | `e7fd4900a4a9bd6d7d7ea88fb3a5c7c8a99d3859` |
| Remote rollback tag | `restore/v6.0.6-before-v6.0.7` → `ad80f75391ad8d275d59a59281ca817f3d474143` |
| Unchanged main | `19d4648f7f8f6a9379459c30dad65a7d7d2bdddb` |

Packaging added **only build-info.json metadata** to the approved source commit. Its runtime files otherwise match `c3d5175` byte for byte. Compared with the previous release, the published tree differs in only the six approved V5 runtime paths plus that marker. Other site versions, Exact model JSON/evaluator, units, OCR, Clipboard, Ball Tilt and storage logic are unchanged. There was no Pages settings change, merge to main, Native edit, storage migration or personal-data upload.

The remote rollback tag was pushed before the publishing branch. A static archive was also created outside the repository: `v6.0.6-ad80f75391ad.tar.gz`, SHA256 `2f23febbd9859d4f63848eece1a8008515dc186c9f22038f5c81749e6faa4869`. It backs up website code, **not private browser storage**. Rollback can restore `/docs` from the tag in a new commit on `publish/v5`, preserving Git history and all other branches; no force push or clearing browser storage is required.

## Live verification

- Public HTML/title and build marker checked at the actual URL. The original root site and V4 URL also return HTTP200. **18/18 fetched public files match the release tree SHA256**, including Exact model data/evaluator, OCR HUD module, Clipboard, Ball Tilt, Special Shot store and both old entry pages. [public-hashes.json](public-hashes.json)
- Pre-deploy regression: **61 passed,0 failed,1 existing optional reference test skipped**. [predeploy-tests.log](predeploy-tests.log)
- Chromium and WebKit each exercised **81 live conditions**:1W/2W/3W normal ranges320/300/280y, Normal/PS1/PS2, Dunk/Tomahawk/Spike, dashboard60/90/120°, flag220y, height0m, wind3m, Lie100%, Slope0, screen1, MaxSpin21. All controls used the live UI and saved profile distances, not an injected calculator. Each browser produced27 valid numerical reference outputs (including one Recovered headwind case) and54 expected Unsupported outcomes. Unsupported cases hid the old metrics instead of displaying stale results.
- Each browser checked153 numeric values against the approved source for deployment parity and153 against existing independent original/repaired workbook fixtures where the live result is available. Maximum difference vs the workbook references: **1.9699797348948778e-12**; maximum difference vs source:1.0480505352461478e-13. These are software/formula checks, not game accuracy. Full outcomes: [Chromium](chromium-live.json), [WebKit](webkit-live.json).
- Profile JSON, a synthetic localStorage sentinel and synthetic/unconfirmed IndexedDB records retained identical contents after reload. These were fresh isolated QA browser contexts, **not the user's iPhone data**. Origin, route, storage keys and schemas are unchanged, so the deployment does not reset or migrate user Profile/History/Library.
- The file picker, Clipboard button and Ball Tilt control are present. Their runtime modules match the unchanged approved files. This release verification does not claim a new physical-iPhone Action Button/clipboard test or a fresh real-image OCR accuracy run.

### Results within this fixed live sample

| Club | Dunk | Tomahawk | Spike |
|---|---|---|---|
| 1W320/338/348 | Normal calculates; PS1/PS2 rejected by MaxSpin21 in this sample | PS1/PS2 calculate;338y headwind explicitly Recovered | PS1/PS2 calculate |
| 2W300/318/328 | Normal calculates; PS source branches missing | PS1 calculates; PS2 source branch missing | No verified corresponding source |
| 3W280/298/308 | Normal calculates; PS source branches missing | PS1 calculates; PS2 source branch missing | No verified corresponding source |

Normal-mode Tomahawk/Spike remain Unsupported. Successful reference outputs may still contain fractional Spin and the existing unverified game-unit warnings; they are not rounded into claimed integer-native shots. The sample is not a full-domain coverage claim.

## Browser-environment limitation

WebKit tested the public URL directly over validated HTTPS. Cloud Chromium initially rejected the environment proxy CA. Automatic review rejected an attempted persistent NSS trust-store import because that security-setting change exceeded this test's scope; **no persistent trust change was made**. Chromium functional QA then used real public resources relayed through Playwright's TLS-validating API client, the environment HTTPS proxy and `NODE_EXTRA_CA_CERTS` for that process only. No certificate verification was disabled. This verifies Chromium rendering/calculation bindings on the real bytes, **not Chromium's native certificate trust configuration**. No physical iPhone was tested.

## V6.0.8 boundary

Only [a preparatory study](../../studies/v608/README.md) and offline categorization of existing synthetic diagnostic evidence were prepared. No Smart Shot Fallback, new solver, coefficients, storage or UI has been implemented or deployed. Actual gameplay evidence and further approval are required before V6.0.8 development/release. The live `/v5/` remains the approved V6.0.7 source.
