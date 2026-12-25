"""Whatever staff ask of any kind on any channel, a change the code allows is made there alone, and no other is."""

import pytest
from django.contrib.auth.models import Permission as PermissionRow
from django.db import transaction
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.notifications.choices import Policy
from isik.django.apps.notifications.kinds import kinds

from apps.common.links import api_path
from apps.notifications.models import NoticeKindPolicy
from apps.users.permissions import Permission
from apps.users.tests import conftest as users


alice = users.alice

pytestmark = pytest.mark.django_db

KINDS = sorted(kinds())
# No longer declared: its row stays, for what was sent of it.
RETIRED = "retired_kind"
ASKED = st.tuples(
    st.sampled_from([*KINDS, RETIRED]),
    st.sampled_from(["inbox", "email", "push", "webhook", "pigeon"]),
    st.sampled_from([*Policy.values, None]),
)


@given(asked=st.lists(ASKED, min_size=1, max_size=4))
@example(asked=[("account_changed", "inbox", "never"), ("account_changed", "inbox", None)])
@example(asked=[("signed_out_by_policy", "inbox", "never"), (RETIRED, "inbox", "never")])
def test_only_what_the_code_allows_changes(client, alice, asked):
    with transaction.atomic():
        alice.user_permissions.add(PermissionRow.objects.get(codename=Permission.NOTIFICATIONS_MANAGE_NOTICE_POLICY))
        client.force_login(alice)
        NoticeKindPolicy.objects.create(name=RETIRED, channels={}, scope="single", source="trigger", variants=[])
        expected = dict(NoticeKindPolicy.objects.values_list("name", "channels"))

        for name, channel, policy in asked:
            row = NoticeKindPolicy.objects.get(name=name)
            allowed = kinds()[name].allowed_policies(channel) if name != RETIRED else ()
            answer = client.post(
                api_path("notifications:notice-kind-policies-channel", row.pk),
                {"channel": channel, "policy": policy},
                content_type="application/json",
            )
            # Putting back what nobody changed is no change, wherever it is asked.
            assert answer.status_code == (200 if policy is None or policy in allowed else 400), answer.content
            if allowed:
                now = kinds()[name].policies[channel] if policy is None else policy
                expected[name] = {**expected[name], channel: now}

        assert dict(NoticeKindPolicy.objects.values_list("name", "channels")) == expected
        shown = {row["name"]: row for row in client.get(api_path("notifications:notice-kind-policies-list")).json()}
        assert {name: row["channels"] for name, row in shown.items()} == expected
        assert shown[RETIRED]["changeable"] == []
        transaction.set_rollback(True)
