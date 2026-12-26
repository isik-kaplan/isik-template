import pytest
from django.conf import settings
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.users.models.site_settings import SiteSettings
from apps.users.models.user import User
from conftest import versioned


# The test client's Host matches no host() pattern, so these paths fall back to the api host's urlconf.


@pytest.mark.django_db
@pytest.mark.parametrize("path", ["/v0/users/", "/v0/users/{id}/"])
def test_nobody_signed_out_reads_any_account(client, path):
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")

    response = client.get(path.format(id=user.id))

    assert response.status_code == 403


@pytest.mark.django_db
def test_the_list_shows_somebody_signed_in_only_themselves(client):
    alice = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    User.objects.create_user(username="mallory", email="mallory@example.test", password="x")
    client.force_login(alice)

    response = client.get("/v0/users/")

    assert response.status_code == 200
    assert [account["id"] for account in response.json()["results"]] == [str(alice.id)]


@pytest.mark.django_db
def test_somebody_signed_in_reads_their_own_account(client):
    alice = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    client.force_login(alice)

    response = client.get(f"/v0/users/{alice.id}/")

    assert response.status_code == 200
    assert response.json()["email"] == "alice@example.test"


@pytest.mark.django_db
def test_somebody_elses_account_is_not_found(client):
    alice = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    mallory = User.objects.create_user(username="mallory", email="mallory@example.test", password="x")
    client.force_login(mallory)

    response = client.get(f"/v0/users/{alice.id}/")

    assert response.status_code == 404


@pytest.mark.django_db
def test_staff_list_and_read_every_account(client):
    alice = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    staff = User.objects.create_user(username="staff", email="staff@example.test", password="x", is_staff=True)
    client.force_login(staff)

    listed = client.get("/v0/users/")
    read = client.get(f"/v0/users/{alice.id}/")

    assert {account["id"] for account in listed.json()["results"]} == {str(alice.id), str(staff.id)}
    assert read.status_code == 200


@pytest.mark.django_db
def test_creating_a_user_requires_write_permission(client):
    response = client.post("/v0/users/", {"username": "bob", "email": "bob@example.test", "password": "x"})
    assert response.status_code in (401, 403)


@pytest.mark.django_db
def test_me_requires_authentication(client):
    response = client.get("/v0/users/me/")
    assert response.status_code in (401, 403)


@pytest.mark.django_db
def test_me_returns_the_logged_in_user(client):
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    client.force_login(user)
    response = client.get("/v0/users/me/")
    assert response.status_code == 200
    assert response.json()["username"] == "alice"
    assert set(response.json()) == {
        "id",
        "username",
        "email",
        "first_name",
        "last_name",
        "language",
        "is_staff",
        "is_superuser",
        "permissions",
        "second_factor",
        "self_deletion",
{%- if cookiecutter.profile_photo != "excluded" %}
        "photo",
        "photos_on",
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
        "offline_days",
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
        "applications_on",
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
        "impersonated_by",
{%- endif %}
        "created_at",
        "updated_at",
    }


@pytest.mark.django_db
def test_me_says_what_the_site_has_on_for_them_now(client, settings):
    client.force_login(User.objects.create_user(username="alice", email="alice@example.test"))
    settings.ACCOUNT_SELF_DELETION = "site"
{%- if cookiecutter.oauth_provider != "excluded" %}
    settings.OAUTH_PROVIDER_MODE = "site"
    SiteSettings.objects.create(self_deletion=False, oauth_provider_mode="approval")
{%- else %}
    SiteSettings.objects.create(self_deletion=False)
{%- endif %}

    me = client.get("/v0/users/me/").json()

    assert me["self_deletion"] is False
{%- if cookiecutter.oauth_provider != "excluded" %}
    assert me["applications_on"] is True


@pytest.mark.django_db
def test_me_has_no_applications_while_the_provider_is_off(client, settings):
    client.force_login(User.objects.create_user(username="alice", email="alice@example.test"))
    settings.OAUTH_PROVIDER_MODE = "off"

    assert client.get("/v0/users/me/").json()["applications_on"] is False
{%- endif %}


@pytest.mark.django_db
def test_reading_me_writes_nothing(client):
    """A read routed down the write path still answers 200, so only the absent write tells them apart."""
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    client.force_login(user)

    with CaptureQueriesContext(connection) as queries:
        response = client.get("/v0/users/me/", {"language": "tr"})

    assert response.status_code == 200
    assert not [query for query in queries if query["sql"].lstrip().upper().startswith("UPDATE")]


@pytest.mark.django_db
def test_patching_me_requires_authentication(client):
    response = client.patch("/v0/users/me/", {"language": "tr"}, content_type="application/json")
    assert response.status_code in (401, 403)


@pytest.mark.django_db
def test_a_user_can_set_their_own_language_preference(client, a_second_language):
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    client.force_login(user)

    response = client.patch(
        "/v0/users/me/", {"language": "tr"}, content_type="application/json", headers=versioned(user)
    )

    assert response.status_code == 200
    assert response.json()["language"] == "tr"
    user.refresh_from_db()
    assert user.language == "tr"


