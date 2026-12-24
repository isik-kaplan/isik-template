"""No secret in an address is written: every route there is, and every way an address gets into a line."""

import json
import logging
import sys
from itertools import product
from types import SimpleNamespace

import pytest
from django.urls import get_resolver, resolve
from django.utils.regex_helper import normalize
from django_hosts.resolvers import get_host_patterns

from apps.common.logging import addresses
from apps.common.logging.addresses import (
    HIDDEN,
    LONGEST_TYPO,
    routes,
    scrub_text,
    scrub_value,
    shape,
    shown_address,
    shown_path,
    walk,
)
from apps.common.logging.events import PAYLOAD
from apps.common.logging.formatters import ConsoleFormatter, JSONFormatter


# Fits every parameter a route has today but an id's, and no word of one.
SECRET = "zq7xw9vj4planted"
ROW = "0192f0c1-7d3e-7abc-8def-0123456789ab"


def _with_parameters():
    """Every route with something in it to fill in, filled in, whichever app or library it is from."""

    def regexes(resolver, before=""):
        for pattern in resolver.url_patterns:
            regex = before + pattern.pattern.regex.pattern.removeprefix("^")
            if hasattr(pattern, "url_patterns"):
                yield from regexes(pattern, regex)
            else:
                yield regex

    for host in get_host_patterns():
        for regex in regexes(get_resolver(host.urlconf)):
            for path, names in normalize(regex):
                if names:
                    yield host.urlconf, "/" + path, tuple(names)


FILLED = sorted(set(_with_parameters()))


def _resolves(path, urlconf):
    try:
        return resolve(path, urlconf)
    except Exception:
        return None


class TestEveryRoute:
    def test_there_are_routes_to_look_at(self):
        assert any("pk" in names for _, _, names in FILLED)

    def test_what_fills_a_route_is_never_shown(self):
        """A route added tomorrow is in here without anybody listing it."""
        for urlconf, path, names in FILLED:
            fillings = (dict(zip(names, values, strict=True)) for values in product((SECRET, ROW), repeat=len(names)))
            filled = next((filling for filling in fillings if _resolves(path % filling, urlconf)), None)
            assert filled, f"Nothing here fits {path}: add a value that does."
            address = path % filled

            # Its own route's, whichever host serves it.
            assert HIDDEN not in shown_path(address), path
            for said in (
                shown_path(address),
                shown_address(f"https://api.example.com{address}?a={SECRET}"),
                scrub_text(f"Asked for {address}, which failed"),
                scrub_text(f"see (https://api.example.com{address})"),
                scrub_text(f"at {address[1:]} now"),
            ):
                assert not any(value in said for value in filled.values()) and "{" in said, (path, said)

    def test_only_what_is_called_a_rows_id_is_shown_as_one(self):
        for urlconf, path, names in FILLED:
            address = path % dict.fromkeys(names, ROW)
            match = _resolves(address, urlconf)
            assert match is None or (ROW in shown_path(address)) is ("pk" in match.kwargs), path


