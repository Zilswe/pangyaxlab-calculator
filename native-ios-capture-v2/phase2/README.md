# XLab Native Capture V2 — Phase 2

Branch `feature/ios-native-capture-v2-phase2`. Unsigned Simulator prototype.

## Calculator provenance

`bundle.py` archives the committed `docs` tree at V6.0.6 revision
`ad80f75391ad8d275d59a59281ca817f3d474143`. It copies bytes directly and writes
SHA-256 hashes for every bundled original file to `Generated/source-manifest.json`.
144 original files were verified locally. No Engine, OCR or website file is edited.
Generated assets are ignored in Git and rebuilt from the pinned revision in CI.

## Native lifecycle and privacy

`Screenshot → XLab Calculator` is a foreground App Intent with an IntentFile
parameter. Change the installed Shortcut to `Take Screenshot → Screenshot → XLab
Calculator`, connecting the Screenshot output to its input. The OS performs the
screenshot step. The app receives only the supplied image bytes.

A pending capture envelope is written atomically into Application Support before
publishing its ID. It is excluded from device backup. A cold launch restores the
pending envelope. The main view waits for the calculator to be ready, delivers the
latest capture, then removes only the acknowledged temporary envelope. An old
acknowledgment cannot remove a newer capture. SwiftUI owns one WKWebView host and
the app declares no multiple-scene support. Repeated foreground calls reuse it;
OS termination naturally creates a new process with the same persistent data.

The original web calculator runs at `http://127.0.0.1:18766/v5/` from an embedded
GET-only server bound to IPv4 loopback. The fixed origin and default persistent
WKWebsiteDataStore retain web profiles/history. The server serves only bundled
assets, not capture files or user storage. Native image bytes are passed as
structured callAsyncJavaScript arguments into the existing File/change path.
The copied web code continues to handle import, reset, OCR, Wind Reader and
calculation. Native toolbar file import and the original file/clipboard controls
are retained. Web content rules block non-loopback HTTP/HTTPS and navigation
policy permits only the local origin.

No game memory, game UI control, overlay, continuous screen capture, analytics,
image-upload endpoint or external screenshot service is included.

## Backup behavior

Export writes a user-selected JSON document containing app localStorage entries
and Special Shot Library records/images. Import merges into the app's own store.
Existing scalar profile settings win on conflict; arrays deduplicate by record ID
where present. Smart Input History and Special Shot Library use their original
merge APIs. The importer also accepts the web's existing Smart Input History,
Shot History and Special Shot Library JSON formats. File selection is explicit.

IndexedDB and localStorage are separate stores, so this is not one cross-store
atomic transaction. Existing entries are preserved, and repeating an import is
safe for identified records. If localStorage writing fails, its previous values
are restored; already merged IndexedDB additions may remain and deduplicate on
retry. Conflicting existing settings are deliberately retained, not replaced.

Safari history is in a separate sandbox. It cannot be automatically read by
WKWebView. The website's data remains in Safari. Transfer requires an explicit
compatible JSON export/import; profiles absent from the exported JSON must be
entered or supplied separately. No private history is copied into this repository.

## Verification

- Phase 1B Run 51126633567 was independently confirmed successful at source
  `a38ca6f`, matching the reported 3/3 XCTest result.
- First Phase 2 CI failed before compile because shallow checkout omitted the
  pinned V6.0.6 commit. Checkout now fetches the revision history.
- The next run compiled with Xcode 26.6 and iOS Simulator 26.5 SDK, but 3/4 tests
  failed with NWError 22 while binding the local listener. Pending IntentFile
  persistence passed. A subsequent Network.framework smoke check reproduced the
  same error before Simulator startup. The asset server now uses an explicit
  Darwin socket bound only to 127.0.0.1:18766, with a standalone bind smoke check.
  Simulator tests are serialized.
- Run 51231787468 never acquired a runner and executed no steps. GitHub
  annotated macOS arm64 capacity constraints. The workflow now uses the standard
  `macos-26-intel` label, listed among free standard runners for public repositories:
  https://docs.github.com/en/actions/reference/runners/github-hosted-runners
- Intel Run 51234451328 compiled and passed 3/4 tests. The 30-image test
  found the page reloaded after every image: Foundation canonicalizes `/v5/` to
  `/v5`, while the old guard accepted only a trailing slash. The guard now accepts
  both paths at the exact local origin, and the test checks the counter after
  every capture. The original calculator and OCR files are unchanged.
