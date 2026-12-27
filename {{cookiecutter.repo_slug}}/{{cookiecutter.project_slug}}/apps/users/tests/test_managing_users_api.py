import datetime

import pytest
from allauth.account.models import EmailAddress
from django.contrib.auth.models import Permission as PermissionRow
from django.contrib.contenttypes.models import ContentType
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.common.links import api_path
{%- if cookiecutter.legal_documents != "excluded" %}
from apps.documents.models.acceptance import Acceptance
from apps.documents.tests.conftest import published
{%- endif %}
from apps.users.models.group import Group
from apps.users.models.user import User
from apps.users.permissions import Permission
from conftest import versioned


MANAGE = str(Permission.USERS_MANAGE_USER)
GRANT = str(Permission.USERS_GRANT_RIGHTS)


def _detail(user):
    return api_path("users:users-detail", user.pk)


def _grant(user, *names):
    sentinel = ContentType.objects.get_for_model(PermissionRow)
    user.user_permissions.add(*PermissionRow.objects.filter(content_type=sentinel, codename__in=names))


def _grant_group(group, *names):
    sentinel = ContentType.objects.get_for_model(PermissionRow)
    group.permissions.add(*PermissionRow.objects.filter(content_type=sentinel, codename__in=names))


@pytest.fixture
def bob(db):
    return User.objects.create_user(username="bob", email="bob@example.test")


@pytest.fixture
def manager(signed_in, headless):
    _grant(signed_in, MANAGE)
    headless.prove()
    return signed_in


@pytest.fixture
def granter(signed_in, headless):
    signed_in.is_staff = True
    signed_in.save()
    _grant(signed_in, GRANT)
    headless.prove()
    return signed_in


def _patch(client, user, data):
    return client.patch(_detail(user), data, content_type="application/json", headers=versioned(user))


@pytest.mark.django_db
def test_an_account_is_shown_with_its_rank_and_what_it_was_granted(client, manager, bob):
    _grant(bob, MANAGE)

    body = client.get(_detail(bob)).json()

    assert body["is_active"] is True
    assert body["is_staff"] is False
    assert body["is_superuser"] is False
    assert body["permissions"] == [MANAGE]
    assert body["last_login"] is None


@pytest.mark.django_db
def test_a_superuser_is_shown_with_what_they_were_granted_not_everything_they_hold(client, manager, bob):
    bob.is_superuser = True
    bob.save()

    assert client.get(_detail(bob)).json()["permissions"] == []


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("primary", "verified", "confirmed"), [(True, True, True), (True, False, False), (False, True, False)]
)
def test_an_account_says_whether_its_own_address_is_confirmed(client, manager, bob, primary, verified, confirmed):
    assert client.get(_detail(bob)).json()["email_confirmed"] is False
    EmailAddress.objects.create(user=bob, email="other@example.test", primary=primary, verified=verified)

    assert client.get(_detail(bob)).json()["email_confirmed"] is confirmed


@pytest.mark.django_db
def test_an_account_says_its_language_when_it_was_used_and_how_its_age_stands(client, manager, bob):
    day = datetime.date(2026, 1, 2)
    kept = {
        "language": "en",
        "last_used_on": day,
        "age_checked_on": day,
        "age_checked_against": 16,
        "age_asked_from": None,
    }
    User.objects.filter(pk=bob.pk).update(**kept)

    body = client.get(_detail(bob)).json()

    assert {name: body[name] for name in kept} == {**kept, "last_used_on": "2026-01-02", "age_checked_on": "2026-01-02"}


@pytest.mark.django_db
def test_listing_more_people_asks_no_more_queries(client, manager, bob, django_assert_max_num_queries):
    with django_assert_max_num_queries(100) as few:
        client.get(api_path("users:users-list"))
    for at in range(5):
        user = User.objects.create_user(email=f"p{at}@example.test")
        EmailAddress.objects.create(user=user, email=user.email, primary=True, verified=True)

    with django_assert_max_num_queries(len(few.captured_queries)):
        client.get(api_path("users:users-list"))
{%- if cookiecutter.phone != "excluded" %}


