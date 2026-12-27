"""Temporary addresses: which domains a list names, where an address on one is refused, and reading a list's link."""

from datetime import timedelta
from unittest.mock import call, patch

import httpx
import pytest
from allauth.account.models import EmailAddress
from django.core import mail
from django.db import IntegrityError, transaction
from django.utils import timezone
from isik.django.apps.notifications.channels.guard import RefusedTarget
from isik.django.apps.permissions.rows import rows_named
from isik.django.apps.tasks.declarations import NOTHING_DONE

from apps.common.links import api_path
{% if cookiecutter.invitations != "excluded" -%}
from apps.invitations.lookup import SESSION_KEY
from apps.invitations.tests.conftest import a_link, invited
{% endif -%}
from apps.users import temporary_emails
from apps.users.models.email_domain_list import EmailDomainList
from apps.users.models.user import User
from apps.users.permissions import Permission
from apps.users.tasks.email_domain_lists import refresh_email_domain_list, refresh_email_domain_lists
from apps.users.temporary_emails import Unreadable, is_refused, parse, read_link, refresh
from apps.users.tests.conftest import PASSWORD, signup_names
from conftest import versioned


LISTS = api_path("users:email-domain-lists-list")
LINK = "https://lists.example.test/domains.txt"
REFUSED = {
    "message": "Temporary email addresses aren't accepted. Use one you'll keep.",
    "code": "temporary_email",
    "param": "email",
}
QUEUED = "apps.users.tasks.email_domain_lists.refresh_email_domain_list.delay"


@pytest.fixture
def refusing(settings):
    settings.REFUSE_TEMPORARY_EMAILS = True


@pytest.fixture
def temporary(db):
    return _list("Temporary", "temp.test")


@pytest.fixture
def manager(signed_in):
    signed_in.user_permissions.add(*rows_named([str(Permission.USERS_MANAGE_SITE_SETTINGS)]))
    return signed_in


def _list(name, *domains, effect="refuse", **given):
    return EmailDomainList.objects.create(
        name=name, effect=effect, domains=list(domains), domain_count=len(domains), **given
    )


def _answering(monkeypatch, handle):
    monkeypatch.setattr(temporary_emails, "transport", lambda: httpx.MockTransport(handle))


def _signup(headless, email):
    signup = {"email": email, "password": PASSWORD, **signup_names("newcomer")}
{%- if cookiecutter.phone == "required" %}
    signup["phone"] = "+14155550123"
{%- endif %}
    return headless.call("POST", "account:signup", signup)


def test_a_list_reads_a_domain_a_line_whatever_it_is_dressed_in():
    text = "\n# a note\n Temp.Test  # why\n@mail.test\n*.wild.test\nbücher.test\ntemp.test\r\n"

    assert parse(text) == (["mail.test", "temp.test", "wild.test", "xn--bcher-kva.test"], [])


@pytest.mark.parametrize(
    "line",
    [
        "test",
        "a b.test",
        "-a.test",
        "a-.test",
        "a..test",
        "a_b.test",
        "x@a.test",
        "é" * 70 + ".test",
        "a" * 64 + ".test",
    ],
)
def test_a_line_that_names_no_domain_is_handed_back(line):
    assert parse(f"ok.test\n {line} \n") == (["ok.test"], [line])


def test_a_domain_is_at_most_253_long():
    longest = ".".join(["a" * 61] * 4) + ".test"
    assert (len(longest), parse(longest)) == (252, ([longest], []))
    assert parse("aa" + longest) == ([], ["aa" + longest])


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("email", "refused"),
    [
        ("a@temp.test", True),
        ("a@TEMP.test", True),
        ("a@deep.under.temp.test", True),
        ('"a@b"@temp.test', True),
        ("a@nottemp.test", False),
        ("a@test", False),
        ("a@" + "é" * 70 + ".test", False),
    ],
)
def test_an_address_is_refused_by_its_domain_or_one_it_is_under(refusing, temporary, email, refused):
    assert is_refused(email) is refused


