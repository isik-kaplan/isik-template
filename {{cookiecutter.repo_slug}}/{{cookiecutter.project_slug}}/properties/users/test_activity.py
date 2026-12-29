"""An activity log narrowed to some parts holds exactly the rows of those, whatever happened."""

import uuid

import pytest
from allauth.account.models import EmailAddress
from allauth.mfa.models import Authenticator
from django.test import Client
from hypothesis import example, given
from hypothesis import strategies as st

from apps.common.links import api_path
from apps.users.activity import PARTS
from apps.users.models.user import User


pytestmark = pytest.mark.django_db


@example(addresses=1, factors=1, asked={"email", "second_factor"})
@example(addresses=1, factors=1, asked=set())
@example(addresses=0, factors=1, asked={"email"})
@given(
    addresses=st.integers(min_value=0, max_value=2),
    factors=st.integers(min_value=0, max_value=2),
    asked=st.sets(st.sampled_from(["user", *PARTS])),
)
def test_the_log_holds_the_rows_of_the_parts_asked_for_and_all_of_them_unasked(addresses, factors, asked):
    token = uuid.uuid4().hex
    person = User.objects.create_user(username=token, email=f"{token}@example.test")
    for at in range(addresses):
        EmailAddress.objects.create(user=person, email=f"{at}-{token}@example.test")
    for _ in range(factors):
        Authenticator.objects.create(user=person, type="webauthn", data={})
    client = Client()
    client.force_login(person)

    def parts(**query):
        answer = client.get(api_path("users:users-history", pk=person.pk), {"page_size": 100, **query})
        assert answer.status_code == 200
        return [row["part"] for row in answer.json()["results"]]

    everything = parts()
    assert everything.count("email") == addresses
    assert everything.count("second_factor") == factors
    assert "user" in everything
    assert parts(part=sorted(asked)) == [part for part in everything if not asked or part in asked]
