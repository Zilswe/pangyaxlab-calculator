# V6.1.6 Auto Power Shot and Ball Tilt Candidate

Based on the deployed V6.1.5 source `e9f1ce8`. Compact UI remains the default and no Excel, Distance Engine or Wind Aim Engine equations are changed. Candidate only.

## Import before and after

The existing HUD reader used both the main gauge and the special-control strip. V5 previously used that result only to decide whether the OCR yardage could be trusted as a Normal range. It did not choose a Power Shot mode from the pixels.

The V5 import now requests a classifier that measures both halves of the main gauge and checks the silver rim. The special-shot buttons and the separate PS accumulator have no vote. The old classifier remains the default for its existing callers. A red gauge selects Tomahawk PS1; blue selects Dunk Normal; insufficient colour/frame evidence leaves Dunk Normal with a short message. The shared file-input handoff handles file selection, Clipboard images and pasted images. The existing upload generation prevents stale image updates. Late detection respects manual shot/PS edits. Effective Profile range is applied once the club is available, including Card only for PS1/2. A boosted OCR range is never reused as a Normal range. Normal OCR yardage remains a fallback if a matching Profile range is absent.

## Ball Tilt before and after

The old lateral compensation accepted only Dunk and Normal for nonzero tilt, so Tomahawk could have a valid image angle but no Yard/Aim results. The new Experimental branch is restricted to **1W 338y Tomahawk PS1**. It uses the existing 0.93 reference as a direct lateral estimate for that setup only. It does not borrow the Dunk Power curve or change Caliper, Power, Spin or wind calculation. The user confirmed two successful Spins with a common reported 0.40y lateral addition in one setup. This supports a trial estimate there; it does not measure how the response changes with Power, other ranges, other clubs or other shots.

Each valid Physics card can supply its own full-precision Aim Yards to the Ball Tilt card. A manual baseline, when present, is still an explicit override. The existing signed geometry produces all four outputs and rejects compensation if original Slope was applied. Detected or committed tilt is displayed to two decimal places while calculation, sign/size handling and stored/restored readings keep the numeric precision separately.

The private Real Game Reference distinguishes card output and reported actual results. Requested original images were not found in the accessible files or archives. The supplied post-alignment tilt and selected shot outcomes are observations from the user, without an independent pixel check or measurement of actual Power. Original archived red/blue game images and the older visible green-line fixture are independent regression evidence for the readers, not validation of this Tomahawk shot's image angle.

## Verification

- Full Node regression 105/105, zero failures/skips with local reference inputs. All six original V6.1.2 Golden cards and 32 Exact branches retain their output. Both new Spin-specific display cards were checked against the private reference, and the tested coefficient yields the reported additional yards at display precision.
- Chromium and WebKit passed locally at 430×932. The test used the original red screenshot via File Upload, the original blue screenshot through a simulated Clipboard API, and a synthetic unreadable portrait via Paste. It verified PS1, Normal, preserved manual PS2 and club range despite later OCR, Auto Lie Reset, unrounded OCR/typed angle behind the two-decimal display, both Physics card handoffs, signed Yard/Aim geometry, and the Slope guard. This is not a physical-device test.
- The more recent images in the user report were unavailable. Test images and actual shot records remain local and are absent from the Candidate diff.