class TestAPath:
    def test_a_route_is_shown_with_the_row_it_was_asked_for(self):
        assert shown_path(f"/v0/users/{ROW}/") == f"/v0/users/{ROW}/"
        assert shown_path("/v0/users/42/") == "/v0/users/42/"

    @pytest.mark.parametrize("pk", [SECRET, "4" * 20, f"{ROW}0", "jane@example"])
    def test_an_id_that_looks_like_no_rows_is_shown_by_its_name(self, pk):
        assert shown_path(f"/v0/users/{pk}/") == "/v0/users/{pk}/"

    def test_every_hosts_routes_are_looked_through_and_no_others(self, monkeypatch):
        urlconfs, words, marks = routes()
        path = f"/v0/users/{SECRET}/"
        serving = [urlconf for urlconf in urlconfs if _resolves(path, urlconf)]
        others = [urlconf for urlconf in urlconfs if urlconf not in serving]

        monkeypatch.setattr(addresses, "routes", lambda: (others + serving, words, marks))
        assert shown_path(path) == "/v0/users/{pk}/"
        monkeypatch.setattr(addresses, "routes", lambda: (others, words, marks))
        assert shown_path(path) == f"/v0/users/{HIDDEN}/"

    def test_a_path_without_parameters_is_shown_whole(self):
        assert shown_path("/v0/users/me/") == "/v0/users/me/"
        assert shown_path("/v0/browser/auth/session") == "/v0/browser/auth/session"

    def test_a_path_no_route_serves_keeps_the_words_routes_use(self):
        assert shown_path(f"/v0/users/{SECRET}/{SECRET}/") == f"/v0/users/{HIDDEN}/{HIDDEN}/"

    def test_a_misspelled_word_says_which_it_was_near_and_not_what_was_written(self):
        assert shown_path("/v0/usres/me/") == "/v0/{users?}/me/"
        assert shown_path("/v0/usr/me/") == f"/v0/{HIDDEN}/me/"
        assert shown_path("/usres/me/") == f"/{HIDDEN}/me/"
        assert shown_path("/v0/{pkk}/me/") == f"/v0/{HIDDEN}/me/"

    def test_a_part_longer_than_any_word_is_compared_with_none(self, monkeypatch):
        compared = []
        monkeypatch.setattr(addresses, "get_close_matches", lambda word, *_, **__: compared.append(word) or [])

        shown_path(f"/v0/{'a' * LONGEST_TYPO}/{'b' * (LONGEST_TYPO + 1)}/")

        assert compared == ["a" * LONGEST_TYPO]

    def test_punctuation_after_a_path_is_the_sentences(self):
        assert shown_path("/v0/users/me/).") == "/v0/users/me/)."
        assert shown_path(f"/v0/users/{SECRET}/{SECRET}),") == f"/v0/users/{HIDDEN}/{HIDDEN}),"

    def test_an_encoded_part_is_read_as_a_server_reads_it(self):
        assert shown_path(f"/v0/users/{SECRET}%40example%2Ecom") == "/v0/users/{pk}.{format}/"
        assert shown_path("/v0/%75sers/me/") == "/v0/users/me/"

    def test_nothing_is_shown_while_the_routes_cannot_be_read(self, monkeypatch):
        """While Django starts, or with a URL conf that doesn't import: a line is written all the same."""
        monkeypatch.setattr(addresses, "_read_routes", lambda: 1 / 0)

        assert routes() == ((), frozenset(), frozenset())
        assert shown_path("/v0/users/me/") == f"/{HIDDEN}/{HIDDEN}/{HIDDEN}/"


@pytest.mark.parametrize(
    ("route", "shown"),
    [
        (r"v0/^users/(?P<pk>[^/.]+)/$", "/v0/users/{pk}/"),
        ("v0/inbound/<str:source>/", "/v0/inbound/{source}/"),
        ("v0/inbound/<source>/", "/v0/inbound/{source}/"),
        (r"^reset/(?P<uid>[0-9A-Za-z]+)-(?P<key>.+)/$", "/reset/{uid}-{key}/"),
        (r"v0/^users\.(?P<format>[a-z0-9]+)/?$", "/v0/users.{format}/"),
        (r"^files/(.*)$", "/files/{var}"),
    ],
)
def test_a_route_reads_the_same_however_it_was_written(route, shown):
    assert shape(route) == shown


def test_a_route_is_walked_to_through_those_it_is_in():
    """Called here, since a server walks its routes once, when it starts."""

    def under(pattern, *routes):
        return SimpleNamespace(pattern=pattern, url_patterns=[*routes])

    login, users, one = (SimpleNamespace(pattern=pattern) for pattern in ("login/", "users/", "<pk>/"))

    assert list(walk(under("", login, under("v0/", users, under("users/", one)), login))) == [
        "login/",
        "v0/users/",
        "v0/users/<pk>/",
        "login/",
    ]


class TestAWholeAddress:
    @pytest.mark.parametrize(
        ("address", "shown"),
        [
            (f"/v0/users/?search={SECRET}", "/v0/users/"),
            (f"/v0/users/#{SECRET}", "/v0/users/"),
            (f"https://jane:{SECRET}@example.com:80/v0/users/me/?a={SECRET}", "https://example.com:80/v0/users/me/"),
            ("https://example.com", "https://example.com"),
            (f"HTTPS://example.com/welcome/{SECRET}", f"HTTPS://example.com/{HIDDEN}/{HIDDEN}"),
            # An app's link has its first page where a URL has its host.
            (f"myapp://{SECRET}/users", f"myapp://{HIDDEN}/users"),
            (f"redis://:{SECRET}@cache:6379/0", f"redis://{HIDDEN}/{HIDDEN}"),
            (f"/v0/users/a {SECRET}/", "/v0/users/{pk}/"),
        ],
    )
    def test_it_keeps_its_host_and_its_known_words(self, address, shown):
        assert shown_address(address) == shown


