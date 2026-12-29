"""Proxies the sign-in library's table, so its history is this app's and lands in its migrations.

No provider's id or token is recorded: a history outlives the row it is of."""

import pghistory
from allauth.socialaccount.models import SocialAccount
from isik.django.apps.common.db import track_events


@track_events(
    trackers=[pghistory.InsertEvent(), pghistory.DeleteEvent()],
    exclude=["uid", "extra_data", "last_login"],
    meta={"db_table": "users_connection_event"},
)
class RecordedConnection(SocialAccount):
    class Meta:
        proxy = True
