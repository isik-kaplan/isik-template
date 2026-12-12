"""Only one backend answers permissions: a second would silently add `auth.<name>` beside each bare name."""

import pytest
from django.contrib.auth.models import AnonymousUser
from django.contrib.auth.models import Permission as PermissionRow
from django.contrib.contenttypes.models import ContentType
from isik.django.apps.permissions.declarations import PermissionDeclaration, PermissionVocabulary

from apps.users.backends import AuthenticationBackend, PermissionsBackend
from apps.users.models.group import Group
from apps.users.models.user import User
from apps.users.permissions import Permission


MANAGE = Permission.USERS_MANAGE_USER


def _row(codename):
    return PermissionRow.objects.get_or_create(
        codename=codename,
        content_type=ContentType.objects.get_for_model(PermissionRow),
        defaults={"name": codename},
    )[0]


@pytest.fixture
def user(db):
    return User.objects.create_user(username="perm-user", email="perm-user@example.test")


def _fresh(user):
    """Permission caches live on the object."""
    return User.objects.get(pk=user.pk)


def _where_write_requires_read(monkeypatch):
    read = PermissionDeclaration("people:read:all", label="Read", delegatable=True)
    write = PermissionDeclaration("people:write:all", label="Write", delegatable=True, requires=(read,))
    monkeypatch.setattr(PermissionsBackend, "vocabulary", PermissionVocabulary([read, write]))


@pytest.mark.django_db
def test_a_granted_permission_is_checked_by_its_bare_name(user):
    user.user_permissions.add(_row(MANAGE))
    user = _fresh(user)

    assert user.has_perm(MANAGE)
    assert not user.has_perm(f"auth.{MANAGE}")


@pytest.mark.django_db
def test_a_group_grant_counts_too(user):
    group = Group.objects.create(name="Managers")
    group.permissions.add(_row(MANAGE))
    user.groups.add(group)

    assert _fresh(user).has_perm(MANAGE)


@pytest.mark.django_db
def test_a_group_grant_under_another_content_type_counts_for_nothing(user):
    """Only the rows isik writes are permissions; one a third-party app left behind is not, whatever its name."""
    stray = PermissionRow.objects.create(
        codename=MANAGE, content_type=ContentType.objects.get_for_model(User), name="Left behind"
    )
    group = Group.objects.create(name="Managers")
    group.permissions.add(stray)
    user.groups.add(group)

    assert not _fresh(user).has_perm(MANAGE)


@pytest.mark.django_db
def test_holding_nothing_grants_nothing(user):
    assert not user.has_perm(MANAGE)
    assert PermissionsBackend().get_all_permissions(user) == set()


@pytest.mark.django_db
def test_has_module_perms_answers_about_the_first_segment(user):
    user.user_permissions.add(_row(MANAGE))
    user = _fresh(user)

    assert user.has_module_perms("users")
    assert not user.has_module_perms("people")


@pytest.mark.django_db
def test_a_grant_is_recorded_unexpanded_and_expanded_when_checked(user, monkeypatch):
    """Keeping them apart lets the graph change with no data migration."""
    _where_write_requires_read(monkeypatch)
    user.user_permissions.add(_row("people:write:all"))
    backend = PermissionsBackend()

    assert backend.get_user_permissions(user) == {"people:write:all"}
    assert backend.get_all_permissions(user) == {"people:write:all", "people:read:all"}


@pytest.mark.django_db
def test_a_superuser_holds_every_permission():
    """`has_perm` never reaches a backend for a superuser, so this pins the report, not a gate."""
    superuser = User.objects.create_superuser(username="boss", email="boss@example.test", password="x")

    assert MANAGE in PermissionsBackend().get_all_permissions(superuser)


@pytest.mark.django_db
def test_an_inactive_user_holds_nothing_and_the_refusal_is_not_remembered(user):
    user.user_permissions.add(_row(MANAGE))
    user = _fresh(user)
    user.is_active = False
    backend = PermissionsBackend()

    assert backend.get_all_permissions(user) == set()
    assert backend.get_user_permissions(user) == set()
    assert backend.get_group_permissions(user) == set()
    assert not backend.has_module_perms(user, "users")

    user.is_active = True

    assert backend.get_all_permissions(user) == {MANAGE}