@pytest.mark.django_db
def test_nothing_is_refused_while_it_is_off(temporary):
    assert is_refused("a@temp.test") is False


@pytest.mark.django_db
def test_a_list_that_always_allows_wins_over_the_others(refusing, temporary):
    _list("Ours", "ours.temp.test", effect="allow")

    assert [is_refused(f"a@{domain}") for domain in ("ours.temp.test", "x.ours.temp.test", "temp.test")] == [
        False,
        False,
        True,
    ]


@pytest.mark.django_db
def test_apples_hidden_addresses_are_let_in_whatever_a_list_says(refusing):
    _list("Too much", "appleid.com", "privaterelay.appleid.com")

    assert is_refused("a@privaterelay.appleid.com") is False
    assert is_refused("a@appleid.com") is True


@pytest.mark.django_db
def test_a_temporary_address_makes_no_account(headless, refusing, temporary):
    response = _signup(headless, "new@temp.test")

    assert response.status_code == 400
    assert response.json()["errors"] == [REFUSED]
    assert not User.objects.exists()
    assert mail.outbox == []
    assert _signup(headless, "new@kept.test").status_code == 401
    assert User.objects.get().email == "new@kept.test"
{%- if cookiecutter.invitations != "excluded" %}


@pytest.mark.django_db
def test_somebody_staff_invited_comes_in_as_they_are_and_a_join_link_lets_no_temporary_address_in(
    client, headless, refusing, temporary
):
    boss = User.objects.create_superuser(username="boss", email="boss@example.test", password=PASSWORD)
    _link, link = a_link(boss)
    _invitation, direct = invited(boss, "new@temp.test")
    session = client.session

    session[SESSION_KEY] = link
    session.save()
    assert _signup(headless, "new@temp.test").json()["errors"] == [REFUSED]

    session[SESSION_KEY] = direct
    session.save()
    assert _signup(headless, "new@temp.test").status_code == 401
    assert User.objects.filter(email="new@temp.test").exists()
{%- endif %}


@pytest.mark.django_db
def test_no_account_changes_to_a_temporary_address(headless, signed_in, refusing, temporary):
    headless.prove()

    refused = headless.call("POST", "account:manage_email", {"email": "me@temp.test"})
    taken = headless.call("POST", "account:manage_email", {"email": "me@kept.test"})

    assert (refused.status_code, refused.json()["errors"]) == (400, [REFUSED])
    assert taken.status_code == 200
    assert not EmailAddress.objects.filter(email="me@temp.test").exists()


@pytest.mark.django_db
def test_an_account_already_on_one_still_resets_its_password(headless, refusing, temporary):
    user = User.objects.create_user(email="old@temp.test", username="old", password=PASSWORD)
    EmailAddress.objects.create(user=user, email=user.email, verified=True, primary=True)

    response = headless.call("POST", "account:request_password_reset", {"email": "old@temp.test"})

    assert response.status_code != 400
    assert [message.to for message in mail.outbox] == [["old@temp.test"]]


@pytest.mark.django_db
def test_the_last_part_of_a_domain_alone_refuses_nobody(refusing):
    _list("Whole", "test")

    assert is_refused("a@temp.test") is False


@pytest.mark.django_db
def test_a_list_typed_in_is_in_force_at_once_and_after_each_change(client, manager):
    with patch(QUEUED) as queued:
        made = client.post(
            LISTS, {"name": "Ours", "text": "b.test # why\na.test"}, content_type="application/json"
        ).json()
        found = EmailDomainList.objects.get()
        assert (made["effect"], made["domain_count"], made["text"]) == ("refuse", 2, "b.test # why\na.test")
        assert (found.domains, found.fetched_at, str(found)) == (["a.test", "b.test"], None, "Ours")

        changed = client.patch(
            api_path("users:email-domain-lists-detail", found.pk),
            {"text": "c.test", "effect": "allow"},
            content_type="application/json",
            headers=versioned(found),
        ).json()

    found.refresh_from_db()
    assert (changed["domain_count"], changed["effect"], found.domains) == (1, "allow", ["c.test"])
    queued.assert_not_called()


