{% if cookiecutter.invitations != "excluded" -%}
from allauth.core import context as allauth_context
{% endif -%}
from django import forms
from django.utils.translation import gettext_lazy as _

{% if cookiecutter.invitations != "excluded" -%}
from apps.invitations.lookup import carried_by
from apps.invitations.services import meant_for
{% endif -%}
from apps.users.names import NAMES, NameRequirement


{% if cookiecutter.invitations != "excluded" -%}
INVITED_ELSEWHERE = _("Your invitation was sent to a different address. Sign up with that one.")


{% endif -%}
class SignupNames(forms.Form):
    """allauth's signup forms, password and social alike, extend this.

    Every field is optional here, so the API schema is the same under every NameRequirement; `clean()`
    applies the one this project was generated with.
    """

    first_name = forms.CharField(label=_("First name"), max_length=150, required=False)
    last_name = forms.CharField(label=_("Last name"), max_length=150, required=False)

    def clean(self):
        cleaned_data = super().clean()
        given = {name: cleaned_data.get(name) for name in NAMES if name not in self.errors}
        for name, (message, code) in NameRequirement.current().refusals(given).items():
            self.add_error(name, forms.ValidationError(message, code=code))
{%- if cookiecutter.invitations != "excluded" %}
        email = cleaned_data.get("email")
        invitation = carried_by(allauth_context.request)
        # Not naming the address it was sent to: whoever holds the token may not be whom the mail reached.
        if email and invitation is not None and not meant_for(invitation, [email]):
            self.add_error("email", forms.ValidationError(INVITED_ELSEWHERE, code="invited_elsewhere"))
{%- endif %}
        return cleaned_data

    def signup(self, request, user):
        """allauth's adapter already saved the names off cleaned_data."""
