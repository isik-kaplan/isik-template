"""Takes the secrets out of addresses: a path is shown as its route, and one no route serves by the words routes use.

So a route nobody listed here is hidden rather than leaked. Imported by `settings`, so it reads the URL confs late.
"""

import re
from difflib import get_close_matches
from functools import lru_cache
from typing import NamedTuple
from urllib.parse import unquote


# What stands for a part of an address that is no route's word.
HIDDEN = "{hidden}"
# A row's id may be shown, but only under a name rows go by and looking like one: a token fits neither.
ROW_NAMES = frozenset({"pk", "id"})
ROW_ID = re.compile(r"[0-9]{1,19}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", re.IGNORECASE)
# Longer than any word of a route, so nothing longer is a typo of one.
LONGEST_TYPO = 40

PUNCTUATION = "),.;:]"
URL = re.compile(r"([a-z][a-z0-9+.-]{0,40})://(.*)", re.IGNORECASE | re.DOTALL)
ENCODED = re.compile(r"%(?:2f|22|5b)", re.IGNORECASE)
# A traceback is nothing without these.
SOURCE_FILE = re.compile(r"\.py[0-9:),]*$")
# Django writes "Not Found: /a path/", so what follows ": /" is one address, spaces and quotes included.
ADDRESSES = re.compile(r"""(?<=: )/[^\n(]*?(?=\s\(|$)|[^\s"'`<>\\]+""", re.MULTILINE)
# Celery writes a message it cannot handle whole, its arguments included.
DUMPED = re.compile(r"(The full contents of the message body was:|\[type:|\n\nbody: ).*", re.DOTALL)
# Fields that hold one address and nothing else.
ADDRESS_FIELD = re.compile(r"(?:^|[._-])(?:url|path|full|referer|transaction|name)$", re.IGNORECASE)


class Routes(NamedTuple):
    urlconfs: tuple = ()
    words: frozenset = frozenset()
    # What marks an address written without its leading slash: a first word, or one no prose would hold.
    marks: frozenset = frozenset()


def shape(route) -> str:
    """A route as people read it: v0/^users/(?P<pk>[^/.]+)/$ is /v0/users/{pk}/."""
    from django.contrib.admindocs.views import simplify_regex

    return re.sub(r"<(?:[^:>]*:)?([^>]+)>", r"{\1}", simplify_regex(route)).replace("\\", "")


def walk(resolver, before=""):
    for pattern in resolver.url_patterns:
        route = before + str(pattern.pattern)
        if hasattr(pattern, "url_patterns"):
            yield from walk(pattern, route)
        else:
            yield route


@lru_cache(maxsize=1)
def _read_routes() -> Routes:
    from django.urls import get_resolver
    from django_hosts.resolvers import get_host_patterns

    urlconfs = tuple(host.urlconf for host in get_host_patterns())
    paths = [shape(route).split("/")[1:] for urlconf in urlconfs for route in walk(get_resolver(urlconf))]
    words = frozenset(word for path in paths for word in path if word)
    marks = {path[0] for path in paths} | {word for word in words if "-" in word}
    return Routes(urlconfs, words | {HIDDEN}, frozenset(marks))


def routes() -> Routes:
    try:
        return _read_routes()
    except Exception:
        # A line written while Django starts or a URL conf fails to import: everything is hidden, nothing raised.
        return Routes()


def _shown_part(part: str, words: frozenset, near: frozenset = frozenset()) -> str:
    word = part.rstrip(PUNCTUATION)
    if not word or word in words:
        return part
    # The word it was probably meant to be, which is what finds a broken link; never what was asked for.
    close = get_close_matches(word, near, cutoff=0.8) if len(word) <= LONGEST_TYPO else []
    shown = "{" + close[0] + "?}" if close else HIDDEN
    return shown + part[len(word) :]