@pytest.mark.django_db
def test_an_account_shows_its_number_is_found_by_it_and_keeps_it(client, manager, bob):
    User.objects.filter(pk=bob.pk).update(phone="+4915112345678", phone_verified=True)
    User.objects.create_user(username="carol", email="carol@example.test", phone="+14155550177")

    found = client.get(api_path("users:users-list"), {"search": "+49 1511 2345678"}).json()["results"]

    assert [(row["username"], row["phone"], row["phone_verified"]) for row in found] == [
        ("bob", "+4915112345678", True)
    ]
    bob.refresh_from_db()
    assert _patch(client, bob, {"phone": "+14155550188", "phone_verified": False}).status_code == 200
    bob.refresh_from_db()
    assert (bob.phone, bob.phone_verified) == ("+4915112345678", True)
{%- endif %}


@pytest.mark.django_db
def test_the_people_list_can_be_searched_and_narrowed(client, manager, bob):
    User.objects.create_user(username="carol", email="carol@example.test", is_active=False)

    found = client.get(api_path("users:users-list"), {"search": "bob"}).json()["results"]
    inactive = client.get(api_path("users:users-list"), {"is_active": "false"}).json()["results"]

    assert [row["username"] for row in found] == ["bob"]
    assert [row["username"] for row in inactive] == ["carol"]


@pytest.mark.django_db
def test_somebody_holding_the_permission_deactivates_an_account(client, manager, bob):
    response = _patch(client, bob, {"is_active": False})

    assert response.status_code == 200
    bob.refresh_from_db()
    assert bob.is_active is False


@pytest.mark.django_db
def test_somebody_without_it_changes_nobody(client, signed_in, headless, bob):
    signed_in.is_staff = True
    signed_in.save()
    headless.prove()

    response = _patch(client, bob, {"is_active": False})

    assert response.status_code == 403
    assert response.json()["detail"] == "You cannot manage other people's accounts."


@pytest.mark.django_db
def test_changing_somebody_needs_a_proof(client, signed_in, bob):
    _grant(signed_in, MANAGE)

    response = _patch(client, bob, {"is_active": False})

    assert response.status_code == 403
    assert response["X-Reauthentication-Required"] == "1"


@pytest.mark.django_db
def test_nobody_changes_their_own_access(client, granter):
    response = _patch(client, granter, {"is_superuser": True})

    assert response.status_code == 400
    assert response.json() == {
        "non_field_errors": [{"message": "Somebody else changes what you may do.", "code": "invalid"}]
    }


@pytest.mark.django_db
def test_only_a_superuser_changes_a_superuser(client, manager, bob):
    bob.is_superuser = True
    bob.save()

    response = _patch(client, bob, {"is_active": False})

    assert response.status_code == 400
    assert response.json() == {
        "non_field_errors": [{"message": "Only a superuser changes a superuser's account.", "code": "invalid"}]
    }


@pytest.mark.django_db
def test_a_superuser_changes_another(client, signed_in, headless, bob):
    signed_in.is_superuser = True
    signed_in.save()
    headless.prove()
    bob.is_superuser = True
    bob.save()

    assert _patch(client, bob, {"is_superuser": False}).status_code == 200


@pytest.mark.django_db
def test_managing_people_is_not_granting_them_anything(client, manager, bob):
    response = _patch(client, bob, {"permissions": [MANAGE]})

    assert response.status_code == 403
    assert response.json()["detail"] == "You cannot change what other people may do."


@pytest.mark.django_db
def test_somebody_who_may_grant_hands_on_what_they_hold(client, granter, bob):
    response = _patch(client, bob, {"permissions": [MANAGE]})

    assert response.status_code == 200
    assert response.json()["permissions"] == [MANAGE]
    assert User.objects.get(pk=bob.pk).has_perm(MANAGE)


