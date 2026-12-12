import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from isik.django.apps.permissions.rows import rows_named

from apps.common.links import api_path
from apps.tokens.models import PersonalAccessToken
from apps.users.models.user import User
from apps.users.permissions import Permission


LIST = api_path("users:staff-personal-access-tokens-list")


@pytest.fixture
def token(db):
    bob = User.objects.create_user(username="bob", email="bob@example.test", password="x")
    return PersonalAccessToken.objects.create(user=bob, name="ci", token_checksum="0" * 64)


def test_staff_read_everybody_s_tokens_with_whose_they_are(client, signed_in, token):
    signed_in.is_staff = True
    signed_in.save()

    (row,) = client.get(LIST).json()["results"]

    assert (row["owner"], row["name"], row["scopes"]) == ("bob@example.test", "ci", [])


def test_the_list_answers_in_the_format_its_suffix_names_and_in_no_other(client, signed_in, token):
    signed_in.is_staff = True
    signed_in.save()

    assert client.get(api_path("users:staff-personal-access-tokens-list", format="json")).status_code == 200
    assert client.get(api_path("users:staff-personal-access-tokens-list", format="xml")).status_code == 404


def test_listing_tokens_asks_the_same_whatever_their_number(client, signed_in, token):
    """Each row's owner and scopes come with the page, not one query per row."""
    signed_in.is_staff = True
    signed_in.save()

    def queries():
        # The first request also reads what the rest find cached.
        client.get(LIST)
        with CaptureQueriesContext(connection) as captured:
            client.get(LIST)
        return len(captured)

    def another(name):
        owner = User.objects.create_user(username=name, email=f"{name}@example.test", password="x")
        PersonalAccessToken.objects.create(user=owner, name=name, token_checksum=name[0] * 64)

    once = queries()
    another("carol")
    another("dave")

    assert queries() == once


def test_whoever_manages_accounts_revokes_one_after_proving(client, signed_in, headless, token):
    signed_in.user_permissions.add(*rows_named([str(Permission.USERS_MANAGE_USER)]))
    headless.prove()

    assert client.delete(api_path("users:staff-personal-access-tokens-detail", token.pk)).status_code == 204
    assert not PersonalAccessToken.objects.exists()


def test_staff_alone_revoke_nothing(client, signed_in, headless, token):
    signed_in.is_staff = True
    signed_in.save()
    headless.prove()

    assert client.delete(api_path("users:staff-personal-access-tokens-detail", token.pk)).status_code == 403


def test_nobody_reads_them_while_tokens_are_off(client, signed_in, personal_access_tokens_off):
    signed_in.is_staff = True
    signed_in.save()

    assert client.get(LIST).status_code == 404


def test_whoever_manages_accounts_revokes_several_at_once(client, signed_in, headless, token):
    signed_in.user_permissions.add(*rows_named([str(Permission.USERS_MANAGE_USER)]))
    other = PersonalAccessToken.objects.create(user=token.user, name="deploy", token_checksum="1" * 64)
    headless.prove()

    revoked = client.post(
        api_path("users:staff-personal-access-tokens-revoke"),
        {"ids": [str(token.pk), str(other.pk)]},
        content_type="application/json",
    )

    assert revoked.status_code == 204
    assert not PersonalAccessToken.objects.exists()


def test_revoking_names_at_least_one_token(client, signed_in, headless, token):
    signed_in.user_permissions.add(*rows_named([str(Permission.USERS_MANAGE_USER)]))
    headless.prove()

    response = client.post(
        api_path("users:staff-personal-access-tokens-revoke"), {"ids": []}, content_type="application/json"
    )

    assert (response.status_code, response.json()) == (
        400,
        {"ids": [{"message": "Ensure this field has at least 1 elements.", "code": "min_length"}]},
    )
    assert PersonalAccessToken.objects.exists()
