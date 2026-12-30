"""A signed-in person's new number, from asking for it until its code comes back or it is forgotten."""

import json
import time

import pytest
from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django import sms
from isik.django.sms.backends.locmem import empty

from apps.common.links import auth_path
from apps.users.models.user import User
from conftest import give_authentication_records


AUTH_HOST = f"auth.{settings.PARENT_HOST}"
CURRENT = {"phone": "+14155550100", "verified": True}
PHONES = st.integers(min_value=1000, max_value=9999).map(lambda n: f"+1415555{n}")
# "at once" is before allauth texts a number again, "again" after.
ACTS = st.lists(st.sampled_from(["at once", "again", "forget"]), max_size=6)


def _ask(client, method, name, **data):
    client.get(auth_path("headless:browser:account:current_session"), HTTP_HOST=AUTH_HOST)
    return client.generic(
        method,
        auth_path(f"headless:browser:account:{name}"),
        json.dumps(data),
        content_type="application/json",
        HTTP_HOST=AUTH_HOST,
        HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value,
    )


@pytest.mark.django_db
@example(asked=True, phone="+14155551234", acts=["at once", "again", "again", "again", "forget", "again"])
@example(asked=False, phone="+14155551234", acts=["again", "forget"])
@given(asked=st.booleans(), phone=PHONES, acts=ACTS)
def test_it_is_listed_and_texted_again_only_while_it_waits(client, asked, phone, acts):
    with transaction.atomic():
        cache.clear()
        empty()
        client.logout()
        assert _ask(client, "DELETE", "manage_phone").status_code == 401
        user = User.objects.create_user(email="alice@example.test", phone=CURRENT["phone"], phone_verified=True)
        client.force_login(user)
        session = client.session
        give_authentication_records(
            session, user, [{"method": "socialaccount", "at": time.time(), "reauthenticated": True}]
        )
        session.save()
        if asked:
            assert _ask(client, "POST", "manage_phone", phone=phone).status_code == 202

        waits, texted = asked, int(asked)
        for act in acts:
            if act == "forget":
                assert _ask(client, "DELETE", "manage_phone").status_code == 200
                waits = False
            else:
                if act == "again":
                    cache.clear()
                answer = _ask(client, "POST", "resend_phone_verification_code").status_code
                # The first and two more.
                if not waits or texted == 3:
                    assert answer == 409
                else:
                    assert answer == (200 if act == "again" else 429)
                texted += answer == 200
            pending = [{"phone": phone, "verified": False, "pending": True}] if waits else []
            assert _ask(client, "GET", "manage_phone").json()["data"] == [CURRENT, *pending]
        assert len(sms.outbox) == texted
        transaction.set_rollback(True)