class TestProse:
    @pytest.mark.parametrize(
        ("said", "shown"),
        [
            ("nothing of the kind", "nothing of the kind"),
            ("50% of R&D is C#", "50% of R&D is C#"),
            ("text/plain in Europe/Istanbul, 3 / 4", "text/plain in Europe/Istanbul, 3 / 4"),
            ("curl/8.7.1", "curl/8.7.1"),
            ('File "/app/apps/users/models.py", line 3', 'File "/app/apps/users/models.py", line 3'),
            (f"Not Found: /v0/users/{SECRET}/", "Not Found: /v0/users/{pk}/"),
            # Django writes the path as it was decoded, spaces and quotes included.
            (f"Not Found: /v0/users/a '{SECRET}/", "Not Found: /v0/users/{pk}/"),
            (f"refused url: /3/{SECRET}?a=1 (by a timeout)", f"refused url: /{HIDDEN}/{HIDDEN} (by a timeout)"),
            (f"Bad: /v0/users/{SECRET}/\nnext line", "Bad: /v0/users/{pk}/\nnext line"),
            (f"<Request: GET '/v0/users/{SECRET}/'>", "<Request: GET '/v0/users/{pk}/'>"),
            (f"url=/v0/users/{SECRET}/", "url=/v0/users/{pk}/"),
            (f"key={SECRET}/v0/users/", "key=/v0/users/"),
            (f"GET:/x/{SECRET}", f"GET:/{HIDDEN}/{HIDDEN}"),
            (f"(v0/users/{SECRET}/).", "(v0/users/{pk}/)."),
            (f"api.example.com/v0/users/{SECRET}/", "api.example.com/v0/users/{pk}/"),
            (f"/v0/users/{SECRET}.py", "/v0/users/{pk}.{format}/"),
            (f"to=https://example.com/{SECRET}", f"to=https://example.com/{HIDDEN}"),
            (f"a={SECRET}&to=https://example.com/", "a=https://example.com/"),
            (f"code={SECRET}&state={SECRET}", "code="),
            (f"code={SECRET}=&state={SECRET}", "code="),
            (f"a&b&code={SECRET}", "a"),
            (f"/v0/users/me/?search={SECRET}", "/v0/users/me/"),
            (f"?search={SECRET}", ""),
            (f"next=%2Fv0%2Fusers%2F{SECRET}", HIDDEN),
        ],
    )
    def test_only_its_addresses_change(self, said, shown):
        assert scrub_text(said) == shown

    @pytest.mark.parametrize(
        ("said", "shown"),
        [
            (
                f"Unknown.\nThe full contents of the message body was:\n[['{SECRET}']]",
                "Unknown.\nThe full contents of the message body was: [redacted]",
            ),
            (f"Can't decode [type:'x' headers:{SECRET}]\n\nbody: {SECRET}", "Can't decode [type: [redacted]"),
        ],
    )
    def test_a_message_celery_could_not_handle_is_not_written_out(self, said, shown):
        assert scrub_text(said) == shown


class TestFields:
    def test_every_value_is_scrubbed_and_none_is_lost(self):
        held = {
            "path": f"/v0/users/a {SECRET}/",
            "headers": {"Referer": f"https://example.com/a {SECRET}", "User-Agent": "curl/8.7.1"},
            "seen": [f"/v0/users/{SECRET}/", None, True, 3, 1.5],
            "pair": (f"/v0/users/{SECRET}/",),
            "path_said": "a/b",
            "url": [f"HTTPS://example.com/a {SECRET}/", f"http://example.com/a {SECRET}/"],
        }

        assert scrub_value(held) == {
            "path": "/v0/users/{pk}/",
            "headers": {"Referer": f"https://example.com/{HIDDEN}", "User-Agent": "curl/8.7.1"},
            "seen": ["/v0/users/{pk}/", None, True, 3, 1.5],
            "pair": ("/v0/users/{pk}/",),
            "path_said": "a/b",
            "url": [f"HTTPS://example.com/{HIDDEN}/", f"http://example.com/{HIDDEN}/"],
        }

    def test_a_field_named_for_an_address_that_holds_none_is_prose(self):
        assert scrub_value({"name": f"GET /v0/users/{SECRET}/ now"}) == {"name": "GET /v0/users/{pk}/ now"}

    def test_an_object_is_scrubbed_as_it_reads(self):
        class Link:
            def __str__(self):
                return f"/v0/users/{SECRET}/"

        assert scrub_value(Link()) == "/v0/users/{pk}/"


