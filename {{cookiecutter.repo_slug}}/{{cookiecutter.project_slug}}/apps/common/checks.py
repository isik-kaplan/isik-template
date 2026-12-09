from pathlib import Path

from django.conf import settings
from django.core.checks import Warning, register

from apps.common.translations import catalog_coverage


@register()
def every_language_is_translated(app_configs, **kwargs):
    """A warning, not an error: an untranslated string still shows, in English. In development only, since the
    production check fails a deploy on any warning and a language half done is no reason to hold one back."""
    if not settings.DEBUG:
        return []
    warnings = []
    for code, _name in settings.LANGUAGES:
        if code == settings.LANGUAGE_CODE:
            continue
        po = Path(settings.LOCALE_PATHS[0]) / code / "LC_MESSAGES" / "django.po"
        if po.exists():
            translated, total = catalog_coverage(po)
        else:
            translated = total = 0
        if total == 0:
            warnings.append(
                Warning(
                    f"The {code} catalog has no messages yet, so every backend string shows in English.",
                    hint=f"Run `python manage.py makemessages -l {code}`, then translate {po}.",
                    id="common.W001",
                )
            )
        elif translated < total:
            warnings.append(
                Warning(
                    f"The {code} catalog is {translated * 100 // total}% translated ({translated} of {total}); the "
                    f"rest shows in English.",
                    hint=f"Translate what is left in {po}, then `python manage.py compilemessages`.",
                    id="common.W002",
                )
            )
    return warnings
