# V6.1.9 High-Speed OCR

Base `d17c2c22e987` (V6.1.8). Local candidate on `feature/xlab-v619-fast-ocr`.

## Capture path

V6.1.8 already retained one Tesseract worker per page through its worker promise. V6.1.9 starts that same worker when the user opens a capture control or pastes an image. The worker keeps its English model and runs one text queue alongside the existing independent Power color, wind angle and green-line readers. Each field keeps its own character whitelist and consensus requirements. An unchanged whitelist and page segmentation mode need no extra worker message.

The recognized HUD geometries use a small pin-label positioning crop. Unknown geometry uses the existing full layout probe. The V6.1.8 Power-bar detector already runs independently in the app, so the text path skips its redundant mode read. Each text pass checks a bounded in-memory cache against the exact pixels, geometry and OCR settings. If the source crop changed, an independently prepared crop can still match the same Tesseract input. Cache misses use the current Tesseract recognition routine. Results still go through the original per-field validation and conflict checks.

A shadow experiment segments HUD digits, punctuation and suffixes by color and compares normalized glyphs learned from legacy consensus reads in the same session. The experiment records proposals for benchmarking. Tesseract remains authoritative when a crop has no exact cached result. This keeps unvalidated shape matches out of shot inputs.

Accepted fields appear as soon as their reading completes. The original required-input gate controls the shot cards. A superseded upload stops at the next OCR pass boundary, and callbacks from earlier images cannot update the latest shot. Neither source images nor cache entries are persisted. Calculator models and application data schema are unchanged.

## Test method

The benchmark makes 18 sequential imports in one page per engine and version. It uses six different original game screenshots, three passes each, and checks five fields against labels independently read from the originals. The first import starts with a cold worker. Warm unseen-image results exclude that first image and the subsequent repeated images. P95 uses nearest rank. These are automation-host wall-clock measurements at a 430 × 932 viewport. They include screenshot decoding and text OCR, with Physics and independent image detectors measured separately in the page smoke test. This environment cannot establish timing on a physical iPhone.

Run `tests/v619-ocr-browser.cjs` with the baseline or candidate static site's URL, `V619_FILES` pointing to a JSON map of six local originals, and Playwright available. For example:

```sh
node tests/v619-ocr-browser.cjs chromium candidate http://127.0.0.1:3543/
node tests/v619-ocr-browser.cjs webkit candidate http://127.0.0.1:3543/
```

## Text OCR results

Timings are in seconds. Both runs share the same two-CPU test host. Background load differed between runs, so the timing differences are descriptive. The second and third passes over the originals are identified separately.

| Browser | Build | Cold first import | Warm first-seen median / P95 | Repeat median / P95 | All 17 warm median / P95 |
|---|---|---:|---:|---:|---:|
| Chromium | V6.1.8 | 18.058 | 11.168 / 19.471 | 9.712 / 15.272 | 10.589 / 19.471 |
| Chromium | V6.1.9 | 13.096 | 3.348 / 4.914 | 0.356 / 0.509 | 0.393 / 4.914 |
| Webkit | V6.1.8 | 18.959 | 11.716 / 23.417 | 10.202 / 26.201 | 10.291 / 26.201 |
| Webkit | V6.1.9 | 15.248 | 4.869 / 6.542 | 0.400 / 0.624 | 0.458 / 6.542 |

| HUD field | Chromium before / after | WebKit before / after |
|---|---:|---:|
| Distance | 18/18 → 18/18 | 18/18 → 18/18 |
| Height | 15/18 → 15/18 | 15/18 → 15/18 |
| Wind speed | 18/18 → 18/18 | 18/18 → 18/18 |
| Club | 15/18 → 15/18 | 15/18 → 15/18 |
| HUD club range | 18/18 → 18/18 | 18/18 → 18/18 |

All five outputs agreed with V6.1.8 on all 18 imports in each browser. The existing height abstention on one original and club abstention on another each appeared three times. The candidate executed 218 Chromium and 223 WebKit Tesseract recognitions across the six first-seen originals. The 12 repeated imports reused 526 and 512 pass readings, respectively, with zero additional recognitions.

Numeric template matching segmented eight field samples in the first six imports per browser and made zero accepted-quality proposals for unseen images. It proposed eight readings across 16 segmented samples on repeats. All eight matched the visual labels and OCR. That result measures reuse of in-session examples. Coverage for new labels remains unverified.

Automated regression passed 114/114 including the six protected Golden References and 32 working Excel Exact branches. The 430 × 932 browser smoke passed on Chromium and WebKit with file upload, clipboard import, a newer paste superseding a pending import, saved club ranges and both Spin cards. Candidate correctness is limited to the available game screenshots and existing regression fixtures.

## Time to first shot cards

In a separate full-page capture test, one original was imported three times in each browser. This includes the independent readers and card rendering.

| Browser | First import | Second import | Third import |
|---|---:|---:|---:|
| Chromium | 9.418 s | 1.170 s | 1.465 s |
| WebKit | 12.185 s | 1.739 s | 1.534 s |

The unchanged-image repeats met the 1–2 second target in this page test. New images still require the OCR fallback and exceeded that target in the first-seen batch.
