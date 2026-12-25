"""Repackage the verified unsigned Device Archive. No signing/network/account APIs."""
import argparse
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import plistlib
import stat
import struct
import subprocess
import sys
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE.parent / 'phase3a'))
from verify_source import verify_native

NATIVE_SOURCE = '1fb38ccf01c9fda6b057fb3daa9bb148df8edd27'
PACKAGING_SOURCE = '95646c7cb13d344a0591118c673740749cea08c6'
CALCULATOR_SOURCE = 'ad80f75391ad8d275d59a59281ca817f3d474143'
SOURCE_RUN = 51803651285
SOURCE_ARTIFACT = 17856005958
ARCHIVE_SHA256 = '16ad8c38a5331375c7497c6358c5f47cde607a04feab22aea64e4d05c8bc0ffa'
APP_NAME = 'XLabNativeCapture.app'
BUNDLE_ID = 'com.zilswe.xlab.capture'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def safe_path(name):
    path = PurePosixPath(name)
    if path.is_absolute() or '..' in path.parts or '\\' in name:
        raise ValueError('Unsafe archive path')
    return name


def macho_device(data):
    if len(data) < 32:
        raise ValueError('Missing Mach-O header')
    magic, cpu, subtype, kind, commands, _, _, _ = struct.unpack_from('<8I', data)
    if magic != 0xFEEDFACF or cpu != 0x0100000C or kind != 2:
        raise ValueError('Expected ARM64 Mach-O device executable')
    cursor = 32
    for _ in range(commands):
        cmd, size = struct.unpack_from('<II', data, cursor)
        if size < 8 or cursor + size > len(data):
            raise ValueError('Invalid Mach-O load command')
        if cmd == 0x32:
            platform, minimum, sdk = struct.unpack_from('<III', data, cursor + 8)
            if platform != 2:
                raise ValueError('Simulator/other platform binary is not installable on iPhone')
            fmt = lambda n: f'{n >> 16}.{(n >> 8) & 255}.{n & 255}'
            return {'architecture': 'arm64', 'platform': 'iPhoneOS', 'minimum_os_macho': fmt(minimum), 'sdk_macho': fmt(sdk)}
        cursor += size
    raise ValueError('Device platform build version not found')


def check_packaging_source():
    verify_native()
    prefix = 'native-ios-capture-v2/phase3a/'
    names = subprocess.check_output(['git', 'ls-tree', '-r', '--name-only', PACKAGING_SOURCE, '--', prefix], cwd=ROOT, text=True).splitlines()
    for name in names:
        relative = name.removeprefix(prefix)
        if not (name.endswith('.py') or relative == 'setup_ci.sh' or relative == 'config.json' or relative.startswith('Packaging/')):
            continue
        expected = subprocess.check_output(['git', 'show', f'{PACKAGING_SOURCE}:{name}'], cwd=ROOT)
        if (ROOT / name).read_bytes() != expected:
            raise ValueError('Phase 3A packaging source differs from approved commit: ' + name)


def inspect_app(files):
    if 'Info.plist' not in files or 'source-manifest.json' not in files:
        raise ValueError('Incomplete app bundle')
    info = plistlib.loads(files['Info.plist'])
    if info.get('CFBundleIdentifier') != BUNDLE_ID or info.get('CFBundleSupportedPlatforms') != ['iPhoneOS']:
        raise ValueError('Wrong Bundle ID or device platform')
    if info.get('CFBundleShortVersionString') != '0.3.0' or info.get('CFBundleVersion') != '1':
        raise ValueError('Unexpected app version/build')
    if any(name == 'embedded.mobileprovision' or name.startswith('_CodeSignature/') for name in files):
        raise ValueError('Expected an unsigned app without a provisioning profile')
    executable = info['CFBundleExecutable']
    machine = macho_device(files[executable])
    manifest = json.loads(files['source-manifest.json'])
    if manifest['revision'] != CALCULATOR_SOURCE or len(manifest['sha256']) != 144:
        raise ValueError('Wrong calculator manifest')
    for relative, expected in manifest['sha256'].items():
        safe_path(relative)
        original = subprocess.check_output(['git', 'show', f'{CALCULATOR_SOURCE}:docs/{relative}'], cwd=ROOT)
        if digest(original) != expected or files.get('Calculator/' + relative) != original:
            raise ValueError('Calculator mismatch: ' + relative)
    actual = {p.removeprefix('Calculator/') for p in files if p.startswith('Calculator/')}
    if actual != set(manifest['sha256']) | {'native/backup.mjs'}:
        raise ValueError('Unexpected/missing calculator files')
    if files['Calculator/native/backup.mjs'] != (ROOT / 'native-ios-capture-v2/phase2/Web/backup.mjs').read_bytes():
        raise ValueError('Native backup bridge changed')
    action = json.loads(files['Metadata.appintents/extract.actionsdata'])['actions']['ReceiveNativeScreenshotIntent']
    if not action.get('isDiscoverable') or not action.get('openAppWhenRun'):
        raise ValueError('Screenshot App Intent is not discoverable/foreground')
    if not any(p['name'] == 'screenshot' and p.get('isOptional') is False for p in action['parameters']):
        raise ValueError('Required screenshot parameter is missing')
    return {**machine, 'bundle_id': info['CFBundleIdentifier'], 'version': info['CFBundleShortVersionString'],
            'build': info['CFBundleVersion'], 'minimum_os_plist': info['MinimumOSVersion'],
            'executable': executable, 'calculator_checks': '144/144', 'app_intents_metadata': 'passed',
            'app_intent': 'ReceiveNativeScreenshotIntent', 'screenshot_parameter': 'required IntentFile (pinned Swift source)',
            'signed': False, 'physical_iphone_tested': False}