def shown_path(path: str) -> str:
    from django.urls import Resolver404, resolve

    urlconfs, words, marks = routes()
    asked = path.rstrip(PUNCTUATION)
    for urlconf in urlconfs:
        try:
            match = resolve(unquote(asked), urlconf)
        except Resolver404:
            continue
        ids = {
            name: str(value)
            for name, value in match.kwargs.items()
            if name in ROW_NAMES and ROW_ID.fullmatch(str(value))
        }
        shown = re.sub(r"\{(\w+)\}", lambda found, ids=ids: ids.get(found[1], found[0]), shape(match.route))
        return shown + path[len(asked) :]
    # Another site's path is no misspelling of ours, and nobody misspells a parameter's name.
    ours = path.removeprefix("/").partition("/")[0] in marks
    near = frozenset(word for word in words if ours and "{" not in word)
    return "/".join(_shown_part(part, words, near) for part in path.split("/"))


def shown_address(address: str) -> str:
    """One whole path or URL: no query, fragment or credentials, and only the host and what `shown_path` leaves."""
    bare = re.split(r"[?#]", address)[0]
    url = URL.fullmatch(bare)
    if url is None:
        return shown_path(bare)
    scheme, rest = url.groups()
    if scheme.lower() not in ("http", "https"):
        # An app's link begins its path where a URL has its host.
        return f"{scheme}://{'/'.join(_shown_part(part, routes().words) for part in rest.split('/'))}"
    host, slash, path = rest.partition("/")
    return f"{scheme}://{host.rpartition('@')[2]}{shown_path(slash + path)}"


def _without_values(chunk: str) -> str:
    """a=1&b=2 written on its own."""
    said, *values = re.split(r"[?&#]", chunk, maxsplit=1)
    if not values or "=" not in values[0]:
        return chunk
    name, equals, _ = said.partition("=")
    return name + equals


def _last_word(said: str) -> str:
    return re.split(r"[^\w.-]", said)[-1]


def _shown_chunk(chunk: str) -> str:
    """A run of text without spaces, which may hold an address after other characters: (url=/v0/users/."""
    url = URL.search(chunk)
    if url:
        before = chunk[: url.start()]
        return (_shown_chunk(before) if before else "") + shown_address(url[0])
    bare = re.split(r"[?#]", chunk)[0]
    if ENCODED.search(bare):
        return HIDDEN
    if "/" not in bare:
        return _without_values(chunk)
    marks = routes().marks
    # The last word before each slash, so a bracket or a quote in front of one doesn't hide it.
    marked = any(_last_word(part) in marks for part in bare.split("/"))
    head, _, rest = bare.partition("/")
    if not marked and (SOURCE_FILE.search(bare) or re.search(r"[\w).@\]-]$", head)):
        # apps/users/models.py, text/plain and Europe/Istanbul.
        return bare
    first = _last_word(head)
    if first in marks:
        return head[: len(head) - len(first)] + shown_path(f"/{first}/{rest}")[1:]
    said, equals, _ = head.partition("=")
    return said + equals + shown_path(f"/{rest}")


def scrub_text(text: str) -> str:
    """Prose, with every address in it shown as `shown_address` shows it."""
    text = DUMPED.sub(r"\1 [redacted]", text)
    if not re.search(r"[/%?&#]", text):
        return text
    return ADDRESSES.sub(lambda found: _shown_chunk(found[0]), text)


def scrub_value(value, field: str = ""):
    """Whatever a log line or a report holds, with its addresses scrubbed; `field` is the name it is under."""
    if value is None or isinstance(value, bool | int | float):
        return value
    if isinstance(value, dict):
        return {name: scrub_value(held, str(name)) for name, held in value.items()}
    if isinstance(value, list | tuple):
        return type(value)([scrub_value(held, field) for held in value])
    text = str(value)
    if ADDRESS_FIELD.search(field) and text.lower().startswith(("/", "http://", "https://")):
        return shown_address(text)
    return scrub_text(text)
