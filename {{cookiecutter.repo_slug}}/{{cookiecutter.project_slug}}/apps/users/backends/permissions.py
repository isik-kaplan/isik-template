from django.contrib.auth.models import Permission
from isik.django.apps.permissions.backends import PermissionsBackend as IsikPermissionsBackend
from isik.django.apps.permissions.rows import UNDER_SENTINEL

from apps.users.models.group_permission import GroupPermission
from apps.users.models.user_group import UserGroup
from apps.users.permissions import VOCABULARY


class PermissionsBackend(IsikPermissionsBackend):
    """isik's, through the project's own groups. Kept at this path: each session stores it."""

    vocabulary = VOCABULARY

    def group_permission_names(self, user):
        groups = UserGroup.objects.filter(user=user).values("group")
        given = GroupPermission.objects.filter(group__in=groups).values("permission")
        return set(Permission.objects.filter(pk__in=given, **UNDER_SENTINEL).values_list("codename", flat=True))
