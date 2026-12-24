"""A proof given in the app: good for one act, in the sign-in that gave it, and never for support."""

import time

import pytest
from allauth.account.internal.flows.login import record_authentication
from django.db import transaction
from django.test import Client, RequestFactory
from hypothesis import example, given
from hypothesis import strategies as st

from apps.common.links import api_path
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import IMPERSONATOR_SESSION_KEY
{%- endif %}
from apps.users.models.user import User
from apps.users.reauthentication.proof import SPENT_AT_SESSION_KEY


DELETION = api_path("users:account-deletion")


def _signed_in(user, *, proven=False, spent=False, support=None):
    client = Client()
    client.force_login(user)
    session = client.session
    request = RequestFactory().get("/")
    request.session, request.user = session, user
    record_authentication(request, user, "password", reauthenticated=proven)
    if spent:
        session[SPENT_AT_SESSION_KEY] = time.time() + 1
{%- if cookiecutter.impersonation != "excluded" %}
    if support:
        session[IMPERSONATOR_SESSION_KEY] = str(support.pk)
{%- endif %}
    session.save()
    return session.session_key


@pytest.mark.django_db
@given(proven=st.booleans(), spent=st.booleans(), support=st.booleans(), here=st.booleans())
@example(proven=True, spent=False, support=False, here=True)
@example(proven=True, spent=True, support=False, here=True)
@example(proven=True, spent=False, support=True, here=True)
@example(proven=True, spent=False, support=False, here=False)
def test_the_app_deletes_an_account_only_on_a_proof_of_its_own(proven, spent, support, here):
{%- if cookiecutter.impersonation == "excluded" %}
    support = False
{%- endif %}
    with transaction.atomic():
        person = User.objects.create_user(username="alice", email="alice@example.test", password="correct horse")
        staff = User.objects.create_user(username="bob", email="bob@example.test", password="correct horse")
        proved = _signed_in(person, proven=proven, spent=spent, support=staff if support else None)
        other = _signed_in(person)

        answer = Client().post(DELETION, HTTP_X_SESSION_TOKEN=proved if here else other)

        allowed = proven and here and not spent and not support
        assert answer.status_code == (202 if allowed else 403)
        assert (User.objects.get(pk=person.pk).deletes_at is not None) is allowed
        # Asking ends every sign-in, the one that asked included.
        assert (Client().get("/v0/users/me/", HTTP_X_SESSION_TOKEN=proved).status_code == 200) is not allowed
        transaction.set_rollback(True)
