"""What a person hears of their subscription: a failed payment, its end and a refund, each once, however the store's
events arrive."""

import json
from datetime import UTC, datetime, timedelta

import pytest
from django.apps import apps
from django.core import mail
from django.utils import timezone
from isik.django.apps.features import declarations
from isik.django.apps.features.bases import GrantStatus
from isik.django.apps.inbound.choices import EventState
from isik.django.apps.inbound.pipeline import retry_event
from isik.django.apps.notifications.kinds import rendered, text_of

from apps.billing import handling, notices
from apps.billing.models import InboundEvent, Subscription
from apps.common.links import api_path
from apps.features.models import Feature, FeatureGrant
from apps.notifications import kinds
from apps.notifications.models import InboxItem, Notice
from apps.users.models.user import User
from conftest import deliver_waiting_notices


NOON = datetime(2031, 1, 1, 12, tzinfo=UTC)
LONG_AGO, FAR = datetime(2020, 1, 1, tzinfo=UTC), datetime(2040, 1, 1, tzinfo=UTC)
WEBHOOK = api_path("billing:inbound")
AGAIN = "You can subscribe again in the app at any time."
FAILED = (
    "The store couldn't take the payment for your {site} subscription. It will try again, and the access your "
    "subscription gives you ends if the payment never goes through."
)
FIX = {
    "APP_STORE": "To fix it, open Settings on your iPhone, tap your name, then Payment & Shipping, and check your "
    "payment method.",
    "PLAY_STORE": "To fix it, open the Google Play app, tap your profile picture, then Payments & subscriptions, "
    "then Payment methods, and check yours.",
    "STRIPE": "To fix it, check your payment method in the store where you subscribed.",
}


@pytest.fixture(autouse=True)
def _revenuecat(settings):
    billing = {**settings.ISIK["DJANGO"]["BILLING"], "OPTIONS": {"SECRETS": ["secret"]}}
    settings.ISIK = {**settings.ISIK, "DJANGO": {**settings.ISIK["DJANGO"], "BILLING": billing}}


@pytest.fixture
def told(client, alice):
    """Posts an event `hour` hours after noon, as RevenueCat would, and gives what the webhook wrote down."""

    def post(kind, hour, **fields):
        event = {
            "id": f"{kind}-{hour}",
            "type": kind,
            "app_user_id": str(alice.pk),
            "original_transaction_id": "subscription-1",
            "transaction_id": "purchase-1",
            "product_id": "pro",
            "store": "APP_STORE",
            "period_type": "NORMAL",
            "expiration_at_ms": int((NOON + timedelta(days=30)).timestamp() * 1000),
            "event_timestamp_ms": int((NOON + timedelta(hours=hour)).timestamp() * 1000),
            **fields,
        }
        sent = client.post(
            WEBHOOK, json.dumps({"event": event}), content_type="application/json", HTTP_AUTHORIZATION="secret"
        )
        assert sent.status_code == 200
        return InboundEvent.objects.get(event_id=event["id"])

    # A trial starting tells nobody anything.
    post("INITIAL_PURCHASE", 0, period_type="TRIAL", store=None)
    return post


def _granted(holder, reference, status=GrantStatus.ACTIVE, *, starts, ends):
    feature = Feature.objects.create(name="pro")
    FeatureGrant.objects.create(
        holder=holder, feature=feature, source="revenuecat", reference=reference, starts_at=starts, expires_at=ends
    )
    # The database refuses one written already revoked.
    if status == GrantStatus.REVOKED:
        FeatureGrant.objects.update(status=status)


def _variants(kind="subscription_changed"):
    raised = Notice.objects.filter(kind__name=kind)
    return list(raised.order_by("occurred_at", "pk").values_list("variant", flat=True))


def _said(kind="subscription_changed"):
    """The one notice as the inbox says it, once the mail is known to say it too."""
    deliver_waiting_notices()
    (item,) = InboxItem.objects.filter(kind__name=kind)
    return rendered(text_of(item.kind.name).message, item.payload["data"], item.variant)


