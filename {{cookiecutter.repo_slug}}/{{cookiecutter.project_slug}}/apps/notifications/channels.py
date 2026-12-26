"""isik's channels, each leaving out the one-off notices not sent on it: a kind's channels are the same for all of
its notices, and a one-off's are chosen as it is written."""

from isik.django.apps.notifications.channels import Channel, email, inbox, push, register_channel


class _AsWritten:
    def targets(self, notice, kind, users):
        named = notice.snapshot.get("one_off_channels")
        return [] if named is not None and self.name not in named else super().targets(notice, kind, users)


class InboxChannel(_AsWritten, inbox.InboxChannel):
    pass


class EmailChannel(_AsWritten, email.EmailChannel):
    pass


class PushChannel(_AsWritten, push.PushChannel):
    pass


def register():
    register_channel(Channel.INBOX, InboxChannel)
    register_channel(Channel.EMAIL, EmailChannel)
    register_channel(Channel.PUSH, PushChannel)
