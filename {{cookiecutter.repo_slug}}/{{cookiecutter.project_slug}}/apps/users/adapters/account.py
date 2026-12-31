import posixpath

from allauth.account.adapter import DefaultAccountAdapter
from allauth.account.internal.stagekit import clear_login
from allauth.core import context as allauth_context
{%- if cookiecutter.phone != "excluded" %}
from django.conf import settings
{%- endif %}
from django.core.exceptions import PermissionDenied
from django.utils import translation
{%- if cookiecutter.phone != "excluded" %}
from django.utils.translation import gettext
{%- endif %}
from isik.django.apps.notifications.kinds import raise_notice
{%- if cookiecutter.phone != "excluded" %}
from isik.django.sms import SMSError, send_sms
{%- endif %}

from apps.common.client_ip import client_ip
from apps.common.email import mjml_template, text_template
from apps.common.language import saved_language
{%- if cookiecutter.phone != "excluded" %}
from apps.common.logging import SMS_FAILED, log
{%- endif %}
from apps.common.time_zones import written_in
{%- if cookiecutter.legal_documents != "excluded" %}
from apps.documents.acceptances import accept_once_saved
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
from apps.invitations.address_code import AddressCodeProcess, invitation_to_confirm
from apps.invitations.lookup import carried_by
{%- endif %}
from apps.notifications.kinds import ACCOUNT_CHANGED
from apps.users.age import remember_checked
from apps.users.login_policy import admits, admits_signing_in
{%- if cookiecutter.phone != "excluded" %}
from apps.users.models import User
{%- endif %}
from apps.users.models.site_settings import SiteSettings
from apps.users.reauthentication.proof import has_proven_who_they_are
from apps.users.tasks.account_mail import send_account_mail


class AccountAdapter(DefaultAccountAdapter):
    """Signup policy plus MJML-rendered account emails."""

    # Callers already pass the full "account/email/<flow>" prefix. A str, not a Path: the template
    # loader's cache misses on a Path.
    email_folder = ""

    def get_client_ip(self, request):
        """nginx's answer, not allauth's X-Forwarded-For reading, which would see the frontend's address."""
        ip = client_ip(request)
        if not ip:
            raise PermissionDenied("Unable to determine client IP address")
        return ip

    def authenticate(self, request, **credentials):
        # allauth returns a user its backend refused (to explain inactivity), which would bypass the policy.
        user = super().authenticate(request, **credentials)
        return user if user is None or admits(user, SiteSettings.current().login_policy) else None

    def pre_login(self, request, user, **kwargs):
        """Every way in passes here, a passkey too, which no backend's `authenticate` ever sees."""
        if user.is_active and not admits_signing_in(user):
            clear_login(request)
            return self.respond_user_inactive(request, user)
        return super().pre_login(request, user, **kwargs)

    def is_open_for_signup(self, request):
        """The site settings' answer. The social adapter asks this one too, so a provider can't open what this
        closes."""
        policy = SiteSettings.cached().signup_policy
{%- if cookiecutter.invitations != "excluded" %}
        if policy == SiteSettings.SignupPolicy.INVITATIONS:
            return carried_by(request) is not None
{%- endif %}
        return policy == SiteSettings.SignupPolicy.OPEN

    def is_reauthentication_required(self, *, app, **kwargs):
        """Our proof answers allauth's own check, which counts no provider's proof and so would turn it away."""
        return super().is_reauthentication_required(app=app) and not has_proven_who_they_are(allauth_context.request)

    def populate_username(self, request, user):
        """Never invent a handle out of the name and the address: having none is allowed."""

    def save_user(self, request, user, form, commit=True):
        # A provider's signup comes through here too.
        checked_against = form.cleaned_data.get("age_checked_against")
        if checked_against:
            remember_checked(user, checked_against)
{%- if cookiecutter.legal_documents != "excluded" %}
        user = super().save_user(request, user, form, commit=commit)
        accept_once_saved(user)
        return user
{%- else %}
        return super().save_user(request, user, form, commit=commit)
{%- endif %}

{%- if cookiecutter.invitations != "excluded" %}

    def send_confirmation_mail(self, request, emailconfirmation, signup):
        """A link, or a code where an invitation names the address: see apps.invitations.address_code."""
        user = emailconfirmation.email_address.user
        if invitation_to_confirm(user):
            AddressCodeProcess.initiate(request=request, user=user, email=user.email)
        else:
            super().send_confirmation_mail(request, emailconfirmation, signup)
{%- endif %}

    # send_mail() gets no request; allauth's request ContextVar is the only way to reach it.
    def send_notification_mail(self, template_prefix, user, context=None, email=None):
        """allauth's own names nobody to send_mail, which needs them: for their language, their time and their inbox."""
        super().send_notification_mail(template_prefix, user, {**(context or {}), "user": user}, email)

    def send_mail(self, template_prefix, email, context):
        request = allauth_context.request
        context = {**context, "email": email}
        prefix = f"{self.email_folder}{template_prefix}"
        # The active language is whoever triggered the send, not necessarily the recipient.
        with translation.override(saved_language(context.get("user")) or translation.get_language()):
            if "timestamp" in context:
                zone = getattr(context.get("user"), "time_zone", None)
                context["timestamp"] = written_in(zone, context["timestamp"])
            html_content = mjml_template(f"{prefix}/message.html", context, request)
            text_content = text_template(f"{prefix}/message.txt", context, request)
            subject = text_template(f"{prefix}/subject.txt", context, request).strip()
        user = context.get("user")
        # Rendered here, where the request is; sent by the worker so a hung SMTP host can't block the request.
        send_account_mail.delay(
            subject, text_content, html_content, email, prefix, str(user.pk) if user and user.pk else None
        )
        variant = posixpath.basename(prefix)
        if user is not None and user.pk and variant in ACCOUNT_CHANGED.variants:
            raise_notice(ACCOUNT_CHANGED, variant=variant, snapshot={"user": str(user.pk)})
{%- if cookiecutter.phone != "excluded" %}

    # allauth leaves where a phone number lives to the project; here it's two columns on User.
    def get_phone(self, user):
        return (user.phone, user.phone_verified) if user.phone else None

    def set_phone(self, user, phone, verified):
        user.phone, user.phone_verified = phone, verified
        user.save(update_fields=["phone", "phone_verified"])

    def set_phone_verified(self, user, phone):
        # A changed number reaches the account only here, once its code came back: allauth never set_phone()s it.
        self.set_phone(user, phone, True)

    def get_user_by_phone(self, phone):
        return User.objects.filter(phone=phone).first()

    def send_verification_code_sms(self, user, phone, code, **kwargs):
        # In the recipient's language, as their mail is.
        with translation.override(saved_language(user) or translation.get_language()):
            body = gettext("%(code)s is your %(project)s code.") % {"code": code, "project": settings.PROJECT_NAME}
        try:
            send_sms(phone, body)
        except SMSError as error:
            # Not a 500 halfway through a signup: the code step stays up, to resend or change the number.
            log(SMS_FAILED, user=str(user.pk), error=type(error).__name__)
{%- endif %}
