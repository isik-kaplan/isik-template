"""Every kind of notice this deployment can raise or record: a kind is a key and a protected row, so it is
named here rather than invented where it's raised. Each says what it is, in the request's language, so a client
renders it from the API alone."""
{%- if cookiecutter.billing != "excluded" %}

from datetime import timedelta
{%- endif %}

from django.utils.translation import gettext_lazy as _
from isik.django.apps.notifications import conf
from isik.django.apps.notifications.audiences import Field
from isik.django.apps.notifications.channels import Channel
from isik.django.apps.notifications.choices import Policy
from isik.django.apps.notifications.kinds import PushContent, Source, declare_kind
{%- if cookiecutter.billing != "excluded" %}

from apps.billing.audiences import StillOnTrial
from apps.common.email import text_template
{%- endif %}


def sent_on(policy, *channels):
    """`policy` on `channels` and NEVER on every other channel turned on: a kind names each one. An endpoint has
    nobody to choose for it, so the webhook is MANDATORY wherever it's sent. A channel that isn't turned on, push
    without {{ cookiecutter.project_slug }}.settings.PUSH_CREDENTIALS say, is left out."""

    def on(channel):
        if channel not in channels:
            return Policy.NEVER
        return Policy.MANDATORY if channel == Channel.WEBHOOK else policy

    return {channel: on(channel) for channel in conf.setting("CHANNELS")}


def staff_may_set(*channels):
    """For `admin_may_set`: staff may set the kind to any policy on `channels`. Name only channels it has words for, and
    never offer MANDATORY for marketing, which people must be able to refuse."""
    return {channel: list(Policy) for channel in channels}


# Names people typed stay off lock screens and Apple's and Google's servers: a push says what kind of thing
# happened, and the app shows the rest.
PRIVATE_PUSH = PushContent(private=True, badge=True)

# What an owner hears of their own tokens and applications{% if cookiecutter.webhooks != "excluded" %}, which an endpoint may also be sent{% endif %}.
OWNER_CHANNELS = (Channel.INBOX, Channel.EMAIL, Channel.WEBHOOK, Channel.PUSH)

# Trigger-sourced: the database writes these, on the models that declare them.
{%- if cookiecutter.personal_access_tokens != "excluded" %}
TOKEN_CREATED = declare_kind(
    "token_created",
    label=_("New personal access tokens"),
    description=_("When a personal access token is made for your account."),
    message=_('A personal access token named "%(name)s" was created.'),
)
TOKEN_REVOKED = declare_kind(
    "token_revoked",
    label=_("Revoked personal access tokens"),
    description=_("When one of your personal access tokens is revoked."),
    message=_('The personal access token named "%(name)s" was revoked.'),
)
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
SUPPORT_SESSION_STARTED = declare_kind(
    "support_session_started",
    label=_("Support signing in as you"),
    description=_("When somebody from support signs in as you to help. You can't turn this off."),
    message=_("%(impersonator_label)s from support signed in as you."),
)
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
APPLICATION_REVIEWED = declare_kind(
    "application_reviewed",
    variants=("approved", "withdrawn"),
    label=_("Your applications being approved or withdrawn"),
    description=_("When staff approve or withdraw an application you registered."),
    message=lambda data, variant: (
        _('Your application "%(name)s" was approved.')
        if variant == "approved"
        else _('Your application "%(name)s" was withdrawn.')
    )
    % data,
)
# Kept from everybody but the reviewers (apps.notifications.visible_kinds): nobody else is ever sent it.
APPLICATION_TAKEN_DOWN = declare_kind(
    "application_taken_down",
    variants=("withdrawn", "disabled"),
    label=_("Applications taken down"),
    description=_("When any application here is withdrawn, or switched off by whoever registered it."),
    message=lambda data, variant: (
        _('The application "%(name)s" was withdrawn.')
        if variant == "withdrawn"
        else _('The application "%(name)s" was switched off by whoever registered it.')
    )
    % data,
)
REVIEWER_KINDS = {APPLICATION_TAKEN_DOWN}
# What only an OAuth provider sends: with OAUTH_PROVIDER__MODE off, nobody is shown them.
APPLICATION_KINDS = {APPLICATION_REVIEWED, APPLICATION_TAKEN_DOWN}
{%- endif %}

