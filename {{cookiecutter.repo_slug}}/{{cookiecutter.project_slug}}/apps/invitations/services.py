"""Issuing, accepting and declining invitations.

An invitation carries only what its issuer may grant, asked again at acceptance so a demotion in between counts.
"""

from allauth.account.models import EmailAddress
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import APIException

from apps.invitations.models import DirectInvitation, PublicInvitation, PublicInvitationRedemption
from apps.invitations.tokens import mint
from apps.users.granting import refuse_a_grant_beyond_the_giver, refuse_a_grant_that_can_never_apply
from apps.users.models.group_permission import GroupPermission
from apps.users.models.user import User


class InvitationError(Exception):
    """Why an invitation can't be issued; the message is for the issuer."""


ALREADY_HERE = _("Somebody with that address already has an account.")


def granted_by(*, permissions, groups):
    """Every permission name accepting would give, the groups' included."""
    given = GroupPermission.objects.filter(group__in=groups).values_list("permission__codename", flat=True)
    return {str(permission.codename) for permission in permissions} | set(given)


def refuse_beyond_the_issuer(issuer, *, is_staff, is_superuser, permissions, groups):
    """The giver rule, as granting it outright would apply it."""
    refuse_a_grant_beyond_the_giver(
        issuer,
        raising_is_staff=is_staff,
        raising_is_superuser=is_superuser,
        permissions=granted_by(permissions=permissions, groups=groups),
    )


def carries_rights(invitation):
    return (
        invitation.grants_is_staff
        or invitation.grants_is_superuser
        or invitation.grants_permissions.exists()
        or invitation.grants_groups.exists()
    )


def issuer_may_still_grant(invitation):
    """Whether its issuer could hand over what it carries today; one carrying nothing needs nobody."""
    if not carries_rights(invitation):
        return True
    issuer = invitation.issued_by
    if issuer is None or not issuer.is_active:
        return False
    try:
        refuse_beyond_the_issuer(
            issuer,
            is_staff=invitation.grants_is_staff,
            is_superuser=invitation.grants_is_superuser,
            permissions=list(invitation.grants_permissions.all()),
            groups=list(invitation.grants_groups.all()),
        )
    except APIException:
        return False
    return True


def somebody_holds(email):
    """Whether an account already answers to the address: they are promoted, not invited."""
    return (
        EmailAddress.objects.filter(email__iexact=email).exists() or User.objects.filter(email__iexact=email).exists()
    )


@transaction.atomic
def issue_direct_invitation(
    *,
    email,
    issued_by,
    is_staff=False,
    is_superuser=False,
    permissions=(),
    groups=(),
    expires_at=None,
    strict_to_email=True,
):
    """Mints one, returning it with its token: the only moment the token exists."""
    if somebody_holds(email):
        raise InvitationError(ALREADY_HERE)
    refuse_beyond_the_issuer(
        issued_by, is_staff=is_staff, is_superuser=is_superuser, permissions=permissions, groups=groups
    )
    refuse_a_grant_that_can_never_apply(is_staff, [permission.codename for permission in permissions])
    token, token_hash = mint()
    invitation = DirectInvitation.objects.create(
        email=email,
        token_hash=token_hash,
        expires_at=expires_at,
        strict_to_email=strict_to_email,
        grants_is_staff=is_staff,
        grants_is_superuser=is_superuser,
        issued_by=issued_by,
    )
    invitation.grants_permissions.set(permissions)
    invitation.grants_groups.set(groups)
    return invitation, token


def is_open(invitation):
    """Whether it still lets somebody in. A join link's limits are enforced again by its trigger, under a lock."""
    now = timezone.now()
    if invitation.expires_at is not None and invitation.expires_at <= now:
        return False
    if isinstance(invitation, PublicInvitation):
        uses = invitation.redemptions.count()
        return not invitation.is_revoked and (invitation.max_uses is None or uses < invitation.max_uses)
    return invitation.status == DirectInvitation.Status.PENDING and issuer_may_still_grant(invitation)


def addresses_of(user):
    held = {address.lower() for address in EmailAddress.objects.filter(user=user).values_list("email", flat=True)}
    return held | ({user.email.lower()} if user.email else set())


def meant_for(invitation, addresses):
    """Whether somebody signing up with these addresses may use it."""
    if not isinstance(invitation, DirectInvitation) or not invitation.strict_to_email:
        return True
    return invitation.email.lower() in {address.lower() for address in addresses}


@transaction.atomic
def accept_direct_invitation(invitation, user):
    """Widens what the new account may do and spends the invitation, in the signup's transaction."""
    user.is_staff = user.is_staff or invitation.grants_is_staff
    user.is_superuser = user.is_superuser or invitation.grants_is_superuser
    user.save()
    user.user_permissions.add(*invitation.grants_permissions.all())
    user.groups.add(*invitation.grants_groups.all())
    invitation.status = DirectInvitation.Status.ACCEPTED
    invitation.accepted_by = user
    invitation.save()


def decline_direct_invitation(invitation):
    invitation.status = DirectInvitation.Status.DECLINED
    invitation.save()


def redeem_public_invitation(invitation, user):
    """A link grants nothing, so this only records the use; its trigger refuses one past its limits."""
    PublicInvitationRedemption.objects.create(invitation=invitation, user=user)
