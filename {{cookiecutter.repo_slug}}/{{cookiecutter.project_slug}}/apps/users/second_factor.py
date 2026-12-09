"""While somebody must have a second factor, their last one stays: allauth asks the MFA adapter before turning
TOTP off, but deletes passkeys without asking, so their input asks here too."""

from allauth.headless.mfa.inputs import DeleteWebAuthnInput
from allauth.mfa.adapter import get_adapter
from allauth.mfa.models import Authenticator
from django.db import transaction
from isik.django.apps.notifications.kinds import raise_notice

from apps.common.logging import MFA_RESET, audit
from apps.notifications.kinds import SECOND_FACTOR_RESET
from apps.users.second_factor_requirement import FACTORS, required_now


def keeps_a_second_factor(user, removing):
    """Whether removing `removing` leaves the second factor they must have, if they must have one now."""
    if not required_now(user):
        return True
    left = Authenticator.objects.filter(user=user, type__in=FACTORS).exclude(pk__in=[each.pk for each in removing])
    return left.exists()


class KeepingDeleteWebAuthnInput(DeleteWebAuthnInput):
    def clean(self):
        cleaned_data = super().clean()
        if not keeps_a_second_factor(self.user, cleaned_data.get("authenticators", [])):
            raise get_adapter().validation_error("cannot_delete_authenticator")
        return cleaned_data


@transaction.atomic
def reset_second_factor(person, *, staff):
    """Staff deleting every factor and recovery code `person` has, for somebody who lost theirs."""
    Authenticator.objects.filter(user=person).delete()
    audit(MFA_RESET, user=str(person.pk), staff=str(staff.pk))
    raise_notice(SECOND_FACTOR_RESET, snapshot={"user": str(person.pk)})