- XcodeGen 2.49.1 now uses its official universal release archive with a pinned
  SHA-256 checksum instead of compiling Homebrew packages on Intel. Dispatch can
  select either standard Intel or standard arm64; no larger paid label is offered.
- Final verified source: `1fb38ccf01c9fda6b057fb3daa9bb148df8edd27`.
  [Run 51239052668](https://github.com/Zilswe/pangyaxlab-calculator/actions/runs/51239052668)
  completed successfully on the standard arm64 runner: Xcode 26.6, iOS Simulator
  26.5 SDK. XCTest executed **4 tests, 0 failures** in 11.629 seconds. The sequential
  30-image test passed in 4.584 seconds, checking the counter after every image.
  All six pinned V6.0.6 golden output assertions passed at tolerance 1e-9.
- Artifact `capture-build-evidence` (ID 17624355869) contains the build log,
  xcresult, SDK inventory, generated project and source hash manifest (7-day
  retention). Logs are also visible in the linked run.
- The duplicate Intel run 51239015790 used the same source and was canceled after
  arm64 verification succeeded. It is not counted as a successful test run.
- The installed runner did **not** have an iOS 27 SDK. These results do not verify
  iOS 27.3 or a physical iPhone. No device signing or website deployment occurred.


The native XCTest suite checks 30 sequential synthetic PNG deliveries through the
original calculator import controls into the same WKWebView; the V6.0.6 page title
and fallback controls; a golden calculation; cold pending-image restoration and
stale acknowledgment; actual IntentFile execution; and duplicate-safe backups.
The 30 images are synthetic import tests, not 30 successful OCR/gameplay samples.

Golden case uses 1W 300y Dunk/Normal, flag 224.42y, Height −3.41m, Wind 4m,
bearing 80.9°, Lie 100%, Slope 0, Auto Spin. Reference values from pinned V6.0.6
are Caliper 257.5, Power 85.72934557009023, Spin 10.311265922410174,
raw HWI 3.188014094899608, PB 12.536554716838292, Aim 1.039033587617825.
Tolerance is 1e-9. These are original Excel-engine units and preserve its existing
uncertainty labels. They do not establish physical shot accuracy.

Local WebKit testing passed 30 sequential synthetic PNG deliveries, the six golden
outputs (zero absolute difference), and the Phase 1 handoff test. It also loaded
the complete packaged V6.0.6 tree and verified
that profile conflicts retain the original 1W Base while adding 2W, duplicate
imports are accepted, and original Smart Input History JSON can be merged.

## Reproduce on macOS

```sh
python3 native-ios-capture-v2/phase2/bundle.py
cd native-ios-capture-v2/phase2
xcodegen generate
xcodebuild test -project XLabNativeCapture.xcodeproj -scheme XLabNativeCapture \
  -destination 'platform=iOS Simulator,name=<installed iPhone>' \
  -parallel-testing-enabled NO CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO
```

The shared workflow inventories Xcode/SDK/runtime versions and uploads build logs,
xcresult, generated Xcode project and the source hash manifest. Unsigned Simulator
builds cannot be installed on a physical iPhone.

## Phase 3 proposal — approval required

1. Approve a stable Bundle ID and Apple Developer membership/signing approach.
   No membership, certificate, paid service or signing has been created here.
2. Recheck Xcode/SDK and current TestFlight upload requirements for the actual
   iPhone 15 Pro Max on iOS 27.3. Simulator 26.5 results are not iOS 27.3 acceptance.
3. After approval, configure signing secrets and App Store Connect credentials in
   a macOS CI workflow, archive a device build and upload to TestFlight. Windows
   can manage GitHub and App Store Connect; a personally owned Mac is not required.
4. Install TestFlight on iPhone, accept the invitation, then configure the two-step
   Shortcut and assign it to Action Button. Initial OS permissions/unlock may be
   required. A one-button flow after setup must be verified on the real device.
5. Verify cold/warm launch, 30 real screenshot imports, original OCR fields and
   calculation results, clipboard/file fallbacks, offline operation/network logs,
   JSON merge/reload, memory behavior and returning from the game. Real screenshot
   fidelity and native clipboard permission UI remain real-device checks.

TestFlight builds expire after 90 days. Apple Developer Program membership and any
App Store review/signing steps require separate user approval. Phase 3 has not begun.
