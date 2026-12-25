import copy
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import plistlib
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
from verify_source import CONFIG, verify_files, verify_native, verify_calculator
from prepare_project import prepare, validate_icon
from signing_checks import require_approval, validate_profile
from select_xcode import version
import sign_upload


class PackagingTests(unittest.TestCase):
    def test_pinned_native_source_and_calculator(self):
        self.assertEqual(len(verify_native()), 9)
        self.assertEqual(verify_calculator(), 144)

    def test_hash_check_rejects_changed_and_missing_file(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            file = root / 'source.js'
            file.write_bytes(b'original')
            expected = {'source.js': hashlib.sha256(b'original').hexdigest()}
            verify_files(root, expected)
            file.write_bytes(b'changed')
            with self.assertRaises(ValueError):
                verify_files(root, expected)
            file.unlink()
            with self.assertRaises(ValueError):
                verify_files(root, expected)

    def test_device_project_preserves_sources_and_disables_signing(self):
        spec = json.loads(prepare('1').read_text())
        self.assertFalse(spec['settings']['base']['CODE_SIGNING_ALLOWED'])
        self.assertFalse(spec['settings']['base']['CODE_SIGNING_REQUIRED'])
        self.assertEqual(list(spec['targets']), ['XLabNativeCapture'])
        target = spec['targets']['XLabNativeCapture']
        self.assertEqual(target['settings']['base']['PRODUCT_BUNDLE_IDENTIFIER'], CONFIG['proposed_bundle_id'])
        self.assertEqual(target['info']['properties']['CFBundleShortVersionString'], '$(MARKETING_VERSION)')
        self.assertEqual(target['info']['properties']['CFBundleVersion'], '$(CURRENT_PROJECT_VERSION)')
        self.assertTrue(any(isinstance(x, str) and x.endswith('/phase2/App') for x in target['sources']))
        self.assertNotIn('test', spec['schemes']['XLabNativeCapture'])
        self.assertEqual(spec['options']['deploymentTarget']['iOS'], '26.0')

    def test_invalid_build_numbers_are_rejected_before_packaging(self):
        for number in ('0', '10000', '../1', '1;echo secret', '-1', '1.0'):
            with self.subTest(number=number), self.assertRaises(ValueError):
                prepare(number)

    def test_unapproved_signing_cannot_start(self):
        with self.assertRaises(ValueError):
            require_approval({})
        with self.assertRaises(ValueError):
            require_approval({'XLAB_TESTFLIGHT_APPROVED': 'true', 'PHASE_APPROVAL': 'APPROVED_PHASE_3A'})
        with self.assertRaises(ValueError):
            require_approval({'XLAB_TESTFLIGHT_APPROVED': 'true', 'PHASE_APPROVAL': 'APPROVED_PHASE_3B'})

    def test_signing_entry_point_checks_approval_before_apple_commands(self):
        with patch.dict('os.environ', {}, clear=True), patch('subprocess.check_output') as command:
            with self.assertRaises(ValueError):
                sign_upload.main()
            command.assert_not_called()

    def test_profile_validation_rejects_wrong_or_expired_signing_assets(self):
        now = datetime(2026, 12, 25, tzinfo=timezone.utc)
        profile = {'ExpirationDate': now + timedelta(days=10), 'TeamIdentifier': ['SYNTHETIC'],
                   'ApplicationIdentifierPrefix': ['LEGACYPREFIX'], 'UUID': 'synthetic-profile',
                   'DeveloperCertificates': [b'not-a-real-certificate'],
                   'Entitlements': {'application-identifier': 'LEGACYPREFIX.' + CONFIG['proposed_bundle_id'], 'get-task-allow': False}}
        self.assertEqual(validate_profile(profile, 'SYNTHETIC', now), 'synthetic-profile')
        invalid = []
        for key, value in [('TeamIdentifier', ['OTHER']), ('ExpirationDate', now - timedelta(days=1)),
                           ('ProvisionedDevices', ['synthetic-device']), ('ProvisionsAllDevices', True),
                           ('DeveloperCertificates', [])]:
            row = copy.deepcopy(profile)
            row[key] = value
            invalid.append(row)
        row = copy.deepcopy(profile)
        row['Entitlements']['application-identifier'] = 'LEGACYPREFIX.*'
        invalid.append(row)
        row = copy.deepcopy(profile)
        row['Entitlements']['get-task-allow'] = True
        invalid.append(row)
        for row in invalid:
            with self.assertRaises(ValueError):
                validate_profile(row, 'SYNTHETIC', now)

    def test_icon_validation_rejects_wrong_size_and_alpha(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'header-only-test.png'
            # Synthetic headers exercise metadata checks, not image appearance.
            for width, height, depth, color in [(512, 512, 8, 2), (1024, 1024, 8, 6)]:
                path.write_bytes(b'\x89PNG\r\n\x1a\n' + b'\0'*8 + struct.pack('>IIBB', width, height, depth, color) + b'\0'*10)
                with self.assertRaises(ValueError):
                    validate_icon(path)

    def test_privacy_manifest_is_local_only(self):
        with (HERE / 'Packaging/PrivacyInfo.xcprivacy').open('rb') as file:
            info = plistlib.load(file)
        self.assertFalse(info['NSPrivacyTracking'])
        self.assertEqual(info['NSPrivacyCollectedDataTypes'], [])

    def test_sdk_version_comparison_does_not_confuse_26_and_27(self):
        self.assertLess(version('26.5'), version(CONFIG['target_ios']))
        self.assertGreaterEqual(version('27.3'), version(CONFIG['target_ios']))


if __name__ == '__main__':
    unittest.main()
