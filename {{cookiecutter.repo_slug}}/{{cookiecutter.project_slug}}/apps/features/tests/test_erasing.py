"""Deleting somebody takes their feature grants and settings with them, in the same transaction."""

import pytest
from isik.django.apps.features.operations import {% if cookiecutter.webhooks == "users" %}grant, {% endif %}set_setting

{% if cookiecutter.webhooks == "users" -%}
from apps.features.declarations import WEBHOOKS
{% endif -%}
from apps.features.models import {% if cookiecutter.webhooks == "users" %}FeatureGrant, {% endif %}UserOverrides
from apps.users.models.user import User


@pytest.mark.django_db
def test_deleting_a_person_erases_what_they_were_granted_and_set():
    user = User.objects.create_user(username="bob", email="bob@example.test")
    kept = User.objects.create_user(username="carol", email="carol@example.test")
    for holder in (user, kept):
{%- if cookiecutter.webhooks == "users" %}
        grant(holder, WEBHOOKS, source="staff")
{%- endif %}
        set_setting(holder, "two_factor_required", True)

    user.delete()

    assert not User.objects.filter(pk=user.pk).exists()
{%- if cookiecutter.webhooks == "users" %}
    assert list(FeatureGrant.objects.values_list("holder", flat=True)) == [kept.pk]
{%- endif %}
    assert list(UserOverrides.objects.values_list("holder", flat=True)) == [kept.pk]
