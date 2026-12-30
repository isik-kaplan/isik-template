from allauth.core.exceptions import ImmediateHttpResponse
from allauth.socialaccount.adapter import DefaultSocialAccountAdapter
from allauth.socialaccount.providers.base.constants import AuthProcess
from django.conf import settings
from django.shortcuts import redirect
from django.utils import timezone
from isik.django.apps.common.db.orm import with_python_defaults

{% if cookiecutter.legal_documents != "excluded" %}from apps.documents.acceptances import accept_once_saved
{% endif %}{% if cookiecutter.invitations != "excluded" %}from apps.invitations.lookup import carried_by
from apps.invitations.services import meant_for
{% endif %}from apps.users.login_policy import admits_signing_in
from apps.users.reauthentication.proof import is_proving, proof_outcome_url, record_a_fresh_assertion, with_query


# Distinct from allauth's provider errors: no retry fixes this one.
LOGINS_CLOSED_ERROR = "logins_closed"


class SocialAccountAdapter(DefaultSocialAccountAdapter):
    """Social-signup policy."""

    def pre_social_login(self, request, sociallogin):
        super().pre_social_login(request, sociallogin)
        self.answer_a_proof_or_the_ladder(request, sociallogin)

    def answer_a_proof_or_the_ladder(self, request, sociallogin):
        # A reauthentication proof never logs in or connects anything; the flow ends here.
        if is_proving(sociallogin):
            proved = record_a_fresh_assertion(request, sociallogin)
            raise ImmediateHttpResponse(redirect(proof_outcome_url(sociallogin, proved)))
        # The social half of the login ladder. A connect comes from somebody already admitted.
        if sociallogin.state.get("process") == AuthProcess.CONNECT:
            return
        if not admits_signing_in(sociallogin.user):
            error_url = with_query(
                settings.HEADLESS_FRONTEND_URLS["socialaccount_login_error"], {"error": LOGINS_CLOSED_ERROR}
            )
            raise ImmediateHttpResponse(redirect(error_url))

{%- if cookiecutter.invitations != "excluded" %}

    def is_open_for_signup(self, request, sociallogin):
        """As a password signup's form does: carrying an invitation sent to another address, it is refused."""
        invitation = carried_by(request)
        if invitation is not None:
            held = [address.email for address in sociallogin.email_addresses] + [sociallogin.user.email]
            if not meant_for(invitation, [email for email in held if email]):
                return False
        return super().is_open_for_signup(request, sociallogin)
{%- endif %}

    def populate_user(self, request, sociallogin, data):
        # The pending signup serializes this unsaved user into the session, which can't encode a db_default.
        user = with_python_defaults(super().populate_user(request, sociallogin, data))
        # It gives a date's Now() a time too, which allauth reads back out of the session as nothing.
        user.last_used_on = timezone.localdate()
        return user
{%- if cookiecutter.legal_documents != "excluded" or cookiecutter.invitations != "excluded" %}

    def save_user(self, request, sociallogin, form=None):
{%- if cookiecutter.invitations != "excluded" %}
        invitation = carried_by(request)
        if invitation is not None:
            # Any other address the provider confirmed would sign them in with the invited one still unconfirmed.
            sociallogin.email_addresses = [
                address for address in sociallogin.email_addresses if meant_for(invitation, [address.email])
            ]
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
        user = super().save_user(request, sociallogin, form=form)
        accept_once_saved(user)
        return user
{%- else %}
        return super().save_user(request, sociallogin, form=form)
{%- endif %}
{%- endif %}