@pytest.mark.django_db
def test_the_grant_permission_goes_only_to_staff(client, granter, bob):
    refused = _patch(client, bob, {"permissions": [GRANT]})
    granted = _patch(client, bob, {"is_staff": True, "permissions": [GRANT]})

    assert refused.json() == {
        "permissions": [{"message": "Changing what people may do takes effect for staff only.", "code": "invalid"}]
    }
    assert granted.status_code == 200


@pytest.mark.django_db
def test_taking_a_permission_away_is_not_a_grant(client, manager, bob):
    _grant(bob, MANAGE)

    response = _patch(client, bob, {"permissions": []})

    assert response.status_code == 200
    assert not User.objects.get(pk=bob.pk).has_perm(MANAGE)


@pytest.mark.django_db
def test_a_permission_nobody_declared_is_refused(client, granter, bob):
    response = _patch(client, bob, {"permissions": ["users:delete:everything"]})

    assert response.status_code == 400
    assert "permissions" in response.json()


@pytest.mark.django_db
def test_who_somebody_is_stays_theirs_to_change(client, granter, bob):
    _patch(client, bob, {"username": "robert", "email": "robert@example.test", "first_name": "Rob"})

    bob.refresh_from_db()
    assert (bob.username, bob.email, bob.first_name) == ("bob", "bob@example.test", "")


@pytest.mark.django_db
def test_a_person_sees_their_own_rank_and_permissions_and_cannot_change_them(client, signed_in):
    _grant(signed_in, GRANT)

    body = client.patch(
        api_path("users:users-me"),
        {"is_superuser": True},
        content_type="application/json",
        headers=versioned(signed_in),
    ).json()

    assert body["is_superuser"] is False
    assert body["permissions"] == [GRANT, MANAGE]


@pytest.mark.django_db
def test_every_permission_there_is_to_grant_is_listed_with_what_it_does(client, signed_in):
    response = client.get(api_path("users:users-permissions"))

    assert response.json() == [
{%- if cookiecutter.__attachments != "excluded" %}
        {
            "name": "attachments:manage:attachment",
            "label": "Upload, rename, move and delete the images in the attachment libraries",
            "delegatable": False,
            "requires": [],
        },
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
        {
            "name": "billing:retry:store_event",
            "label": "Retry a store event that failed",
            "delegatable": False,
            "requires": ["billing:view:store_event"],
        },
        {
            "name": "billing:view:store_event",
            "label": "See what the stores sent about people's purchases",
            "delegatable": False,
            "requires": [],
        },
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
        {
            "name": "documents:manage:legal",
            "label": "Draft, publish and delete versions of the legal documents",
            "delegatable": False,
            "requires": [],
        },
{%- endif %}
        {
            "name": "features:grant:feature",
            "label": "Grant and revoke people's features, and force their settings",
            "delegatable": False,
            "requires": [],
        },
{%- if cookiecutter.invitations != "excluded" %}
        {
            "name": "invitations:issue:invitation",
            "label": "Invite people by email, and withdraw their invitations",
            "delegatable": True,
            "requires": [],
        },
        {
            "name": "invitations:issue:public_invitation",
            "label": "Make, change and revoke join links",
            "delegatable": False,
            "requires": [],
        },
{%- endif %}
        {
            "name": "notifications:force:one_off_notice",
            "label": "Send one-off notices to people who turned them off",
            "delegatable": False,
            "requires": ["notifications:send:one_off_notice"],
        },
        {
            "name": "notifications:manage:notice_policy",
            "label": "Change who gets each kind of notification, and where",
            "delegatable": False,
            "requires": [],
        },
{%- if cookiecutter.webhooks == "staff" %}
        {
            "name": "notifications:manage:webhook_endpoint",
            "label": "Register, change and retry the deployment's webhook endpoints",
            "delegatable": False,
            "requires": [],
        },
{%- endif %}
        {
            "name": "notifications:send:one_off_notice",
            "label": "Write one-off notices and send them to people",
            "delegatable": False,
            "requires": ["users:manage:user"],
        },
        {
            "name": "scheduling:manage:scheduled_task",
            "label": "Pause, resume and run the scheduled tasks",
            "delegatable": False,
            "requires": [],
        },
        {
            "name": "tasks:manage:task",
            "label": "Stop background tasks, and choose which runs and files are kept",
            "delegatable": False,
            "requires": ["tasks:view:task_run"],
        },
        {
            "name": "tasks:view:task_run",
            "label": "See what ran in the background, and who started it",
            "delegatable": False,
            "requires": [],
        },
        {
            "name": "users:delete:user",
            "label": "Delete other people's accounts",
            "delegatable": False,
            "requires": [MANAGE],
        },
{%- if cookiecutter.people_export != "excluded" %}
        {
            "name": "users:export:people",
            "label": "Export people as a spreadsheet",
            "delegatable": False,
            "requires": [],
        },
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
        {
            "name": "users:export:user",
            "label": "Have a copy of somebody's data prepared for them",
            "delegatable": False,
            "requires": [MANAGE],
        },
{%- endif %}
        {
            "name": GRANT,
            "label": "Change what other people may do",
            "delegatable": True,
            "requires": [MANAGE],
        },
{%- if cookiecutter.impersonation != "excluded" %}
        {
            "name": "users:impersonate:user",
            "label": "Sign in as another person, for support",
            "delegatable": False,
            "requires": [],
        },
{%- endif %}
        {
            "name": "users:manage:site_settings",
            "label": "Change who may sign in",
            "delegatable": False,
            "requires": [],
        },
        {
            "name": MANAGE,
            "label": "See everybody's account, and activate or deactivate them",
            "delegatable": True,
            "requires": [],
        },
    ]


