"""Whatever the lists hold: an address is refused exactly when its domain, or one it is under, is on a list that refuses
and on none that allows, and a link that can't be read changes nothing."""

from unittest.mock import patch

import httpx
import pytest
from django.db import transaction
from django.test import Client, override_settings
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.notifications.channels.guard import RefusedTarget

from apps.common.links import api_path
from apps.users.models.email_domain_list import EmailDomainList
from apps.users.models.user import User
from apps.users.tasks.email_domain_lists import refresh_email_domain_list, refresh_email_domain_lists
from apps.users.temporary_emails import MOST_BYTES, NEVER_REFUSED, is_refused, parse
from apps.users.tests.conftest import PASSWORD, Headless
from conftest import versioned


LISTS = api_path("users:email-domain-lists-list")
LINK = "https://lists.example.test/domains.txt"
QUEUED = "apps.users.tasks.email_domain_lists.refresh_email_domain_list.delay"
DOMAINS = ["temp.test", "eu.temp.test", "mail.test", *sorted(NEVER_REFUSED)]
SOME = st.sets(st.sampled_from(DOMAINS))


def _list(name, effect, domains, **given):
    return EmailDomainList.objects.create(
        name=name, effect=effect, domains=sorted(domains), domain_count=len(domains), **given
    )


@pytest.mark.django_db
@given(domain=st.sampled_from([*DOMAINS, "test", "x.eu.temp.test"]), refuse=SOME, allow=SOME, on=st.booleans())
@example(domain="x.eu.temp.test", refuse={"temp.test"}, allow=set(), on=True)
@example(domain="eu.temp.test", refuse={"temp.test"}, allow={"eu.temp.test"}, on=True)
@example(domain="privaterelay.appleid.com", refuse={"privaterelay.appleid.com"}, allow=set(), on=True)
def test_an_address_is_refused_exactly_by_a_list_that_refuses_and_none_that_allows(domain, refuse, allow, on):
    def names(listed):
        return any(domain == each or domain.endswith(f".{each}") for each in listed)

    with transaction.atomic(), override_settings(REFUSE_TEMPORARY_EMAILS=on):
        assert str(_list("Refused", "refuse", refuse)) == "Refused"
        _list("Allowed", "allow", allow)

        expected = on and names(refuse) and not names(allow) and not names(NEVER_REFUSED)
        assert is_refused(f"Somebody@{domain.upper()}") is expected
        transaction.set_rollback(True)


@given(
    domains=st.sets(st.from_regex(r"[a-z]{1,8}\.test", fullmatch=True)),
    wrong=st.lists(st.sampled_from(["nodot", "two words.test", "-x.test", "é" * 80 + ".test"])),
    dressed=st.sampled_from(["{}", "@{}", "*.{}", "  {}  # why"]),
)
def test_a_text_gives_its_domains_once_each_and_hands_back_the_rest(domains, wrong, dressed):
    text = "\n".join([*map(dressed.format, domains), "# a note", "", *wrong, *domains])
    assert parse(text) == (sorted(domains), wrong)


@pytest.mark.django_db
@given(domain=st.sampled_from(["temp.test", "kept.test"]), signing_up=st.booleans())
@example(domain="temp.test", signing_up=True)
@example(domain="temp.test", signing_up=False)
@example(domain="kept.test", signing_up=True)
@example(domain="kept.test", signing_up=False)
def test_signing_up_and_changing_address_ask_the_lists(domain, signing_up):
    with transaction.atomic(), override_settings(REFUSE_TEMPORARY_EMAILS=True):
        _list("Refused", "refuse", {"temp.test"})
        client = Client()
        given_ = {"email": f"new@{domain}"}
        if signing_up:
            answer = Headless(client).call("POST", "account:signup", {**given_, "password": PASSWORD})
        else:
            person = User.objects.create_user(email="person@example.test", password=PASSWORD)
            client.force_login(person)
            Headless(client).prove()
            answer = Headless(client).call("POST", "account:manage_email", given_)

        refused = "temporary_email" in [error["code"] for error in answer.json().get("errors", [])]
        assert refused is (domain == "temp.test")
        transaction.set_rollback(True)


def _raising(error):
    def handle(_request):
        raise error

    return handle


ANSWERS = {
    "domains": lambda _request: httpx.Response(200, text="new.test\nnot one\n"),
    "nothing": lambda _request: httpx.Response(200, text="# empty"),
    "missing": lambda _request: httpx.Response(404),
    "huge": lambda _request: httpx.Response(200, content=b"x" * (MOST_BYTES + 1)),
    "silent": _raising(httpx.ConnectError("no")),
    "private": _raising(RefusedTarget("private")),
}


@pytest.mark.django_db
@pytest.mark.parametrize("answer", ANSWERS)
@given(before=SOME)
def test_a_link_replaces_the_domains_only_when_it_gives_some(answer, before):
    transport = httpx.MockTransport(ANSWERS[answer])
    with transaction.atomic(), patch("apps.users.temporary_emails.transport", return_value=transport):
        link = _list("Linked", "refuse", before, url=LINK)
        _list("Typed", "refuse", before, text="temp.test")
        with patch(QUEUED, side_effect=refresh_email_domain_list) as queued:
            refresh_email_domain_lists()
            refresh_email_domain_list(str(EmailDomainList.objects.get(name="Typed").pk))
        assert [call.args for call in queued.call_args_list] == [(str(link.pk),)]

        link.refresh_from_db()
        assert link.domains == (["new.test"] if answer == "domains" else sorted(before))
        assert bool(link.problem) is (answer != "domains")
        transaction.set_rollback(True)


GIVEN = {
    "text": ({"text": "a.test\nb.test"}, 2),
    "wrong text": ({"text": "not a domain"}, None),
    "link": ({"url": LINK}, 0),
    "open link": ({"url": "http://lists.example.test/"}, None),
    "both": ({"url": LINK, "text": "a.test"}, None),
    "neither": ({}, None),
}


@pytest.mark.django_db
@given(made=st.sampled_from(sorted(GIVEN)), renamed=st.booleans())
@example(made="text", renamed=True)
@example(made="wrong text", renamed=False)
@example(made="link", renamed=True)
@example(made="open link", renamed=False)
@example(made="both", renamed=False)
@example(made="neither", renamed=False)
def test_staff_make_a_list_of_one_source_and_a_link_is_read_only_when_it_is_new(made, renamed):
    given_, count = GIVEN[made]
    with transaction.atomic(), patch(QUEUED) as queued:
        client = Client()
        client.force_login(User.objects.create_superuser(username="boss", email="boss@example.test"))
        body = {"name": "Ours", "effect": "refuse", **given_}
        answer = client.post(LISTS, body, content_type="application/json")
        assert answer.status_code == (400 if count is None else 201)
        if count is not None:
            assert answer.json()["domain_count"] == count
            path = api_path("users:email-domain-lists-detail", answer.json()["id"])
            if renamed:
                held = versioned(EmailDomainList.objects.get())
                changed = client.patch(path, {"name": "Yours"}, content_type="application/json", headers=held)
                assert changed.status_code == 200
        assert queued.call_count == (made == "link")
        transaction.set_rollback(True)
