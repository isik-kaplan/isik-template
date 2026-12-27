"""Whether an address is on a domain staff refuse. No list ships: which domains are temporary changes daily, so a
project brings its own (docs/temporary-emails.md)."""

import re

import httpx
from django.core.exceptions import ValidationError
from django.utils import timezone
from django.utils.translation import gettext
from django.utils.translation import gettext_lazy as _
from isik.django.apps.notifications.channels.guard import RefusedTarget, transport

from apps.users.models.email_domain_list import EmailDomainList
from apps.users.site_decides import refuse_temporary_emails


TEMPORARY_EMAIL = ValidationError(
    _("Temporary email addresses aren't accepted. Use one you'll keep."), code="temporary_email"
)
# Apple's hidden addresses belong to the person for good, whatever a list says.
NEVER_REFUSED = frozenset({"privaterelay.appleid.com"})
DOMAIN = re.compile(r"(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?")
MOST_BYTES = 5_000_000
SECONDS = 20


class Unreadable(Exception):
    """Why a link gave no domains, in words for staff."""


def _ascii(domain):
    try:
        return domain.encode("idna").decode() if not domain.isascii() else domain
    except UnicodeError:
        return ""


def parse(text):
    """The domains `text` names a line each, sorted, and the lines that are none. `@x.test` and `*.x.test` mean
    x.test; what follows a # is a note."""
    domains, wrong = set(), []
    for line in text.splitlines():
        said = line.partition("#")[0].strip().lower()
        if not said:
            continue
        domain = _ascii(said.removeprefix("@").removeprefix("*."))
        if DOMAIN.fullmatch(domain):
            domains.add(domain)
        else:
            wrong.append(line.strip())
    return sorted(domains), wrong


def _with_parents(email):
    """An address's domain and every domain it is under, but the last part alone: a.b.test and b.test for x@a.b.test."""
    parts = _ascii(email.rpartition("@")[2].lower()).split(".")
    return [".".join(parts[at:]) for at in range(len(parts) - 1)]


def is_refused(email):
    if not refuse_temporary_emails():
        return False
    domains = _with_parents(email)
    if not NEVER_REFUSED.isdisjoint(domains):
        return False
    effects = set(EmailDomainList.objects.filter(domains__overlap=domains).values_list("effect", flat=True))
    return effects == {EmailDomainList.Effect.REFUSE}


def _download(url):
    # Only to a public address, checked where it connects: staff give the link, not whoever runs the servers.
    with (
        httpx.Client(transport=transport(), timeout=SECONDS, trust_env=False) as client,
        client.stream("GET", url) as answer,
    ):
        if answer.status_code != httpx.codes.OK:
            raise Unreadable(gettext("It answered %(status)s.") % {"status": answer.status_code})
        body = bytearray()
        for chunk in answer.iter_bytes():
            body += chunk
            if len(body) > MOST_BYTES:
                raise Unreadable(gettext("It is larger than 5 MB."))
    return body.decode(errors="replace")


def read_link(url):
    """The domains at `url`. Lines that are none are passed over: the list is somebody else's to correct."""
    try:
        domains, _wrong = parse(_download(url))
    except RefusedTarget as refused:
        raise Unreadable(gettext("It isn't at a public address.")) from refused
    except httpx.HTTPError as error:
        raise Unreadable(gettext("It didn't answer.")) from error
    if not domains:
        raise Unreadable(gettext("There are no domains in it."))
    return domains


def refresh(found):
    """Reads a list's link again. When it can't be, what was read before stays in force, with why beside it."""
    try:
        domains = read_link(found.url)
    except Unreadable as why:
        problem, read = str(why), {}
    else:
        problem, read = "", {"domains": domains, "domain_count": len(domains), "fetched_at": timezone.now()}
    # Only while it is still this link's list: staff may have changed it while it was being read.
    EmailDomainList.objects.filter(pk=found.pk, url=found.url).update(problem=problem, **read)
    return not problem
