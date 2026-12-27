"""A refusal says what would lift it: the permissions wanted, or a code of its own, and only to whom it is any use."""

import pytest
from django.urls import URLPattern, get_resolver
from isik.django.apps.permissions.rows import rows_named
from isik.django.drf.permissions import Guard, ReadOnly
from rest_framework.permissions import AllowAny, IsAuthenticated

from apps.common import openapi
from apps.common.links import api_path
from apps.features.api.permissions.offered_or_staff import OfferedOrStaff
from apps.users.models.user import User
from apps.users.permissions import Permission


# Reading alone is all some views have, and a feature not offered is answered as missing rather than refused.
SAY_NOTHING = (IsAuthenticated, AllowAny, ReadOnly, OfferedOrStaff)
GROUPS = api_path("users:groups-list")
GRANT = {"name": "users:grant:rights", "title": Permission.USERS_GRANT_RIGHTS.label}


def _refused(client, person, method="post", path=GROUPS):
    client.force_login(person)
    response = getattr(client, method)(path, {"name": "Editors"}, content_type="application/json")
    assert response.status_code == 403
    return response.json()


@pytest.mark.django_db
class TestWhoIsTold:
    def test_staff_are_told_which_permission_they_lack(self, client):
        staff = User.objects.create_user(email="staff@example.test", is_staff=True)

        assert _refused(client, staff) == {
            "detail": "You cannot change groups.",
            "code": "may_not_grant",
            "missing": {"all_of": [GRANT]},
        }

    def test_so_is_whoever_holds_another(self, client):
        holder = User.objects.create_user(email="holder@example.test")
        holder.user_permissions.add(*rows_named([str(Permission.USERS_MANAGE_USER)]))

        assert _refused(client, holder)["missing"] == {"all_of": [GRANT]}

    def test_nobody_else_learns_what_there_is_to_hold(self, client):
        person = User.objects.create_user(email="person@example.test")

        assert "missing" not in _refused(client, person)

    def test_a_holder_refused_for_something_else_is_told_of_none(self, client):
        # Granting is for staff alone, so no permission would let them.
        holder = User.objects.create_user(email="holder@example.test")
        wanted = [str(Permission.USERS_MANAGE_USER), str(Permission.USERS_GRANT_RIGHTS)]
        holder.user_permissions.add(*rows_named(wanted))

        assert _refused(client, holder) == {"detail": "You cannot change groups.", "code": "may_not_grant"}


def _routes(patterns):
    for pattern in patterns:
        if isinstance(pattern, URLPattern):
            yield pattern
        else:
            yield from _routes(pattern.url_patterns)


def _checks():
    """Every permission check of every action of the API's own viewsets."""
    for route in _routes(get_resolver("apps.api.urls").url_patterns):
        view, actions = getattr(route.callback, "cls", None), getattr(route.callback, "actions", None)
        for action in (actions or {}).values():
            made = view(**route.callback.initkwargs)
            made.action, made.request = action, None
            for check in made.get_permissions():
                yield f"{view.__name__}.{action}", check.predicate_instance if isinstance(check, Guard) else check


def test_every_check_names_a_permission_or_has_a_code_of_its_own():
    """Without either, a client can only say that something was refused."""
    checks = list(_checks())
    silent = {
        f"{type(check).__name__} on {where}"
        for where, check in checks
        if type(check) not in SAY_NOTHING
        and getattr(check, "required", None) is None
        and not getattr(check, "code", None)
    }

    assert len(checks) > 50
    assert silent == set(), "\n".join(sorted(silent))


def test_the_api_document_says_which_permissions_an_operation_takes():
    paths = openapi.api_document()["paths"]
    change, read, delete = (
        paths["/v0/groups/"]["post"],
        paths["/v0/site-settings/"]["get"],
        paths["/v0/users/{id}/account/"]["delete"],
    )

    assert [each["name"] for each in change["x-permissions"]["all_of"]] == ["users:manage:user", "users:grant:rights"]
    assert "x-staff-read" not in change
    assert (read["x-permissions"]["all_of"][0]["name"], read["x-staff-read"]) == ("users:manage:site_settings", True)
    assert "x-staff-read" not in delete
    # Anybody signed in, so there is nothing staff read besides.
    assert "x-staff-read" not in paths["/v0/users/me/"]["get"]


@pytest.mark.django_db
@pytest.mark.parametrize("page", ["swagger-ui", "redoc"])
def test_the_documentation_pages_show_them(client, page):
    said = client.get(api_path(page)).content.decode()

    assert '"showExtensions": true' in said