@pytest.mark.django_db
def test_a_link_is_read_when_it_is_given_or_changed_and_not_for_another_change(client, manager):
    with patch(QUEUED) as queued:
        client.post(LISTS, {"name": "Theirs", "url": LINK}, content_type="application/json")
        found = EmailDomainList.objects.get()
        assert queued.mock_calls == [call(str(found.pk))]
        found.hold(["a.test"])
        found.fetched_at, found.problem = timezone.now(), "It didn't answer."
        found.save()

        def change(**changes):
            changed = client.patch(
                api_path("users:email-domain-lists-detail", found.pk),
                changes,
                content_type="application/json",
                headers=versioned(found),
            )
            assert changed.status_code == 200
            found.refresh_from_db()
            return found.domains, found.domain_count, found.fetched_at is None, found.problem

        assert change(name="Renamed") == (["a.test"], 1, False, "It didn't answer.")
        assert len(queued.mock_calls) == 1
        # Another link's domains aren't this one's.
        assert change(url=f"{LINK}?v=2") == ([], 0, True, "")
        assert len(queued.mock_calls) == 2
        found.fetched_at, found.problem = timezone.now(), "It didn't answer."
        found.save()
        assert change(url="", text="typed.test") == (["typed.test"], 1, True, "")
        assert len(queued.mock_calls) == 2


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("given", "field", "said"),
    [
        ({}, "non_field_errors", "Enter at least one domain, or a link."),
        ({"text": "# only a note"}, "non_field_errors", "Enter at least one domain, or a link."),
        (
            {"text": "a.test", "url": LINK},
            "non_field_errors",
            "A list is typed in or read from a link, not both.",
        ),
        ({"url": "http://lists.example.test/"}, "url", "The link must start with https://."),
        ({"text": f"a.test\none\ntwo\n{'x' * 90}\nfour"}, "text", f"These lines are not domains: one, two, {'x' * 80}"),
    ],
)
def test_a_list_nobody_could_use_is_refused(client, manager, given, field, said):
    refused = client.post(LISTS, {"name": "Ours", **given}, content_type="application/json")

    assert refused.status_code == 400
    # Quoted, so nothing stands before or after it.
    assert f'"{said}"' in refused.content.decode()
    assert not EmailDomainList.objects.exists()


@pytest.mark.django_db
def test_the_database_holds_a_list_to_one_source():
    with pytest.raises(IntegrityError), transaction.atomic():
        EmailDomainList.objects.bulk_create([EmailDomainList(name="Both", url=LINK, text="a.test")])


@pytest.mark.django_db
def test_staff_read_the_lists_and_change_none(client, signed_in, temporary):
    assert client.get(LISTS).status_code == 403
    signed_in.is_staff = True
    signed_in.save()

    assert [row["name"] for row in client.get(LISTS).json()["results"]] == ["Temporary"]
    assert client.post(LISTS, {"name": "X", "text": "x.test"}, content_type="application/json").status_code == 403


@pytest.mark.django_db
def test_whoever_manages_the_settings_deletes_a_list(client, manager, temporary):
    detail = api_path("users:email-domain-lists-detail", temporary.pk)

    assert client.delete(detail, headers=versioned(temporary)).status_code == 204
    assert not EmailDomainList.objects.exists()


def test_a_link_is_read_whole_passing_over_lines_that_are_none(monkeypatch):
    asked = []

    def handle(request):
        asked.append((request.method, str(request.url)))
        return httpx.Response(200, content=b"a.test\nnot one\n\xffbroken\nb.test\n")

    _answering(monkeypatch, handle)

    assert read_link(LINK) == ["a.test", "b.test"]
    assert asked == [("GET", LINK)]


def _raising(error):
    def handle(_request):
        raise error

    return handle


