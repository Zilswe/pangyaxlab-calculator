import io
from pathlib import Path
import struct
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from package_ipa import check_packaging_source, inspect_ipa, macho_device, safe_path, package


def executable(platform=2, cpu=0x0100000C):
    header = struct.pack('<8I', 0xFEEDFACF, cpu, 0, 2, 1, 24, 0, 0)
    command = struct.pack('<6I', 0x32, 24, platform, 26 << 16, (26 << 16) | (5 << 8), 0)
    return header + command


class IPATests(unittest.TestCase):
    def test_native_and_packaging_source_remain_pinned(self):
        check_packaging_source()

    def test_arm64_device_is_distinct_from_simulator(self):
        self.assertEqual(macho_device(executable())['platform'], 'iPhoneOS')
        self.assertEqual(macho_device(executable())['architecture'], 'arm64')
        with self.assertRaises(ValueError):
            macho_device(executable(platform=7))
        with self.assertRaises(ValueError):
            macho_device(executable(cpu=0x01000007))
        with self.assertRaises(ValueError):
            macho_device(b'not executable')

    def test_archive_paths_cannot_escape_payload(self):
        for name in ('../private', '/private', 'x/../../private', 'x\\private'):
            with self.assertRaises(ValueError):
                safe_path(name)
        self.assertEqual(safe_path('Calculator/v5/index.html'), 'Calculator/v5/index.html')

    def test_unapproved_archive_is_rejected_before_output(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            archive = root / 'bad.zip'
            archive.write_bytes(b'unapproved')
            with self.assertRaises(ValueError):
                package(archive, root / 'output')
            self.assertFalse((root / 'output').exists())

    def test_duplicate_and_outside_payload_entries_are_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'bad.ipa'
            with zipfile.ZipFile(path, 'w') as file:
                file.writestr('private-signing-key.p8', b'synthetic-not-a-key')
            with self.assertRaises(ValueError):
                inspect_ipa(path)
            with zipfile.ZipFile(path, 'w') as file:
                file.writestr('Payload/XLabNativeCapture.app/Info.plist', b'1')
                import warnings
                with warnings.catch_warnings():
                    warnings.simplefilter('ignore')
                    file.writestr('Payload/XLabNativeCapture.app/Info.plist', b'2')
            with self.assertRaises(ValueError):
                inspect_ipa(path)


if __name__ == '__main__':
    unittest.main()
