"""Accounts nobody has used for a long time: who is warned, and who is then deleted (ACCOUNTS__INACTIVE, or the site
settings'). Read again under a lock for each person, so a use in the meantime counts."""

from datetime import timedelta

from django.conf import settings
from django.db.models import Exists, OuterRef{% if cookiecutter.billing != "excluded" %}, Q{% endif %}
from django.db.models.signals import post_save
from django.dispatch import receiver
{%- if cookiecutter.billing != "excluded" %}
from django.utils import timezone
{%- endif %}
from isik.django.apps.notifications.channels import Channel
from isik.django.apps.notifications.choices import DeliveryState

{% if cookiecutter.billing != "excluded" -%}
from apps.billing.models import Subscription
{% endif -%}
from apps.notifications.models import Delivery, Notice
from apps.users.models.site_settings import SiteSettings
from apps.users.models.user import User
from apps.users.refused_addresses import with_refusals
from apps.users.site_decides import SITE, inactive_after_days, inactive_warning_days


def _unused_since(day):
    """Never staff, nor a deactivated account, whose person can't sign in to keep it. One whose deletion is pending
    is that sweep's."""
    people = User.objects.filter(
        last_used_on__lte=day, is_active=True, is_staff=False, is_superuser=False, deletes_at__isnull=True
    )
{%- if cookiecutter.billing != "excluded" %}
    # Paid time left, renewing or not: deleting wouldn't stop the store charging, and would take what they paid for.
    # One with no end was bought for good.
    paid = Q(expires_at__gt=timezone.now()) | Q(expires_at__isnull=True)
    paying = Subscription.objects.filter(paid, holder=OuterRef("pk"))
    return people.exclude(Exists(paying))
{%- else %}
    return people
{%- endif %}


def to_warn(today):
    """Those not warned since they last used it. A warning pruned with its notice counts for nothing, so one that
    never got through is tried again then."""
    warned = Notice.objects.filter(pk=OuterRef("inactivity_warning"))
    return _unused_since(today - timedelta(days=inactive_after_days() - inactive_warning_days())).exclude(
        Exists(warned)
    )


def to_delete(today):
    """Those whose warning was really sent the full time ago and never came back, and named a day that has come: the
    days may have been changed since. Nobody whose address is refused: they may never have read it."""
    told = Delivery.objects.filter(
        notice=OuterRef("inactivity_warning"),
        channel=Channel.EMAIL,
        state=DeliveryState.SENT,
        email__returned_at__isnull=True,
        sent_at__date__lte=today - timedelta(days=inactive_warning_days()),
        notice__snapshot__date__lte=today.isoformat(),
    )
    people = _unused_since(today - timedelta(days=inactive_after_days())).filter(Exists(told))
    return with_refusals(people).filter(email_refused_at__isnull=True)


def forget_warnings():
    User.objects.filter(inactivity_warning__isnull=False).update(inactivity_warning=None)


@receiver(post_save, sender=SiteSettings)
def forget_once_switched_off(sender, instance, **kwargs):
    """At once, not at the next daily run, which may come after it is switched on again."""
    if settings.DELETE_INACTIVE == SITE and not instance.delete_inactive:
        forget_warnings()
