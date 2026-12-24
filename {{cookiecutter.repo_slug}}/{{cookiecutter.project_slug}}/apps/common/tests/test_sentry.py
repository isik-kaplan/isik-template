"""A real SDK client whose transport keeps what it would have sent, and a secret in every place one can be."""

import json
import logging
import os
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
import requests
import sentry_sdk
from celery import shared_task
from django.conf import settings
from django.core.cache import caches
from django.core.handlers.wsgi import WSGIHandler
from django.db import connection
from django.test import RequestFactory
from sentry_sdk._batcher import Batcher
from sentry_sdk._span_batcher import SpanBatcher
from sentry_sdk.envelope import Envelope, Item, PayloadRef
from sentry_sdk.integrations.django import DjangoIntegration
from sentry_sdk.integrations.logging import LoggingIntegration
from sentry_sdk.transport import Transport

from apps.common.logging import REQUEST, log, scrub
from apps.common.logging.redaction import REDACTED
from apps.common.logging.scrub import scrub_envelope, start_sentry
from apps.users.api.viewsets.user import UserViewSet

from {{ cookiecutter.project_slug }}.celery import app as celery_app


SECRET = "zq7xw9vj4planted"
PATH = f"/v0/users/{SECRET}/"
ADDRESS = f"https://api.example.com{PATH}?search={SECRET}"
SHOWN = "https://api.example.com/v0/users/{pk}/"


class Kept(Transport):
    """What reached the wire, as the bytes it would have been."""

    def __init__(self):
        super().__init__()
        self.sent = []

    def capture_envelope(self, envelope):
        self.sent.append(envelope.serialize().decode())

    def items(self, kind):
        """Each payload of a kind, spans and logs unpacked from the batch they go in."""
        found = []
        for sent in self.sent:
            for item in Envelope.deserialize(sent.encode()).items:
                if item.type == kind:
                    said = json.loads(item.get_bytes())
                    found += said["items"] if "items" in said else [said]
        return found


@pytest.fixture
def started(monkeypatch):
    """Starts Sentry as settings do, with whatever a project adds, and takes it down after."""
    # Its own threads send too, and flush() doesn't wait for what one of them has in hand: here it alone sends.
    monkeypatch.setattr(SpanBatcher, "_flush_loop", lambda batcher: None)
    monkeypatch.setattr(Batcher, "_flush_loop", lambda batcher: None)

    def start(**options):
        transport = Kept()
        start_sentry(
            dsn="https://public@sentry.invalid/1",
            release="1.2.3+abc",
            traces_sample_rate=1.0,
            transport=transport,
            **options,
        )
        return transport

    with sentry_sdk.isolation_scope():
        yield start
    sentry_sdk.get_client().close()
    sentry_sdk.get_global_scope().set_client(None)


@pytest.fixture
def elsewhere():
    """A service of somebody else's, answering on this machine."""

    class Answer(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(204)
            self.end_headers()

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Answer)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}"
    server.shutdown()
    server.server_close()


def everything(elsewhere):
    """One of each thing the SDK watches, each given the secret."""
    held = SECRET  # noqa: F841 - a local variable of the frame that fails
    sentry_sdk.set_user({"id": "01a0e9"})
    sentry_sdk.add_breadcrumb(message=f"went to {ADDRESS}", category="ours", data={"url": ADDRESS, "query": SECRET})
    sentry_sdk.set_tag("came_from", ADDRESS)
    sentry_sdk.set_context("ours", {"link": ADDRESS, "params": {"token": SECRET}})
    log(REQUEST, method="GET", path=PATH, status=404, duration_ms=1, headers={"Referer": ADDRESS})
    logging.root.getChild("some.library").warning("Not Found: %s", PATH)
    logging.root.getChild("some.library").error("Refused: %s", PATH)
    requests.get(f"{elsewhere}/3/device/{SECRET}?key={SECRET}", timeout=5)
    # Its own connection: the SDK watches those made after it started.
    cache = caches.create_connection("default")
    cache.get(f"session.{SECRET}")
    cache.set(f"session.{SECRET}", SECRET)
    with connection.cursor() as cursor:
        cursor.execute(f"SELECT '{SECRET}', %s", [SECRET])
    raise RuntimeError(f"could not open {ADDRESS}")


