import pytest
from isik.django.apps.permissions.rows import rows_named

from apps.common.links import api_path
from apps.users.models.label import Label
from apps.users.models.user import User
from apps.users.permissions import Permission
from conftest import versioned


@pytest.fixture
def manager(signed_in):
    signed_in.user_permissions.add(*rows_named([str(Permission.USERS_MANAGE_USER)]))
    return signed_in


@pytest.fixture
def ada(db):
    return User.objects.create_user(email="ada@example.test", first_name="Ada", last_name="Byron")


def _change(client, person, **asked):
    return client.patch(
        api_path("users:users-detail", person.pk), asked, content_type="application/json", headers=versioned(person)
    )


@pytest.fixture
def partner(db):
    return Label.objects.create(slug="partner", name="Partner")


@pytest.mark.django_db
def test_labels_change_without_proving_who_you_are(client, manager, ada, partner):
    answer = _change(client, ada, labels=[str(partner.pk)])
    assert answer.status_code == 200, answer.json()
    assert list(ada.labels.all()) == [partner]


@pytest.mark.django_db
@pytest.mark.parametrize(
    "asked", [{"is_active": False}, {"is_staff": True}, {"is_superuser": True}, {"permissions": []}, {"groups": []}]
)
def test_access_beside_a_label_still_needs_proof_and_changes_neither(client, manager, ada, partner, asked):
    answer = _change(client, ada, labels=[str(partner.pk)], **asked)
    assert answer.status_code in (401, 403)
    assert answer.json()["code"] == "reauthentication_required"
    ada.refresh_from_db()
    assert (list(ada.labels.all()), ada.is_active) == ([], True)
