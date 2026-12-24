from django.utils.translation import gettext_lazy as _

from apps.oauth_provider.api.permissions.may_answer_devices import MayAnswerDevices


class MayAnswerConsent(MayAnswerDevices):
    message = _("No application signs anybody in here.")
