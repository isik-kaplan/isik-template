from isik.django.apps.notifications.audiences import Field
from isik.django.apps.notifications.channels import Channel
from isik.django.apps.notifications.choices import Policy
from isik.django.apps.notifications.kinds import PushContent

from apps.notifications import channels, kinds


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


def test_a_one_off_goes_to_the_person_on_every_channel_that_shows_words_as_it_was_written(monkeypatch):
    """Called here, as above: the kinds it makes were declared at import."""
    monkeypatch.setattr(kinds.conf, "setting", lambda name: {"CHANNELS": ("inbox", "email", "push", "webhook")}[name])
    monkeypatch.setattr(kinds, "declare_kind", lambda *named, **declared: (named, declared))

    declared = {"label": "News", "description": "What is new."}
    named, made = kinds._one_off("news", Policy.DEFAULT_ON, admin_may_set={"inbox": []}, **declared)
    audience = made.pop("audience")
    assert (type(audience), vars(audience)) == (Field, vars(Field("user")))
    assert (named, made) == (
        ("news",),
        {
            "channels": {
                "inbox": Policy.DEFAULT_ON,
                "email": Policy.DEFAULT_ON,
                "push": Policy.DEFAULT_ON,
                "webhook": Policy.NEVER,
            },
            "admin_may_set": {"inbox": []},
            "push": PushContent(badge=True),
            "message": "%(body)s",
            "title": "%(title)s",
            **declared,
        },
    )
    assert kinds._one_off("news", Policy.DEFAULT_ON, **declared)[1]["admin_may_set"] is None


def test_the_three_channels_that_leave_out_a_one_off_replace_isiks(monkeypatch):
    registered = {}
    monkeypatch.setattr(channels, "register_channel", registered.__setitem__)

    channels.register()

    assert registered == {
        Channel.INBOX: channels.InboxChannel,
        Channel.EMAIL: channels.EmailChannel,
        Channel.PUSH: channels.PushChannel,
    }
