"""The last day each account was used, by whatever way in: signing in isn't enough, since an app or a token goes on
for months without it. And the time zone it was used in, where the device says. One write a day per person, and one
when that changes, which move neither the row's version nor its history."""

from urllib.parse import unquote

from django.contrib.auth.signals import user_logged_in
from django.dispatch import receiver
from django.utils import timezone
from isik.django.apps.common.middleware import Middleware

from apps.common.time_zones import zone_named
{% if cookiecutter.impersonation != "excluded" -%}
from apps.users.impersonation import impersonator_pk
{% endif -%}
from apps.users.models.user import User
from apps.users.second_factor_gate import signed_in_by_session


TIME_ZONE_HEADER = "X-Time-Zone"


def record_use(user, time_zone=""):
    today, news = timezone.localdate(), {}
    if user.last_used_on != today:
        # Any use calls off the deletion they were warned of (apps.users.inactive_accounts).
        news = {"last_used_on": today, "inactivity_warning": None}
    if time_zone != user.time_zone and zone_named(time_zone):
        news["time_zone"] = time_zone
    if not news:
        return
    User.objects.filter(pk=user.pk).update(**news)
    # On the instance too, or its next full save would put the old ones back.
    for field, value in news.items():
        setattr(user, field, value)


@receiver(user_logged_in)
def used_by_signing_in(sender, user, **kwargs):
    record_use(user)


class LastUseMiddleware(Middleware):
    """After the view, when DRF has put whoever a token authenticated on the request."""

    def after(self, request, response):
{%- if cookiecutter.impersonation != "excluded" %}
        # Support signed in as them is not them.
        if impersonator_pk(request) is not None:
            return response
{%- endif %}
        user = signed_in_by_session(request)
        if user is not None:
            # The website sends its cookie's value as it stands, percent-encoded.
            record_use(user, unquote(request.headers.get(TIME_ZONE_HEADER, "")))
        return response
