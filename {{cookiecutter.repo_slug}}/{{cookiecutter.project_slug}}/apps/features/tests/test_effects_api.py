"""What a feature gives, read off a pricing page, and what the features somebody holds give them."""

import pytest
from isik.django.apps.features import declarations
from isik.django.apps.features.declarations import FeatureName
{%- if cookiecutter.webhooks == "users" %}
from isik.django.apps.features.operations import grant
{%- endif %}

from apps.common.links import api_path
{%- if cookiecutter.webhooks == "users" %}
from apps.features.declarations import WEBHOOKS
{%- endif %}
from apps.features.models import Feature
{%- if cookiecutter.webhooks == "users" %}
from apps.notifications.models import WebhookLimits
{%- endif %}


MINE = api_path("features:feature-effects-list")


def _summary(name):
    return api_path("features:feature-summaries-detail", name)


@pytest.fixture
def pro(db, monkeypatch):
    monkeypatch.setitem(declarations.features, "pro", FeatureName("pro", label="Pro"))
    return Feature.objects.get_or_create(name="pro")[0]


@pytest.mark.django_db
def test_an_offered_feature_is_read_by_anybody_signed_in_or_not(client, pro):
    pro.offered = True
    pro.save()

    response = client.get(_summary("pro"))

    assert response.status_code == 200, response.content
    assert set(response.json()) == {"effects", "settings", "unlocks"}


@pytest.mark.django_db
def test_one_not_offered_is_not_there_but_to_staff(client, signed_in, pro):
    as_a_member = client.get(_summary("pro"))
    signed_in.is_staff = True
    signed_in.save()
    as_staff = client.get(_summary("pro"))

    assert (as_a_member.status_code, as_staff.status_code) == (404, 200)


@pytest.mark.django_db
def test_somebody_signed_out_has_no_values_of_their_own(client):
    assert client.get(MINE).status_code in (401, 403)


@pytest.mark.django_db
def test_somebody_signed_in_reads_every_effect_s_values(client, signed_in):
    response = client.get(MINE)

    assert response.status_code == 200
{%- if cookiecutter.webhooks == "users" %}
    # Without webhooks, what holding nothing gives.
    assert response.json()["effects"]["notifications.webhooklimits"]["values"] == {"endpoints": 5}


@pytest.mark.django_db
def test_the_webhook_limit_follows_the_feature_they_hold(client, signed_in):
    WebhookLimits.objects.create(feature=Feature.objects.get(name=WEBHOOKS), endpoints=20)
    grant(signed_in, WEBHOOKS, source="staff")

    values = client.get(MINE).json()["effects"]["notifications.webhooklimits"]["values"]

    assert values == {"endpoints": 20}
{%- else %}
    assert response.json() == {"effects": {}}
{%- endif %}