def inspect_ipa(path):
    with zipfile.ZipFile(path) as ipa:
        names = ipa.namelist()
        if len(names) != len(set(names)):
            raise ValueError('Duplicate ZIP entries')
        files = {}
        prefix = 'Payload/' + APP_NAME + '/'
        if 'Payload/' not in names or prefix not in names:
            raise ValueError('Conventional Payload/app directory entries are missing')
        for entry in ipa.infolist():
            safe_path(entry.filename)
            if entry.is_dir():
                continue
            if not entry.filename.startswith(prefix):
                raise ValueError('Unexpected payload outside the single XLab app')
            if stat.S_ISLNK(entry.external_attr >> 16):
                raise ValueError('Unexpected symbolic link')
            files[entry.filename.removeprefix(prefix)] = ipa.read(entry)
        report = inspect_app(files)
        binary_entry = ipa.getinfo(prefix + report['executable'])
        if not (binary_entry.external_attr >> 16) & 0o111:
            raise ValueError('Executable permission lost during ZIP packaging')
        return report


def package(source, output):
    check_packaging_source()
    data = source.read_bytes()
    if digest(data) != ARCHIVE_SHA256:
        raise ValueError('Archive differs from approved Device Build; rebuild/review provenance instead of bypassing this check')
    files, modes = {}, {}
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        suffix = '/Products/Applications/' + APP_NAME + '/Info.plist'
        roots = [n.removesuffix('Info.plist') for n in archive.namelist() if n.endswith(suffix) and not n.startswith('__MACOSX/')]
        if len(roots) != 1:
            raise ValueError('Expected one app in the Device Archive')
        root = roots[0]
        for entry in archive.infolist():
            if not entry.filename.startswith(root) or entry.is_dir():
                continue
            relative = safe_path(entry.filename.removeprefix(root))
            if relative in files or stat.S_ISLNK(entry.external_attr >> 16):
                raise ValueError('Duplicate file/symlink in app bundle')
            files[relative] = archive.read(entry)
            modes[relative] = entry.external_attr >> 16
    report = inspect_app(files)
    output.mkdir(parents=True, exist_ok=True)
    target = output / 'XLab.ipa'
    with zipfile.ZipFile(target, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as ipa:
        directories = {'Payload/', 'Payload/' + APP_NAME + '/'}
        for name in files:
            for parent in PurePosixPath('Payload/' + APP_NAME + '/' + name).parents:
                if str(parent) != '.':
                    directories.add(str(parent) + '/')
        for name in sorted(directories):
            entry = zipfile.ZipInfo(name, date_time=(2020, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = ((stat.S_IFDIR | 0o755) << 16) | 0x10
            ipa.writestr(entry, b'')
        for name in sorted(files):
            entry = zipfile.ZipInfo('Payload/' + APP_NAME + '/' + name, date_time=(2020, 1, 1, 0, 0, 0))
            entry.create_system = 3
            mode = modes[name] or (stat.S_IFREG | 0o644)
            if name == report['executable']:
                mode |= 0o111
            entry.external_attr = mode << 16
            entry.compress_type = zipfile.ZIP_DEFLATED
            ipa.writestr(entry, files[name])
    report = inspect_ipa(target)  # Validate the delivered ZIP, not only the input archive.
    sha = digest(target.read_bytes())
    report.update({'file': 'XLab.ipa', 'sha256': sha, 'size_bytes': target.stat().st_size,
                   'native_source': NATIVE_SOURCE, 'packaging_source': PACKAGING_SOURCE,
                   'calculator_source': CALCULATOR_SOURCE, 'original_device_run': SOURCE_RUN,
                   'original_device_artifact': SOURCE_ARTIFACT, 'original_archive_sha256': ARCHIVE_SHA256,
                   'packager_commit': subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip(),
                   'installation': 'Requires local self-signing in Sideloadly/AltServer; not directly installable',
                   'credentials_in_ci': False})
    (output / 'XLab.ipa.sha256').write_text(sha + '  XLab.ipa\n')
    (output / 'IPA-VERIFICATION.json').write_text(json.dumps(report, indent=2) + '\n')
    (output / 'READ-ME-FIRST.txt').write_text('XLab.ipa is UNSIGNED. Self-sign locally on Windows with your free Apple account.\nNo Apple credentials or signing keys belong in GitHub.\nWeb V6.0.6 remains the primary calculator. Real iPhone/App Intent testing is pending.\n')
    print(json.dumps(report, indent=2))
    return target


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('archive', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    package(args.archive, args.output)
