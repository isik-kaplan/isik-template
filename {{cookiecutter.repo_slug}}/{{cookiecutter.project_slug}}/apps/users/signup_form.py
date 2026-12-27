from allauth.core import context as allauth_context
from django import forms
from django.utils.translation import gettext_lazy as _

from apps.common.logging import TOO_YOUNG_TURNED_AWAY, log
{% if cookiecutter.invitations != "excluded" -%}
from apps.invitations.lookup import carried_by
from apps.invitations.models import DirectInvitation
from apps.invitations.services import meant_for
{% endif -%}
from apps.users.age import TOO_YOUNG, refusal
from apps.users.names import NAMES, NameRequirement
from apps.users.site_decides import minimum_age
from apps.users.temporary_emails import TEMPORARY_EMAIL, is_refused


{% if cookiecutter.invitations != "excluded" -%}
INVITED_ELSEWHERE = _("Your invitation was sent to a different address. Sign up with that one.")


{% endif -%}
class SignupNames(forms.Form):
    """allauth's signup forms, password and social alike, extend this.

    Every field is optional here, so the API schema is the same under every NameRequirement; `clean()`
    applies the one this project was generated with, and the minimum age.
    """

    first_name = forms.CharField(label=_("First name"), max_length=150, required=False)
    last_name = forms.CharField(label=_("Last name"), max_length=150, required=False)
    # Text, read by apps.users.age: with no age set, neither is looked at.
    birth_date = forms.CharField(label=_("Date of birth"), required=False)
    time_zone = forms.CharField(required=False)

    def clean(self):
        cleaned_data = super().clean()
        given = {name: cleaned_data.get(name) for name in NAMES if name not in self.errors}
        for name, (message, code) in NameRequirement.current().refusals(given).items():
            self.add_error(name, forms.ValidationError(message, code=code))
        self._judge_age(cleaned_data)
        email = cleaned_data.get("email")
{%- if cookiecutter.invitations != "excluded" %}
        invitation = carried_by(allauth_context.request)
        # Not naming the address it was sent to: whoever holds the token may not be whom the mail reached.
        if email and invitation is not None and not meant_for(invitation, [email]):
            self.add_error("email", forms.ValidationError(INVITED_ELSEWHERE, code="invited_elsewhere"))
        # Whoever staff invited themselves comes in as they are; a join link names nobody, so it lets none in.
        elif email and not isinstance(invitation, DirectInvitation) and is_refused(email):
            self.add_error("email", TEMPORARY_EMAIL)
{%- else %}
        if email and is_refused(email):
            self.add_error("email", TEMPORARY_EMAIL)
{%- endif %}
        return cleaned_data

    def _judge_age(self, cleaned_data):
        # Taken out whatever comes of it, so nothing after this ever holds one.
        birth_date, time_zone = cleaned_data.pop("birth_date", None), cleaned_data.pop("time_zone", None)
        limit = minimum_age()
        if not limit:
            return
        refused = refusal(birth_date, limit, time_zone)
        if refused is None:
            cleaned_data["age_checked_against"] = limit
            return
        message, code = refused
        self.add_error("birth_date", forms.ValidationError(message, code=code))
        if refused is TOO_YOUNG:
            # What the provider said about them waits there, and the invitation they came with.
            allauth_context.request.session.flush()
            log(TOO_YOUNG_TURNED_AWAY)

    def signup(self, request, user):
        """allauth's adapter already saved the names off cleaned_data."""
