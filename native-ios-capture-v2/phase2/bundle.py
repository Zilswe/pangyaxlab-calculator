import hashlib
import io
import json
from pathlib import Path
import subprocess
import tarfile

REVISION = 'ad80f75391ad8d275d59a59281ca817f3d474143'
base = Path(__file__).resolve().parent
output = base / 'Generated' / 'Calculator'
output.mkdir(parents=True, exist_ok=True)
archive = subprocess.check_output(['git', 'archive', REVISION, 'docs'])
manifest = {}
with tarfile.open(fileobj=io.BytesIO(archive)) as source:
    for entry in source:
        if not entry.isfile():
            continue
        relative = Path(entry.name).relative_to('docs')
        data = source.extractfile(entry).read()
        target = output / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        manifest[str(relative)] = hashlib.sha256(data).hexdigest()
for entry in (base / 'Web').glob('*.mjs'):
    target = output / 'native' / entry.name
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(entry.read_bytes())
(base / 'Generated' / 'source-manifest.json').write_text(json.dumps({'revision': REVISION, 'sha256': manifest}, indent=2))
print(f'Bundled {len(manifest)} unchanged V6.0.6 files from {REVISION}')
