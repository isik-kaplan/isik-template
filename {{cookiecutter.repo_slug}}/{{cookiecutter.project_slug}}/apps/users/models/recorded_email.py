"""Proxies the sign-in library's table, so its history is this app's and lands in its migrations."""

from allauth.account.models import EmailAddress
from isik.django.apps.common.db import track_events


@track_events(meta={"db_table": "users_email_event"})
class RecordedEmail(EmailAddress):
    class Meta:
        proxy = True
