"""Labels on accounts: a filter finds exactly the people it names, and only whoever manages accounts puts them on."""

import time
import uuid

import pytest
from django.db import transaction
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.permissions.rows import rows_named

from apps.common.links import api_path
from apps.users.models.label import Label
from apps.users.models.user import User
from apps.users.permissions import Permission
from conftest import give_authentication_records, versioned


PEOPLE = api_path("users:users-list")
LABELS = api_path("users:labels-list")
SLUGS = ("partner", "press", "test")
SOME = st.sets(st.sampled_from(SLUGS))


@pytest.fixture
def staff(client, db):
    person = User.objects.create_user(email="staff@example.test", username="staff", is_staff=True)
    client.force_login(person)
    return person


@pytest.fixture
def labels(db):
    return {slug: Label.objects.create(slug=slug, name=slug.title(), reason=f"Why {slug}.") for slug in SLUGS}


@example(held=[set(), {"press"}, {"press", "test"}], asked={"press", "test"}, match="all", labelled=None)
@example(held=[set(), {"press"}, {"press", "test"}], asked={"press", "test"}, match="any", labelled=None)
@example(held=[set(), {"press"}], asked=set(), match=None, labelled=False)
@example(held=[set(), {"press"}], asked=set(), match=None, labelled=True)
@given(
    held=st.lists(SOME, max_size=4),
    asked=SOME,
    match=st.sampled_from([None, "any", "all"]),
    labelled=st.sampled_from([None, True, False]),
)
def test_the_filter_finds_exactly_the_people_it_names(client, staff, labels, held, asked, match, labelled):
    with transaction.atomic():
        everybody = {str(staff.pk): set()}
        for at, slugs in enumerate(held):
            person = User.objects.create_user(email=f"p{at}@example.test", username=f"p{at}")
            person.labels.add(*(labels[slug] for slug in slugs))
            everybody[str(person.pk)] = slugs
        query = {"labels": sorted(asked), "page_size": 50}
        if match:
            query["labels_match"] = match
        if labelled is not None:
            query["labelled"] = labelled

        rows = client.get(PEOPLE, query).json()["results"]

        def found(slugs):
            named = not asked or (asked <= slugs if match == "all" else bool(asked & slugs))
            return named and labelled in (None, bool(slugs))

        assert {str(label) for label in labels.values()} == {slug.title() for slug in SLUGS}
        assert {row["id"]: {each["slug"] for each in row["labellings"]} for row in rows} == {
            pk: slugs for pk, slugs in everybody.items() if found(slugs)
        }
        transaction.set_rollback(True)


# Each way in, by whoever may and whoever may not.
@example(may=True, before={"press"}, after={"press", "test"})
@example(may=False, before=set(), after={"press"})
@given(may=st.booleans(), before=SOME, after=SOME)
def test_only_an_account_manager_makes_labels_and_puts_them_on(client, staff, labels, may, before, after):
    with transaction.atomic():
        if may:
            staff.user_permissions.add(*rows_named([str(Permission.USERS_MANAGE_USER)]))
        bob = User.objects.create_user(email="bob@example.test", username="bob")
        # Afresh: the last example's sign-in was undone with it.
        client.force_login(staff)
        bob.labels.add(*(labels[slug] for slug in before))
        session = client.session
        give_authentication_records(
            session, staff, [{"method": "password", "at": time.time(), "reauthenticated": True}]
        )
        session.save()

        made = client.post(
            LABELS,
            {"slug": "new", "name": "New"},
            content_type="application/json",
            headers={"Idempotency-Key": str(uuid.uuid4())},
        )
        put = client.patch(
            api_path("users:users-detail", bob.pk),
            {"labels": [str(labels[slug].pk) for slug in after]},
            content_type="application/json",
            headers=versioned(bob),
        )

        assert (made.status_code, put.status_code) == ((201, 200) if may else (403, 403))
        assert set(bob.labels.values_list("slug", flat=True)) == (after if may else before)
        # Whoever put one on is named; one already there keeps nobody, as code added it.
        rows = client.get(api_path("users:users-detail", bob.pk)).json()["labellings"]
        added = {slug: None if slug in before else staff.email for slug in after}
        assert {row["slug"]: row["added_by"] for row in rows} == (added if may else dict.fromkeys(before))
        # Somebody reads their own labels, and not who added them.
        client.force_login(bob)
        (own,) = client.get(PEOPLE).json()["results"]
        assert {row["added_by"] for row in own["labellings"]} <= {None}
        transaction.set_rollback(True)
