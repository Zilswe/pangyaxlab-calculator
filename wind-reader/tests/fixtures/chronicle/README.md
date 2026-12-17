# Chronicle original-image OCR regression

Baseline: bb1f871db30a07e6abe521db86a46497a3287434. Both original PNGs are 2796 × 1290.
Browser runs use Playwright iPhone 15 Pro Max viewport; no real iPhone acceptance is claimed.

| Image | Field | Before Chromium | After Chromium | Before WebKit | After WebKit |
|---|---|---|---|---|---|
| IMG_1058.PNG | distance | 225.48 (93/100) | 225.48 (90/100) | 225.48 (94/100) | 225.48 (90/100) |
| IMG_1058.PNG | elevation | None (0/100) OCR_ELEVATION_UNCERTAIN | -79.53 (88/100) | None (0/100) OCR_ELEVATION_UNCERTAIN | -79.53 (81/100) |
| IMG_1058.PNG | wind | None (94/100) OCR_WIND_NO_CONSENSUS | 7 (92/100) | None (94/100) OCR_WIND_NO_CONSENSUS | 7 (91/100) |
| IMG_1058.PNG | club | 1W (73/100) | 1W (73/100) | 1W (73/100) | 1W (73/100) |
| IMG_1058.PNG | range | 320 (90/100) | 320 (90/100) | 320 (90/100) | 320 (90/100) |
| IMG_1063.PNG | distance | 214.32 (88/100) | 214.32 (88/100) | 214.32 (89/100) | 214.32 (89/100) |
| IMG_1063.PNG | elevation | None (0/100) OCR_ELEVATION_UNCERTAIN | -79.8 (70/100) | None (0/100) OCR_ELEVATION_UNCERTAIN | -79.8 (88/100) |
| IMG_1063.PNG | wind | None (73/100) OCR_WIND_NO_CONSENSUS | 1 (84/100) | None (73/100) OCR_WIND_NO_CONSENSUS | 1 (75/100) |
| IMG_1063.PNG | club | 1W (73/100) | 1W (73/100) | 1W (73/100) | 1W (73/100) |
| IMG_1063.PNG | range | 302 (90/100) | 302 (90/100) | 302 (90/100) | 302 (90/100) |

## Proven causes and change

- Original elevation ROI clips the metres suffix; locate the red distance band and recover neighbouring elevation ROI. Retain critical conflicts; independently verify separated numeric and unit glyphs.
- Cyan background contaminates the wind mask. Remove ink connected to crop boundaries, segment the digit and metres suffix within the compass ROI and require at least two credible matching digit readings plus a verified unit. Existing confidence and conflict checks remain in place.
- Whole-label resizing can distort the wide metres suffix; single-word recognition of its isolated crop restores evidence.

## Executed checks

- Chromium and WebKit: four real fixtures (both Chronicle originals, Ice Spa, historical Blue Lagoon), 5 fields each: 40/40 accepted correctly.
- Separately synthetic shifted-layout fixtures: 20/20 field checks.
- Four focused Node test files pass; no calculation or Special Shot Library files changed.
- No deployment; pending user approval.

Run: `TEST_URL=http://127.0.0.1:PORT/wind-reader/ BROWSER=chromium node wind-reader/tests/chronicle-ocr-browser.cjs` (repeat with `webkit`). Optional `OCR_ICE_SPA` and `WIND_SCREENSHOT` point at the existing real controls. `OCR_DIAGNOSTICS` saves each source and processed crop.

Original fixture SHA-256:
- IMG_1058.PNG: 4858912aace50ec24fccd8be2068738375fc5fa012cc47331b17398e805841fe
- IMG_1063.PNG: b15049f6396988cc7f042afa5f985d754e470b10d976944e4bce665d562ff1a1
