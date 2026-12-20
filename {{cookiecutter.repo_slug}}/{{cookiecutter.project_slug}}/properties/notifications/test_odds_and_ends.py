"""Who a notice goes to, how an inbox names who acted, and which push services the environment turns on."""

from types import SimpleNamespace

import pytest
{%- if cookiecutter.oauth_provider != "excluded" %}
from django.db import transaction
{%- endif %}
from hypothesis import example, given
from hypothesis import strategies as st

from apps.notifications.api.serializers.inbox_item import InboxItemSerializer
{%- if cookiecutter.oauth_provider != "excluded" %}
from apps.notifications.audiences import Reviewers
{%- endif %}
from apps.notifications.push import push_credentials
{%- if cookiecutter.oauth_provider != "excluded" %}
from apps.users.models.user import User
{%- endif %}


KEY = st.text(st.sampled_from("ab\\n"), max_size=6)


@given(
    team=KEY,
    key_id=KEY,
    key=KEY,
    keys=st.fixed_dictionaries({"sandbox": st.tuples(KEY, KEY), "production": st.tuples(KEY, KEY)}),
    topic=KEY,
    fcm=KEY,
    vapid=KEY,
    subject=KEY,
)
# Per-environment keys standing in for the single one.
@example(
    team="t",
    key_id="",
    key="",
    keys={"sandbox": ("s", "k"), "production": ("", "")},
    topic="",
    fcm="",
    vapid="",
    subject="",
)
def test_a_push_service_is_on_once_any_of_its_own_keys_is_set(team, key_id, key, keys, topic, fcm, vapid, subject):
    credentials = push_credentials(
        apns_team_id=team,
        apns_key_id=key_id,
        apns_key=key,
        apns_keys=keys,
        apns_topic=topic,
        fcm_credentials=fcm,
        web_vapid_key=vapid,
        web_subject=subject,
    )

    per_environment = {
        environment: {"KEY_ID": each_id, "KEY": each.replace("\\n", "\n")}
        for environment, (each_id, each) in keys.items()
        if each_id or each
    }
    assert ("APNS" in credentials) is bool(team or key_id or key or per_environment)
    assert ("FCM" in credentials) is bool(fcm)
    assert ("WEB" in credentials) is bool(vapid)
    if "WEB" in credentials:
        assert credentials["WEB"] == {"VAPID_KEY": vapid.replace("\\n", "\n"), "SUBJECT": subject}
    if "APNS" in credentials:
        # The single key is left out only where per-environment ones stand in for it.
        single = {"KEY_ID": key_id, "KEY": key.replace("\\n", "\n")} if key_id or key or not per_environment else {}
        assert {name: credentials["APNS"][name] for name in ("KEY_ID", "KEY") if name in credentials["APNS"]} == single
        assert credentials["APNS"].get("KEYS", {}) == per_environment
        assert (credentials["APNS"]["TEAM_ID"], credentials["APNS"]["TOPIC"]) == (team, topic)

{%- if cookiecutter.oauth_provider != "excluded" %}


@pytest.mark.django_db
@given(people=st.lists(st.tuples(st.booleans(), st.booleans()), max_size=5))
def test_reviewers_are_exactly_the_active_superusers(people):
    with transaction.atomic():
        expected = set()
        for index, (superuser, active) in enumerate(people):
            person = User.objects.create_user(
                username=f"p{index}", email=f"p{index}@example.test", is_superuser=superuser, is_active=active
            )
            if superuser and active:
                expected.add(person.pk)

        assert set(Reviewers().recipients(notice=None).values_list("pk", flat=True)) == expected
        transaction.set_rollback(True)
{%- endif %}


@pytest.mark.parametrize("actor", ["nobody", "self", "someone"])
@given(viewer=st.integers(1, 10**6), other=st.integers(1, 10**6), staff=st.booleans())
def test_an_inbox_names_who_acted_only_as_self_staff_or_other(actor, viewer, other, staff):
    actor_id = {"nobody": None, "self": str(viewer), "someone": f"x{other}"}[actor]
    item = SimpleNamespace(actor_id=actor_id, actor_is_staff=staff)
    serializer = InboxItemSerializer(context={"request": SimpleNamespace(user=SimpleNamespace(pk=viewer))})

    named = serializer.get_actor(item)

    assert named == {"nobody": None, "self": "self", "someone": "staff" if staff else "other"}[actor]
