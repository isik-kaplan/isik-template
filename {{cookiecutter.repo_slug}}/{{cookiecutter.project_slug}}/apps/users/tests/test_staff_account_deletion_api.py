"""Whoever holds users:delete:user deletes somebody else's account at once, after proving who they are."""

import uuid

import pytest
from django.conf import settings
from django.contrib.auth.models import Permission as PermissionRow
from django.contrib.contenttypes.models import ContentType

{% if cookiecutter.personal_access_tokens != "excluded" %}from apps.tokens.models import PersonalAccessToken
{% endif %}from apps.users.deletion import DELETION_BACKENDS
from apps.users.models.user import User
from apps.users.permissions import Permission
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.users.personal_access_tokens import make_token
{%- endif %}
from apps.users.tests.conftest import PASSWORD


ACCOUNTS = settings.ISIK["DJANGO"]["ACCOUNTS"]


def _url(person):
    return f"/v0/users/{person.pk}/account/"


def _deleting_by(settings, mode):
    accounts = {**ACCOUNTS, "DELETION_BACKEND": DELETION_BACKENDS[mode]}
    settings.ISIK = {**settings.ISIK, "DJANGO": {**settings.ISIK["DJANGO"], "ACCOUNTS": accounts}}


def _grant(user, *names):
    sentinel = ContentType.objects.get_for_model(PermissionRow)
    user.user_permissions.add(*PermissionRow.objects.filter(content_type=sentinel, codename__in=names))


@pytest.fixture
def deleter(signed_in):
    _grant(signed_in, Permission.USERS_DELETE_USER)
    return signed_in


@pytest.fixture
def bob(db):
    return User.objects.create_user(username="bob", email="bob@example.test", password=PASSWORD)


@pytest.mark.django_db
def test_somebody_who_manages_accounts_but_may_not_delete_them_is_refused(client, signed_in, headless, bob):
    _grant(signed_in, Permission.USERS_MANAGE_USER)
    headless.prove()

    assert client.delete(_url(bob)).status_code == 403
    assert User.objects.filter(pk=bob.pk).exists()


@pytest.mark.django_db
def test_deleting_asks_for_proof_first(client, deleter, bob):
    response = client.delete(_url(bob))

    assert response.status_code == 403
    assert response["X-Reauthentication-Required"] == "1"
    assert User.objects.filter(pk=bob.pk).exists()


@pytest.mark.django_db
def test_erasing_takes_the_account_at_once_and_is_audited(client, settings, deleter, headless, bob, audited):
    _deleting_by(settings, "erase")
    headless.prove()

    response = client.delete(_url(bob))

    assert response.status_code == 204
    assert not User.objects.filter(pk=bob.pk).exists()
    lines = [(line["event"], line.get("user"), line.get("staff")) for line in audited]
    assert ("accounts.deleted_by_staff", str(bob.pk), str(deleter.pk)) in lines
    assert ("accounts.deleted", str(bob.pk), None) in lines


@pytest.mark.django_db
def test_anonymizing_leaves_a_tombstone_whose_history_names_who_deleted_it(client, settings, deleter, headless, bob):
    _deleting_by(settings, "anonymize")
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    make_token(user=bob, scopes=[], name="laptop")
{%- endif %}
    headless.prove()

    assert client.delete(_url(bob)).status_code == 204

    tombstone = User.objects.get(pk=bob.pk)
    assert (tombstone.email, tombstone.is_active) == (f"deleted-{bob.pk}@example.invalid", False)
    assert tombstone.deletes_at is None
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    assert not PersonalAccessToken.objects.filter(user=bob).exists()
{%- endif %}
    event = User.pgh_event_model.objects.filter(pgh_obj=tombstone, pgh_label="update").latest("pgh_id")
    assert str(event.pgh_context.metadata["user"]) == str(deleter.pk)

{%- if cookiecutter.personal_access_tokens != "excluded" %}


class _KeepsEverything:
    def delete(self, user):
        pass


@pytest.mark.django_db
def test_a_deletion_backend_of_your_own_still_finds_the_tokens_gone(client, settings, deleter, headless, bob):
    accounts = {**ACCOUNTS, "DELETION_BACKEND": _KeepsEverything}
    settings.ISIK = {**settings.ISIK, "DJANGO": {**settings.ISIK["DJANGO"], "ACCOUNTS": accounts}}
    make_token(user=bob, scopes=[], name="laptop")
    headless.prove()

    assert client.delete(_url(bob)).status_code == 204
    assert not PersonalAccessToken.objects.filter(user=bob).exists()
{%- endif %}


