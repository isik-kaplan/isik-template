from allauth.mfa.adapter import DefaultMFAAdapter
from django.conf import settings

from apps.common.fields.encrypted import decipher, encipher
from apps.users.second_factor import keeps_a_second_factor


class MFAAdapter(DefaultMFAAdapter):
    """allauth derives the passkey RP ID from auth.<domain>, which doesn't cover the frontend's bare domain."""

    def get_public_key_credential_rp_entity(self):
        return {"id": settings.PARENT_HOST, "name": self.get_totp_issuer()}

    def can_delete_authenticator(self, authenticator):
        return keeps_a_second_factor(authenticator.user, [authenticator])

    def encrypt(self, text):
        # In the clear without a key, or nobody could set one up; users.W103 stops a deploy like that.
        return encipher(text) if settings.CREDENTIAL_KEY else text

    def decrypt(self, encrypted_text):
        return decipher(encrypted_text)

    def is_mfa_enabled(self, user, types=None):
        # With MFA__ENABLED off nobody is asked for a factor, though the ones they set up are kept.
        return settings.MFA_ENABLED and super().is_mfa_enabled(user, types=types)
