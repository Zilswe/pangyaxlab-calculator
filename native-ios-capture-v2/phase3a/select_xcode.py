"""Select the highest installed non-beta Xcode. Never download an SDK or log in."""
import glob
import plistlib
import re
from pathlib import Path


def version(value):
    return tuple(int(n) for n in re.findall(r'\d+', value))


if __name__ == '__main__':
    choices = []
    for name in glob.glob('/Applications/Xcode*.app'):
        if 'beta' in name.lower():
            continue
        with open(Path(name) / 'Contents/Info.plist', 'rb') as source:
            info = plistlib.load(source)
        choices.append((version(info['CFBundleShortVersionString']), name))
    if not choices:
        raise SystemExit('No installed stable Xcode; no account login/download attempted')
    print(max(choices)[1] + '/Contents/Developer')
