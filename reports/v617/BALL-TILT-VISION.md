# V6.1.7 Ball Tilt Vision Candidate

Base source is V6.1.6 `b8fd25311cdd`. File, Clipboard and Paste are available under **อ่านลูกเอียงหลังเผื่อลม**. The dedicated input changes only the tilt, its crop and per-shot measured compensation. The original main capture retains its existing OCR and Auto Power Shot behavior. The dedicated workflow has no navigation or tab-opening code. On iPhone the existing Action Button Shortcut can copy the screenshot and return to the browser, then use the dedicated clipboard control in the same tab. Device-level Clipboard authorization and the Shortcut itself need an actual iPhone.

## Vision comparison

V6.1.6 used a fixed proportional region capped at 192 px, an RGB component mask, endpoint proposals and an ordinary fit. V6.1.7 draws the HUD region from the full decoded image at 1:1 and never uses the clipboard preview. The layout and blue fiducial propose the HUD location. A dark rim check corroborates unrecognized landscape aspect ratios. Column runs isolate HSV green, reject tall features, and use chroma-weighted subpixel centers. The implementation compares deterministic RANSAC-style seed pairs, a Hough accumulator, and a Huber-refined fit. The selected fit requires support across both sides. A crop shift cannot resolve competing tracks by clipping one of them. Full-image capture requires a confidence score of 82, or 88 when only the shifted crop can supply a fit.

The following comparison holds the crop fixed on original 2796×1290 screenshots. These values are geometric image angles. A dash indicates abstention.

| Image | V6.1.6 RGB | HSV + Hough | HSV + paired consensus | HSV + robust |
| --- | ---: | ---: | ---: | ---: |
| IMG_1482, development, curved track | +3.810° | — | +3.912° | +3.801° |
| IMG_0678, development, occluding green text | — | −5.226° false direction | — | — |
| IMG_1058, holdout | +0.019° | −0.071° | +0.063° | +0.048° |
| IMG_1063, holdout | −0.015° | +0.043° | +0.043° | +0.034° |
| IMG_1301, holdout | +0.015° | +0.006° | +0.006° | +0.004° |

Robust extraction preserves the curved example's direction, avoids the Hough false direction on IMG_0678 and reduces held-out small-angle error relative to unrefined HSV paired consensus. The V6.1.6 reader was closer to the near-flat pixel chord on some images. The available game screenshots do not establish universal superiority.

### Full-image Before/After

The reference angle uses two independently chosen visible strips and the median midpoint of the visible top/bottom boundaries. Coordinates are local native crop pixels. The reference is an image chord, especially for IMG_1482 where the track curves. A one-pixel change in vertical endpoint difference corresponds to approximately 0.48–0.65° over these spans. Agreement near 0.10° in the table is not an accuracy guarantee against physical game tilt.

| Original | Reference and direction | V6.1.6 | V6.1.7 | Absolute difference from chord / direction |
| --- | --- | ---: | ---: | --- |
| IMG_1482 | +3.900°; right-low; (55,67.5) to (143,73.5) | +3.810° | +3.801° (82/100) | 0.100° / right-low |
| IMG_1058 | ≈0°; near flat; (12,78) to (108,78) | +0.019° | +0.048° (98/100) | 0.048° / near flat |
| IMG_1063 | ≈0°; near flat; (45,78) to (140,78) | −0.015° | +0.028° (97/100) | 0.028° / near flat |
| IMG_1301 | ≈0°; near flat; (20,78) to (140,78) | +0.015° | +0.004° (98/100) | 0.004° / near flat |
| IMG_0678 | Visually near flat; left side occluded by lie text | Abstained | Abstained | Unavailable; no false reading |
| IMG_1483 | Portrait calculator screen; no game HUD | Rejected | Rejected | Not applicable |
| IMG_1761 / IMG_1762 | Originals unavailable | — | — | Not assessed |

Separately, six synthetic holdouts with known drawing angles, subpixel phase, masking, decoys and varying pixel scales gave the following. These cases cover small positive and negative angles unavailable with independently calibrated game screenshots.

| Pixels | Reference | Read | Absolute error | Direction |
| ---: | ---: | ---: | ---: | --- |
| 103 | −0.090° | −0.085° | 0.005° | Left-low |
| 137 | +0.120° | +0.095° | 0.025° | Right-low |
| 159 | 0.000° | −0.006° | 0.006° | Near flat |
| 193 | −0.420° | −0.424° | 0.004° | Left-low |
| 214 | +1.730° | +1.731° | 0.001° | Right-low |
| 263 | −7.290° | −7.300° | 0.010° | Left-low |

Confidence scores measure fit and visible support. They are not probabilities of correct game angle or shot outcome. Unreadable images clear the previous angle, report the failure and leave manual entry available.

## Tomahawk PS1 compensation

The source dependency audit in `reports/v616/BALL-TILT-COVERAGE.md` identifies workbook B5 as the legacy Slope input, and the Physics slope vector as a separate scalar. Neither defines HUD degrees per scalar or game yards per degree. For comparison, at 70% fixed model Power the synthetic scalar +1 replay changed lateral position by −0.14139y, −0.14260y and −0.14276y for 1W/2W/3W at model ranges 338/318/298y. At 85% model Power the respective displacements were −0.26494y, −0.25646y and −0.24855y. At −75m they were −0.26574y, −0.25238y and −0.24288y. Increasing model Spin 10→20 or range by 20y also changes the sensitivity. Changing only flag distance leaves forward motion unchanged when launch controls are fixed, but changes lateral yards-to-aim geometry and can change inverse launch controls. These comparisons use Simulator units and never supply a game compensation coefficient.

| Tomahawk PS1 | Profile range | Automatic nonzero tilt correction |
| --- | --- | --- |
| 1W | 338y | Experimental 0.93y/degree retained. Two reported Spin settings agreed in one setup. Their reported result does not establish how the coefficient changes with Power, Spin, range, or elevation. |
| 1W | Any other range | Unsupported, manual measured yards available |
| 2W | Actual Profile range | Unsupported, manual measured yards available |
| 3W | Actual Profile range | Unsupported, manual measured yards available |

Every available Physics Spin card has its own automatic Ball Tilt and Final Aim summary based on its signed Aim Yards. The main shot controls, Power and Spin are not altered by tilt. Distance-to-flag geometry uses full precision and rounds only for display. Nonzero legacy/confirmed Physics Slope prevents adding the separate compensation. Raw Excel Aim with unverified units remains separate. No new field images or private game outcomes are shipped.
