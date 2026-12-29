"""What a store's payload says to staff: whom it's about, and none of its secrets."""

import pytest
from isik.django.apps.inbound.choices import EventState

from apps.billing.models import InboundEvent
from apps.billing.outcomes import OUTCOME_OF
from apps.billing.people import with_people
from apps.billing.redaction import SECRET_WORDS, without_secrets
from apps.billing.revenuecat import RevenueCatStore
from apps.users.models.user import User


NOBODY = "01900000-0000-7000-8000-00000000d00d"


def test_every_state_has_the_outcome_staff_know_it_by():
    assert OUTCOME_OF == {
        EventState.PENDING: "waiting",
        EventState.PROCESSING: "waiting",
        EventState.PROCESSED: "handled",
        EventState.IGNORED: "handled",
        EventState.ABANDONED: "failed",
    }


@pytest.mark.django_db
def test_the_person_is_the_first_account_an_event_names():
    ann, bob = (User.objects.create_user(username=name, email=f"{name}@example.test") for name in ("ann", "bob"))
    a, b = str(ann.pk), str(bob.pk)
    told = [
        ({"app_user_id": a, "original_app_user_id": b}, ann),
        ({"app_user_id": "$RCAnonymousID:1", "original_app_user_id": b, "aliases": [a]}, bob),
        ({"app_user_id": NOBODY, "aliases": ["$RCAnonymousID:1", b, a]}, bob),
        ({"transferred_from": [a], "transferred_to": [b]}, bob),
        ({"transferred_from": [a], "transferred_to": [NOBODY]}, ann),
        ({"app_user_id": NOBODY}, None),
        ({"app_user_id": 7, "aliases": None, "transferred_to": 7}, None),
        ({}, None),
    ]
    events = [InboundEvent(payload={"event": event}) for event, _ in told]

    found = with_people(iter(events))

    assert found == events
    assert [event.person for event in found] == [person for _, person in told]


@pytest.mark.django_db
def test_only_the_people_named_are_read(alice, django_assert_num_queries):
    with django_assert_num_queries(1) as asked:
        with_people([InboundEvent(payload={"event": {"app_user_id": str(alice.pk)}})])

    assert "WHERE" in asked[0]["sql"]


@pytest.mark.django_db
@pytest.mark.parametrize("payload", [None, {}])
def test_a_payload_that_says_nothing_is_about_nobody(payload):
    assert with_people([InboundEvent(payload=payload)])[0].person is None


@pytest.mark.parametrize("word", SECRET_WORDS)
def test_a_value_named_as_a_secret_is_left_out_at_any_depth(word):
    assert without_secrets({"a": [{f"My_{word.upper()}s": {"b": 1}, "c": [2, None]}]}) == {
        "a": [{f"My_{word.upper()}s": "[redacted]", "c": [2, None]}]
    }


def test_the_words_a_secret_is_named_by():
    assert SECRET_WORDS == ("authorization", "credential", "password", "receipt", "secret", "signature", "token")


@pytest.mark.parametrize(
    ("attached", "shown"),
    [
        ({"$email": {"value": "a@b.test"}, "tier": 1}, {"$email": "[redacted]", "tier": "[redacted]"}),
        (["x"], "[redacted]"),
    ],
)
def test_what_the_app_attached_to_its_customer_is_named_and_not_shown(attached, shown):
    assert without_secrets({"event": {"subscriber_attributes": attached}}) == {
        "event": {"subscriber_attributes": shown}
    }


@pytest.mark.parametrize("payload", [None, "token", 7])
def test_a_payload_of_no_names_is_shown_as_it_is(payload):
    assert without_secrets(payload) == payload


@pytest.mark.parametrize(
    ("named", "product"),
    [
        ({"product_id": "pro"}, "pro"),
        ({"product_id": "pro", "new_product_id": "plus"}, "plus"),
        ({"product_id": None}, ""),
        ({}, ""),
    ],
)
def test_the_product_is_the_one_switched_to_or_the_one_there_is_or_nothing(named, product):
    assert RevenueCatStore().purchase({"event": {"type": "RENEWAL", **named}}).product == product
