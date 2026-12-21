import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from isik.django.apps.features import declarations
from isik.django.apps.features.bases import GrantStatus
from isik.django.apps.features.operations import grant
from isik.django.apps.features.resolution import has_feature
from isik.django.apps.permissions.rows import rows_named

from apps.common.links import api_path
from apps.features.models import Feature, FeatureGrant
from apps.users.models.user import User
from apps.users.permissions import Permission


LIST = api_path("features:feature-grants-list")
DECLARED = api_path("features:feature-grants-declared")


def _feature():
    return str(next(iter(declarations.features)))
{%- if cookiecutter.webhooks != "users" %}


@pytest.fixture(autouse=True)
def a_declared_feature(monkeypatch, db):
    # This project declares no feature of its own, and grants still ship: these tests declare one for themselves,
    # with the row a migrate would have made for it.
    monkeypatch.setitem(declarations.features, "trial", declarations.FeatureName("trial", label="Trial"))
    Feature.objects.get_or_create(name="trial")
{%- endif %}


@pytest.fixture
def bob(db):
    return User.objects.create_user(username="bob", email="bob@example.test", password="x")


@pytest.fixture
def granter(signed_in, headless):
    signed_in.user_permissions.add(*rows_named([str(Permission.FEATURES_GRANT_FEATURE)]))
    headless.prove()
    return signed_in


def test_staff_read_everybody_s_grants_and_the_declared_features(client, signed_in, bob, monkeypatch):
    signed_in.is_staff = True
    signed_in.save()
    grant(bob, _feature(), source="trial")
    # Held twice over is still one holder.
    grant(bob, _feature(), source="staff")
    # Declared bare: its name stands in for the label, and nobody holds it.
    monkeypatch.setitem(declarations.features, "bare", declarations.FeatureName("bare"))

    grants = client.get(LIST, {"holder": str(bob.pk)}).json()["results"]
    declared = {row["name"]: row for row in client.get(DECLARED).json()}

    assert [(row["feature"], row["holder_email"], row["source"], row["status"]) for row in grants] == [
        (_feature(), "bob@example.test", "staff", "active"),
        (_feature(), "bob@example.test", "trial", "active"),
    ]
    named = declarations.features[_feature()]
    assert declared[_feature()] == {
        "name": _feature(),
        "label": str(named.label),
        "description": str(named.description or ""),
        "holders": 1,
    }
    assert declared["bare"] == {"name": "bare", "label": "bare", "description": "", "holders": 0}


def test_the_grants_narrow_to_one_feature(client, signed_in, bob, monkeypatch):
    signed_in.is_staff = True
    signed_in.save()
    monkeypatch.setitem(declarations.features, "extra", declarations.FeatureName("extra"))
    Feature.objects.get_or_create(name="extra")
    grant(bob, _feature(), source="staff")
    grant(bob, "extra", source="staff")

    grants = client.get(LIST, {"feature__name": "extra"}).json()["results"]

    assert [row["feature"] for row in grants] == ["extra"]


def test_listing_grants_asks_the_same_of_the_database_however_many_there_are(client, signed_in, bob):
    signed_in.is_staff = True
    signed_in.save()
    grant(bob, _feature(), source="trial")
    # The first request also loads the session.
    client.get(LIST)

    with CaptureQueriesContext(connection) as one:
        client.get(LIST)
    for number in range(3):
        other = User.objects.create_user(username=f"other{number}", email=f"other{number}@example.test", password="x")
        grant(other, _feature(), source="trial")
    with CaptureQueriesContext(connection) as four:
        client.get(LIST)

    assert len(four) == len(one)


def test_somebody_not_staff_reads_none(client, signed_in):
    assert client.get(LIST).status_code == 403


def test_the_permission_s_holder_grants_from_staff_and_revokes_after_proving(client, granter, headless, bob):
    grant(bob, _feature(), source="trial", reference="ticket-7")
    grant(bob, _feature(), source="staff", reference="ticket-8")
    made = client.post(
        LIST,
        {"holder": str(bob.pk), "feature": _feature(), "reference": "ticket-7", "expires_at": "2999-01-01T00:00:00Z"},
        content_type="application/json",
    )

    assert made.status_code == 201
    assert (made.json()["source"], made.json()["reference"], made.json()["expires_at"]) == (
        "staff",
        "ticket-7",
        "2999-01-01T00:00:00Z",
    )
    bob.refresh_from_db()
    assert has_feature(bob, _feature())

    headless.prove()
    gone = client.delete(api_path("features:feature-grants-detail", made.json()["id"]))

    assert gone.status_code == 204
    # Only that grant ends: the same feature from another source, or under another reference, stands.
    assert sorted(FeatureGrant.objects.values_list("source", "reference", "status")) == [
        ("staff", "ticket-7", GrantStatus.REVOKED),
        ("staff", "ticket-8", GrantStatus.ACTIVE),
        ("trial", "ticket-7", GrantStatus.ACTIVE),
    ]
    # A grant revoked already is left as it is.
    headless.prove()
    assert client.delete(api_path("features:feature-grants-detail", made.json()["id"])).status_code == 204


def test_granting_needs_a_proof(client, signed_in, bob):
    signed_in.user_permissions.add(*rows_named([str(Permission.FEATURES_GRANT_FEATURE)]))

    response = client.post(LIST, {"holder": str(bob.pk), "feature": _feature()}, content_type="application/json")

    assert response.status_code == 403
    assert response["X-Reauthentication-Required"] == "1"


def test_staff_without_the_permission_grant_nothing(client, signed_in, headless, bob):
    signed_in.is_staff = True
    signed_in.save()
    headless.prove()

    response = client.post(LIST, {"holder": str(bob.pk), "feature": _feature()}, content_type="application/json")

    assert response.status_code == 403


@pytest.mark.parametrize(
    ("data", "field", "message"),
    [
        ({"feature": "no_such_feature"}, "feature", "No feature by that name is declared."),
        ({"holder": "not-a-uuid"}, "holder", "Must be a valid UUID."),
    ],
)
def test_an_unknown_feature_or_account_is_refused(client, granter, bob, data, field, message):
    response = client.post(
        LIST, {"holder": str(bob.pk), "feature": _feature(), **data}, content_type="application/json"
    )

    assert response.status_code == 400
    assert response.json()[field] == [{"message": message, "code": "invalid"}]


def test_a_grant_isik_refuses_says_why(client, granter, bob, monkeypatch, settings):
    monkeypatch.setitem(settings.ISIK["DJANGO"]["FEATURES"], "GRANT_SOURCES", ("trial",))

    response = client.post(LIST, {"holder": str(bob.pk), "feature": _feature()}, content_type="application/json")

    assert response.status_code == 400
    assert response.json() == {"detail": "staff isn't one of GRANT_SOURCES.", "code": "grant_refused"}


def test_granting_to_an_account_that_isn_t_there_is_not_found(client, granter):
    response = client.post(
        LIST,
        {"holder": "00000000-0000-0000-0000-000000000000", "feature": _feature()},
        content_type="application/json",
    )

    assert response.status_code == 404