@pytest.mark.django_db
def test_what_was_granted_is_read_once_per_user_object(user):
    backend = PermissionsBackend()
    assert backend.get_user_permissions(user) == set()
    assert backend.get_all_permissions(user) == set()

    user.user_permissions.add(_row(MANAGE))

    assert backend.get_user_permissions(user) == set()
    assert backend.get_all_permissions(user) == set()


@pytest.mark.django_db
def test_a_token_narrows_what_its_person_holds_and_cannot_widen_it(user):
    user.user_permissions.add(_row(MANAGE))
    user = _fresh(user)
    user.token_scopes = {"people:read:all"}

    assert PermissionsBackend().get_all_permissions(user) == set()


@pytest.mark.django_db
def test_a_token_may_ask_for_a_permission_the_grant_only_implies(user, monkeypatch):
    _where_write_requires_read(monkeypatch)
    user.user_permissions.add(_row("people:write:all"))
    user.token_scopes = {"people:read:all"}

    assert PermissionsBackend().get_all_permissions(user) == {"people:read:all"}


@pytest.mark.django_db
def test_a_token_asking_for_what_nothing_granted_still_holds_nothing(user, monkeypatch):
    _where_write_requires_read(monkeypatch)
    user.user_permissions.add(_row("people:read:all"))
    user.token_scopes = {"people:write:all"}

    assert PermissionsBackend().get_all_permissions(user) == {"people:read:all"}


@pytest.mark.django_db
def test_an_anonymous_visitor_and_an_object_level_question_hold_nothing(user):
    user.user_permissions.add(_row(MANAGE))
    backend = PermissionsBackend()

    assert backend.get_all_permissions(AnonymousUser()) == set()
    assert backend.get_all_permissions(user, obj=user) == set()
    assert backend.get_user_permissions(user, obj=user) == set()


@pytest.mark.django_db
def test_the_authentication_backend_contributes_no_permissions(user):
    user.user_permissions.add(_row(MANAGE))
    backend = AuthenticationBackend()

    assert backend.get_user_permissions(user) == set()
    assert backend.get_group_permissions(user) == set()
    assert backend.get_all_permissions(user) == set()
    assert not backend.has_perm(user, MANAGE)
    assert not backend.has_module_perms(user, "users")


@pytest.mark.django_db
def test_the_permissions_backend_authenticates_nobody(user):
    assert PermissionsBackend().authenticate(request=None, username=user.username, password="x") is None


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("staff", "granted", "token", "sees"),
    [
        (False, False, None, False),
        (True, False, None, True),
        (False, True, None, True),
        (True, False, set(), False),
        (False, True, {MANAGE}, True),
    ],
)
def test_who_sees_every_account(user, staff, granted, token, sees):
    user.is_staff = staff
    user.save()
    if granted:
        user.user_permissions.add(_row(MANAGE))
    user = _fresh(user)
    if token is not None:
        user.token_scopes = token

    assert user.may_see_every_account is sees


@pytest.mark.django_db
def test_a_superuser_acting_through_a_token_holds_only_what_it_was_let_have():
    superuser = User.objects.create_superuser(username="boss", email="boss@example.test", password="x")
    superuser.token_scopes = set()

    assert not superuser.has_perm(MANAGE)
    assert not superuser.has_module_perms("users")


@pytest.mark.django_db
def test_an_inactive_person_acting_through_a_token_holds_nothing(user):
    user.user_permissions.add(_row(MANAGE))
    user = _fresh(user)
    user.is_active = False
    user.token_scopes = {MANAGE}

    assert not user.has_perm(MANAGE)
    assert not user.has_module_perms("users")


@pytest.mark.django_db
def test_a_token_holding_a_permission_counts_toward_its_app(user):
    user.user_permissions.add(_row(MANAGE))
    user = _fresh(user)
    user.token_scopes = {MANAGE}

    assert user.has_perm(MANAGE)
    assert user.has_module_perms("users")


@pytest.mark.django_db
@pytest.mark.parametrize("token", [None, {MANAGE}])
def test_nothing_is_held_about_one_object_in_particular(user, token):
    user.user_permissions.add(_row(MANAGE))
    user = _fresh(user)
    if token is not None:
        user.token_scopes = token

    assert not user.has_perm(MANAGE, obj=user)


@pytest.mark.django_db
def test_what_somebody_holds_is_read_once_per_object(user):
    user.user_permissions.add(_row(MANAGE))
    user = _fresh(user)
    assert user.has_perm(MANAGE)

    user.user_permissions.clear()

    assert user.has_perm(MANAGE)
    assert not _fresh(user).has_perm(MANAGE)
