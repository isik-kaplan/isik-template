"""Who started a run and how, as its row keeps it: isik's answer, with who really acted while support is signed in as
somebody, and which of our clients a start by hand came from."""

{% if cookiecutter.impersonation != "excluded" -%}
from dataclasses import replace
{% endif -%}
from urllib.parse import urlsplit

from django.conf import settings
{%- if cookiecutter.impersonation != "excluded" %}
from django.contrib.auth import get_user_model
{%- endif %}
from django.db import models
from django.utils.translation import gettext_lazy as _
{%- if cookiecutter.impersonation != "excluded" %}
from isik.django.apps.tasks.starters import person, starter_of_context
{%- endif %}


class StartedFrom(models.TextChoices):
    """isik's four, and the ones a start by hand comes from."""

    SCHEDULE = "schedule", _("The schedule")
    TASK = "task", _("Another task")
    REQUEST = "request", _("Something somebody did")
    CODE = "code", _("The code")
    ADMIN = "admin", _("The admin")
    WEBSITE = "website", _("The website")
    APP = "app", _("The app")
    API = "api", _("The API")
{%- if cookiecutter.impersonation != "excluded" %}


def really(pk):
    """Whoever from support acted, by the pk a session or a history context names them with."""
    return None if pk is None else get_user_model()._default_manager.filter(pk=pk).first()


def starter(context):
    """Whoever's request sent the task, or nobody."""
    found = starter_of_context(context)
    if context is not None and context.get("impersonator"):
        pk, name = person(really(context["impersonator"]))
        return replace(found, impersonator_id=pk, impersonator_name=name)
    return found
{%- endif %}


def came_from(request):
    """The app, the admin or the website; anything else that signed in, such as a token, is the API."""
    if request.headers.get("X-Session-Token"):
        return StartedFrom.APP.value
    host = urlsplit(request.headers.get("Origin")).hostname
    if host == f"admin.{settings.PARENT_HOST}":
        return StartedFrom.ADMIN.value
    return StartedFrom.WEBSITE.value if host == settings.PARENT_HOST else StartedFrom.API.value