def test_the_app_takes_the_stores_events_and_fills_old_ones_in_once_it_starts(monkeypatch):
    imported = []
    monkeypatch.setattr("apps.billing.apps.import_module", imported.append)

    apps.get_app_config("billing").ready()

    assert imported == ["apps.billing.handling", "apps.billing.stores"]


def test_a_kinds_words_are_its_own_templates_on_one_line(monkeypatch):
    asked = []
    monkeypatch.setattr(kinds, "text_template", lambda *given: asked.append(given) or " Two\n\n  lines. ")

    assert kinds.in_a_template("some_kind")({"a": 1}, "ended") == "Two lines."
    assert asked == [("notifications/some_kind/message.txt", {"data": {"a": 1}, "variant": "ended"})]


@pytest.mark.django_db
def test_what_the_person_need_not_hear_says_nothing(told):
    told("INITIAL_PURCHASE", 1, period_type="TRIAL")
    told("SUBSCRIPTION_EXTENDED", 2)
    told("CANCELLATION", 3, cancel_reason="SUBSCRIPTION_PAUSED")
    told("UNCANCELLATION", 4)

    assert not Notice.objects.exists()
    # Said nothing, rather than failed to.
    assert set(InboundEvent.objects.values_list("state", "last_error")) == {(EventState.PROCESSED, "")}


DAY = "Jan. 31, 2031, noon UTC"
CANCEL = "To cancel, open Settings on your iPhone, tap your name, then Subscriptions, and choose {site}."
STORE_SAYS = "The store tells you when the new plan starts and what it costs."
TRIAL = {"period_type": "TRIAL"}
UPDATES = [
    (
        "INITIAL_PURCHASE",
        {},
        "Your subscription has started",
        "Your {site} subscription has started. It runs until {day} and renews then.",
        CANCEL,
    ),
    (
        "RENEWAL",
        {"is_trial_conversion": True},
        "Your free trial is now a subscription",
        "Your {site} free trial is now a paid subscription. It runs until {day} and renews then.",
        CANCEL,
    ),
    (
        "PRODUCT_CHANGE",
        {"new_product_id": "pro_yearly"},
        "Your subscription is changing",
        "Your {site} subscription is changing to the yearly plan.",
        STORE_SAYS,
    ),
    (
        "PRODUCT_CHANGE",
        {"new_product_id": "pro_monthly"},
        "Your subscription is changing",
        "Your {site} subscription is changing to the monthly plan.",
        STORE_SAYS,
    ),
    (
        "PRODUCT_CHANGE",
        {"new_product_id": "pro_weekly"},
        "Your subscription is changing",
        "Your {site} subscription is changing to another plan.",
        STORE_SAYS,
    ),
    (
        "CANCELLATION",
        {"cancel_reason": "UNSUBSCRIBE"},
        "Your subscription is cancelled",
        "Your {site} subscription is cancelled. You keep your access until {day}.",
        AGAIN,
    ),
    (
        "CANCELLATION",
        {"cancel_reason": "UNSUBSCRIBE", **TRIAL},
        "Your free trial is cancelled",
        "Your {site} free trial is cancelled, so you won't be charged. You keep your access until {day}.",
        AGAIN,
    ),
]


@pytest.mark.django_db
@pytest.mark.parametrize(("event", "fields", "subject", "happened", "to_do"), UPDATES)
def test_a_start_a_switch_and_a_cancellation_say_what_happens_and_when(
    told, settings, event, fields, subject, happened, to_do
):
    billing = {**settings.ISIK["DJANGO"]["BILLING"], "PERIODS": {"pro_yearly": "yearly", "pro_monthly": "monthly"}}
    settings.ISIK = {**settings.ISIK, "DJANGO": {**settings.ISIK["DJANGO"], "BILLING": billing}}

    told(event, 1, **fields)

    happened, to_do = (words.format(site=settings.PROJECT_NAME, day=DAY) for words in (happened, to_do))
    assert _said("subscription_updated") == f"{happened} {to_do}"
    (sent,) = mail.outbox
    assert sent.subject == subject
    assert happened in sent.body and to_do in sent.body


