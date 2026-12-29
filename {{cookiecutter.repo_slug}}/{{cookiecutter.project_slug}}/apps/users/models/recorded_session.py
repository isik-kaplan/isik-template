"""Proxies the sign-in library's table, so its history is this app's and lands in its migrations.

No session key or IP address is recorded: a history outlives the row it is of."""

import pghistory
from allauth.usersessions.models import UserSession
from isik.django.apps.common.db import track_events


@track_events(
    trackers=[pghistory.InsertEvent(), pghistory.DeleteEvent()],
    exclude=["session_key", "ip", "data", "last_seen_at"],
    meta={"db_table": "users_session_event"},
)
class RecordedSession(UserSession):
    class Meta:
        proxy = True
