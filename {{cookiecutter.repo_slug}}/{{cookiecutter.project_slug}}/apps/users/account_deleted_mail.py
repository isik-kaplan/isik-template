"""The last email an account gets: that it is gone."""

from django.conf import settings
from django.db import transaction
from django.utils import timezone, translation
{%- if cookiecutter.billing != "excluded" %}
from isik.django.apps.billing.operations import has_renewing_subscription
{%- endif %}

from apps.common.email import mjml_template, text_template
from apps.common.language import saved_language
from apps.users.deletion import UNTOLD
from apps.users.erasures import tombstone_address
from apps.users.models.user import User
from apps.users.tasks.account_mail import send_account_mail


PREFIX = "account/email/account_deleted"


def tell_deleted(user):
    """Has the address `user`'s account holds now told it is deleted, once the deletion commits."""
    if getattr(user, UNTOLD, False):
        return
    # Locked and read afresh: of two deletions at once, the second finds nobody left to tell.
    person = User.objects.select_for_update().filter(pk=user.pk).first()
    if person is None or person.email == tombstone_address(person):
        return
    address = person.email
    # Never the active language: it is the staff member's, or the worker's.
    language = saved_language(person) or settings.LANGUAGE_CODE
    # Whatever BILLING__ENABLED says now: the store charges on until they cancel there.
    renews = {% if cookiecutter.billing != "excluded" %}has_renewing_subscription(person){% else %}False{% endif %}
    # Rendered there too, and robust: nothing about the mail may fail the deletion, or the next one of a sweep.
    transaction.on_commit(lambda: _send(address, language, renews), robust=True)


def _send(address, language, renews):
    context = {"deleted_on": timezone.localdate(), "store_subscription_renews": renews}
    with translation.override(language):
        html = mjml_template(f"{PREFIX}/message.html", context)
        text = text_template(f"{PREFIX}/message.txt", context)
        subject = text_template(f"{PREFIX}/subject.txt", context).strip()
    # Unrecorded: the deletion has just erased the address, and a record would keep it.
    send_account_mail.delay(subject, text, html, address, record=False)
