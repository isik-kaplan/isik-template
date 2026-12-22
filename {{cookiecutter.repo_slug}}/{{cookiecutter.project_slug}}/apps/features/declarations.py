"""Every feature a person can be granted, every setting they choose within them, and who may force one. Named by
ISIK["DJANGO"]["FEATURES"]["SETTINGS"], so a setting's columns on UserOverrides come from here."""

{% if cookiecutter.personal_access_tokens != "excluded" %}from django.core.validators import MaxValueValidator, MinValueValidator
{% endif %}from django.db import models
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.forcing import declare_force_source
from isik.django.apps.features.declarations import {% if cookiecutter.webhooks == "users" %}declare_feature, {% endif %}declare_setting

from apps.common.api.request_policies import RecentlyProvedWhoTheyAre


STAFF = declare_force_source("staff", label=_("Staff"), shows_reason_to_holder=True)

{% if cookiecutter.webhooks == "users" %}WEBHOOKS = declare_feature("webhooks", label=_("Webhooks"), description=_("Send your notifications to your own URLs."))
{% endif %}
{% if cookiecutter.personal_access_tokens != "excluded" %}declare_setting(
    "token_lifetime_days",
    models.PositiveIntegerField(null=True, validators=[MinValueValidator(1), MaxValueValidator(3650)]),
    # No limit: a token may never expire. Staff force one on somebody whose tokens should.
    default=None,
    null_label=_("No limit"),
    label=_("Longest token lifetime"),
    description=_("The most days a new personal access token may work for."),
)
{% endif %}declare_setting(
    "two_factor_required",
    models.BooleanField(),
    default=False,
    label=_("Require two-factor sign-in"),
    # Also holds the second-factor gate for them, whatever MFA__REQUIRED says.
    description=_(
        "While on, you must have an authenticator app or a passkey to use your account, and the last one can't be "
        "removed."
    ),
    request_policies=(RecentlyProvedWhoTheyAre,),
)