@pytest.mark.django_db
def test_the_day_is_written_in_the_time_zone_they_were_last_in(told, alice):
    type(alice).objects.update(time_zone="Asia/Tokyo")
    told("CANCELLATION", 1)

    assert "until Jan. 31, 2031, 9 p.m. Asia/Tokyo." in _said("subscription_updated")


@pytest.mark.django_db
def test_a_renewal_is_told_only_to_somebody_who_asked_for_it(told, settings):
    told("RENEWAL", 1, transaction_id="purchase-2")
    told("RENEWAL", 2, transaction_id="purchase-2")

    (notice,) = Notice.objects.filter(kind__name="subscription_renewed")
    deliver_waiting_notices()
    assert not InboxItem.objects.exists() and not mail.outbox
    said = rendered(text_of("subscription_renewed").message, notice.snapshot, notice.variant)
    site = settings.PROJECT_NAME
    assert said == f"Your {site} subscription was renewed. It now runs until {DAY}. {CANCEL.format(site=site)}"


@pytest.mark.django_db
@pytest.mark.parametrize("ends", [None, LONG_AGO])
@pytest.mark.parametrize("event", ["INITIAL_PURCHASE", "RENEWAL", "PRODUCT_CHANGE", "CANCELLATION"])
def test_a_plan_with_no_day_to_name_or_one_already_past_is_no_news(told, event, ends):
    told(event, 1, expiration_at_ms=ends and int(ends.timestamp() * 1000))

    assert not Notice.objects.exists()


@pytest.mark.django_db
@pytest.mark.parametrize(("event", "after"), [("CANCELLATION", timedelta(0)), ("BILLING_ISSUE", timedelta(hours=24))])
@pytest.mark.parametrize(("early", "told_of"), [(timedelta(0), 0), (timedelta(seconds=1), 1)])
def test_a_plan_is_over_from_the_moment_it_ends(told, monkeypatch, event, after, early, told_of):
    moment = NOON + timedelta(days=30) + after - early
    monkeypatch.setattr(notices, "timezone", type("Clock", (), {"now": staticmethod(lambda: moment)}))

    told(event, 1)

    assert Notice.objects.count() == told_of


@pytest.mark.django_db
def test_cancelling_again_after_changing_ones_mind_is_told_again(told):
    told("CANCELLATION", 1)
    told("UNCANCELLATION", 2)
    told("CANCELLATION", 3)

    assert _variants("subscription_updated") == ["cancelled", "cancelled"]


@pytest.mark.django_db
def test_a_purchase_gives_its_feature_in_the_name_of_the_store_service(told, alice, settings, monkeypatch):
    monkeypatch.setitem(declarations.features, "pro", declarations.FeatureName("pro"))
    billing = {**settings.ISIK["DJANGO"]["BILLING"], "ENTITLEMENTS": {"pro": "pro"}}
    settings.ISIK = {**settings.ISIK, "DJANGO": {**settings.ISIK["DJANGO"], "BILLING": billing}}
    Feature.objects.create(name="pro")

    told("RENEWAL", 1, entitlement_ids=["pro"])

    assert list(FeatureGrant.objects.values_list("holder", "source")) == [(alice.pk, "revenuecat")]


@pytest.mark.django_db
def test_a_notice_carries_who_and_what_it_is_about(told, alice):
    told("BILLING_ISSUE", 1)

    notice = Notice.objects.get(kind__name="subscription_changed")
    assert notice.snapshot == {
        "user": str(alice.pk),
        "purchase": "purchase-1",
        "store": "APP_STORE",
        "unpaid": False,
        "access": False,
    }