def asked(path, **extra):
    """Through the WSGI handler, which the SDK wraps and Django's test client goes around."""
    request = RequestFactory().generic(
        "POST",
        path,
        data=json.dumps({"page": 2, "token": SECRET}),
        content_type="application/json",
        QUERY_STRING=f"page=2&search={SECRET}",
        HTTP_HOST=f"api.{settings.PARENT_HOST}",
        HTTP_REFERER=f"https://example.com/welcome/{SECRET}?token={SECRET}",
        HTTP_COOKIE=f"sessionid={SECRET}",
        HTTP_AUTHORIZATION=f"Bearer {SECRET}",
        HTTP_X_PASSWORD_RESET_KEY=SECRET,
        HTTP_USER_AGENT="curl/8.7.1",
        **extra,
    )
    answered = []
    response = WSGIHandler()(request.environ, lambda status, headers, *_: answered.append(status))
    b"".join(response)
    response.close()
    return answered[0]


@pytest.fixture
def failing(monkeypatch, settings, elsewhere):
    settings.DEBUG = False
    settings.ALLOWED_HOSTS = ["*"]

    def fail(self, request, *args, **kwargs):
        everything(elsewhere)

    monkeypatch.setattr(UserViewSet, "dispatch", fail)


@pytest.mark.django_db(transaction=True)
class TestARequestThatFails:
    @pytest.fixture
    def transport(self, started, failing):
        transport = started(integrations=[DjangoIntegration(cache_spans=True), LoggingIntegration(level=logging.INFO)])
        assert asked(PATH).startswith("500")
        sentry_sdk.flush()
        return transport

    def test_no_envelope_holds_the_secret_anywhere(self, transport):
        assert transport.items("event") and transport.items("span") and transport.items("log")
        assert SECRET not in "".join(transport.sent)

    def test_the_event_still_says_what_failed_and_where(self, transport):
        (event,) = [event for event in transport.items("event") if "exception" in event]
        error = event["exception"]["values"][-1]

        assert (error["type"], error["value"]) == ("RuntimeError", f"could not open {SHOWN}")
        frame = error["stacktrace"]["frames"][-1]
        assert (frame["function"], frame["module"]) == ("everything", __name__)
        assert frame["filename"].endswith(".py")
        assert "raise RuntimeError" in frame["context_line"]
        assert "vars" not in frame
        assert event["release"] == "1.2.3+abc"
        assert event["transaction"] == "/v0/users/{pk}/"
        assert event["user"] == {"id": "01a0e9"}
        assert event["tags"]["came_from"] == SHOWN
        assert event["tags"]["request_id"] and event["tags"]["correlation_id"]
        assert event["contexts"]["ours"] == {"link": SHOWN}

    def test_the_event_says_of_the_request_what_the_logs_may(self, transport):
        (event,) = [event for event in transport.items("event") if "exception" in event]
        request = event["request"]

        assert request["url"] == f"http://api.{settings.PARENT_HOST}/v0/users/{'{pk}'}/"
        assert request["method"] == "POST"
        assert request["query_string"] == {"page": "2", "search": REDACTED}
        assert request["data"] == {"page": 2, "token": REDACTED}
        assert "cookies" not in request
        assert {name.lower(): value for name, value in request["headers"].items()} == {
            "content-type": "application/json",
            "content-length": request["headers"]["Content-Length"],
            "referer": "https://example.com/{hidden}/{hidden}",
            "user-agent": "curl/8.7.1",
        }

    def test_the_breadcrumbs_lead_up_to_it(self, transport):
        (event,) = [event for event in transport.items("event") if "exception" in event]
        crumbs = event["breadcrumbs"]["values"]

        ours = next(crumb for crumb in crumbs if crumb["category"] == "ours")
        assert (ours["message"], ours["data"]) == (f"went to {SHOWN}", {"url": SHOWN})
        assert "Not Found: /v0/users/{pk}/" in [crumb.get("message") for crumb in crumbs]
        assert "SELECT '?', %s" in [crumb.get("message") for crumb in crumbs]
        assert any(
            crumb.get("data", {}).get("url.full", "").endswith("/{hidden}/{hidden}/{hidden}") for crumb in crumbs
        )

    def test_the_trace_shows_the_route_the_status_and_each_step(self, transport):
        spans = transport.items("span")
        names = [span["name"] for span in spans]
        (whole,) = [span for span in spans if span["is_segment"]]

        assert whole["name"] == "/v0/users/{pk}/"
        assert whole["attributes"]["http.response.status_code"]["value"] == 500
        assert whole["attributes"]["url.path"]["value"] == "/v0/users/{pk}/"
        assert whole["attributes"]["http.request.header.referer"]["value"] == ["https://example.com/{hidden}/{hidden}"]
        assert "http.query" not in whole["attributes"]
        assert "SELECT '?', %s" in names
        assert "cache.get" in names and "cache.put" in names
        assert any(name.startswith("GET http://127.0.0.1:") and name.endswith("/{hidden}") for name in names)


