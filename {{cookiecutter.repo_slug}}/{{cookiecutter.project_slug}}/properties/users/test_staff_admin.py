"""What staff do to people from the admin - grant and revoke features, force and release settings, revoke tokens -
whoever they name and whatever they send: refused where it should be, done where it may be, never a server error."""

import time
import uuid
from contextlib import nullcontext
from unittest.mock import patch

import pytest
from django.conf import settings as django_settings
from django.db import transaction
from django.test import override_settings
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.common.forcing import ForceRefused
from isik.django.apps.features import declarations
from isik.django.apps.permissions.rows import rows_named

from apps.common.links import api_path
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.tokens.models import PersonalAccessToken
{%- endif %}
from apps.users.models.user import User
from apps.users.permissions import Permission
from conftest import give_authentication_records


GRANTS = api_path("features:feature-grants-list")
SETTINGS = api_path("features:feature-settings-list")
FORCE = api_path("features:feature-settings-force")
RELEASE = api_path("features:feature-settings-release")


def _proved(client, person):
    # A proof is spent by each act it allows: every example proves afresh.
    session = client.session
    give_authentication_records(session, person, [{"method": "password", "at": time.time(), "reauthenticated": True}])
    session.save()


@pytest.fixture
def staff(client, db):
    person = User.objects.create_user(email="staff@example.test", username="staff", is_staff=True)
    person.user_permissions.add(*rows_named([str(Permission.FEATURES_GRANT_FEATURE)]))
    client.force_login(person)
    return client, person


@pytest.fixture
def bob(db):
    return User.objects.create_user(email="bob@example.test", username="bob")

{%- if cookiecutter.webhooks != "users" %}


# This project declares no feature of its own, and grants still ship: the property declares one to grant, before the
# test database's migrate syncs the declared features into rows.
declarations.declare_feature("trial", label="Trial")
{%- endif %}


FEATURES = st.sampled_from([*map(str, declarations.features), "no_such_feature"])
HOLDERS = st.sampled_from(["bob", "missing", "not-a-uuid"])


def _holder(which, bob):
    return {"bob": str(bob.pk), "missing": str(uuid.UUID(int=0)), "not-a-uuid": "nope"}[which]


@given(
    feature=FEATURES,
    holder=HOLDERS,
    until=st.none() | st.just("2099-01-01T00:00:00Z"),
    revoke=st.integers(min_value=0, max_value=2),
    staff_may_grant=st.booleans(),
)
@example(feature="no_such_feature", holder="bob", until=None, revoke=0, staff_may_grant=True)
@example(feature="no_such_feature", holder="missing", until=None, revoke=0, staff_may_grant=True)
@example(
    feature=str(next(iter(declarations.features), "")), holder="missing", until=None, revoke=0, staff_may_grant=True
)
@example(feature=str(next(iter(declarations.features), "")), holder="bob", until=None, revoke=2, staff_may_grant=True)
@example(feature=str(next(iter(declarations.features), "")), holder="bob", until=None, revoke=0, staff_may_grant=True)
@example(feature=str(next(iter(declarations.features), "")), holder="bob", until=None, revoke=0, staff_may_grant=False)
def test_a_grant_is_made_for_somebody_there_of_a_declared_feature_and_revoked_once(
    staff, bob, feature, holder, until, revoke, staff_may_grant
):
    client, person = staff
    isik = django_settings.ISIK
    features = {**isik["DJANGO"]["FEATURES"], "GRANT_SOURCES": ("trial",)}
    # Per example: a function's fixtures last across all of hypothesis's examples.
    sources = (
        nullcontext()
        if staff_may_grant
        else override_settings(ISIK={**isik, "DJANGO": {**isik["DJANGO"], "FEATURES": features}})
    )
    with transaction.atomic(), sources:
        _proved(client, person)
        made = client.post(
            GRANTS,
            {"holder": _holder(holder, bob), "feature": feature, "expires_at": until},
            content_type="application/json",
        )

        known = feature in declarations.features
        if holder == "not-a-uuid" or not known:
            assert made.status_code == 400
        elif holder == "missing":
            assert made.status_code == 404
        elif not staff_may_grant:
            assert (made.status_code, made.json()["code"]) == (400, "grant_refused")
        else:
            assert made.status_code == 201
            assert made.json()["source"] == "staff"
            assert client.get(GRANTS, {"holder": str(bob.pk)}).json()["count"] == 1
            declared = {row["name"]: row["holders"] for row in client.get(GRANTS + "declared/").json()}
            assert declared[feature] == 1
            # A second revoke finds it revoked already and leaves it so.
            for _ in range(revoke):
                _proved(client, person)
                gone = client.delete(api_path("features:feature-grants-detail", made.json()["id"]))
                assert gone.status_code == 204
            if revoke:
                assert client.get(GRANTS, {"holder": str(bob.pk), "status": "active"}).json()["count"] == 0
        transaction.set_rollback(True)


