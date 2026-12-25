"""Generate packaging settings; the verified Swift/JS source is never rewritten."""
import argparse
import json
from pathlib import Path
import re
import struct
import yaml
from verify_source import CONFIG, HERE, ROOT, verify_native, verify_calculator


def validate_icon(path):
    data = path.read_bytes()
    if data[:8] != b'\x89PNG\r\n\x1a\n' or len(data) < 33:
        raise ValueError('App icon must be PNG')
    width, height, depth, color = struct.unpack('>IIBB', data[16:26])
    if (width, height, depth, color) != (1024, 1024, 8, 2):
        raise ValueError('Approved icon must be opaque 1024x1024 RGB PNG, 8-bit')


def prepare(build_number, signed=False):
    if not re.fullmatch(r'[1-9][0-9]{0,3}', build_number):
        raise ValueError('Build number must be 1–9999; increment before each upload')
    verify_native()
    verify_calculator()
    base = ROOT / 'native-ios-capture-v2/phase2'
    project = yaml.safe_load((base / 'project.yml').read_text())
    target = project['targets']['XLabNativeCapture']
    for source in target['sources']:
        if isinstance(source, dict):
            source['path'] = str((base / source['path']).resolve())
    # XcodeGen also accepts a string source entry.
    target['sources'] = [str((base / s).resolve()) if isinstance(s, str) else s for s in target['sources']]
    generated = HERE / 'Generated'
    generated.mkdir(exist_ok=True)
    target['info']['path'] = str(generated / 'Info.plist')
    target['settings']['base']['PRODUCT_BUNDLE_IDENTIFIER'] = CONFIG['proposed_bundle_id']
    target['settings']['base']['MARKETING_VERSION'] = CONFIG['marketing_version']
    target['settings']['base']['CURRENT_PROJECT_VERSION'] = build_number
    target['info']['properties']['CFBundleShortVersionString'] = '$(MARKETING_VERSION)'
    target['info']['properties']['CFBundleVersion'] = '$(CURRENT_PROJECT_VERSION)'
    target['sources'].append({'path': str(HERE / 'Packaging/PrivacyInfo.xcprivacy'), 'buildPhase': 'resources'})
    icon = HERE / 'Packaging/Assets.xcassets/AppIcon.appiconset/Icon1024.png'
    if icon.exists():
        validate_icon(icon)
        target['sources'].append({'path': str(HERE / 'Packaging/Assets.xcassets'), 'buildPhase': 'resources'})
        target['settings']['base']['ASSETCATALOG_COMPILER_APPICON_NAME'] = 'AppIcon'
    if signed and not icon.exists():
        raise ValueError('Approved app icon missing; signing/upload is blocked')
    # Device archives must not embed a unit-test runner or XCTest frameworks.
    project['targets'] = {'XLabNativeCapture': target}
    project['schemes']['XLabNativeCapture'].pop('test', None)
    (generated / 'project.json').write_text(json.dumps(project, indent=2) + '\n')
    return generated / 'project.json'


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--build-number', default='1')
    parser.add_argument('--signed', action='store_true')
    args = parser.parse_args()
    print(prepare(args.build_number, args.signed))
