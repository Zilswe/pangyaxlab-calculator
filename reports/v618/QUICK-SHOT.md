# V6.1.8 Quick Shot Candidate

Base is V6.1.7 `a6ae7a8c3ff5`. The Excel and Physics formulas, Ball Tilt coefficients, Profile and History schemas, Native App and production branch are outside this change.

## Capture flow

V6.1.7 chose the shot from two fixed Power-bar halves and silently used Dunk Normal on abstention. This Candidate checks distributed colour evidence across nine sections of a native HUD strip. The silver rim must support the result at the same vertical offset. A small horizontal overlay can obscure some sections; the special-move controls are outside the sampled strip. Uniform dark columns at either edge are trimmed conservatively, with the resulting game crop kept at native scale. In unconfirmed layouts the shot and PS stay empty until selected by the user.

The Power detector, existing compass reader, native-pixel Ball Tilt reader and text OCR share one decoded game frame for a main capture. Text OCR retains its original thresholds and source-backed fallback paths, prioritizes the badge and omits diagnostic image encoding when the UI does not request diagnostic crops. A contradiction between a recognized badge and a uniquely matching alternate saved wood requires manual selection. A displayed value near a saved base or boosted range can corroborate a badge, but a number alone never chooses the club. Profile range uses the existing effective-distance calculation once. The optional wind-crop editor loads its original only when opened.

The existing worker handles the expensive Physics calculation. Tilt edits and dedicated captures update the overlay and its two cards without starting a new Physics worker. Only a confirmed manual or post-wind tilt displays Final Aim in the shooting cards; the preview of an angle read from the main image does not establish the post-wind tilt. No reading leaves the field blank. An actual readable zero and an unreadable image have separate states. The existing 1W 338y Tomahawk PS1 estimate remains Experimental, and unverified conditions retain the manual measured-yard option.

## Evidence and limits

- The original IMG_1784–1786 files were absent from the accessible attachments and fixture archive. The reported A/B conditions were entered as manual UI/profile checks. This does not verify the OCR of those screenshots, including the 3W badge in case B.
- Independent archived originals include IMG_1058 (red), IMG_1063 (blue), the desktop red Power-shot fixture and IMG_1482 (visible tilted track). The sidebar and occlusion stress fixtures are explicit edits to the archived originals; they are not replicas of the missing images.
- The capture screen is a 430×932 browser viewport, not a physical iPhone. The preview is folded and File, Clipboard and Paste are exercised locally. Clipboard authorization is simulated in the browser.
- Candidate only. No release, push or deploy was performed.

### Regression results

| Case | Candidate result |
|---|---|
| IMG_1058 original, red main bar | In both browsers: distance 225.48y, height −79.53m, wind 7, badge 1W; mode Tomahawk PS1; fixture Profile 338y. Wind dial read 62.4° Chromium and 62.3° WebKit, matching the respective baseline readings. Those dial numbers have no independent target angle in this test. |
| IMG_1063 original, blue main bar | Blue and Dunk Normal confirmed through Clipboard. Main tilt reader returned about +0.028°, confidence 97/100. |
| Original desktop red Power fixture | Red confirmed. Tilt reader abstained on the unclear line. |
| Left and right dark sidebars plus narrow light obstruction, two colours | After: 4/4 colour decisions per browser. Before: 2/4 per browser, both right-side variants abstained. This stress test does not replace real device originals. |
| IMG_1482, dedicated after-wind capture | Read succeeded while preserving the wood, shot, PS, range, distance, elevation, wind and dial angle. |
| Failed Paste over a preceding File Upload | Unconfirmed mode, blank shot/PS and angle, and no shootable cards. A subsequent explicit PS2 selection remains in effect. |
| Manually entered A/B | 1W/338y and 3W/298y respectively with the seeded test Profile. Positive height +3.47m produced Physics Spin cards in B, and the unverified 3W tilt formula remained Unsupported. |
| Existing compatibility | 111/111 Node tests with no skips including six Golden cases, 32 Exact branches and two capture-specific tests. Both Chromium and WebKit passed the 430×932 flow. |

The two-card mobile screenshots use manual shot A inputs and a manually set angle to illustrate the card layout.

### Measurements

The local browser tests run on shared Cloud CPU. Timings are individual wall-clock observations, not iPhone performance guarantees. The pixel benchmark starts Power after the frame has been prepared. It then measures the tilt operation on the same fixture, including the extra decode in the baseline when applicable. In full upload timings, the first-card mark waits for OCR, main-shot rendering and the existing Physics worker.

| Original red IMG_1058, end of frame preparation excluded | Power before → after | Tilt operation before → after |
|---|---:|---:|
| Chromium browser regression | 427 → 24 ms | 520 → 258 ms |
| WebKit browser regression | 1,879 → 78 ms | 2,243 → 622 ms |

The repeated main upload measured the first cards at 18.19 s before and 53.65 s after on Chromium, and 65.07 s before and 60.23 s after on WebKit with concurrent browser and test runs. The workload varies substantially. These results do not establish a consistent end-to-end speed-up or a 1–2 s path. The 0.5 s visual target was reached in some runs and missed in others. In the final Chromium iteration the candidate had the frame at 1.09 s, Power at 1.47 s, Wind Angle at 3.15 s, Club at 13.18 s, Distance at 18.29 s, Elevation at 46.02 s, Wind at 52.99 s and Range at 54.02 s from File Upload. The corresponding WebKit times were 0.70, 0.73, 4.38, 16.58, 23.89, 51.61, 59.12 and 60.69 s. Power and Tilt can finish before text results; text OCR remains the bottleneck.

A second timing run used one browser at a time and the same full-size original IMG_1058. These are the less-contended before/after figures.

| Stage | Chromium before → after | WebKit before → after |
|---|---:|---:|
| Power strip operation after frame preparation | 275 → 15 ms | 542 → 34 ms |
| Tilt operation measured separately | 798 → 104 ms | 301 → 246 ms |
| Full-upload club badge completion | 8.81 → 3.20 s | 7.48 → 4.95 s |
| Full-upload distance completion | 6.04 → 3.89 s | 3.69 → 6.42 s |
| Full-upload elevation completion | 7.80 → 6.77 s | 6.44 → 8.82 s |
| Full-upload wind angle completion | 2.92 → 0.66 s | 1.17 → 1.21 s |
| Full-upload wind-speed OCR completion | 12.39 → 10.70 s | 12.74 → 13.63 s |
| Full-upload range and all OCR fields complete | 13.76 → 11.73 s | 14.51 → 14.47 s |
| Full-upload first integer Spin cards | 13.27 → 11.24 s | 13.72 → 14.26 s |

The text-stage order changed when club OCR was moved first, so per-field completion times include queue order and worker startup, not only recognition time. Power and Tilt met 0.5 s after frame preparation in this second sample. The first cards were still well above the 1–2 s target. This does not measure native iPhone hardware.