@pytest.mark.django_db
@pytest.mark.parametrize(("periods", "period"), [({"pro": "monthly"}, "monthly"), ({"plus": "monthly"}, "")])
def test_a_plan_is_told_with_the_period_its_product_has(told, settings, periods, period):
    billing = {**settings.ISIK["DJANGO"]["BILLING"], "PERIODS": periods}
    settings.ISIK = {**settings.ISIK, "DJANGO": {**settings.ISIK["DJANGO"], "BILLING": billing}}

    told("CANCELLATION", 1)

    assert Notice.objects.get().snapshot["period"] == period


@pytest.mark.django_db
def test_a_failed_payment_is_told_when_its_cancellation_is_all_that_comes(told):
    told("CANCELLATION", 1, cancel_reason="BILLING_ERROR")

    assert _said().startswith("The store couldn't take the payment")


@pytest.mark.django_db
@pytest.mark.parametrize("store", FIX)
def test_a_failed_payment_says_what_is_at_stake_and_how_to_fix_it_in_their_store_alone(told, settings, store):
    told("BILLING_ISSUE", 1, store=store)

    happened = FAILED.format(site=settings.PROJECT_NAME)
    assert _said() == f"{happened} {FIX[store]}"
    (sent,) = mail.outbox
    assert sent.subject == "Your subscription payment failed"
    assert happened in sent.body and FIX[store] in sent.body
    page = sent.alternatives[0][0]
    # Escaped once: neither a bare ampersand nor one escaped twice.
    assert FIX[store].replace("&", "&amp;") in page
    assert "&amp;amp;" not in page and "&amp;#" not in page


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("kind", "fields", "subject", "happened"),
    [
        (
            "EXPIRATION",
            {"expiration_reason": "UNSUBSCRIBE"},
            "Your subscription has ended",
            "Your {site} subscription has ended, and so has the access it gave you.",
        ),
        (
            "EXPIRATION",
            {"expiration_reason": "BILLING_ERROR"},
            "Your subscription has ended",
            "Your {site} subscription has ended because the payment never went through. The access it gave you has "
            "ended too.",
        ),
        (
            "EXPIRATION",
            {"expiration_reason": "UNSUBSCRIBE", "period_type": "TRIAL"},
            "Your free trial has ended",
            "Your {site} free trial has ended, and so has the access it gave you.",
        ),
        (
            "CANCELLATION",
            {"cancel_reason": "CUSTOMER_SUPPORT"},
            "Your purchase was refunded",
            "The store refunded your {site} purchase, so the access it gave you has ended.",
        ),
        (
            "EXPIRATION",
            {"expiration_reason": "CUSTOMER_SUPPORT"},
            "Your purchase was refunded",
            "The store refunded your {site} purchase, so the access it gave you has ended.",
        ),
    ],
)
def test_an_end_or_a_refund_says_the_access_is_gone_and_how_to_have_it_back(
    told, settings, kind, fields, subject, happened
):
    told(kind, 1, **fields)

    happened = happened.format(site=settings.PROJECT_NAME)
    assert _said() == f"{happened} {AGAIN}"
    (sent,) = mail.outbox
    assert sent.subject == subject
    for body in (sent.body, sent.alternatives[0][0]):
        assert happened in body and AGAIN in body


@pytest.mark.django_db
def test_a_pause_the_person_asked_for_is_no_end(told):
    told("EXPIRATION", 1, expiration_reason="SUBSCRIPTION_PAUSED")

    assert _variants() == []


FAILURE = [("BILLING_ISSUE", {}), ("CANCELLATION", {"cancel_reason": "BILLING_ERROR"})]
REFUND = [
    ("CANCELLATION", {"cancel_reason": "CUSTOMER_SUPPORT"}),
    ("EXPIRATION", {"expiration_reason": "CUSTOMER_SUPPORT"}),
]


