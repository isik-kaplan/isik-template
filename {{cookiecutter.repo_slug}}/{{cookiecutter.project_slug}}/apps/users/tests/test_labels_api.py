import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from isik.django.apps.permissions.rows import rows_named

from apps.common.links import api_path
from apps.users.models.label import Label
from apps.users.models.user import User
from apps.users.models.user_label import UserLabel
from apps.users.permissions import Permission
from conftest import versioned


LABELS = api_path("users:labels-list")
PEOPLE = api_path("users:users-list")


def _person(name, *labels):
    person = User.objects.create_user(username=name, email=f"{name}@example.test")
    person.labels.add(*labels)
    return person


@pytest.fixture
def suspect(db):
    return Label.objects.create(slug="test-account", name="Possible test account", reason="Signs up by itself.")


@pytest.fixture
def partner(db):
    return Label.objects.create(slug="partner", name="Partner")


@pytest.fixture
def staff(signed_in):
    signed_in.is_staff = True
    signed_in.save()
    return signed_in


@pytest.fixture
def manager(signed_in, headless):
    signed_in.user_permissions.add(*rows_named([str(Permission.USERS_MANAGE_USER)]))
    headless.prove()
    return signed_in


def _label(client, person, *labels):
    return client.patch(
        api_path("users:users-detail", person.pk),
        {"labels": [str(label.pk) for label in labels]},
        content_type="application/json",
        headers=versioned(person),
    )


def test_a_label_reads_as_its_name(partner):
    assert str(partner) == "Partner"


@pytest.mark.django_db
def test_whoever_manages_accounts_makes_changes_and_deletes_labels(client, manager):
    asked = {"slug": "press", "name": "Press", "reason": "Writes about us."}
    made = client.post(LABELS, asked, content_type="application/json")
    assert made.status_code == 201
    press = Label.objects.get(slug="press")
    detail = api_path("users:labels-detail", press.pk)

    renamed = client.patch(detail, {"name": "Media"}, content_type="application/json", headers=versioned(press))
    assert (renamed.status_code, renamed.json()["name"], renamed.json()["reason"]) == (200, "Media", "Writes about us.")

    press.refresh_from_db()
    assert client.delete(detail, headers=versioned(press)).status_code == 204
    assert not Label.objects.exists()


@pytest.mark.django_db
def test_staff_read_the_labels_by_name_and_change_none(client, staff, suspect, partner):
    assert [row["slug"] for row in client.get(LABELS).json()["results"]] == ["partner", "test-account"]
    assert [row["slug"] for row in client.get(LABELS, {"search": "possible"}).json()["results"]] == ["test-account"]

    refused = client.post(LABELS, {"slug": "x", "name": "X"}, content_type="application/json")

    assert (refused.status_code, refused.json()["detail"]) == (403, "You cannot change labels.")


@pytest.mark.django_db
def test_somebody_who_reads_only_their_own_account_reads_no_labels(client, signed_in, partner):
    assert client.get(LABELS).status_code == 403


@pytest.mark.django_db
def test_labelling_somebody_says_who_did_and_why_and_changes_nothing_else(client, manager, suspect):
    bob = _person("bob")

    response = _label(client, bob, suspect)

    assert response.status_code == 200
    assert response.json()["labels"] == [str(suspect.pk)]
    (labelling,) = response.json()["labellings"]
    assert labelling.pop("created_at") == labelling.pop("updated_at")
    assert labelling == {
        "label": str(suspect.pk),
        "slug": "test-account",
        "name": "Possible test account",
        "reason": "Signs up by itself.",
        "added_by": manager.email,
    }
    assert response.json()["is_active"] is True


@pytest.mark.django_db
def test_a_label_already_there_keeps_who_added_it(client, manager, suspect, partner):
    bob = _person("bob", suspect)

    response = _label(client, bob, suspect, partner)

    assert [(row["slug"], row["added_by"]) for row in response.json()["labellings"]] == [
        ("test-account", None),
        ("partner", manager.email),
    ]


@pytest.mark.django_db
def test_other_changes_leave_the_labels_and_none_takes_them_off(client, manager, partner, headless):
    bob = _person("bob", partner)

    client.patch(
        api_path("users:users-detail", bob.pk),
        {"is_active": False},
        content_type="application/json",
        headers=versioned(bob),
    )
    assert User.objects.get(pk=bob.pk).is_active is False
    assert list(bob.labels.all()) == [partner]

    bob.refresh_from_db()
    headless.prove()
    assert _label(client, bob).json()["labellings"] == []
    assert not UserLabel.objects.exists()


@pytest.mark.django_db
def test_somebody_reading_their_own_account_is_not_told_who_labelled_it(client, signed_in, partner):
    bob = _person("bob")
    signed_in.labels.add(partner, through_defaults={"added_by": bob})

    (own,) = client.get(PEOPLE).json()["results"]

    assert [(row["slug"], row["added_by"]) for row in own["labellings"]] == [("partner", None)]


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("asked", "found"),
    [
        ({}, ["ada", "bob", "cem", "dia"]),
        ({"labels": ["partner"]}, ["bob", "cem"]),
        ({"labels": ["partner", "test-account"]}, ["ada", "bob", "cem"]),
        ({"labels": ["partner", "test-account"], "labels_match": "any"}, ["ada", "bob", "cem"]),
        ({"labels": ["partner", "test-account"], "labels_match": "all"}, ["cem"]),
        ({"labelled": "true"}, ["ada", "bob", "cem"]),
        ({"labelled": "false"}, ["dia"]),
    ],
)
def test_people_are_found_by_their_labels_each_once(client, staff, suspect, partner, asked, found):
    _person("ada", suspect)
    _person("bob", partner)
    _person("cem", suspect, partner)
    _person("dia")

    body = client.get(PEOPLE, {"ordering": "username", **asked}).json()

    names = [row["username"] for row in body["results"] if row["username"] != staff.username]
    assert names == found


@pytest.mark.django_db
def test_a_label_there_is_none_of_is_refused_rather_than_finding_nobody(client, staff):
    response = client.get(PEOPLE, {"labels": "gone"})

    assert response.status_code == 400
    assert "labels" in response.json()


@pytest.mark.django_db
def test_more_labelled_people_take_no_more_queries(client, staff, suspect, partner):
    def queries():
        with CaptureQueriesContext(connection) as made:
            client.get(PEOPLE)
        return len(made)

    ada = _person("ada")
    ada.labels.add(suspect, through_defaults={"added_by": staff})
    queries()
    one = queries()
    for name in ("bob", "cem", "dia"):
        _person(name).labels.add(suspect, partner, through_defaults={"added_by": ada})

    assert queries() == one


@pytest.mark.django_db
def test_a_label_outlives_whoever_added_it_and_goes_with_either_end(partner, suspect):
    ada, bob = _person("ada"), _person("bob")
    bob.labels.add(partner, suspect, through_defaults={"added_by": ada})

    ada.delete()
    assert set(UserLabel.objects.values_list("added_by", flat=True)) == {None}

    partner.delete()
    assert list(bob.labels.all()) == [suspect]
    bob.delete()
    assert not UserLabel.objects.exists()