@pytest.mark.django_db
@pytest.mark.parametrize("rank", ["is_staff", "is_superuser"])
def test_raising_somebodys_rank_is_a_grant(client, manager, bob, rank):
    response = _patch(client, bob, {rank: True})

    assert response.status_code == 403
    assert response.json()["detail"] == "You cannot change what other people may do."


@pytest.mark.django_db
def test_keeping_somebody_staff_who_already_is_grants_nothing(client, manager, bob):
    bob.is_staff = True
    bob.save()

    assert _patch(client, bob, {"is_staff": True}).status_code == 200


@pytest.mark.django_db
def test_lowering_somebodys_rank_is_not_a_grant(client, manager, bob):
    bob.is_staff = True
    bob.save()

    assert _patch(client, bob, {"is_staff": False}).status_code == 200
    assert not User.objects.get(pk=bob.pk).is_staff


@pytest.mark.django_db
def test_only_a_superuser_makes_a_superuser(client, granter, bob):
    response = _patch(client, bob, {"is_superuser": True})

    assert response.json() == {
        "is_superuser": [{"message": "You cannot make somebody a superuser.", "code": "invalid"}]
    }


@pytest.mark.django_db
def test_somebody_already_staff_may_be_given_the_grant_permission_on_its_own(client, granter, bob):
    bob.is_staff = True
    bob.save()

    response = _patch(client, bob, {"permissions": [GRANT]})

    assert response.status_code == 200
    assert response.json()["permissions"] == [GRANT]


@pytest.mark.django_db
def test_a_grant_names_the_declared_permission_and_no_namesake(client, granter, bob):
    """A row of the same codename under another content type is not it."""
    PermissionRow.objects.create(
        content_type=ContentType.objects.get_for_model(User), codename=MANAGE, name="A namesake"
    )

    response = _patch(client, bob, {"permissions": [MANAGE]})

    assert response.json()["permissions"] == [MANAGE]


@pytest.mark.django_db
def test_an_account_is_shown_with_its_groups(client, manager, bob):
    ops = Group.objects.create(name="ops")
    bob.groups.add(ops)

    assert client.get(_detail(bob)).json()["groups"] == [str(ops.pk)]


