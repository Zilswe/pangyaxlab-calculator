"""DORMANT until separate Phase 3B approval. Import existing signing assets only.

No certificate creation, automatic provisioning or website deployment is present.
No private signing logs, IPA, certificates or profiles are published as artifacts.
"""
import base64
import json
import os
from pathlib import Path
import plistlib
import secrets
import shutil
import subprocess
import tempfile
from prepare_project import prepare
from signing_checks import require_approval, validate_profile
from verify_source import CONFIG, HERE
from select_xcode import version


def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def mask(text):
    text = str(text).replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
    print('::add-mask::' + text, flush=True)


def main():
    env = os.environ
    require_approval(env)  # Must precede any keychain/certificate operation.
    prepare(env['BUILD_NUMBER'], signed=True)  # Also requires an approved opaque icon.
    sdk = subprocess.check_output(['xcrun', '--sdk', 'iphoneos', '--show-sdk-version'], text=True).strip()
    if version(sdk) < version(CONFIG['minimum_upload_sdk_reviewed']):
        raise ValueError('Installed SDK is below the reviewed Apple upload requirement')
    info = HERE / 'Generated/Info.plist'
    run('xcodegen', 'generate', '--spec', str(HERE / 'Generated/project.json'), '--project', str(HERE / 'Generated'))
    properties = plistlib.loads(info.read_bytes())
    properties['ITSAppUsesNonExemptEncryption'] = env['IOS_USES_NON_EXEMPT_ENCRYPTION'] == 'true'
    info.write_bytes(plistlib.dumps(properties))
    temporary = Path(tempfile.mkdtemp(prefix='xlab-signing-', dir=env['RUNNER_TEMP']))
    keychain = temporary / 'signing.keychain-db'
    profile_target = None
    original_keychains = subprocess.check_output(['security', 'list-keychains', '-d', 'user'], text=True)
    import shlex
    keychains = shlex.split(original_keychains)
    try:
        for key in ('APPLE_TEAM_ID', 'ASC_KEY_ID', 'ASC_ISSUER_ID'):
            mask(env[key])
        p12 = temporary / 'distribution.p12'
        p12.write_bytes(base64.b64decode(env['IOS_DISTRIBUTION_P12_BASE64'], validate=True))
        profile_file = temporary / 'profile.mobileprovision'
        profile_file.write_bytes(base64.b64decode(env['IOS_APPSTORE_PROFILE_BASE64'], validate=True))
        decoded = subprocess.check_output(['security', 'cms', '-D', '-i', str(profile_file)])
        profile = plistlib.loads(decoded)
        uuid = validate_profile(profile, env['APPLE_TEAM_ID'])
        mask(uuid)
        mask(profile.get('Name', ''))
        profile_directory = Path.home() / 'Library/Developer/Xcode/UserData/Provisioning Profiles'
        profile_directory.mkdir(parents=True, exist_ok=True)
        candidate = profile_directory / (uuid + '.mobileprovision')
        if candidate.exists():
            raise ValueError('Refusing to overwrite an existing runner provisioning profile')
        shutil.copyfile(profile_file, candidate)
        profile_target = candidate
        password = secrets.token_urlsafe(32)
        mask(password)
        run('security', 'create-keychain', '-p', password, str(keychain))
        run('security', 'set-keychain-settings', '-lut', '21600', str(keychain))
        run('security', 'unlock-keychain', '-p', password, str(keychain))
        run('security', 'import', str(p12), '-P', env['IOS_DISTRIBUTION_P12_PASSWORD'], '-A', '-t', 'cert', '-f', 'pkcs12', '-k', str(keychain), stdout=subprocess.DEVNULL)
        run('security', 'list-keychains', '-d', 'user', '-s', str(keychain), *keychains)
        run('security', 'set-key-partition-list', '-S', 'apple-tool:,apple:', '-s', '-k', password, str(keychain), stdout=subprocess.DEVNULL)
        # Keep signing identity/profile names out of the public repository logs.
        identity = subprocess.check_output(['security', 'find-identity', '-v', '-p', 'codesigning', str(keychain)], text=True)
        import re
        for name in re.findall(r'"([^"]+)"', identity):
            mask(name)
        archive = temporary / 'XLab.xcarchive'
        export = temporary / 'export'
        options = temporary / 'ExportOptions.plist'
        options.write_bytes(plistlib.dumps({'method': 'app-store-connect', 'signingStyle': 'manual',
            'teamID': env['APPLE_TEAM_ID'], 'signingCertificate': 'Apple Distribution',
            'provisioningProfiles': {CONFIG['proposed_bundle_id']: uuid},
            'manageAppVersionAndBuildNumber': False, 'uploadSymbols': False}))
        with (temporary / 'private-build.log').open('wb') as log:
            print('Building approved signed archive; private signing output is not published.', flush=True)
            run('xcodebuild', 'archive', '-project', str(HERE / 'Generated/XLabNativeCapture.xcodeproj'),
                '-scheme', 'XLabNativeCapture', '-destination', 'generic/platform=iOS', '-sdk', 'iphoneos',
                '-archivePath', str(archive), 'CODE_SIGNING_ALLOWED=YES', 'CODE_SIGNING_REQUIRED=YES',
                'CODE_SIGN_STYLE=Manual', 'DEVELOPMENT_TEAM=' + env['APPLE_TEAM_ID'],
                'PROVISIONING_PROFILE_SPECIFIER=' + uuid, 'CODE_SIGN_IDENTITY=Apple Distribution', stdout=log, stderr=log)
            run('xcodebuild', '-exportArchive', '-archivePath', str(archive), '-exportPath', str(export),
                '-exportOptionsPlist', str(options), stdout=log, stderr=log)
            keys = temporary / 'api-keys'
            keys.mkdir()
            (keys / ('AuthKey_' + env['ASC_KEY_ID'] + '.p8')).write_bytes(base64.b64decode(env['ASC_API_KEY_P8_BASE64'], validate=True))
            upload_env = {**env, 'API_PRIVATE_KEYS_DIR': str(keys)}
            packages = list(export.glob('*.ipa'))
            if len(packages) != 1:
                raise ValueError('Expected exactly one exported IPA')
            for action in ('--validate-app', '--upload-app'):
                print('App Store Connect stage: ' + action, flush=True)
                run('xcrun', 'altool', action, '--type', 'ios', '-f', str(packages[0]),
                    '--apiKey', env['ASC_KEY_ID'], '--apiIssuer', env['ASC_ISSUER_ID'],
                    '--output-format', 'json', env=upload_env, stdout=log, stderr=log)
        print('Upload command completed. Apple processing/testing availability must still be checked in App Store Connect.')
    finally:
        subprocess.run(['security', 'list-keychains', '-d', 'user', '-s', *keychains], check=False, stdout=subprocess.DEVNULL)
        subprocess.run(['security', 'delete-keychain', str(keychain)], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if profile_target is not None:
            profile_target.unlink(missing_ok=True)
        shutil.rmtree(temporary, ignore_errors=True)


if __name__ == '__main__':
    try:
        main()
    except Exception:
        # Do not print subprocess arguments, decoded credentials or signing identities.
        raise SystemExit('Signing/upload stopped; no private diagnostics are published. Review configuration privately before retrying.')
