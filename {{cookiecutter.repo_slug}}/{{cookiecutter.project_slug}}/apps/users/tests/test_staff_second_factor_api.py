"""Whoever manages accounts reads somebody's second factor and resets it, after proving who they are."""

import pytest
from allauth.mfa.models import Authenticator
from django.contrib.auth.models import Permission as PermissionRow
from django.contrib.contenttypes.models import ContentType
from isik.django.apps.features.operations import set_setting

from apps.notifications.models import Notice
from apps.users.models.user import User
from apps.users.permissions import Permission
from apps.users.tests.conftest import PASSWORD


def _url(person):
    return f"/v0/users/{person.pk}/second-factor/"


def _refusal(message):
    return [{"message": message, "code": "invalid"}]


@pytest.fixture
def manager(signed_in):
    sentinel = ContentType.objects.get_for_model(PermissionRow)
    signed_in.user_permissions.add(
        *PermissionRow.objects.filter(content_type=sentinel, codename=Permission.USERS_MANAGE_USER)
    )
    return signed_in


@pytest.fixture
def bob(db):
    person = User.objects.create_user(username="bob", email="bob@example.test", password=PASSWORD)
    for kind in (Authenticator.Type.TOTP, Authenticator.Type.WEBAUTHN, Authenticator.Type.RECOVERY_CODES):
        Authenticator.objects.create(user=person, type=kind, data={})
    return person


@pytest.mark.django_db
def test_a_manager_reads_whether_somebody_has_one_and_must(client, manager, bob):
    set_setting(bob, "two_factor_required", True)

    response = client.get(_url(bob))

    assert response.status_code == 200
    assert response.json() == {"required": True, "required_from": None, "reason": "setting", "has": True}


@pytest.mark.django_db
def test_somebody_who_does_not_manage_accounts_reads_nothing(client, signed_in, bob):
    assert client.get(_url(bob)).status_code == 403


@pytest.mark.django_db
def test_resetting_asks_for_proof_first(client, manager, bob):
    response = client.delete(_url(bob))

    assert response.status_code == 403
    assert response["X-Reauthentication-Required"] == "1"
    assert Authenticator.objects.filter(user=bob).count() == 3


@pytest.mark.django_db
def test_a_reset_deletes_every_factor_is_audited_and_tells_them(client, manager, headless, bob, audited):
    headless.prove()

    response = client.delete(_url(bob))

    assert response.status_code == 200
    assert response.json()["has"] is False
    assert not Authenticator.objects.filter(user=bob).exists()
    assert ("mfa.reset", str(bob.pk), str(manager.pk)) in [
        (line["event"], line.get("user"), line.get("staff")) for line in audited
    ]
    assert Notice.objects.filter(kind__name="second_factor_reset", snapshot__user=str(bob.pk)).exists()


@pytest.mark.django_db
def test_nobody_resets_their_own(client, manager, headless):
    headless.prove()

    response = client.delete(_url(manager))

    assert (response.status_code, response.json()) == (
        400,
        _refusal("Somebody else resets your two-factor authentication."),
    )


@pytest.mark.django_db
def test_only_a_superuser_resets_a_superusers(client, manager, headless, bob):
    bob.is_superuser = True
    bob.save()
    headless.prove()

    refused = client.delete(_url(bob))
    assert (refused.status_code, refused.json()) == (
        400,
        _refusal("Only a superuser resets a superuser's two-factor authentication."),
    )
    assert Authenticator.objects.filter(user=bob).count() == 3
    manager.is_superuser = True
    manager.save()
    assert client.delete(_url(bob)).status_code == 200


def _reset_all(client, *people):
    return client.post(
        "/v0/users/reset-second-factors/", {"ids": [str(person.pk) for person in people]}, "application/json"
    )


@pytest.fixture
def carol(db):
    person = User.objects.create_user(username="carol", email="carol@example.test", password=PASSWORD)
    Authenticator.objects.create(user=person, type=Authenticator.Type.TOTP, data={})
    return person


@pytest.mark.django_db
def test_resetting_several_asks_for_proof_first(client, manager, bob):
    response = _reset_all(client, bob)

    assert response.status_code == 403
    assert response["X-Reauthentication-Required"] == "1"
    assert Authenticator.objects.filter(user=bob).count() == 3


@pytest.mark.django_db
def test_resetting_several_needs_managing_accounts(client, signed_in, headless, bob):
    headless.prove()

    assert _reset_all(client, bob).status_code == 403
    assert Authenticator.objects.filter(user=bob).count() == 3


@pytest.mark.django_db
def test_resetting_several_resets_each_as_one_would(client, manager, headless, bob, carol, audited):
    headless.prove()

    assert _reset_all(client, bob, carol).status_code == 204

    assert not Authenticator.objects.filter(user__in=[bob, carol]).exists()
    reset = {line.get("user") for line in audited if line["event"] == "mfa.reset"}
    assert reset == {str(bob.pk), str(carol.pk)}
    assert Notice.objects.filter(kind__name="second_factor_reset").count() == 2


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("whose", "message"),
    [
        ("own", "Somebody else resets your two-factor authentication."),
        ("superuser", "Only a superuser resets a superuser's two-factor authentication."),
    ],
)
def test_one_refused_among_several_resets_none(client, manager, headless, bob, carol, whose, message):
    if whose == "superuser":
        User.objects.filter(pk=carol.pk).update(is_superuser=True, is_staff=True)
    refused = manager if whose == "own" else carol

    response = _reset_all(client, bob, refused)

    assert (response.status_code, response.json()) == (400, _refusal(message))
    assert Authenticator.objects.filter(user=bob).count() == 3


@pytest.mark.django_db
def test_resetting_nobody_is_a_bad_request(client, manager, headless):
    headless.prove()

    response = client.post("/v0/users/reset-second-factors/", {"ids": []}, "application/json")

    assert response.status_code == 400
    assert "ids" in response.json()
