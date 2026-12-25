"""Describe an unsigned archive without claiming physical-device compatibility."""
import argparse
import json
import plistlib
import subprocess
from pathlib import Path
from verify_source import CONFIG, HERE
from select_xcode import version


def report(archive, output):
    app = archive / 'Products/Applications/XLabNativeCapture.app'
    with (app / 'Info.plist').open('rb') as file:
        info = plistlib.load(file)
    if info['CFBundleIdentifier'] != CONFIG['proposed_bundle_id']:
        raise ValueError('Wrong proposed Bundle ID')
    if info['CFBundleSupportedPlatforms'] != ['iPhoneOS']:
        raise ValueError('This is not a device archive')
    if info['CFBundleShortVersionString'] != CONFIG['marketing_version']:
        raise ValueError('Archive marketing version differs from the packaging configuration')
    binary = app / info['CFBundleExecutable']
    archs = subprocess.check_output(['xcrun', 'lipo', '-archs', str(binary)], text=True).strip()
    if archs != 'arm64':
        raise ValueError('Device archive must contain arm64')
    if (app / 'embedded.mobileprovision').exists() or (app / '_CodeSignature').exists():
        raise ValueError('Unsigned workflow unexpectedly produced provisioning/signing data')
    sdk = subprocess.check_output(['xcrun', '--sdk', 'iphoneos', '--show-sdk-version'], text=True).strip()
    data = {**CONFIG, 'sdk': sdk, 'architectures': archs, 'minimum_os': info['MinimumOSVersion'],
            'marketing_version': info['CFBundleShortVersionString'],
            'build_number': info['CFBundleVersion'], 'device_compile': 'passed',
            'target_sdk_available': version(sdk) >= version(CONFIG['target_ios']),
            'reviewed_upload_sdk_minimum_met': version(sdk) >= version(CONFIG['minimum_upload_sdk_reviewed']),
            'physical_device_tested': False, 'signed': False, 'installable': False,
            'testflight_uploaded': False, 'app_icon_provided': (app / 'Assets.car').exists()}
    output.mkdir(parents=True, exist_ok=True)
    (output / 'device-build-info.json').write_text(json.dumps(data, indent=2) + '\n')
    print(json.dumps(data, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('archive', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    report(args.archive, args.output)
