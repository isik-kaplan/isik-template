"""Whatever is put in an address, and wherever the address is put, what comes out does not hold it."""

import json

import pytest
import sentry_sdk
from hypothesis import example, given
from hypothesis import strategies as st
from sentry_sdk.envelope import Envelope, Item, PayloadRef
from sentry_sdk.transport import Transport

from apps.common.logging import addresses
from apps.common.logging.addresses import HIDDEN, routes, scrub_text, scrub_value, shown_address, shown_path
from apps.common.logging.scrub import scrub, scrub_event, start_sentry


# As long and as mixed as any token here, so it is never a word of a route nor near one.
SECRET = st.from_regex(r"[A-Za-z0-9_-]{8}[0-9][A-Za-z0-9_-]{12}[0-9][A-Za-z0-9]", fullmatch=True)
PLACE = st.sampled_from(
    [
        "/v0/users/{}/",
        "/v0/users/{}/{}/",
        "/nowhere/{}",
        "/v0/users/?search={}",
        "/v0/users/#{}",
        "https://api.example.com/v0/users/{}/",
        "https://jane:{}@example.com/",
        "https://example.com/{}.",
        "myapp://invitation/{}",
        "v0/users/{}/",
        "a={}&b={}",
        "next=%2Fv0%2F{}",
    ]
)
AROUND = st.sampled_from(
    ["{}", "see {} now", "Not Found: {}", "refused url: {} (by a timeout)", "(url={})", "<GET '{}'>"]
)


@given(secret=SECRET, place=PLACE, around=AROUND)
@example(secret="zq7xw9vj4plantedzq7xw9vj", place="/v0/users/{}/", around="File /app/x.py {}")
@example(secret="zq7xw9vj4plantedzq7xw9vj", place="a/b?c={}", around="{}")
@example(secret="zq7xw9vj4plantedzq7xw9vj", place="a={}&b={}", around="{}")
@example(secret="zq7xw9vj4plantedzq7xw9vj", place="/v0/users/{}/", around="R&D, a/b.py and {}")
@example(secret="zq7xw9vj4plantedzq7xw9vj", place="v0/users/{}/", around="{}")
@example(secret="zq7xw9vj4plantedzq7xw9vj", place="next=%2Fv0%2F{}", around="{}")
def test_no_text_keeps_what_its_address_carried(secret, place, around):
    said = around.format(place.replace("{}", secret))

    assert secret not in scrub_text(said)
    assert secret not in json.dumps(scrub_value({"note": said, "seen": [said, (said,), None, True, 1]}))
    assert secret not in json.dumps(scrub_event({"message": said, "extra": {"a": [said]}}))


@given(secret=SECRET)
@example(secret="zq7xw9vj4plantedzq7xw9vj")
def test_no_address_keeps_it_whole_either(secret):
    for place in (f"/v0/users/a {secret}/", f"https://example.com/a {secret}", f"myapp://{secret}/users"):
        assert secret not in shown_address(place)
        assert secret not in scrub_value({"url": place})["url"]


@given(pk=st.uuids() | st.integers(1, 10**12))
def test_a_rows_id_stays_where_it_says_which_row(pk):
    assert shown_path(f"/v0/users/{pk}/") == f"/v0/users/{pk}/"


@given(word=st.sampled_from(["users", "settings", "groups"]), extra=st.sampled_from("aeiou"))
def test_a_misspelled_word_names_the_one_it_was_near(word, extra):
    assert shown_path(f"/v0/{word}{extra}/me/me/") == f"/v0/{'{'}{word}?{'}'}/me/me/"


@given(length=st.integers(addresses.LONGEST_TYPO + 1, 200))
def test_a_long_part_is_near_nothing(length):
    assert shown_path(f"/v0/{'u' * length}/") == f"/v0/{HIDDEN}/"


def test_routes_nobody_can_read_hide_everything(monkeypatch):
    monkeypatch.setattr(addresses, "_read_routes", lambda: 1 / 0)

    assert routes().words == frozenset()
    assert shown_path("/v0/users/") == f"/{HIDDEN}/{HIDDEN}/"


def _span(name, attributes):
    return {"name": name, "attributes": {key: {"value": value, "type": "string"} for key, value in attributes.items()}}


@pytest.mark.parametrize(
    ("name", "attributes"),
    [
        ("GET '{}'", {"sentry.op": "db.query", "db.system.name": "redis", "db.query.text": "GET '{}'"}),
        ("{}", {"sentry.op": "cache.get", "cache.key": "{}"}),
        ("SELECT '{}'", {"sentry.op": "db", "db.system.name": "postgresql", "db.query.text": "SELECT '{}'"}),
        ("GET https://example.com/{}", {"url.full": "https://example.com/{}?a={}", "url.query": "a={}"}),
        ("work", {"http.request.header.x-key": "{}", "http.request.header.referer": "https://example.com/{}"}),
    ],
)
@given(secret=SECRET)
def test_no_span_keeps_it(name, attributes, secret):
    span = _span(name.replace("{}", secret), {key: value.replace("{}", secret) for key, value in attributes.items()})

    assert secret not in json.dumps(scrub(span))


@given(secret=SECRET)
def test_no_breadcrumb_frame_or_request_keeps_it(secret):
    event = {
        "breadcrumbs": {
            "values": [
                {"category": "redis", "message": f"GET '{secret}'", "data": {"redis.key": secret}},
                {"category": "query", "message": f"SELECT '{secret}'", "data": None},
            ]
        },
        "exception": {"values": [{"stacktrace": {"frames": [{"function": "f", "vars": {"held": secret}}]}}]},
        "request": {
            "url": f"https://api.example.com/v0/users/{secret}/",
            "data": [secret],
            "query_string": f"search={secret}",
            "cookies": {"sessionid": secret},
            "headers": {"Cookie": secret, "Referer": f"https://example.com/{secret}"},
        },
    }

    said = scrub_event(event)

    assert secret not in json.dumps(said)
    assert said["exception"]["values"][0]["stacktrace"]["frames"] == [{"function": "f"}]


class Kept(Transport):
    def __init__(self):
        super().__init__()
        self.sent = []

    def capture_envelope(self, envelope):
        self.sent.append(envelope.serialize().decode())


@pytest.fixture
def transport():
    kept = Kept()
    with sentry_sdk.isolation_scope():
        start_sentry(dsn="https://public@sentry.invalid/1", transport=kept, default_integrations=False)
        yield kept
    sentry_sdk.get_client().close()
    sentry_sdk.get_global_scope().set_client(None)


@given(secret=SECRET)
def test_nothing_that_reaches_the_wire_keeps_it(transport, secret):
    transport.sent.clear()
    items = [Item(payload=secret.encode(), type="attachment")]
    said = {"message": f"/v0/users/{secret}/"}
    items += [Item(payload=PayloadRef(json=said), type=kind) for kind in ("event", "log")]

    sentry_sdk.get_client().transport.capture_envelope(Envelope(items=items))

    (sent,) = transport.sent
    assert secret not in sent
    assert sent.count("/v0/users/{pk}/") == 2


@given(secret=SECRET)
def test_a_report_nothing_can_scrub_never_reaches_it(transport, logged, secret):
    transport.sent.clear()
    logged.clear()

    class Unreadable:
        def __str__(self):
            raise ValueError(secret)

    envelope = Envelope(items=[Item(payload=PayloadRef(json={"held": Unreadable()}), type="event")])
    sentry_sdk.get_client().transport.capture_envelope(envelope)

    assert transport.sent == []
    assert [line["error"] for line in logged] == ["ValueError"]