SETTING_NAMES = st.sampled_from([*declarations.settings, "no_such_setting"])
VALUES = st.one_of(st.booleans(), st.integers(min_value=-5, max_value=400), st.text(max_size=8), st.none())


@given(
    name=SETTING_NAMES,
    holder=HOLDERS,
    value=VALUES,
    reason=st.sampled_from(["", "Required for everybody on the billing team, by policy."]),
)
@example(
    name="two_factor_required",
    holder="bob",
    value=True,
    reason="Required for everybody on the billing team, by policy.",
)
@example(name="two_factor_required", holder="missing", value=True, reason="x")
@example(name="no_such_setting", holder="bob", value=True, reason="x")
@example(name="two_factor_required", holder="not-a-uuid", value=True, reason="x")
@example(name="two_factor_required", holder="bob", value="nonsense", reason="x")
def test_forcing_a_setting_holds_until_released_or_is_refused_for_why(staff, bob, name, holder, value, reason):
    client, person = staff
    with transaction.atomic():
        _proved(client, person)
        forced = client.post(
            FORCE,
            {"holder": _holder(holder, bob), "name": name, "value": value, "reason": reason},
            content_type="application/json",
        )

        assert forced.status_code in (200, 400, 404)
        # Checked in order: the request's own fields, then whom it names.
        if holder == "missing" and name in declarations.settings:
            assert forced.status_code == 404
        if forced.status_code == 200:
            row = next(row for row in forced.json() if row["name"] == name)
            assert (row["origin"], row["source"], row["reason"]) == ("forced", "staff", reason)
            _proved(client, person)
            released = client.post(RELEASE, {"holder": str(bob.pk), "name": name}, content_type="application/json")
            assert released.status_code == 200
            assert next(row for row in released.json() if row["name"] == name)["origin"] != "forced"
        transaction.set_rollback(True)


@given(holder=st.sampled_from(["bob", "missing", "not-a-uuid", ""]))
@example(holder="")
@example(holder="not-a-uuid")
def test_reading_somebody_s_settings_names_them_or_is_refused(staff, bob, holder):
    client, _person = staff

    response = client.get(SETTINGS, {"holder": _holder(holder, bob) if holder else ""})

    assert response.status_code == {"bob": 200, "missing": 404, "not-a-uuid": 400, "": 400}[holder]
    if response.status_code == 200:
        assert [row["name"] for row in response.json()] == list(declarations.settings)


@given(name=st.sampled_from([*declarations.settings, "no_such_setting"]), lifted=st.booleans())
@example(name="no_such_setting", lifted=True)
@example(name="two_factor_required", lifted=False)
def test_releasing_is_done_or_refused_for_why(staff, bob, name, lifted):
    client, person = staff
    refusing = patch(
        "apps.features.api.viewsets.feature_setting.release_setting",
        side_effect=ForceRefused("Only its source lifts it."),
    )
    with transaction.atomic(), refusing if not lifted else nullcontext():
        _proved(client, person)
        released = client.post(RELEASE, {"holder": str(bob.pk), "name": name}, content_type="application/json")

        if name not in declarations.settings:
            assert released.status_code == 400
        else:
            assert released.status_code == (200 if lifted else 400)
            if not lifted:
                assert released.json()["code"] == "release_refused"
        transaction.set_rollback(True)


