from dataclasses import replace

import pytest
from isik.django.apps.features import declarations
from isik.django.apps.permissions.rows import rows_named

from apps.common.links import api_path
from apps.users.models.user import User
from apps.users.permissions import Permission


LIST = api_path("features:feature-settings-list")
FORCE = api_path("features:feature-settings-force")
RELEASE = api_path("features:feature-settings-release")
NAME = "two_factor_required"


@pytest.fixture
def bob(db):
    return User.objects.create_user(username="bob", email="bob@example.test", password="x")


@pytest.fixture
def forcer(signed_in, headless):
    signed_in.user_permissions.add(*rows_named([str(Permission.FEATURES_GRANT_FEATURE)]))
    headless.prove()
    return signed_in


def _row(rows, name=NAME):
    return next(row for row in rows if row["name"] == name)


def test_staff_read_somebody_s_settings_as_they_stand(client, signed_in, bob):
    signed_in.is_staff = True
    signed_in.save()

    rows = client.get(LIST, {"holder": str(bob.pk)}).json()

    assert [row["name"] for row in rows] == list(declarations.settings)
    assert _row(rows) == {
        "name": NAME,
        "label": "Require two-factor sign-in",
        "description": str(declarations.settings[NAME].description),
        "value": False,
        "origin": "default",
        "source": None,
        "reason": None,
    }


def test_a_setting_declared_bare_is_named_for_its_label(client, signed_in, bob, monkeypatch):
    signed_in.is_staff = True
    signed_in.save()
    monkeypatch.setitem(declarations.settings, NAME, replace(declarations.settings[NAME], label=None, description=None))

    row = _row(client.get(LIST, {"holder": str(bob.pk)}).json())

    assert (row["label"], row["description"]) == (NAME, "")


@pytest.mark.parametrize(("holder", "message"), [(None, "Name the account."), ("not-a-uuid", "Not an account's id.")])
def test_reading_needs_an_account_s_id(client, signed_in, holder, message):
    signed_in.is_staff = True
    signed_in.save()

    response = client.get(LIST, {} if holder is None else {"holder": holder})

    assert response.status_code == 400
    assert response.json() == {"holder": [{"message": message, "code": "invalid"}]}


def test_forcing_shows_the_reason_and_releasing_gives_their_own_back(client, forcer, headless, bob):
    forced = client.post(
        FORCE,
        {"holder": str(bob.pk), "name": NAME, "value": True, "reason": "Required for admins of the billing team."},
        content_type="application/json",
    )

    assert forced.status_code == 200
    assert _row(forced.json()) | {"label": None, "description": None} == {
        "name": NAME,
        "label": None,
        "description": None,
        "value": True,
        "origin": "forced",
        "source": "staff",
        "reason": "Required for admins of the billing team.",
    }

    headless.prove()
    released = client.post(RELEASE, {"holder": str(bob.pk), "name": NAME}, content_type="application/json")

    assert released.status_code == 200
    assert _row(released.json())["origin"] == "default"


def test_a_force_isik_refuses_says_why(client, forcer, bob):
    response = client.post(
        FORCE,
        {"holder": str(bob.pk), "name": NAME, "value": "nonsense", "reason": "x" * 40},
        content_type="application/json",
    )

    assert response.status_code == 400
    assert response.json() == {"detail": "“nonsense” value must be either True or False.", "code": "force_refused"}


def test_a_release_isik_refuses_says_why(client, forcer, bob, monkeypatch):
    from isik.django.apps.common.forcing import ForceRefused

    def refuse(*args, **kwargs):
        raise ForceRefused("Only its source lifts it.")

    monkeypatch.setattr("apps.features.api.viewsets.feature_setting.release_setting", refuse)

    response = client.post(RELEASE, {"holder": str(bob.pk), "name": NAME}, content_type="application/json")

    assert response.status_code == 400
    assert response.json() == {"detail": "Only its source lifts it.", "code": "release_refused"}


@pytest.mark.parametrize("url", [FORCE, RELEASE])
def test_an_unknown_setting_is_refused(client, forcer, bob, url):
    response = client.post(url, {"holder": str(bob.pk), "name": "nope", "value": 1}, content_type="application/json")

    assert response.status_code == 400
    assert response.json()["name"] == [{"message": "No setting by that name is declared.", "code": "invalid"}]


def test_forcing_needs_a_proof_and_the_permission(client, signed_in, headless, bob):
    signed_in.is_staff = True
    signed_in.save()
    headless.prove()

    response = client.post(FORCE, {"holder": str(bob.pk), "name": NAME, "value": True}, content_type="application/json")

    assert response.status_code == 403
