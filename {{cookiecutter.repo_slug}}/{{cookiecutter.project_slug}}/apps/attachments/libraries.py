"""The project's attachment libraries (isik's declare_library): each file sits in any of them, and each one's rules
hold for it."""

from datetime import timedelta

from django.utils.translation import gettext_lazy as _
from isik.django.apps.attachments.libraries import declare_library

from apps.users.permissions import Permission


# What every browser shows and none that runs script, as SVG can - by what the bytes are, the upload view checks.
IMAGES = ["image/png", "image/jpeg", "image/gif", "image/webp"]
MAXIMUM_SIZE = 10 * 1024 * 1024

{%- if cookiecutter.legal_documents not in ("none", "excluded") %}
# Never swept: what a document once showed stays, whether or not a text still shows it.
LEGAL = declare_library(
    "legal",
    label=_("Legal documents"),
    add_permission=Permission.ATTACHMENTS_MANAGE_ATTACHMENT,
    content_types=IMAGES,
    max_size=MAXIMUM_SIZE,
)
{%- endif %}
SHARED = declare_library(
    "shared",
    label=_("Shared"),
    add_permission=Permission.ATTACHMENTS_MANAGE_ATTACHMENT,
    content_types=IMAGES,
    max_size=MAXIMUM_SIZE,
    sweep_after=timedelta(days=30),
)
