from allauth.mfa import app_settings
from allauth.mfa.adapter import get_adapter
from allauth.mfa.webauthn.internal import auth
from django.conf import settings
from fido2.rpid import verify_rp_id
from fido2.server import Fido2Server, reject_cross_origin
from fido2.webauthn import PublicKeyCredentialRpEntity


def get_server() -> Fido2Server:
    """allauth's own, with the mobile app's Android origins let in beside the site's."""
    rp = PublicKeyCredentialRpEntity(**get_adapter().get_public_key_credential_rp_entity())
    allowed = settings.MFA_WEBAUTHN_ANDROID_ORIGINS

    def verify_origin(origin: str) -> bool:
        return app_settings.WEBAUTHN_ALLOW_INSECURE_ORIGIN or origin in allowed or verify_rp_id(rp.id, origin)

    # Neither the site nor the app frames another's sign-in, so a cross-origin answer is refused.
    return Fido2Server(rp, verify_origin=verify_origin, verify_top_origin=reject_cross_origin)


def install():
    # shortcut: allauth has no seam for extra WebAuthn origins, so its module-level get_server is replaced; drop
    # this once allauth takes allowed origins itself.
    auth.get_server = get_server
