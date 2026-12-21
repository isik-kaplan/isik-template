"""Withdrawing several invitations, or revoking several join links, at once: exactly the picked ones go, or, one
refused, none does; any already gone are left so."""

import time
import uuid
from datetime import timedelta

import pytest
from django.db import transaction
from django.test import Client
from django.utils import timezone
from hypothesis import example, given
from hypothesis import strategies as st

from apps.common.links import api_path
from apps.invitations.models import DirectInvitation, PublicInvitation
from apps.invitations.services import issue_direct_invitation
from apps.invitations.tokens import mint
from apps.users.models.user import User
from conftest import give_authentication_records


@pytest.fixture
def boss(db):
    return User.objects.create_user(email="boss@example.test", username="boss", is_staff=True, is_superuser=True)


def _proven(user):
    client = Client()
    client.force_login(user)
    session = client.session
    give_authentication_records(session, user, [{"method": "password", "at": time.time(), "reauthenticated": True}])
    session.save()
    return client


# Per invitation: answered already, picked.
@example(invitations=[(False, True), (True, True)], gone=False)
@example(invitations=[(False, True), (False, False)], gone=True)
@example(invitations=[], gone=False)
@given(invitations=st.lists(st.tuples(st.booleans(), st.booleans()), max_size=4), gone=st.booleans())
def test_withdrawing_picked_invitations_withdraws_exactly_them_or_none(boss, invitations, gone):
    with transaction.atomic():
        made = []
        for at, (answered, _picked) in enumerate(invitations):
            invitation = issue_direct_invitation(email=f"i{at}@example.test", issued_by=boss)[0]
            if answered:
                DirectInvitation.objects.filter(pk=invitation.pk).update(status=DirectInvitation.Status.DECLINED)
            made.append(invitation)
        picked = [each for each, (_answered, chosen) in zip(made, invitations) if chosen]
        ids = [str(each.pk) for each in picked] + ([str(uuid.uuid4())] if gone else [])

        response = _proven(boss).post(
            api_path("invitations:invitations-withdraw"), {"ids": ids}, content_type="application/json"
        )

        left = set(DirectInvitation.objects.values_list("pk", flat=True))
        if not ids or any(answered for (answered, chosen) in invitations if chosen):
            assert response.status_code == 400
            assert left == {each.pk for each in made}
        else:
            assert response.status_code == 204
            assert left == {each.pk for each in made if each not in picked}
        transaction.set_rollback(True)


# Per link: revoked already, picked.
@example(links=[(True, True), (False, False)], gone=True)
@example(links=[], gone=False)
@given(links=st.lists(st.tuples(st.booleans(), st.booleans()), max_size=4), gone=st.booleans())
def test_revoking_picked_join_links_shuts_exactly_them(boss, links, gone):
    with transaction.atomic():
        made = []
        for at, (revoked, _picked) in enumerate(links):
            token, token_hash = mint()
            made.append(
                PublicInvitation.objects.create(
                    token_hash=token_hash,
                    token=token,
                    issued_by=boss,
                    label=f"l{at}",
                    is_revoked=revoked,
                    expires_at=timezone.now() + timedelta(days=1),
                )
            )
        picked = [each for each, (_revoked, chosen) in zip(made, links) if chosen]
        ids = [str(each.pk) for each in picked] + ([str(uuid.uuid4())] if gone else [])

        response = _proven(boss).post(
            api_path("invitations:join-links-revoke-many"), {"ids": ids}, content_type="application/json"
        )

        shut = dict(PublicInvitation.objects.values_list("pk", "is_revoked"))
        if not ids:
            assert response.status_code == 400
            assert shut == {each.pk: revoked for each, (revoked, _picked) in zip(made, links)}
        else:
            assert response.status_code == 204
            assert shut == {each.pk: revoked or each in picked for each, (revoked, _picked) in zip(made, links)}
        transaction.set_rollback(True)
