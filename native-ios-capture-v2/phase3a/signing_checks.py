"""Validate user-supplied configuration; never create Apple certificates/profiles."""
from datetime import datetime, timezone
from verify_source import CONFIG


def require_approval(environment):
    if environment.get('XLAB_TESTFLIGHT_APPROVED') != 'true' or environment.get('PHASE_APPROVAL') != 'APPROVED_PHASE_3B':
        raise ValueError('Phase 3B signing/TestFlight approval is absent')
    required = ['APPLE_TEAM_ID', 'IOS_DISTRIBUTION_P12_BASE64', 'IOS_DISTRIBUTION_P12_PASSWORD',
                'IOS_APPSTORE_PROFILE_BASE64', 'ASC_API_KEY_P8_BASE64', 'ASC_KEY_ID', 'ASC_ISSUER_ID']
    if any(not environment.get(key) for key in required):
        raise ValueError('Required private signing configuration is missing')
    if environment.get('IOS_USES_NON_EXEMPT_ENCRYPTION') not in ('true', 'false'):
        raise ValueError('App export-compliance declaration must be reviewed before upload')


def validate_profile(profile, team, now=None):
    now = now or datetime.now(timezone.utc)
    expiry = profile['ExpirationDate']
    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)
    if expiry <= now:
        raise ValueError('Provisioning profile expired')
    if team not in profile.get('TeamIdentifier', []):
        raise ValueError('Provisioning Team ID mismatch')
    prefixes = profile.get('ApplicationIdentifierPrefix', [])
    app_ids = [p + '.' + CONFIG['proposed_bundle_id'] for p in prefixes]
    entitlements = profile.get('Entitlements', {})
    if entitlements.get('application-identifier') not in app_ids:
        raise ValueError('Provisioning Bundle ID mismatch or wildcard profile')
    if profile.get('ProvisionedDevices') is not None or profile.get('ProvisionsAllDevices') or entitlements.get('get-task-allow'):
        raise ValueError('An App Store distribution profile is required')
    if not profile.get('DeveloperCertificates'):
        raise ValueError('Provisioning profile has no distribution certificate')
    return profile['UUID']
