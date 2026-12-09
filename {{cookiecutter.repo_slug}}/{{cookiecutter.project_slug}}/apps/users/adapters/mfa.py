from allauth.mfa.adapter import DefaultMFAAdapter
from django.conf import settings

from apps.users.second_factor import keeps_a_second_factor


class MFAAdapter(DefaultMFAAdapter):
    """allauth derives the passkey RP ID from auth.<domain>, which doesn't cover the frontend's bare domain."""

    def get_public_key_credential_rp_entity(self):
        return {"id": settings.PARENT_HOST, "name": self.get_totp_issuer()}

    def can_delete_authenticator(self, authenticator):
        return keeps_a_second_factor(authenticator.user, [authenticator])

    def is_mfa_enabled(self, user, types=None):
        # With MFA__ENABLED off nobody is asked for a factor, though the ones they set up are kept.
        return settings.MFA_ENABLED and super().is_mfa_enabled(user, types=types)
