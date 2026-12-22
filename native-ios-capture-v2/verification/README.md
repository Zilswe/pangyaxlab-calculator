# Phase 1B — macOS verification

Branch `feature/ios-native-capture-v2-build`, based on Phase 1 commit `2b6f2c7`.

The GitHub Actions workflow uses `macos-latest`, a standard GitHub-hosted runner.
This repository is public. GitHub documents standard hosted runner compute in
public repositories as free. No paid service or Apple signing account is configured.

- Workflow `.github/workflows/ios-capture-verification.yml`
- XcodeGen specification `project.yml` generates the actual `.xcodeproj` on macOS.
- `CODE_SIGNING_ALLOWED=NO` and `CODE_SIGNING_REQUIRED=NO` apply to simulator tests.
- `build-evidence` records installed Xcode applications, selected Xcode, SDKs,
  simulator runtimes, the xcodebuild test log and an `.xcresult` bundle.
- The workflow explicitly reports whether an iOS 27 SDK exists. A successful
  build against another SDK must not be reported as iOS 27 verification.

## Checks implemented

1. Execute `ReceiveScreenshotIntent.perform()` with `IntentFile` containing a
   synthetic 430×200 PNG. Check native decoding and a new capture ID on repetition.
2. Send two PNGs through `WKWebView.callAsyncJavaScript` using the Phase 1 adapter.
   Assert both dispatch file-input change events to the same WKWebView instance.
3. Reject malformed image data in native decoding and in the JavaScript adapter.

The HTML verification host uses the existing calculator's `#photo` / File /
`change` input contract. It does not bundle the entire V6.0.6 calculator or claim
that its OCR workers, WASM and file-origin modules work inside the native app.
That full offline bundle integration remains a Phase 2 gate. The existing
calculator, Engine and OCR files are unchanged.

Direct XCTest invocation of an intent is also not the same as running it from
Shortcuts. Physical Action Button, Shortcuts image type conversion, app foreground
activation from a game, permissions, cold/warm launch and iOS 27 behavior require
real-device acceptance. Object identity assertions verify WebView reuse inside the
host, not OS-level scene activation across separate launches.

## Current evidence

The latest submitted source is commit `9059471`.
The run is https://github.com/Zilswe/pangyaxlab-calculator/actions/runs/51124535505

At the last recorded inspection it was queued without a runner assigned or any
steps executed. Build, SDK inventory and XCTest results remain PENDING. There is
no actual build log or test result bundle until the runner starts. Earlier queued
runs were cancelled after source/configuration corrections, not treated as passes.
The workflow will upload `capture-build-evidence` when it runs, including evidence
on failure when available. Consult the linked run for the current status.

## Windows installation after a successful build

The unsigned Simulator app cannot be installed on a physical iPhone. A later,
separately approved signing/distribution phase can use a standard macOS CI runner
from Windows to archive a device build and upload it to App Store Connect. The
user supplies an Apple Developer Program account and approves signing credentials
stored as CI secrets. TestFlight then installs on iPhone without a personally
owned Mac. Builds expire after 90 days. No signing or Phase 2 work has been started.

## References

- https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions
- https://developer.apple.com/documentation/appintents/intentfile
- https://developer.apple.com/documentation/appintents/appintent/supportedmodes
- https://developer.apple.com/support/xcode/
- https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/
