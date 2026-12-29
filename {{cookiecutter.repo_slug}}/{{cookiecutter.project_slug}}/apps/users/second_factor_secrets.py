"""The secrets behind authenticator apps and recovery codes, enciphered in allauth's table by the MFA adapter. Those
stored before there was a key are enciphered after the next `migrate`."""

from allauth.mfa.models import Authenticator
from allauth.mfa.utils import encrypt
from django.apps import apps
from django.conf import settings
from django.core.checks import Tags, Warning, register
from django.db import transaction
from django.db.models import Q
from django.db.models.signals import post_migrate

from apps.common.fields.encrypted import PREFIX


# Where each type keeps its own, in `data`.
SECRETS = {Authenticator.Type.TOTP: "secret", Authenticator.Type.RECOVERY_CODES: "seed"}


def encipher_stored(**kwargs):
    if not settings.CREDENTIAL_KEY:
        return
    with transaction.atomic():
        for kind, name in SECRETS.items():
            in_the_clear = Q(**{"data__has_key": name}) & ~Q(**{f"data__{name}__startswith": PREFIX})
            # Locked, as using a recovery code writes the whole of `data` back.
            for factor in Authenticator.objects.select_for_update().filter(in_the_clear, type=kind):
                factor.data[name] = encrypt(factor.data[name])
                factor.save()


post_migrate.connect(encipher_stored, sender=apps.get_app_config("users"), dispatch_uid="users_encipher_second_factors")


@register(Tags.security, deploy=True)
def second_factors_have_a_key(app_configs, **kwargs):
    if not settings.MFA_ENABLED or settings.CREDENTIAL_KEY:
        return []
    return [
        Warning(
            "CREDENTIAL_KEY is unset, so the secrets behind authenticator apps and recovery codes are stored in the "
            "clear.",
            hint="Set it to a Fernet key and keep it: what it enciphers can't be read without it.",
            id="users.W103",
        )
    ]