@pytest.mark.django_db
def test_a_task_that_fails_says_which_and_never_what_it_was_given(started, elsewhere):
    @shared_task(name="tests.fails")
    def fails(token, *, link):
        everything(elsewhere)

    transport = started()
    fails.apply(args=[SECRET], kwargs={"link": ADDRESS}, throw=False)
    sentry_sdk.flush()

    (event,) = [event for event in transport.items("event") if "exception" in event]
    assert SECRET not in "".join(transport.sent)
    assert event["extra"]["celery-job"] == {"task_name": "tests.fails"}
    assert event["transaction"] == "tests.fails"
    assert event["exception"]["values"][-1]["value"] == f"could not open {SHOWN}"
    assert any(span["name"] == "tests.fails" for span in transport.items("span"))


class TestAProjectsOwnOptions:
    def test_a_before_send_of_its_own_runs_first_and_switches_nothing_off(self, started):
        def before_send(event, hint):
            return {**event, "extra": {"link": ADDRESS}}

        transport = started(before_send=before_send, before_send_span=lambda span, hint: {**span, "name": ADDRESS})
        sentry_sdk.capture_message(f"see {ADDRESS}")
        with sentry_sdk.start_span(name="work"):
            pass
        sentry_sdk.flush()

        (event,) = transport.items("event")
        assert (event["message"], event["extra"]) == (f"see {SHOWN}", {"link": SHOWN})
        assert [span["name"] for span in transport.items("span")] == [SHOWN]
        assert SECRET not in "".join(transport.sent)

    def test_everything_the_sdk_can_gather_turned_on_still_sends_no_secret(self, started, elsewhere):
        transport = started(data_collection={}, max_request_body_size="always")
        with pytest.raises(RuntimeError) as failed, sentry_sdk.start_span(name="work"):
            requests.get(f"{elsewhere}/{SECRET}?key={SECRET}", timeout=5)
            raise RuntimeError(ADDRESS)
        sentry_sdk.capture_exception(failed.value)
        sentry_sdk.flush()

        assert transport.items("event") and transport.items("span")
        assert SECRET not in "".join(transport.sent)

    def test_log_lines_are_not_sent_as_logs(self, started):
        transport = started()
        log(REQUEST, method="GET", path=PATH, status=404, duration_ms=1)
        sentry_sdk.flush()

        assert transport.items("log") == []

    def test_a_librarys_error_is_an_event_and_its_warning_is_not(self, started):
        transport = started()
        logging.root.getChild("some.library").warning("a warning")
        logging.root.getChild("some.library").error("an error at %s", ADDRESS)
        sentry_sdk.flush()

        (event,) = transport.items("event")
        assert event["logentry"] == {"message": "an error at %s", "formatted": f"an error at {SHOWN}"}


class TestWhatCannotBeScrubbed:
    def test_a_report_that_breaks_the_scrubbing_is_lost_and_said_to_be(self, started, monkeypatch, logged):
        transport = started()

        def broken(held):
            raise KeyError(SECRET)

        monkeypatch.setattr(scrub, "scrub", broken)
        sentry_sdk.capture_message("hello")

        assert transport.sent == []
        assert [(line["event"], line["error"]) for line in logged] == [("sentry_report.dropped", "KeyError")]

    def test_an_attachment_is_not_sent(self):
        envelope = Envelope(
            headers={"trace": {"transaction": PATH}},
            items=[Item(payload=SECRET.encode(), type="attachment"), Item(payload=PayloadRef(json={"a": PATH}))],
        )

        scrub_envelope(envelope)

        assert envelope.headers == {"trace": {"transaction": "/v0/users/{pk}/"}}
        assert [item.payload.json for item in envelope.items] == [{"a": "/v0/users/{pk}/"}]


def _span(name, **attributes):
    return {"name": name, "attributes": {key: {"value": value, "type": "string"} for key, value in attributes.items()}}


