from isik.django.apps.notifications.channels import Channel
from isik.django.apps.notifications.choices import Policy

from apps.notifications import kinds


def test_a_kind_is_sent_on_the_channels_it_names_never_elsewhere_and_always_to_a_webhook(monkeypatch):
    """Called here rather than read off the declared kinds: those were built at import, before any test could change
    what builds them."""
    turned_on = {"CHANNELS": ("inbox", "email", "push", "webhook")}
    monkeypatch.setattr(kinds.conf, "setting", lambda name: turned_on[name])

    assert kinds.sent_on(Policy.DEFAULT_ON, Channel.EMAIL, Channel.WEBHOOK) == {
        "inbox": Policy.NEVER,
        "email": Policy.DEFAULT_ON,
        "push": Policy.NEVER,
        "webhook": Policy.MANDATORY,
    }


def test_staff_may_set_any_policy_on_the_channels_named_and_on_no_other():
    assert kinds.staff_may_set(Channel.INBOX, Channel.PUSH) == {
        Channel.INBOX: list(Policy),
        Channel.PUSH: list(Policy),
    }
