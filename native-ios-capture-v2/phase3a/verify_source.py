"""Read-only provenance checks. No user storage or credentials are accessed."""
import hashlib
import json
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CONFIG = json.loads((HERE / 'config.json').read_text())
PINNED_PATHS = [
    'native-ios-capture-v2/phase1/image-handoff.mjs',
    'native-ios-capture-v2/phase2/App',
    'native-ios-capture-v2/phase2/Web',
    'native-ios-capture-v2/phase2/Tests',
    'native-ios-capture-v2/phase2/project.yml',
    'native-ios-capture-v2/phase2/bundle.py',
]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def verify_files(root, expected):
    for relative, digest in expected.items():
        path = root / relative
        if not path.is_file() or sha(path.read_bytes()) != digest:
            raise ValueError(f'Source mismatch: {relative}')


def verify_native():
    names = subprocess.check_output(
        ['git', 'ls-tree', '-r', '--name-only', CONFIG['native_source'], '--', *PINNED_PATHS],
        cwd=ROOT, text=True).splitlines()
    expected = {name: sha(subprocess.check_output(
        ['git', 'show', f"{CONFIG['native_source']}:{name}"], cwd=ROOT)) for name in names}
    verify_files(ROOT, expected)
    for directory in ('App', 'Web', 'Tests'):
        for path in (ROOT / 'native-ios-capture-v2/phase2' / directory).rglob('*'):
            if path.suffix in ('.swift', '.mjs') and str(path.relative_to(ROOT)) not in expected:
                raise ValueError('Unpinned native source file')
    return expected


def verify_calculator():
    generated = ROOT / 'native-ios-capture-v2/phase2/Generated'
    manifest = json.loads((generated / 'source-manifest.json').read_text())
    if manifest['revision'] != CONFIG['calculator_source']:
        raise ValueError('Wrong calculator revision')
    names = subprocess.check_output(['git', 'ls-tree', '-r', '--name-only',
                                    CONFIG['calculator_source'], '--', 'docs'], cwd=ROOT, text=True).splitlines()
    expected = {name.removeprefix('docs/'): sha(subprocess.check_output(
        ['git', 'show', f"{CONFIG['calculator_source']}:{name}"], cwd=ROOT)) for name in names}
    if manifest['sha256'] != expected:
        raise ValueError('Calculator manifest differs from pinned Git source')
    verify_files(generated / 'Calculator', expected)
    backup = generated / 'Calculator/native/backup.mjs'
    if backup.read_bytes() != (ROOT / 'native-ios-capture-v2/phase2/Web/backup.mjs').read_bytes():
        raise ValueError('Native backup module changed during packaging')
    return len(expected)


if __name__ == '__main__':
    native = verify_native()
    count = verify_calculator()
    report = {**CONFIG, 'native_files_verified': len(native), 'calculator_files_verified': count,
              'native_sha256': native, 'signing_performed': False}
    output = HERE / 'Generated'
    output.mkdir(exist_ok=True)
    (output / 'source-verification.json').write_text(json.dumps(report, indent=2) + '\n')
    print(f'Verified {len(native)} pinned native files and {count} original calculator files')
