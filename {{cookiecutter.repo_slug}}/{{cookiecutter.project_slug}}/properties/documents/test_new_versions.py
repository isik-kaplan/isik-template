"""Whatever versions a document went through, who is asked to agree follows one rule, and a published version is mailed
to each account once, however the batches fall and wherever a run stops."""

from collections import Counter
from datetime import timedelta
from unittest.mock import patch
from uuid import uuid4

import pytest
from django.core import mail
from django.db import transaction
from django.utils import timezone
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django import scheduling

from apps.common.links import api_path
from apps.documents import tasks
from apps.documents.models.acceptance import Acceptance
from apps.documents.models.version_mailing import VersionMailing
from apps.documents.tests.conftest import published
from apps.notifications.models import Notice
from apps.scheduling.declarations import declare_switched_tasks
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import IMPERSONATOR_SESSION_KEY
{%- endif %}
from apps.users.models.user import User
from conftest import deliver_waiting_notices


pytestmark = pytest.mark.django_db

AGREEMENTS = api_path("documents:document-agreements-list")


def _signed_in(client, **fields):
    person = User.objects.create_user(email="reader@example.test", **fields)
    client.force_login(person)
    return person


def _agree(client, *texts):
    return client.post(AGREEMENTS, {"texts": [str(text) for text in texts]}, content_type="application/json")


VERSIONS = st.lists(
    st.fixed_dictionaries({"asks": st.booleans(), "ahead": st.booleans(), "note": st.sampled_from(["", " Fees. "])}),
    max_size=4,
)


def _version(asks=True, ahead=False, note=""):
    return {"asks": asks, "ahead": ahead, "note": note}


# Nothing published; owed by an earlier version; let off by none that ask; one ahead of its day; everything agreed to.
@example(versions=[], agreed=0)
@example(versions=[_version(), _version(note=" Fees. "), _version(asks=False)], agreed=1)
@example(versions=[_version(), _version(asks=False)], agreed=1)
@example(versions=[_version(), _version(ahead=True)], agreed=1)
@example(versions=[_version(note=" Fees. ")], agreed=0)
@example(versions=[_version()], agreed=1)
@given(versions=VERSIONS, agreed=st.integers(0, 4))
def test_somebody_is_asked_while_a_version_since_theirs_requires_it_and_until_they_agree(client, versions, agreed):
    with transaction.atomic():
        person = _signed_in(client)
        in_force = []
        for each in versions:
            version = published(
                requires_reacceptance=each["asks"],
                note=each["note"],
                effective_at=timezone.now() + timedelta(days=1) if each["ahead"] else None,
            )
            if not each["ahead"]:
                in_force.append((version, each))
        theirs = in_force[:agreed]
        if theirs:
            Acceptance.objects.create(user=person, text=theirs[-1][0].texts.get())
        since = in_force[len(theirs) :]

        asked = client.get(AGREEMENTS).json()

        assert bool(asked) is any(each["asks"] for _version, each in since)
        if asked:
            current = in_force[-1][0]
            told = [*reversed(since)] if theirs else [in_force[-1]]
            assert asked[0]["label"] == current.label
            assert asked[0]["changes"] == [
                {"label": version.label, "note": "Fees."} for version, each in told if each["note"]
            ]
            assert _agree(client, asked[0]["text"]).json() == []
            assert client.get(AGREEMENTS).json() == []
            assert person.acceptances.filter(text__version=current).count() == 1
        transaction.set_rollback(True)


@example(answers=[], language="en", support=False)
@example(answers=["old"], language="en", support=False)
@example(answers=["now", "now"], language="en", support=False)
@example(answers=["now", "unknown"], language="en", support=False)
@example(answers=["now"], language="en", support=True)
@example(answers=["now"], language="tr", support=False)
@given(
    answers=st.lists(st.sampled_from(["old", "now", "unknown"]), max_size=3),
    language=st.sampled_from(["en", "tr"]),
    support=st.booleans(),
)
def test_only_what_is_in_force_is_agreed_to_all_of_it_or_none(client, a_second_language, answers, language, support):
    with transaction.atomic():
        person = _signed_in(client)
{%- if cookiecutter.impersonation == "excluded" %}
        support = False
{%- else %}
        if support:
            session = client.session
            session[IMPERSONATOR_SESSION_KEY] = str(uuid4())
            session.save()
{%- endif %}
        old, now = published(language=language), published(language=language)
        texts = {"old": old.texts.get().pk, "now": now.texts.get().pk, "unknown": uuid4()}

        # One in Turkish alone is nobody else's to read, so it isn't asked about.
        assert len(client.get(AGREEMENTS).json()) == int(language == "en" and not support)
        response = _agree(client, *(texts[each] for each in answers))

        expected = 403 if support else 400 if not answers else 200 if set(answers) == {"now"} else 409
        assert response.status_code == expected
        assert [each.text_id for each in person.acceptances.all()] == ([texts["now"]] if expected == 200 else [])
        transaction.set_rollback(True)


@example(people=[], at_once=1, fails_at=None, ahead=False)
@example(people=[True, True], at_once=2, fails_at=None, ahead=True)
@example(people=[True, False, True, True], at_once=2, fails_at=2, ahead=False)
@given(
    people=st.lists(st.booleans(), max_size=5),
    at_once=st.integers(1, 3),
    fails_at=st.none() | st.integers(0, 4),
    ahead=st.booleans(),
)
def test_each_active_account_is_mailed_once_wherever_a_run_stops(people, at_once, fails_at, ahead):
    with transaction.atomic(), patch.object(tasks, "AT_ONCE", at_once):
        mail.outbox.clear()
        accounts = [
            User.objects.create_user(email=f"p{number}@example.test", is_active=active, last_login=timezone.now())
            for number, active in enumerate(people)
        ]
        version = published(effective_at=timezone.now() + timedelta(days=3) if ahead else None)
        raising, count = tasks.raise_notice, Counter()

        def dies_once(*args, **kwargs):
            count["raised"] += 1
            if count["raised"] - 1 == fails_at:
                raise RuntimeError("the worker died")
            return raising(*args, **kwargs)

        with patch.object(tasks, "raise_notice", dies_once):
            for _ in range(len(people) + 3):
                try:
                    tasks.mail_new_legal_versions()
                except RuntimeError:
                    pass
        for _ in people:
            deliver_waiting_notices()

        assert sorted(sent.to for sent in mail.outbox) == [[each.email] for each in accounts if each.is_active]
        assert all(("in force from" in sent.body) is ahead for sent in mail.outbox)
        mailing = VersionMailing.objects.get(version=version)
        assert (mailing.last_user, mailing.finished_at is not None) == (None, True)
        # As a run that listed it before another finished it would.
        tasks._mail_a_batch(mailing.pk)
        assert Notice.objects.filter(kind__name="new_legal_version").count() == sum(people)
        transaction.set_rollback(True)


@given(on=st.booleans())
@example(on=False)
@example(on=True)
def test_nothing_is_asked_or_mailed_while_the_documents_are_off(client, settings, on):
    settings.LEGAL_DOCUMENTS_ENABLED = on
    with transaction.atomic():
        _signed_in(client, last_login=timezone.now())
        published()

        response = client.get(AGREEMENTS)
        tasks.mail_new_legal_versions()

        assert response.status_code == (200 if on else 404)
        assert Notice.objects.filter(kind__name="new_legal_version").count() == int(on)
        with patch.object(scheduling, "declared", {}):
            declare_switched_tasks()
            assert ("mail_new_legal_versions" in scheduling.declared) is on
        transaction.set_rollback(True)