@pytest.mark.django_db
def test_a_language_shipped_but_not_offered_is_refused(client, a_second_language, settings):
    settings.OFFERED_LANGUAGES = ["en"]
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    client.force_login(user)

    response = client.patch(
        "/v0/users/me/", {"language": "tr"}, content_type="application/json", headers=versioned(user)
    )

    assert response.status_code == 400
    assert response.json()["language"] == [{"message": "That language is not offered here.", "code": "invalid_choice"}]


@pytest.mark.django_db
def test_patching_me_with_an_unsupported_language_is_rejected(client):
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    client.force_login(user)

    response = client.patch(
        "/v0/users/me/", {"language": "xx"}, content_type="application/json", headers=versioned(user)
    )

    assert response.status_code == 400
    user.refresh_from_db()
    assert user.language == ""


@pytest.mark.django_db
def test_patching_me_cannot_change_username_or_email(client):
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    client.force_login(user)

    response = client.patch(
        "/v0/users/me/",
        {"username": "mallory", "email": "mallory@example.test"},
        content_type="application/json",
        headers=versioned(user),
    )

    assert response.status_code == 200
    user.refresh_from_db()
    assert user.username == "alice"
    assert user.email == "alice@example.test"


@pytest.mark.django_db
def test_a_users_history_records_its_creation(client):
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    client.force_login(user)

    response = client.get(f"/v0/users/{user.id}/history/?action=insert")

    assert response.status_code == 200
    (event,) = response.json()["results"]
    assert event["action"] == "insert"
    assert event["username"] == "alice"


@pytest.mark.django_db
def test_a_users_history_lists_a_hidden_change_without_its_values(client):
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    user.first_name = "Alice"
    user.is_staff = True
    user.set_password("y")
    user.save()
    client.force_login(user)

    response = client.get(f"/v0/users/{user.id}/history/?action=update")

    (event,) = response.json()["results"]
    assert event["changes"]["first_name"] == ["", "Alice"]
    assert event["changes"]["is_staff"] == [False, True]
    assert event["changes"]["password"] == [None, None]
    assert "password" not in event


@pytest.mark.django_db
def test_signing_in_leaves_no_trace_in_the_history(client):
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    client.force_login(user)
    client.force_login(user)

    user.refresh_from_db()
    assert user.last_login is not None
    assert client.get(f"/v0/users/{user.id}/history/?action=update").json()["results"] == []


@pytest.mark.django_db
def test_a_password_change_is_recorded_but_never_served(client):
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    user.set_password("a-new-password")
    user.save()
    client.force_login(user)

    response = client.get(f"/v0/users/{user.id}/history/")
    update = next(event for event in response.json()["results"] if "password" in event["changes"])
    assert "password" not in update
    assert update["changes"]["password"] == [None, None]


@pytest.mark.django_db
@pytest.mark.parametrize("path", ["/v0/users/{id}/history/", "/v0/users/history/"])
def test_nobody_signed_out_reads_any_history(client, path):
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")

    response = client.get(path.format(id=user.id))

    assert response.status_code == 403


@pytest.mark.django_db
def test_somebody_elses_history_is_not_found(client):
    alice = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    mallory = User.objects.create_user(username="mallory", email="mallory@example.test", password="x")
    client.force_login(mallory)

    response = client.get(f"/v0/users/{alice.id}/history/")

    assert response.status_code == 404


@pytest.mark.django_db
def test_staff_read_anybodys_history(client):
    alice = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    staff = User.objects.create_user(username="staff", email="staff@example.test", password="x", is_staff=True)
    client.force_login(staff)

    response = client.get(f"/v0/users/{alice.id}/history/")

    assert response.status_code == 200
    assert [event["username"] for event in response.json()["results"]] == ["alice"]


@pytest.mark.django_db
def test_the_cross_user_history_shows_somebody_signed_in_only_their_own(client):
    alice = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    User.objects.create_user(username="mallory", email="mallory@example.test", password="x")
    client.force_login(alice)

    response = client.get("/v0/users/history/")

    assert response.status_code == 200
    assert {event["id"] for event in response.json()["results"]} == {str(alice.id)}


@pytest.mark.django_db
def test_staff_read_the_cross_user_history(client):
    superuser = User.objects.create_user(username="root", email="root@example.test", password="x", is_staff=True)
    User.objects.create_user(username="alice", email="alice@example.test", password="x")
    client.force_login(superuser)

    response = client.get("/v0/users/history/")

    assert response.status_code == 200
    assert response.json()["count"] >= 2


@pytest.mark.django_db
def test_the_cross_user_history_filters_by_actor(client):
    # HistoryMixin's default actor filter would 400 on a UUID.
    host = f"auth.{settings.PARENT_HOST}"
    superuser = User.objects.create_superuser(username="root", email="root@example.test", password="x")
    alice = User.objects.create_user(username="alice", email="alice@example.test", password="old-password")
    client.force_login(alice)
    client.get("/v0/browser/auth/session", HTTP_HOST=host)  # primes the csrftoken cookie
    client.post(
        "/v0/browser/account/password/change",
        data={"current_password": "old-password", "new_password": "a-new-password"},
        content_type="application/json",
        HTTP_HOST=host,
        HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value,
    )
    client.force_login(superuser)

    response = client.get(f"/v0/users/history/?actor={alice.id}")

    assert response.status_code == 200
    results = response.json()["results"]
    assert results and all(event["actor_id"] == str(alice.id) for event in results)
    assert any(event["action"] == "update" for event in results)
