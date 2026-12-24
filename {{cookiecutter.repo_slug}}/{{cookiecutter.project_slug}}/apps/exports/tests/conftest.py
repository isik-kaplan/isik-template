import json
import zipfile
from datetime import timedelta

import pytest
from django.contrib.auth.models import Permission as PermissionRow
from django.utils import timezone
from isik.django.apps.exports.bases import ExportStatus

from apps.common.links import api_path
from apps.exports.models import DataExport
from apps.users.models.user import User
from apps.users.permissions import Permission
from apps.users.tests import conftest as users
from apps.users.tests.conftest import PASSWORD


# Shared with the users app's tests.
alice = users.alice
signed_in = users.signed_in
headless = users.headless

OWN = api_path("exports:data-export-standing")


def of(person):
    return api_path("exports:users-data-export-standing", person.pk)


def download_of(export):
    return api_path("exports:data-export-download", export.pk)


def an_export(person, status=ExportStatus.READY, *, staff=None, asked=timedelta(0), kept=timedelta(days=7)):
    """One asked for `asked` ago, and kept from now for `kept`."""
    now = timezone.now()
    ready = status in (ExportStatus.READY, ExportStatus.EXPIRED)
    export = DataExport.objects.create(
        user=person,
        asked_by=staff,
        by_staff=staff is not None,
        status=status,
        file=f"exports/{person.pk}.zip" if status == ExportStatus.READY else "",
        started_at=None if status == ExportStatus.QUEUED else now,
        ready_at=now if ready else None,
        expires_at=now + kept if ready else None,
    )
    DataExport.objects.filter(pk=export.pk).update(created_at=now - asked)
    export.refresh_from_db()
    return export


def told_of(export):
    """`export` as the API answers it."""

    def moment(value):
        return None if value is None else value.isoformat().replace("+00:00", "Z")

    return {
        "id": str(export.pk),
        "status": export.status,
        "by_staff": export.by_staff,
        "created_at": moment(export.created_at),
        "ready_at": moment(export.ready_at),
        "expires_at": moment(export.expires_at),
    }


def read(export):
    """The zip: its names, and each topic's rows."""
    with export.file.open("rb") as file, zipfile.ZipFile(file) as archive:
        names = archive.namelist()
        topics = {name[: -len(".json")]: json.loads(archive.read(name)) for name in names if name.endswith(".json")}
        return names, topics, b"\n".join(archive.read(name) for name in names)


def may_export(user):
    user.user_permissions.add(PermissionRow.objects.get(codename=Permission.USERS_EXPORT_USER))


@pytest.fixture
def bob(db):
    return User.objects.create_user(username="bob", email="bob@example.test", password=PASSWORD)


@pytest.fixture
def exporter(signed_in):
    """Somebody who may have other people's data prepared."""
    may_export(signed_in)
    return signed_in