# Raised by the application, for changes no row of ours shows.
SIGNED_OUT_BY_POLICY = declare_kind(
    "signed_out_by_policy",
    audience=Field("user"),
    channels=sent_on(Policy.MANDATORY, Channel.INBOX, Channel.EMAIL, Channel.PUSH),
    push=PushContent(badge=True),
    label=_("Signed out by policy"),
    description=_("When signing in is restricted and you are signed out."),
    message=_("Signing in is restricted for the moment, so you were signed out."),
)
# By mail alone: asking signs the person out everywhere, so no inbox of theirs is open to read it in.
DELETION_SCHEDULED = declare_kind(
    "deletion_scheduled",
    audience=Field("user"),
    channels=sent_on(Policy.MANDATORY, Channel.EMAIL),
    label=_("Account deletion scheduled"),
    description=_("When you ask for your account to be deleted."),
    message=_("Your account will be deleted on %(date)s. Sign in before then to keep it."),
)
# By mail alone: nobody has opened the app or the site for a long time, and its deletion waits for the mail to be sent.
INACTIVITY_WARNING = declare_kind(
    "inactivity_warning",
    audience=Field("user"),
    channels=sent_on(Policy.MANDATORY, Channel.EMAIL),
    label=_("Unused account being deleted"),
    description=_("Before your account is deleted because it was not used. You can't turn this off."),
    message=_("Your unused account will be deleted on %(date)s. Use it before then to keep it."),
)
# Mandatory: somebody else signing in with your password cancels it too.
DELETION_CANCELLED = declare_kind(
    "deletion_cancelled",
    audience=Field("user"),
    channels=sent_on(Policy.MANDATORY, Channel.INBOX, Channel.EMAIL, Channel.PUSH),
    push=PushContent(badge=True),
    label=_("Account deletion cancelled"),
    description=_("When signing in cancels your account's deletion."),
    message=_("Signing in cancelled your account's deletion, so it stays."),
)
{%- if cookiecutter.legal_documents != "excluded" %}
# A service mail everybody gets, so it is kept out of the choices people see (apps.notifications.visible_kinds).
NEW_LEGAL_VERSION = declare_kind(
    "new_legal_version",
    audience=Field("user"),
    channels=sent_on(Policy.MANDATORY, Channel.EMAIL),
    label=_("New versions of legal documents"),
    description=_("When a new version of a legal document is published. You can't turn this off."),
    message=_("Version %(label)s of %(title)s is published."),
)
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
# Mandatory: somebody asked for it, and it can be downloaded for a few days only.
DATA_EXPORT = declare_kind(
    "data_export",
    variants=("ready", "failed"),
    audience=Field("user"),
    channels=sent_on(Policy.MANDATORY, Channel.INBOX, Channel.EMAIL, Channel.PUSH),
    push=PushContent(badge=True),
    label=_("A copy of your data"),
    description=_("When a copy of your data is ready to download, or couldn't be made. You can't turn this off."),
    message=lambda data, variant: (
        _("A copy of your data is ready. Download it from your profile until %(until)s.")
        if variant == "ready"
        else _("A copy of your data couldn't be made. Ask for it again from your profile.")
    )
    % data,
)
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
# On unless they turn it off: whoever asked for the file may well be watching it being made.
PEOPLE_EXPORT = declare_kind(
    "people_export",
    variants=("ready", "failed"),
    audience=Field("user"),
    channels=sent_on(Policy.DEFAULT_ON, Channel.INBOX, Channel.EMAIL, Channel.PUSH),
    push=PushContent(badge=True),
    label=_("Your exports of people"),
    description=_("When a spreadsheet of people you asked for is ready, or couldn't be made."),
    message=lambda data, variant: (
        _("Your export of people is ready. Download it from the admin.")
        if variant == "ready"
        else _("Your export of people couldn't be made. Try again from the admin.")
    ),
)
{%- endif %}
# Mandatory: it changes how they sign in, and staff did it.
SECOND_FACTOR_RESET = declare_kind(
    "second_factor_reset",
    audience=Field("user"),
    channels=sent_on(Policy.MANDATORY, Channel.INBOX, Channel.EMAIL, Channel.PUSH),
    push=PushContent(badge=True),
    label=_("Two-factor authentication reset by staff"),
    description=_("When staff remove your authenticator apps, passkeys and recovery codes. You can't turn this off."),
    message=_("Staff reset your two-factor authentication. Set it up again from your profile."),
)
# Sent ahead of MFA__REQUIRED_FROM: once when the rule starts covering them, a week before, and the day before.
SECOND_FACTOR_REMINDERS = {
    "covered": _("Two-factor authentication will be required for your account from %(date)s. Set it up now."),
    "week": _("In a week, from %(date)s, two-factor authentication will be required for your account."),
    "day": _("Tomorrow, %(date)s, two-factor authentication will be required for your account."),
}
SECOND_FACTOR_REMINDER = declare_kind(
    "second_factor_reminder",
    variants=tuple(SECOND_FACTOR_REMINDERS),
    audience=Field("user"),
    channels=sent_on(Policy.MANDATORY, Channel.INBOX, Channel.EMAIL),
    label=_("Two-factor authentication becoming required"),
    description=_("Before two-factor authentication becomes required for your account. You can't turn this off."),
    message=lambda data, variant: SECOND_FACTOR_REMINDERS[variant] % data,
)
{%- if cookiecutter.billing != "excluded" %}


