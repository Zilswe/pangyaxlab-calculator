# V4.14 · Engineering audit

The source checksums of the 33 Excel originals available in this workspace match the [existing inventory](inventory.json). It catalogs 339 worksheets and 225,080 formula cells. The [V4.13 mapping](adaptive-calibration.md) locates the live workbook, sheet and output cells for each club and shot. [compile.py](compile.py) extracts the transitive source cells for the Renewal blocks. [woods.py](woods.py) maps the classic My_ChoppeR and Special wood formulas. Existing stored-cell, classic, 302/+8 and six wood-alternative replays cover branches outside the new Renewal replay.

## Wind and Aim

The dial takes the arrowhead as TO. 0° and 360° are equivalent, 180° is VB, and 90°/270° are crosswind boundaries mapped to VF by the existing convention. The folded angle is acos(abs(cos(dial))), expressed in degrees. The image-axis alignment still requires confirmation from game evidence. Left/right remains an independent aim input. Do not infer it from VF/VB.

PB is the workbook output. PB/4 is a display conversion. The application's empirical lateral estimate is abs(PB/4) × (4.6/3.45) yards. The ratio comes from Calibration #001. Estimated Aim is atan2(lateral yards, hole distance), converted to degrees. The new replay checks PB at source cells and tests the geometry identity separately. It does not validate the empirical ratio for other equipment or stronger winds.

## Reproduction

```sh
python research/wind-matrix.py "$PRIVATE_AUDIT_OUTPUT"
node research/wind-matrix.mjs
```

The source replay uses 268 stratified scenarios and follows the original formula expressions from the private audit. It recalculates temporary copies in LibreOffice, with paired scenarios in each 134-model family across light and strong wind. It treats comparable source errors as errors, not numeric zero. The maximum numeric difference is 4.84e−13 in native units. The broader JavaScript matrix varies angle 0–360° every 5°, wind 0–9m, elevation −15 to +15m, each available model and Spin family, and mapped normal ranges. Hole distance samples include below-range, within-range and above-gauge cases. Elevation and hole distance rotate through the combinations. This is a stratified sweep rather than a full Cartesian grid or an Excel replay at every combination.

The strong-wind subset finds 25,027 evaluable cases and 43,301 rejections in 68,328 raw graph trials. The 0–5m subset finds 38,428 evaluable cases and 64,064 rejections in 102,492 trials. Source errors and out-of-range cases are deliberately included. Counts are coverage, not accuracy. [Machine-readable matrix results](wind-matrix-report.json) include results by model and the additional runtime checks on My_ChoppeR and Special profiles. [The replays](wind-matrix-reference.json) retain the source responses and input parameters.

## Gameplay and sample eligibility

In the existing [gameplay dataset](gameplay.json), the three strong-wind single-result cases with measured aim have absolute magnitude errors of 0.04930°, 0.03501° and 0.00262° (descriptive MAE 0.02898°). Cases use the existing experimental paths. Sample #007 produces separate Spin 11 and Spin 10 alternatives. Their Caliper differences are −1.08y and +1.40y against the reported 255.30y. The Spin 10 alternative is inside the reported Aim range. These sparse observations do not establish a shared wind correction or an independent real-shot holdout. Zero real records in the supplied data satisfy the confirmed, matched training and validation protocol from V4.13.

The new history breakdown groups observed shots by club, range and shot, then shows wind strength and sector, elevation sign, hole-distance band, recorded Power and Spin, and aim side. Medians use confirmed, measured landing offsets only. A landing miss is a descriptive quantity. Converting it to a Power, Caliper or Aim adjustment would require additional evidence. Existing chronological approval and rollback gates remain responsible for corrections. The baseline stays active with insufficient evidence.

## Recording

Quick outcome buttons reuse the existing form. Enter signed grid counts on each measurable axis. The scale defaults to 1.5 yards per square and the last valid scale persists locally. An omitted axis stores unknown. Replay images are stored by shot ID in IndexedDB, and the history shows the image for manual grid review. Without a visible reference and player measurement, the image yields no numeric distance. Browser image coordinates are not treated as yards. Photo files and approval state are local to the browser origin. JSON exchanges shot measurements and image-availability metadata, without photo bytes.
