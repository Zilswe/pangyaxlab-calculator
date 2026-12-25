#!/bin/bash
set -euo pipefail
PHASE=native-ios-capture-v2/phase3a
SELECTED_XCODE=$(python3 "$PHASE/select_xcode.py")
sudo xcode-select -s "$SELECTED_XCODE"
mkdir -p "$PHASE/Generated/evidence"
sw_vers | tee "$PHASE/Generated/evidence/macos.txt"
xcodebuild -version | tee "$PHASE/Generated/evidence/xcode.txt"
xcodebuild -showsdks | tee "$PHASE/Generated/evidence/sdks.txt"
curl -fsSL --retry 3 https://github.com/yonaskolb/XcodeGen/releases/download/2.49.1/xcodegen.zip -o "$RUNNER_TEMP/xcodegen.zip"
echo "85a9fc411a8d0c1679093b9cd56f6cc4d6b360758eb8a0819cc730e10730f63b  $RUNNER_TEMP/xcodegen.zip" | shasum -a 256 -c -
unzip -q "$RUNNER_TEMP/xcodegen.zip" -d "$RUNNER_TEMP/xcodegen-tool"
echo "$RUNNER_TEMP/xcodegen-tool/xcodegen/bin" >> "$GITHUB_PATH"
python3 -m pip install --disable-pip-version-check --target "$RUNNER_TEMP/xlab-python" PyYAML==6.0.3
echo "PYTHONPATH=$RUNNER_TEMP/xlab-python" >> "$GITHUB_ENV"
python3 native-ios-capture-v2/phase2/bundle.py
python3 "$PHASE/verify_source.py"
