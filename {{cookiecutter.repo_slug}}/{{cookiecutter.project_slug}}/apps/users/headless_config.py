import json

from allauth.headless.base.views import ConfigView as AllauthConfigView
from django.conf import settings
from django.contrib.auth.password_validation import MinimumLengthValidator, get_default_password_validators

from apps.users.age import asks_the_store
from apps.users.site_decides import minimum_age


def password_min_length():
    """What the settings' validators ask of a new password; None while none of them asks for a length."""
    lengths = (
        validator.min_length
        for validator in get_default_password_validators()
        if isinstance(validator, MinimumLengthValidator)
    )
    return max(lengths, default=None)


class ConfigView(AllauthConfigView):
    """allauth's config, with the shortest password and the youngest age allowed, so the apps can say so before
    asking{% if cookiecutter.phone != "excluded" %}, and whether a texted code reaches only the server's log{% endif %}."""

    def get(self, request):
        response = super().get(request)
        config = json.loads(response.content)
        account = config["data"]["account"]
        account["password_min_length"] = password_min_length()
        account["minimum_age"] = minimum_age()
        account["store_age_check"] = asks_the_store()
        account["store_age_regions"] = settings.STORE_AGE_REGIONS if asks_the_store() else []
{%- if cookiecutter.phone != "excluded" %}
        account["texts_go_to_log"] = settings.SMS_TO_LOG
{%- endif %}
        response.content = json.dumps(config)
        return response
