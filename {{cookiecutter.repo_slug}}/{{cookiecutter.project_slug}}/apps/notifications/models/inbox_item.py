from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db import track_events
{%- if cookiecutter.offline != "excluded" %}
from isik.django.apps.common.db.models import VersionedModel
{%- endif %}
from isik.django.apps.notifications.audience import bases
{%- if cookiecutter.offline != "excluded" %}
from isik.django.apps.sync.declarations import syncs
{%- endif %}

from apps.common.models.base import primary_key
from apps.notifications.keys import kind_key, user_key


# Whether somebody was told and whether they read it, even after the row goes. Its own actor_id is left out:
# on every event table that name is who wrote the row, and Notice keeps the notice's actor anyway.
{%- if cookiecutter.offline != "excluded" %}
@syncs("inbox", scope="user", viewset="apps.notifications.api.viewsets.inbox.InboxViewSet", indexed=[["created_at"]])
@track_events(exclude=["actor_id", "version"])
class InboxItem(VersionedModel, bases.AbstractInboxItem):
{%- else %}
@track_events(exclude=["actor_id"])
class InboxItem(bases.AbstractInboxItem):
{%- endif %}
    id = primary_key()
    user = user_key("whose inbox it's in")
    kind = kind_key()

    class Meta(bases.AbstractInboxItem.Meta):
        db_table = "notifications_inbox_item"
        verbose_name = _("inbox item")
        verbose_name_plural = _("inbox items")