def _written(record):
    return ConsoleFormatter().format(record), JSONFormatter().format(record)


class TestALineAsWritten:
    """Whole, since a collector and people's eyes both go by where each thing is."""

    def _record(self, message="see %s", args=("/v0/users/me/",), payload=None):
        record = logging.LogRecord("some.library", logging.INFO, __file__, 1, message, args, None)
        # 2027-01-15, whose month, day and minutes no other part of the time equals.
        record.created, record.msecs = 1800000000.007, 7
        if payload:
            setattr(record, PAYLOAD, payload)
        return record

    def test_a_librarys(self):
        console, as_json = _written(self._record())

        assert console == "08:00:00.007  INFO   some.library  logger=some.library  see /v0/users/me/"
        assert json.loads(as_json) == {
            "ts": "2027-01-15T08:00:00.007Z",
            "severity": "INFO",
            "event": "some.library",
            "logger": "some.library",
            "message": "see /v0/users/me/",
        }

    def test_ours(self):
        said = {"event": "request", "user": "u-1", "request_id": "r-1", "status": 200, "a": None, "b": 1}
        console, as_json = _written(self._record(payload=said))

        assert console == "08:00:00.007  INFO   request  u-1  r-1  status=200 b=1"
        assert json.loads(as_json) == {"ts": "2027-01-15T08:00:00.007Z", "severity": "INFO", **said}

    def test_ours_with_nothing_more_to_say_ends_there(self):
        assert _written(self._record(payload={"event": "started"}))[0] == "08:00:00.007  INFO   started"


class TestBothFormats:
    def _failed(self, message, args=()):
        try:
            raise ValueError(f"refused https://api.example.com/v0/users/{SECRET}/?key={SECRET}")
        except ValueError:
            return logging.LogRecord("some.library", logging.ERROR, __file__, 1, message, args, sys.exc_info())

    def test_a_librarys_line_and_its_exception(self):
        console, as_json = _written(self._failed("Internal Server Error: %s", (f"/v0/users/a {SECRET}/",)))

        assert SECRET not in console + as_json
        assert json.loads(as_json)["message"] == "Internal Server Error: /v0/users/{pk}/"
        assert json.loads(as_json)["exception"] == {
            "type": "ValueError",
            "message": "refused https://api.example.com/v0/users/{pk}/",
        }
        assert "  Internal Server Error: /v0/users/{pk}/\nTraceback" in console
        assert f'File "{__file__}", line' in console
        assert console.endswith("ValueError: refused https://api.example.com/v0/users/{pk}/")

    def test_a_line_of_ours(self):
        record = logging.LogRecord("ours", logging.INFO, __file__, 1, "request", None, None)
        setattr(
            record,
            PAYLOAD,
            {
                "event": "request",
                # The history context's own name for the path, on every line of a request.
                "url": f"/v0/users/{SECRET}/",
                "path": f"/v0/users/{SECRET}/",
                "headers": {"Referer": f"https://example.com/x/{SECRET}?token={SECRET}"},
                "note": f"came from https://example.com/x/{SECRET}",
            },
        )

        console, as_json = _written(record)

        assert SECRET not in console + as_json
        assert console.count("/v0/users/{pk}/") == 2
        assert json.loads(as_json)["headers"] == {"Referer": f"https://example.com/{HIDDEN}/{HIDDEN}"}


@pytest.mark.django_db
@pytest.mark.parametrize("formatter", [ConsoleFormatter, JSONFormatter])
def test_a_request_through_the_whole_stack_writes_no_secret(client, formatter):
    """As a deployment writes it: every logger's handler, whatever wrote the line."""
    written = []

    class Kept(logging.Handler):
        def emit(self, record):
            written.append(formatter().format(record))

    handler = Kept()
    logging.root.addHandler(handler)
    try:
        client.get(f"/v0/users/{SECRET}/?search={SECRET}", headers={"referer": f"https://example.com/i/{SECRET}"})
        client.get(f"/v0/nowhere/{SECRET}/")
    finally:
        logging.root.removeHandler(handler)

    assert len(written) >= 2
    assert SECRET not in "".join(written)
    assert any("/v0/users/{pk}/" in line for line in written)
