"""Proxies the sign-in library's table, so its history is this app's and lands in its migrations.

No secret is recorded: a history outlives the row it is of."""

import pghistory
from allauth.mfa.models import Authenticator
from isik.django.apps.common.db import track_events


# Its row moves with every use of it: what a person did is adding or removing one.
@track_events(
    trackers=[pghistory.InsertEvent(), pghistory.DeleteEvent()],
    exclude=["data", "last_used_at"],
    meta={"db_table": "users_second_factor_event"},
)
class RecordedSecondFactor(Authenticator):
    class Meta:
        proxy = True
