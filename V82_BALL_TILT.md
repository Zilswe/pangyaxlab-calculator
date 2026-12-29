# V8.2 Ball Tilt Vision Candidate

Base: V8.1 source `9ee332e3a8d7`. Rollback: `restore/v8.1-before-v8.2` points to Pages commit `37f368a`. This branch does not change the Dunk, Tomahawk, Excel, wind or Native shot formulas, nor the publishing branch.

## Detection and UI

The previous sample was a fixed square of 5.7% of the screen width. The candidate searches an adaptive native-pixel tile using HUD location priors, blue-marker candidates, and a multiscale dark circular boundary with bright outer contrast. It then displays the complete detected inner ball with a normal margin of 20% of its diameter on each edge, or at least 15% if the native frame limits padding. The fitter runs on the ball pixels, independent of the preview scale.

Pixels outside the inner ball and around the blue spin marker are excluded. Thick vertical green runs are excluded from the fitted line, including the likely `100%` glyphs. The fit requires sufficient support on both sides, checks local direction where the fragment is long enough, and cross-checks a neighboring scale. Conflicting lines are rejected. The existing original-ROI gates remain 82 for a corroborated reading and 88 for an uncorroborated adaptive reading. Neither cropped ends nor low confidence produce a substituted zero.

The enlarged panel overlays a white level guide, a yellow detected segment when accepted, and a blue reference for the manually entered angle. The buttons adjust magnitude by 0.05° and preserve the sign. An unreadable image clears Tilt and explicitly leaves Wind Aim in use. Tilt-only edits and imports invalidate the experimental correction without clearing or re-solving the wind-only cards.

## Input audit

IMG_1882 is a portrait screenshot of the calculator. It documents the old clipped crop and 56/100 rejection. Pixel content beyond the visible crop is absent from this file. The vision pipeline correctly refuses to use the portrait composite as a direct game image. It is an upload/abstention regression, not a ground-truth angle fixture.

Both browser engines gave identical outcomes across all eight accessible original attachments. Four were accepted, three layouts were unsupported (including IMG_1882), and one green line was below the cutoff. On IMG_1810, the crop grew from 159px to 298px around a 213px detected ball. The algorithm read −0.716° (92/100), compared with −0.407° in the previous narrower ROI. This is an optical estimate, and there is no independently measured angle for that attachment. It is not proof of greater accuracy across the 18 holes.