SET_ACTIVE = api_path("users:people-activity-set-active")


# Each refusal on its own, pinned: yourself, and a superuser a non-superuser picks.
@example(people=[(False, True, True)], picks_self=True, is_active=False)
@example(people=[(True, True, True), (False, True, True)], picks_self=False, is_active=False)
@example(people=[(False, False, True), (False, True, False)], picks_self=False, is_active=True)
@given(
    # Per person: a superuser, active now, picked.
    people=st.lists(st.tuples(st.booleans(), st.booleans(), st.booleans()), max_size=4),
    picks_self=st.booleans(),
    is_active=st.booleans(),
)
def test_setting_people_active_changes_exactly_the_picked_or_nobody(staff, people, picks_self, is_active):
    client, person = staff
    with transaction.atomic():
        person.user_permissions.add(*rows_named([str(Permission.USERS_MANAGE_USER)]))
        made = [
            User.objects.create_user(email=f"p{at}@example.test", username=f"p{at}", is_superuser=su, is_active=on)
            for at, (su, on, _picked) in enumerate(people)
        ]
        picked = [each for each, (_su, _on, chosen) in zip(made, people) if chosen]
        ids = [str(each.pk) for each in picked] + ([str(person.pk)] if picks_self else [])
        before = dict(User.objects.values_list("pk", "is_active"))
        _proved(client, person)

        response = client.post(SET_ACTIVE, {"ids": ids, "is_active": is_active}, content_type="application/json")

        after = dict(User.objects.values_list("pk", "is_active"))
        if not ids or picks_self or any(each.is_superuser for each in picked):
            assert response.status_code == 400
            assert after == before
        else:
            assert response.status_code == 200
            assert sorted(row["id"] for row in response.json()) == sorted(ids)
            assert after == {**before, **{each.pk: is_active for each in picked}}
        transaction.set_rollback(True)
{%- if cookiecutter.personal_access_tokens != "excluded" %}


@given(enabled=st.booleans())
@example(enabled=False)
def test_staff_read_everybody_s_tokens_only_while_there_are_tokens(staff, settings, enabled):
    client, _person = staff
    settings.PERSONAL_ACCESS_TOKENS_ENABLED = enabled

    response = client.get(api_path("users:staff-personal-access-tokens-list"))

    assert response.status_code == (200 if enabled else 404)


REVOKE = api_path("users:staff-personal-access-tokens-revoke")


@example(owned=[("bob", True), ("carol", False)], missing=True)
@example(owned=[], missing=False)
@given(
    # Per token: whose it is, and whether it's picked.
    owned=st.lists(st.tuples(st.sampled_from(["bob", "carol"]), st.booleans()), max_size=5),
    missing=st.booleans(),
)
def test_revoking_tokens_removes_exactly_the_picked_ones(staff, bob, owned, missing):
    client, person = staff
    with transaction.atomic():
        person.user_permissions.add(*rows_named([str(Permission.USERS_MANAGE_USER)]))
        owners = {"bob": bob, "carol": User.objects.create_user(email="carol@example.test", username="carol")}
        tokens = [
            (PersonalAccessToken.objects.create(user=owners[who], name="ci", token_checksum=f"{index:064x}"), chosen)
            for index, (who, chosen) in enumerate(owned)
        ]
        # One already gone is left so.
        ids = [str(token.pk) for token, chosen in tokens if chosen] + ([str(uuid.UUID(int=0))] if missing else [])
        _proved(client, person)

        response = client.post(REVOKE, {"ids": ids}, content_type="application/json")

        assert response.status_code == (204 if ids else 400)
        kept = {token.pk for token, chosen in tokens if not chosen}
        assert set(PersonalAccessToken.objects.values_list("pk", flat=True)) == kept
        transaction.set_rollback(True)
{%- endif %}