@pytest.mark.parametrize(
    ("handle", "why"),
    [
        (lambda _: httpx.Response(404), "It answered 404."),
        # Followed, it could lead where the first address may not.
        (lambda _: httpx.Response(302, headers={"Location": LINK}), "It answered 302."),
        (lambda _: httpx.Response(200, content=b"<html>\n"), "There are no domains in it."),
        (lambda _: httpx.Response(200, content=b"#" * 5_000_001), "It is larger than 5 MB."),
        (_raising(httpx.ConnectTimeout("slow")), "It didn't answer."),
        (_raising(RefusedTarget("private")), "It isn't at a public address."),
    ],
)
def test_why_a_link_gave_no_domains_is_said_in_words(monkeypatch, handle, why):
    _answering(monkeypatch, handle)

    with pytest.raises(Unreadable) as raised:
        read_link(LINK)
    assert str(raised.value) == why


def test_a_link_that_arrives_in_pieces_is_read_whole(monkeypatch):
    _answering(monkeypatch, lambda _: httpx.Response(200, content=iter([b"a.te", b"st\nb.test\n"])))

    assert read_link(LINK) == ["a.test", "b.test"]


def test_a_link_as_large_as_allowed_is_read(monkeypatch):
    _answering(monkeypatch, lambda _: httpx.Response(200, content=b"a.test\n" + b"#" * (5_000_000 - 7)))

    assert read_link(LINK) == ["a.test"]


def test_a_link_is_given_twenty_seconds_and_no_proxy_of_the_environments(monkeypatch):
    _answering(monkeypatch, lambda _: httpx.Response(200, content=b"a.test"))
    with patch.object(temporary_emails.httpx, "Client", wraps=httpx.Client) as opened:
        read_link(LINK)

    assert (opened.call_args.kwargs["timeout"], opened.call_args.kwargs["trust_env"]) == (20, False)


@pytest.mark.django_db
def test_a_link_that_stops_answering_keeps_the_domains_read_before(monkeypatch, logged):
    found = _list("Theirs", url=LINK)
    _answering(monkeypatch, lambda _: httpx.Response(200, content=b"a.test\nb.test"))
    refresh_email_domain_list(str(found.pk))
    found.refresh_from_db()
    read_at = found.fetched_at
    assert (found.domains, found.domain_count, found.problem) == (["a.test", "b.test"], 2, "")
    assert timezone.now() - read_at < timedelta(minutes=1)
    assert logged == []

    _answering(monkeypatch, lambda _: httpx.Response(500))
    refresh_email_domain_list(str(found.pk))

    found.refresh_from_db()
    assert (found.domains, found.fetched_at, found.problem) == (["a.test", "b.test"], read_at, "It answered 500.")
    assert [(line["event"], line["list"]) for line in logged] == [("email_domains.unreadable", str(found.pk))]


@pytest.mark.django_db
def test_two_lists_of_one_link_are_read_each_for_itself(monkeypatch):
    found, other = _list("Theirs", url=LINK), _list("The same", url=LINK)
    _answering(monkeypatch, lambda _: httpx.Response(200, content=b"a.test"))
    refresh(found)

    other.refresh_from_db()
    assert (other.domains, other.fetched_at) == ([], None)


@pytest.mark.django_db
def test_a_link_changed_while_it_was_read_is_left_alone(monkeypatch):
    found = _list("Theirs", url=LINK)
    EmailDomainList.objects.filter(pk=found.pk).update(url=f"{LINK}?v=2")
    _answering(monkeypatch, lambda _: httpx.Response(200, content=b"a.test"))

    assert refresh(found) is True

    found.refresh_from_db()
    assert (found.domains, found.fetched_at) == ([], None)


@pytest.mark.django_db
def test_every_link_is_read_each_on_its_own_and_a_typed_list_never(monkeypatch, temporary):
    links = [_list(f"Theirs {at}", url=f"{LINK}?{at}") for at in range(2)]
    with patch(QUEUED) as queued:
        assert refresh_email_domain_lists() == 2
    assert sorted(queued.mock_calls) == sorted(call(str(each.pk)) for each in links)

    with patch("apps.users.tasks.email_domain_lists.refresh") as reading:
        refresh_email_domain_list(str(temporary.pk))
    reading.assert_not_called()

    EmailDomainList.objects.exclude(url="").delete()
    assert refresh_email_domain_lists() is NOTHING_DONE
