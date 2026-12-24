from django.conf import settings
from django.utils.translation import override
from isik.django.apps.exports.backends import Zip

from apps.common.language import saved_language


class InTheirLanguage(Zip):
    """isik's zip, its page in the language of the person it is for: a worker has none of its own."""

    def write(self, export, out):
        with override(saved_language(export.user) or settings.LANGUAGE_CODE):
            super().write(export, out)