def in_a_template(kind):
    """The inbox's and the phone's words, from the kind's own message.txt."""

    def message(data, variant):
        text = text_template(f"notifications/{kind}/message.txt", {"data": data, "variant": variant})
        # One line, whatever lines the template and what it includes are written on.
        return " ".join(text.split())

    return message


SUBSCRIPTION_CHANGED = declare_kind(
    "subscription_changed",
    variants=("payment_failed", "ended", "refunded", "trial_ended"),
    audience=Field("user"),
    channels=sent_on(Policy.DEFAULT_ON, Channel.INBOX, Channel.EMAIL, Channel.PUSH),
    admin_may_set=staff_may_set(Channel.INBOX, Channel.EMAIL, Channel.PUSH),
    push=PushContent(badge=True),
    label=_("Problems with your subscription"),
    description=_("When a payment fails, your subscription or free trial ends, or a purchase is refunded."),
    message=in_a_template("subscription_changed"),
)
SUBSCRIPTION_UPDATED = declare_kind(
    "subscription_updated",
    variants=("started", "trial_converted", "switched", "cancelled", "trial_cancelled"),
    audience=Field("user"),
    channels=sent_on(Policy.DEFAULT_ON, Channel.INBOX, Channel.EMAIL, Channel.PUSH),
    admin_may_set=staff_may_set(Channel.INBOX, Channel.EMAIL, Channel.PUSH),
    push=PushContent(badge=True),
    label=_("Changes to your subscription"),
    description=_("When your subscription starts, changes to another plan or is cancelled."),
    message=in_a_template("subscription_updated"),
)
# Off until somebody asks for it: a monthly plan would say so every month, and the store sends a receipt.
SUBSCRIPTION_RENEWED = declare_kind(
    "subscription_renewed",
    variants=("renewed",),
    audience=Field("user"),
    channels=sent_on(Policy.DEFAULT_OFF, Channel.INBOX, Channel.EMAIL, Channel.PUSH),
    admin_may_set=staff_may_set(Channel.INBOX, Channel.EMAIL, Channel.PUSH),
    push=PushContent(badge=True),
    label=_("Your subscription renewing"),
    description=_("Each time your subscription renews. Off unless you turn it on."),
    message=in_a_template("subscription_renewed"),
)
TRIAL_ENDING = declare_kind(
    "trial_ending",
    audience=StillOnTrial("user"),
    channels=sent_on(Policy.DEFAULT_ON, Channel.INBOX, Channel.EMAIL, Channel.PUSH),
    admin_may_set=staff_may_set(Channel.INBOX, Channel.EMAIL, Channel.PUSH),
    # Not kept for a phone that is off: it would turn up after the trial has ended.
    push=PushContent(badge=True, ttl=timedelta(hours=6)),
    label=_("Your free trial ending"),
    description=_("The day before your free trial becomes a paid subscription."),
    message=in_a_template("trial_ending"),
)
# With BILLING__ENABLED off, nobody is shown them.
BILLING_KINDS = {SUBSCRIPTION_CHANGED, SUBSCRIPTION_UPDATED, SUBSCRIPTION_RENEWED, TRIAL_ENDING}
{%- endif %}


def _one_off(name, policy, *, label, description, admin_may_set=None):
    return declare_kind(
        name,
        audience=Field("user"),
        channels=sent_on(policy, Channel.INBOX, Channel.EMAIL, Channel.PUSH),
        admin_may_set=admin_may_set,
        push=PushContent(badge=True),
        label=label,
        description=description,
        message="%(body)s",
        title="%(title)s",
    )