@pytest.mark.django_db
def test_putting_somebody_in_a_group_that_gives_nothing_is_no_grant(client, manager, bob):
    ops = Group.objects.create(name="ops")

    response = _patch(client, bob, {"groups": [str(ops.pk)]})

    assert response.status_code == 200
    assert list(bob.groups.all()) == [ops]


@pytest.mark.django_db
def test_putting_somebody_in_a_group_grants_whatever_it_gives(client, manager, bob):
    ops = Group.objects.create(name="ops")
    _grant_group(ops, MANAGE)

    response = _patch(client, bob, {"groups": [str(ops.pk)]})

    assert response.status_code == 403
    assert not bob.groups.exists()


@pytest.mark.django_db
def test_somebody_who_may_grant_puts_people_in_groups_giving_what_they_hold(client, granter, bob):
    ops = Group.objects.create(name="ops")
    _grant_group(ops, MANAGE)

    response = _patch(client, bob, {"groups": [str(ops.pk)]})

    assert response.status_code == 200
    assert User.objects.get(pk=bob.pk).has_perm(MANAGE)


@pytest.mark.django_db
def test_taking_somebody_out_of_a_group_is_not_a_grant(client, manager, bob):
    ops = Group.objects.create(name="ops")
    _grant_group(ops, MANAGE)
    bob.groups.add(ops)

    response = _patch(client, bob, {"groups": []})

    assert response.status_code == 200
    assert not bob.groups.exists()

{%- if cookiecutter.legal_documents != "excluded" %}


@pytest.mark.django_db
def test_an_account_is_shown_with_the_documents_it_agreed_to(client, manager, bob):
    text = published().texts.get()
    acceptance = Acceptance.objects.create(user=bob, text=text)

    body = client.get(_detail(bob)).json()

    assert body["acceptances"] == [
        {
            "document": "terms-of-service",
            "label": "1",
            "language": "en",
            "accepted_at": acceptance.accepted_at.isoformat().replace("+00:00", "Z"),
        }
    ]
{%- endif %}


@pytest.mark.django_db
def test_listing_people_asks_the_same_whatever_their_number(client, manager):
    """Each row's grants and groups come in one query for the page, not one per row."""

    def queries():
        with CaptureQueriesContext(connection) as captured:
            client.get(api_path("users:users-list"))
        return len(captured)

    def person(name):
        user = User.objects.create_user(username=name, email=f"{name}@example.test")
        _grant(user, MANAGE)
        user.groups.add(Group.objects.create(name=name))

    person("first")
    once = queries()
    person("second")
    person("third")

    assert queries() == once


SET_ACTIVE = api_path("users:people-activity-set-active")


@pytest.mark.django_db
def test_somebody_holding_the_permission_deactivates_several_at_once(client, manager, bob):
    carol = User.objects.create_user(username="carol", email="carol@example.test", password="x")

    response = client.post(
        SET_ACTIVE, {"ids": [str(bob.pk), str(carol.pk)], "is_active": False}, content_type="application/json"
    )

    assert response.status_code == 200
    assert sorted(row["email"] for row in response.json()) == ["bob@example.test", "carol@example.test"]
    assert not User.objects.filter(pk__in=[bob.pk, carol.pk], is_active=True).exists()


@pytest.mark.django_db
def test_setting_activity_names_at_least_one_person(client, manager, bob):
    response = client.post(SET_ACTIVE, {"ids": [], "is_active": False}, content_type="application/json")

    assert (response.status_code, response.json()) == (
        400,
        {"ids": [{"message": "Ensure this field has at least 1 elements.", "code": "min_length"}]},
    )
    assert User.objects.get(pk=bob.pk).is_active


@pytest.mark.django_db
def test_one_refused_leaves_every_picked_one_as_it_was(client, manager, bob):
    response = client.post(
        SET_ACTIVE, {"ids": [str(bob.pk), str(manager.pk)], "is_active": False}, content_type="application/json"
    )

    assert response.status_code == 400
    assert User.objects.filter(pk__in=[bob.pk, manager.pk], is_active=True).count() == 2
