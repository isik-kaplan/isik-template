"""What Sentry may be told: `redaction`'s allowlist for a request, `addresses` for every string, on whatever leaves.

It sits on the transport, the last step before anything is sent, so a project's own before_send, integration or
event processor runs ahead of it and none can switch it off. Imported by `settings`, so it reaches for nothing
Django has not built yet.
"""

import logging
import re
from urllib.parse import parse_qsl

import sentry_sdk
from sentry_sdk.integrations.logging import LoggingIntegration

from apps.common.logging.addresses import scrub_value
from apps.common.logging.emit import ambient, log
from apps.common.logging.events import SENTRY_REPORT_DROPPED
from apps.common.logging.redaction import LOGGABLE, LOGGABLE_HEADERS, REDACTED, values_of


# What the SDK gathers at all. `scrub` takes the same things out again, whatever a project turns back on.
COLLECTED = {
    "user_info": False,
    "cookies": {"mode": "off"},
    "http_headers": {"request": {"mode": "allowlist", "terms": sorted(LOGGABLE_HEADERS)}},
    "url_query_params": {"mode": "allowlist", "terms": sorted(LOGGABLE)},
    "http_bodies": ["incoming_request"],
    "database_query_data": False,
    "queues": False,
    # No list of names catches every variable a secret is ever put in.
    "stack_frame_variables": False,
}

# Fields that hold what an address, a query or a task was given, under any prefix: url.query, cache.key.
CARRIED = re.compile(
    r"(?:^|[._])(?:query|query_string|fragment|search|params|cookies?|vars|args|kwargs|commands)$"
    r"|(?:cache|redis)\.key$|^http\.request\.body\.data|^db\.query\.parameter|^sentry\.message\.parameter",
    re.IGNORECASE,
)
HEADER = re.compile(r"^http\.(?:request|response)\.header\.(.+)$", re.IGNORECASE)
# The databases whose statement is SQL, with its values apart. Any other's holds its keys.
SQL = frozenset({"postgresql", "sqlite", "mysql", "oracle"})
SQL_VALUE = re.compile(r"'(?:[^']|'')*'")
COMMAND = re.compile(r"[A-Z]{2,20}(?= |$)|redis\.pipeline\.execute$")


def _carried(name: str) -> bool:
    header = HEADER.match(name)
    if header:
        return header[1].lower().replace("_", "-") not in LOGGABLE_HEADERS
    return CARRIED.search(name) is not None


def _attribute(attributes, name) -> str:
    held = attributes.get(name) if isinstance(attributes, dict) else None
    return str((held.get("value") if isinstance(held, dict) else held) or "")


def _without_keys(held: dict) -> dict:
    """A span or breadcrumb of a cache or a database, without the keys and values its statement names."""
    attributes = held.get("attributes")
    op, category = _attribute(attributes, "sentry.op"), held.get("category")
    if category == "query" or _attribute(attributes, "db.system.name") in SQL:

        def shown(statement):
            return SQL_VALUE.sub("'?'", statement)
    elif category == "redis" or op.startswith(("db", "cache")):

        def shown(statement):
            command = COMMAND.match(statement)
            return command[0] if command and not op.startswith("cache") else op or "redis"
    else:
        return held
    kept = {name: shown(held[name]) for name in ("name", "message") if isinstance(held.get(name), str)}
    if isinstance(attributes, dict) and "db.query.text" in attributes:
        statement = {"value": shown(_attribute(attributes, "db.query.text")), "type": "string"}
        kept["attributes"] = {**attributes, "db.query.text": statement}
    return {**held, **kept}


def _request(request: dict) -> dict:
    kept = dict(request)
    if request.get("data"):
        # Anything but an object has no names to allow.
        kept["data"] = values_of(request["data"].items()) if isinstance(request["data"], dict) else REDACTED
    if isinstance(request.get("query_string"), str):
        kept["query_string"] = values_of(parse_qsl(request["query_string"], keep_blank_values=True))
    if request.get("cookies"):
        # Not even by name: a session cookie is a credential.
        kept["cookies"] = REDACTED
    if isinstance(request.get("headers"), dict):
        kept["headers"] = {
            name: value for name, value in request["headers"].items() if name.lower() in LOGGABLE_HEADERS
        }
    return {name: scrub_value(value, name) for name, value in kept.items()}


def scrub(held, field: str = ""):
    """Everything a report says, by one rule for an error, a span, a check-in and whatever Sentry adds next."""
    if isinstance(held, list):
        return [scrub(item, field) for item in held]
    if not isinstance(held, dict):
        return scrub_value(held, field)
    if field == "frames":
        # The code's own names and lines, which a stack trace is nothing without; never what they held.
        return {name: value for name, value in held.items() if name != "vars"}
    return {
        name: _request(value)
        if name == "request" and isinstance(value, dict)
        # A span's attribute is a value with its type, and answers to the attribute's name.
        else scrub(value, field if name == "value" and "type" in held else name)
        for name, value in _without_keys(held).items()
        if not _carried(name)
    }


def _tagged(event: dict) -> dict:
    """So an event leads to its request's line and history rows, and to the access log of what it was part of."""
    opened = ambient()
    tags = {name: opened[name] for name in ("request_id", "correlation_id") if opened.get(name)}
    return {**event, "tags": {**tags, **(event.get("tags") or {})}} if tags else event


def scrub_event(event: dict) -> dict:
    return scrub(_tagged(event))


def scrub_envelope(envelope) -> None:
    envelope.headers = scrub(envelope.headers)
    # An attachment is bytes nothing here can read, so none is sent.
    envelope.items = [item for item in envelope.items if item.payload.json is not None]
    for item in envelope.items:
        said = item.payload.json
        item.payload.json = (scrub_event if item.type == "event" else scrub)(said)
        item.payload.bytes = None


def scrub_transport(transport) -> None:
    send = transport.capture_envelope

    def capture_envelope(envelope):
        try:
            scrub_envelope(envelope)
        except Exception as error:
            # Lost rather than sent as it is. A warning, which Sentry makes no event of: this can't call itself.
            log(SENTRY_REPORT_DROPPED, error=type(error).__name__)
            return
        send(envelope)

    transport.capture_envelope = capture_envelope


def start_sentry(**options) -> None:
    """`sentry_sdk.init`, with nothing leaving unscrubbed. Give it any option init takes."""
    ours = {
        "data_collection": COLLECTED,
        # Errors are events and everything else breadcrumbs. Log lines aren't sent as logs: the audit trail is one.
        "integrations": [LoggingIntegration(level=None, event_level=logging.ERROR)],
    }
    sentry_sdk.init(**{**ours, **options})
    scrub_transport(sentry_sdk.get_client().transport)
