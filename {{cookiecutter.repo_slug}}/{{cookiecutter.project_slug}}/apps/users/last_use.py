"""The last day each account was used, by whatever way in: signing in isn't enough, since an app or a token goes on
for months without it. One write a day per person, which moves neither the row's version nor its history."""

from django.contrib.auth.signals import user_logged_in
from django.dispatch import receiver
from django.utils import timezone
from isik.django.apps.common.middleware import Middleware

{% if cookiecutter.impersonation != "excluded" -%}
from apps.users.impersonation import impersonator_pk
{% endif -%}
from apps.users.models.user import User
from apps.users.second_factor_gate import signed_in_by_session


def record_use(user):
    today = timezone.localdate()
    if user.last_used_on == today:
        return
    # Any use calls off the deletion they were warned of (apps.users.inactive_accounts).
    User.objects.filter(pk=user.pk).update(last_used_on=today, inactivity_warning=None)
    # On the instance too, or its next full save would put the old day back.
    user.last_used_on, user.inactivity_warning = today, None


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
            record_use(user)
        return response
