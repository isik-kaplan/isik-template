import pytest
from django.contrib.auth.models import Permission as PermissionRow

from apps.users.permissions import Permission
from apps.users.tests import conftest as users


# Shared with the users app's tests.
alice = users.alice
signed_in = users.signed_in


@pytest.fixture
def looking(signed_in):
    """Staff with no permission: they read every file and change none."""
    signed_in.is_staff = True
    signed_in.save(update_fields=["is_staff"])
    return signed_in


@pytest.fixture
def writer(looking):
    """Staff who may upload, rename, move and delete the files."""
    looking.user_permissions.add(PermissionRow.objects.get(codename=Permission.ATTACHMENTS_MANAGE_ATTACHMENT))
    return looking