@pytest.mark.django_db
@pytest.mark.parametrize("hours", [(1, 2), (2, 1), (1, 1)])
@pytest.mark.parametrize(("events", "variant"), [(FAILURE, "payment_failed"), (REFUND, "refunded")])
def test_the_two_events_of_one_failure_or_refund_are_told_once_in_either_order(told, events, variant, hours):
    for (kind, fields), hour in zip(events, hours, strict=True):
        told(kind, hour, **fields)

    assert _variants() == [variant]


@pytest.mark.django_db
def test_a_refund_is_not_followed_by_the_end_it_brings_however_the_store_words_that(told):
    told("CANCELLATION", 1, cancel_reason="CUSTOMER_SUPPORT")
    told("EXPIRATION", 2, expiration_reason="UNKNOWN")

    assert _variants() == ["refunded"]


@pytest.mark.django_db
def test_a_refund_after_the_end_is_told_even_when_it_arrives_late(told):
    told("EXPIRATION", 3, expiration_reason="UNSUBSCRIBE")
    told("CANCELLATION", 2, cancel_reason="CUSTOMER_SUPPORT")

    assert _variants() == ["ended", "refunded"]


@pytest.mark.django_db
@pytest.mark.parametrize("kind", ["BILLING_ISSUE", "EXPIRATION"])
def test_a_failure_or_an_end_a_renewal_overtook_is_not_told(told, kind):
    told("RENEWAL", 3)
    told(kind, 2)

    assert _variants() == []


@pytest.mark.django_db
def test_each_purchase_is_told_of_on_its_own(told):
    told("BILLING_ISSUE", 1)
    told("RENEWAL", 2, transaction_id="purchase-2")
    told("BILLING_ISSUE", 3, transaction_id="purchase-2")

    assert _variants() == ["payment_failed", "payment_failed"]


@pytest.mark.django_db
def test_an_event_naming_no_purchase_is_told_by_its_own_id(told):
    told("BILLING_ISSUE", 1, transaction_id=None)
    told("BILLING_ISSUE", 2, transaction_id=None)

    raised = Notice.objects.filter(kind__name="subscription_changed").order_by("occurred_at", "pk")
    assert [notice.snapshot["purchase"] for notice in raised] == ["BILLING_ISSUE-1", "BILLING_ISSUE-2"]


@pytest.mark.django_db
def test_an_event_naming_no_store_is_told_with_the_one_they_bought_in(told):
    told("RENEWAL", 1, store="PLAY_STORE")
    told("BILLING_ISSUE", 2, store=None)

    assert Notice.objects.get(kind__name="subscription_changed").snapshot["store"] == "PLAY_STORE"


@pytest.mark.django_db
def test_a_purchase_naming_no_reference_is_told_to_whoever_made_it_alone(told, alice):
    other = User.objects.create_user(username="bob", email="bob@example.test")
    unnamed = {"original_transaction_id": None, "product_id": "plus"}
    told("INITIAL_PURCHASE", 1, **unnamed)
    told("INITIAL_PURCHASE", 2, **unnamed, app_user_id=str(other.pk), transaction_id="purchase-2")

    raised = Notice.objects.filter(kind__name="subscription_updated").order_by("occurred_at", "pk")
    assert [notice.snapshot["user"] for notice in raised] == [str(alice.pk), str(other.pk)]


@pytest.mark.django_db
def test_an_event_that_does_not_say_when_it_happened_counts_from_when_it_came(told):
    Subscription.objects.update(last_event_at=LONG_AGO)
    event = told("CANCELLATION", 1, event_timestamp_ms=None)

    assert (event.state, _variants("subscription_updated")) == (EventState.PROCESSED, ["cancelled"])


@pytest.mark.django_db
def test_a_late_refund_naming_no_purchase_tells_nobody(told):
    told("RENEWAL", 3)
    told("CANCELLATION", 2, cancel_reason="CUSTOMER_SUPPORT", original_transaction_id=None)

    assert _variants() == []