# What staff or code say once (apps.notifications.one_off), on the channels each one names.
ONE_OFF = _one_off(
    "one_off",
    Policy.DEFAULT_ON,
    label=_("Announcements"),
    description=_("News about this service, such as planned maintenance."),
)
# Nothing to choose about it, so it is kept out of the choices people see (apps.notifications.visible_kinds).
ONE_OFF_FORCED = _one_off(
    "one_off_forced",
    Policy.MANDATORY,
    label=_("Important announcements"),
    description=_("Announcements everybody they are for gets. You can't turn this off."),
)
# Off until somebody asks for it: marketing takes consent, so no policy of staff's may turn it on for them.
ONE_OFF_MARKETING = _one_off(
    "one_off_marketing",
    Policy.DEFAULT_OFF,
    label=_("Offers and promotions"),
    description=_("Offers and other marketing. Off unless you turn it on."),
)
NOTIFICATION_SETTINGS_FORCED = declare_kind(
    "notification_settings_forced",
    audience=Field("user"),
    channels=sent_on(Policy.MANDATORY, Channel.INBOX),
    label=_("Notification settings changed by staff"),
    description=_("When staff turn one of your notifications on or off for you, or let you choose again."),
    message=_("Staff changed one of your notification settings."),
)
ACCOUNT_CHANGES = {
    "password_changed": _("Your password was changed."),
    "password_set": _("A password was set on your account."),
    "email_changed": _("Your primary email address was changed."),
    "email_deleted": _("An email address was removed from your account."),
    "totp_activated": _("An authenticator app was turned on."),
    "totp_deactivated": _("An authenticator app was turned off."),
    "recovery_codes_generated": _("New recovery codes were made."),
    "webauthn_added": _("A passkey was added."),
    "webauthn_removed": _("A passkey was removed."),
    "account_connected": _("A sign-in provider was connected."),
    "account_disconnected": _("A sign-in provider was disconnected."),
}
# allauth already emails these, whatever anybody chooses; this puts them in the inbox too, unless turned off.
ACCOUNT_CHANGED = declare_kind(
    "account_changed",
    variants=tuple(ACCOUNT_CHANGES),
    audience=Field("user"),
    channels=sent_on(Policy.DEFAULT_ON, Channel.INBOX, Channel.PUSH),
    # Not email: allauth mails these itself.
    admin_may_set=staff_may_set(Channel.INBOX, Channel.PUSH),
    push=PushContent(badge=True),
    label=_("Changes to your account, in your inbox"),
    description=_("Password, email, two-factor and sign-in provider changes."),
    message=lambda data, variant: ACCOUNT_CHANGES.get(variant, _("Something changed on your account.")),
)

# allauth's own mail: sent at once, as allauth sends it, and recorded beside everything else sent. Named for staff,
# with the mail's own template as its description.
SIGN_IN_MAIL = {
    "account/email/account_already_exists": _("Account already exists"),
    "account/email/email_changed": _("Email address changed"),
    "account/email/email_confirm": _("Email address confirmation"),
    "account/email/email_confirmation": _("Email address confirmation link"),
    "account/email/email_confirmation_signup": _("Sign-up confirmation link"),
    "account/email/email_deleted": _("Email address removed"),
    "account/email/login_code": _("Sign-in code"),
    "account/email/password_changed": _("Password changed"),
    "account/email/password_reset": _("Password reset"),
    "account/email/password_reset_code": _("Password reset code"),
    "account/email/password_reset_key": _("Password reset link"),
    "account/email/password_set": _("Password set"),
    "account/email/unknown_account": _("No account for this address"),
    "mfa/email/recovery_codes_generated": _("Recovery codes made"),
    "mfa/email/totp_activated": _("Authenticator app turned on"),
    "mfa/email/totp_deactivated": _("Authenticator app turned off"),
    "mfa/email/webauthn_added": _("Passkey added"),
    "mfa/email/webauthn_removed": _("Passkey removed"),
{%- if cookiecutter.social_login != "excluded" %}
    "socialaccount/email/account_connected": _("Sign-in provider connected"),
    "socialaccount/email/account_disconnected": _("Sign-in provider disconnected"),
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
    "invitations/email/address_code": _("Code for an invited address"),
    "invitations/email/direct_invitation": _("Invitation"),
{%- endif %}
}
RECORDED_MAIL = {
    prefix: declare_kind(
        f"mail_{prefix.rsplit('/', 1)[-1]}",
        source=Source.RECORDED,
        # Kept out of the kinds people see (apps.notifications.visible_kinds), so it is named for staff alone.
        label=label,
        description=prefix,
    )
    for prefix, label in SIGN_IN_MAIL.items()
}