@pytest.mark.django_db
def test_nobody_deletes_their_own_this_way(client, deleter, headless):
    headless.prove()

    response = client.delete(_url(deleter))

    assert (response.status_code, response.json()) == (
        400,
        [{"message": "You delete your own account from your profile.", "code": "invalid"}],
    )
    assert User.objects.filter(pk=deleter.pk).exists()


@pytest.mark.django_db
def test_only_a_superuser_deletes_a_superusers(client, deleter, headless, bob):
    User.objects.filter(pk=bob.pk).update(is_superuser=True, is_staff=True)
    headless.prove()

    response = client.delete(_url(bob))

    assert (response.status_code, response.json()) == (
        400,
        [{"message": "Only a superuser deletes a superuser's account.", "code": "invalid"}],
    )
    assert User.objects.filter(pk=bob.pk).exists()
    User.objects.filter(pk=deleter.pk).update(is_superuser=True)
    assert client.delete(_url(bob)).status_code == 204


@pytest.mark.django_db
def test_somebody_who_is_not_there_is_not_found(client, deleter, headless):
    headless.prove()

    assert client.delete(f"/v0/users/{uuid.uuid4()}/account/").status_code == 404


@pytest.mark.django_db
def test_switching_self_deletion_off_leaves_staff_deleting(client, deleter, headless, bob, self_deletion_off):
    headless.prove()

    assert client.delete(_url(bob)).status_code == 204


def _delete_all(client, *people):
    return client.post("/v0/users/delete-accounts/", {"ids": [str(person.pk) for person in people]}, "application/json")


@pytest.fixture
def carol(db):
    return User.objects.create_user(username="carol", email="carol@example.test", password=PASSWORD)


@pytest.mark.django_db
def test_deleting_several_asks_for_proof_first(client, deleter, bob):
    response = _delete_all(client, bob)

    assert response.status_code == 403
    assert response["X-Reauthentication-Required"] == "1"
    assert User.objects.filter(pk=bob.pk).exists()


@pytest.mark.django_db
def test_deleting_several_needs_the_permission(client, signed_in, headless, bob):
    _grant(signed_in, Permission.USERS_MANAGE_USER)
    headless.prove()

    assert _delete_all(client, bob).status_code == 403
    assert User.objects.filter(pk=bob.pk).exists()


@pytest.mark.django_db
def test_deleting_several_deletes_each_as_one_would_and_skips_the_gone(
    client, settings, deleter, headless, bob, carol, audited
):
    _deleting_by(settings, "erase")
    headless.prove()
    gone = User(pk=uuid.uuid4())

    assert _delete_all(client, bob, carol, gone).status_code == 204

    assert not User.objects.filter(pk__in=[bob.pk, carol.pk]).exists()
    staff = {line.get("user") for line in audited if line["event"] == "accounts.deleted_by_staff"}
    assert staff == {str(bob.pk), str(carol.pk)}


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("whose", "message"),
    [
        ("own", "You delete your own account from your profile."),
        ("superuser", "Only a superuser deletes a superuser's account."),
    ],
)
def test_one_refused_among_several_deletes_none(client, deleter, headless, bob, carol, whose, message):
    if whose == "superuser":
        User.objects.filter(pk=carol.pk).update(is_superuser=True, is_staff=True)
    refused = deleter if whose == "own" else carol

    response = _delete_all(client, bob, refused)

    # Refused before any proof is asked for.
    assert (response.status_code, response.json()) == (400, [{"message": message, "code": "invalid"}])
    assert User.objects.filter(pk__in=[bob.pk, carol.pk, deleter.pk]).count() == 3


@pytest.mark.django_db
def test_a_superuser_deletes_several_superusers(client, settings, deleter, headless, bob):
    _deleting_by(settings, "erase")
    User.objects.filter(pk__in=[bob.pk, deleter.pk]).update(is_superuser=True, is_staff=True)
    headless.prove()

    assert _delete_all(client, bob).status_code == 204
    assert not User.objects.filter(pk=bob.pk).exists()


@pytest.mark.django_db
def test_deleting_nobody_is_a_bad_request(client, deleter, headless):
    headless.prove()

    response = client.post("/v0/users/delete-accounts/", {"ids": []}, "application/json")

    assert response.status_code == 400
    assert "ids" in response.json()