@pytest.mark.django_db
@pytest.mark.parametrize(("ago", "variants"), [(23, ["payment_failed"]), (25, [])])
def test_a_failed_payment_told_once_the_plan_and_the_leeway_are_over_is_no_news(told, settings, ago, variants):
    billing = {**settings.ISIK["DJANGO"]["BILLING"], "LEEWAY": timedelta(hours=24)}
    settings.ISIK = {**settings.ISIK, "DJANGO": {**settings.ISIK["DJANGO"], "BILLING": billing}}

    told("BILLING_ISSUE", 1, expiration_at_ms=int((timezone.now() - timedelta(hours=ago)).timestamp() * 1000))

    assert _variants() == variants


@pytest.mark.django_db
@pytest.mark.parametrize("ends", [None, FAR])
def test_a_refund_of_an_earlier_payment_says_the_access_stays(told, alice, settings, ends):
    told("RENEWAL", 3)
    _granted(alice, "subscription-1", starts=LONG_AGO, ends=ends)
    told("CANCELLATION", 2, cancel_reason="CUSTOMER_SUPPORT")

    assert _said() == (
        f"The store refunded one of your {settings.PROJECT_NAME} payments. Your subscription is still running, so you "
        "keep your access. There is nothing you need to do."
    )


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("reference", "status", "ends"),
    [
        ("subscription-2", GrantStatus.ACTIVE, FAR),
        ("subscription-1", GrantStatus.REVOKED, FAR),
        ("subscription-1", GrantStatus.ACTIVE, LONG_AGO + timedelta(days=1)),
    ],
)
def test_access_from_elsewhere_taken_back_or_run_out_is_not_this_ones(told, alice, reference, status, ends):
    _granted(alice, reference, status, starts=LONG_AGO, ends=ends)
    told("CANCELLATION", 1, cancel_reason="CUSTOMER_SUPPORT")

    assert Notice.objects.get(kind__name="subscription_changed").snapshot["access"] is False


@pytest.mark.django_db
def test_a_handled_event_handed_over_again_says_nothing_more(told):
    event = told("BILLING_ISSUE", 1)
    assert event.state == EventState.PROCESSED

    handling.apply_and_tell(event)

    assert _variants() == ["payment_failed"]


@pytest.mark.django_db
def test_an_event_that_failed_tells_nobody_until_a_retry_handles_it_and_then_once(told, monkeypatch):
    raise_notice = notices.raise_notice

    def tells_then_breaks(*args, **kwargs):
        raise_notice(*args, **kwargs)
        raise RuntimeError("no luck")

    monkeypatch.setattr(notices, "raise_notice", tells_then_breaks)
    event = told("BILLING_ISSUE", 1)
    assert (event.state, event.last_error, _variants()) == (EventState.PENDING, "no luck", [])

    monkeypatch.setattr(notices, "raise_notice", raise_notice)
    InboundEvent.objects.filter(pk=event.pk).update(state=EventState.ABANDONED)
    retry_event(event)

    assert _variants() == ["payment_failed"]


@pytest.mark.django_db
def test_an_event_about_nobody_here_tells_nobody(told):
    told("EXPIRATION", 1, original_transaction_id="subscription-2", app_user_id="$RCAnonymousID:1")
    told("CANCELLATION", 2, original_transaction_id="subscription-2", app_user_id="x", cancel_reason="CUSTOMER_SUPPORT")

    assert _variants() == []


@pytest.mark.django_db
def test_an_event_handled_after_billing_was_switched_off_is_applied_and_tells_nobody(told, settings):
    event = told("RENEWAL", 1)
    event.payload["event"]["type"] = "BILLING_ISSUE"
    settings.BILLING_ENABLED = False

    handling.apply_and_tell(event)

    assert Subscription.objects.get().billing_issue is True
    assert _variants() == []


def test_the_kind_is_named_for_the_settings_page():
    text = text_of("subscription_changed")
    assert (str(text.label), str(text.description)) == (
        "Problems with your subscription",
        "When a payment fails, your subscription or free trial ends, or a purchase is refunded.",
    )