class TestAStoresStatement:
    @pytest.mark.parametrize(
        ("name", "system", "shown"),
        [
            (f"GET 'session.{SECRET}'", "redis", "GET"),
            ("PING", "redis", "PING"),
            ("redis.pipeline.execute", "redis", "redis.pipeline.execute"),
            (f"get {SECRET}", "redis", "db.query"),
            # A store nobody said speaks SQL is taken for one that writes its keys out.
            (f"GET {SECRET}", "", "GET"),
            ("SELECT \"a\" WHERE c = 'it''s' AND d = %s", "postgresql", "SELECT \"a\" WHERE c = '?' AND d = %s"),
        ],
    )
    def test_a_query_keeps_its_command_or_its_sql(self, name, system, shown):
        span = _span(name, **{"sentry.op": "db.query", "db.system.name": system, "db.query.text": name})

        said = scrub.scrub(span)

        assert said["name"] == shown
        assert said["attributes"]["db.query.text"] == {"value": shown, "type": "string"}

    def test_a_cache_says_what_was_done_and_not_to_which_key(self):
        said = scrub.scrub(_span(f"AB {SECRET}", **{"sentry.op": "cache.get", "cache.key": SECRET, "cache.hit": "yes"}))

        assert said == _span("cache.get", **{"sentry.op": "cache.get", "cache.hit": "yes"})

    def test_a_breadcrumb_of_redis_keeps_its_command(self):
        crumb = {
            "category": "redis",
            "message": f"GET '{SECRET}'",
            "data": {"redis.command": "GET", "redis.key": SECRET},
        }

        assert scrub.scrub(crumb) == {"category": "redis", "message": "GET", "data": {"redis.command": "GET"}}
        assert scrub.scrub({"category": "redis", "message": SECRET}) == {"category": "redis", "message": "redis"}
        assert scrub.scrub({"category": "redis", "message": None}) == {"category": "redis", "message": None}

    def test_a_header_is_kept_only_when_the_logs_may_have_it(self):
        attributes = {"http.request.header.user_agent": "curl", "http.request.header.x-key": SECRET}

        assert scrub.scrub(_span("GET", **attributes)) == _span("GET", **{"http.request.header.user_agent": "curl"})


class TestWhatAFieldIsCalled:
    """One that holds an address is read as one, whatever is in it: as prose, a space would end it."""

    SPACED = f"https://example.com/a {SECRET}/"
    HELD = "https://example.com/{hidden}/"

    def test_wherever_it_is_the_whole_address_is_scrubbed(self):
        assert scrub.scrub({"url": self.SPACED, "from": {"url": [self.SPACED]}, "request": {"url": self.SPACED}}) == {
            "url": self.HELD,
            "from": {"url": [self.HELD]},
            "request": {"url": self.HELD},
        }

    def test_of_a_request_neither_its_cookies_nor_a_value_left_empty_is_lost_track_of(self):
        request = {"cookies": {SECRET: SECRET}, "query_string": f"page=&search={SECRET}"}

        assert scrub.scrub({"request": request}) == {
            "request": {"cookies": REDACTED, "query_string": {"page": "", "search": REDACTED}}
        }

    def test_a_spans_attribute_answers_to_its_own_name(self):
        assert scrub.scrub(_span("GET", **{"url.full": self.SPACED})) == _span("GET", **{"url.full": self.HELD})

    def test_what_is_beside_a_type_answers_to_its_own_name(self):
        assert scrub.scrub({"from": {"type": "t", "url": self.SPACED}}) == {"from": {"type": "t", "url": self.HELD}}

    def test_a_value_with_a_type_loses_what_no_report_may_carry(self):
        assert scrub.scrub({"values": [{"type": "E", "value": "x", "params": SECRET}]}) == {
            "values": [{"type": "E", "value": "x"}]
        }

    def test_a_frame_is_the_codes_own_and_is_kept_but_for_what_it_held(self):
        frame = {"filename": "/app/apps/x.py", "context_line": "open('/a/b')"}

        assert scrub.scrub({"frames": [{**frame, "vars": {"a": SECRET}}]}) == {"frames": [frame]}

    def test_an_attribute_without_its_value_says_nothing(self):
        span = {"name": "GET a", "attributes": {"sentry.op": {"type": "string"}, "db.system.name": {"type": "string"}}}

        assert scrub.scrub(span) == span


def test_settings_start_it_scrubbed():
    """A fresh interpreter, since settings are built once, at import."""
    script = (
        "import django; django.setup(); import sentry_sdk; client = sentry_sdk.get_client(); "
        "print('started', client.options['release'], client.transport.capture_envelope.__module__)"
    )
    env = {**os.environ, "{{ cookiecutter.config_prefix }}__SENTRY__DSN": "https://public@sentry.invalid/1"}

    result = subprocess.run([sys.executable, "-c", script], env=env, capture_output=True, text=True, check=True)

    (line,) = [line for line in result.stdout.splitlines() if line.startswith("started ")]
    _, release, wrapped_by = line.split()
    assert "+" in release
    assert wrapped_by == "apps.common.logging.scrub"


def test_a_worker_writes_its_lines_through_the_projects_formatters(monkeypatch):
    """Celery otherwise puts handlers of its own on the root logger, which scrub nothing."""
    monkeypatch.setattr(type(celery_app.log), "_setup", False)
    handlers = list(logging.root.handlers)

    assert celery_app.log.setup_logging_subsystem()
    assert logging.root.handlers == handlers
