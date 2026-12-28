"""Webhook endpoints: who may register them, what they're sent, and that our own network is out of reach."""

import pytest
{%- if cookiecutter.webhooks == "staff" %}
from django.contrib.auth.models import Permission as PermissionRow
{%- endif %}
{%- if cookiecutter.webhooks == "users" %}
from isik.django.apps.features.operations import grant
{%- endif %}
from isik.django.apps.notifications import conf, {% if cookiecutter.webhooks == "users" and cookiecutter.personal_access_tokens != "excluded" %}pipeline, {% endif %}versions

from apps.common.links import api_path
{% if cookiecutter.webhooks == "users" -%}
from apps.features.declarations import WEBHOOKS
from apps.features.models import Feature
{% endif -%}
{%- set kind = "token_created" if cookiecutter.personal_access_tokens != "excluded" else ("application_reviewed" if cookiecutter.oauth_provider != "excluded" else "") -%}
from apps.notifications.models import {% if cookiecutter.personal_access_tokens != "excluded" %}Delivery, {% endif %}Endpoint{% if kind %}, EndpointKind, NoticeKindPolicy{% endif %}{% if cookiecutter.webhooks == "users" %}, WebhookLimits{% endif %}
from apps.users.models.user import User
{%- if cookiecutter.webhooks == "staff" %}
from apps.users.permissions import Permission
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.users.personal_access_tokens import make_token
{%- endif %}
{% if cookiecutter.personal_access_tokens != "excluded" %}from conftest import deliver_waiting_notices
{% endif %}

ENDPOINTS = api_path("notifications:endpoints-list")


# A kind an endpoint may be sent, in this project: the owner's own tokens' or applications' news.
KIND = {{ kind|tojson }}


def _endpoint(url, **fields):
    endpoint = Endpoint.objects.create(url=url, secret="s3cret", **fields)
{%- if kind %}
    EndpointKind.objects.create(endpoint=endpoint, kind=NoticeKindPolicy.objects.get(name=KIND))
{%- endif %}
    return endpoint


def test_receivers_verify_a_header_named_for_the_project_not_its_display_name():
    assert conf.signature_header() == {{ ("X-" ~ cookiecutter.project_slug.replace("_", "-") ~ "-Signature")|tojson }}


{%- if cookiecutter.personal_access_tokens != "excluded" %}


@pytest.mark.django_db
def test_an_endpoint_on_our_own_network_is_refused_without_saying_where_it_led(alice):
    _endpoint({% if cookiecutter.webhooks == "users" %}"http://database:5432/", owner=alice{% else %}"http://database:5432/"{% endif %})
    make_token(user=alice, scopes=[], name="CI")

    deliver_waiting_notices()

    delivery = Delivery.objects.get(channel="webhook")
    assert delivery.state == "abandoned"
    assert "private" in delivery.attempts.get().error
    assert "database" not in delivery.attempts.get().error
{%- endif %}


@pytest.mark.django_db
@pytest.mark.parametrize("path", [ENDPOINTS, api_path("notifications:deliveries-list")])
def test_switched_off_neither_endpoints_nor_deliveries_are_there_at_all(client, signed_in, webhooks_off, path):
    User.objects.filter(pk=signed_in.pk).update(is_staff=True, is_superuser=True)

    assert client.get(path).status_code == 404
    assert client.post(path, {"url": "https://x.example.test/"}, content_type="application/json").status_code == 404
{%- if cookiecutter.webhooks == "staff" %}


def _may_manage(user):
    user.user_permissions.add(PermissionRow.objects.get(codename=Permission.NOTIFICATIONS_MANAGE_WEBHOOK_ENDPOINT))


@pytest.fixture
def looking(client, signed_in, headless):
    """Staff with no permission: they see the endpoints and change none."""
    User.objects.filter(pk=signed_in.pk).update(is_staff=True)
    headless.prove()
    return signed_in


@pytest.fixture
def staff(looking):
    _may_manage(looking)
    return looking


@pytest.mark.django_db
def test_only_staff_see_or_register_the_deployments_endpoints(client, signed_in):
    _endpoint("https://hooks.example.test/")

    assert client.get(ENDPOINTS).status_code == 403
    assert (
        client.post(ENDPOINTS, {"url": "https://x.example.test/"}, content_type="application/json").status_code == 403
    )


@pytest.mark.django_db
def test_staff_see_every_endpoint_and_are_shown_a_new_ones_secret_once(client, staff):
    _endpoint("https://hooks.example.test/")

    made = client.post(
        ENDPOINTS,
        {"url": "https://new.example.test/", "kinds": {% if kind %}[{"kind": KIND}]{% else %}[]{% endif %}},
        content_type="application/json",
    )

    assert made.status_code == 201, made.content
    assert made.json()["secret"]
    assert len(client.get(ENDPOINTS).json()["results"]) == 2
    assert client.get(api_path("notifications:endpoints-detail", made.json()["id"])).json()["secret"] is None


@pytest.mark.django_db
def test_staff_without_the_permission_see_the_endpoints_but_register_none(client, looking):
    _endpoint("https://hooks.example.test/")

    assert len(client.get(ENDPOINTS).json()["results"]) == 1
    response = client.post(ENDPOINTS, {"url": "https://x.example.test/"}, content_type="application/json")

    assert response.status_code == 403
    assert response.json()["detail"] == "Only staff may see this, and changing it takes its own permission."
    assert Endpoint.objects.count() == 1


@pytest.mark.django_db
def test_the_permission_registers_one_without_being_staff(client, signed_in, headless):
    _may_manage(signed_in)
    headless.prove()

    made = client.post(ENDPOINTS, {"url": "https://new.example.test/"}, content_type="application/json")

    assert made.status_code == 201, made.content
{%- endif %}
{%- if cookiecutter.webhooks == "users" %}


{%- if cookiecutter.personal_access_tokens != "excluded" %}


@pytest.mark.django_db
def test_an_endpoint_is_sent_its_owners_notices_and_nobody_elses(alice):
    bob = User.objects.create_user(username="bob", email="bob@example.test")
    hers = _endpoint("https://alice.example.test/", owner=alice)
    _endpoint("https://bob.example.test/", owner=bob)
    make_token(user=alice, scopes=[], name="CI")

    pipeline.fan_out()

    (delivery,) = Delivery.objects.filter(channel="webhook")
    assert delivery.webhook.endpoint_id == str(hers.pk)
{%- endif %}


@pytest.mark.django_db
def test_somebody_sees_and_registers_only_their_own_endpoints(client, signed_in, headless):
    _endpoint("https://bob.example.test/", owner=User.objects.create_user(username="bob", email="bob@example.test"))
    grant(signed_in, WEBHOOKS, source="staff")
    headless.prove()

    made = client.post(ENDPOINTS, {"url": "https://mine.example.test/"}, content_type="application/json")

    assert made.status_code == 201, made.content
    assert Endpoint.objects.get(pk=made.json()["id"]).owner == signed_in
    assert [endpoint["id"] for endpoint in client.get(ENDPOINTS).json()["results"]] == [made.json()["id"]]


@pytest.mark.django_db
def test_registering_an_endpoint_needs_somebody_to_have_just_proved_it_is_them(client, signed_in):
    assert (
        client.post(ENDPOINTS, {"url": "https://mine.example.test/"}, content_type="application/json").status_code
        == 403
    )


@pytest.mark.django_db
def test_registering_one_needs_the_webhooks_feature(client, signed_in, headless):
    headless.prove()

    response = client.post(ENDPOINTS, {"url": "https://mine.example.test/"}, content_type="application/json")

    assert (response.status_code, response.json()["code"]) == (403, "feature_missing")


@pytest.mark.django_db
def test_no_more_endpoints_than_the_limit_staff_set_for_the_feature(client, signed_in, headless):
    grant(signed_in, WEBHOOKS, source="staff")
    WebhookLimits.objects.create(feature=Feature.objects.get(name=WEBHOOKS), endpoints=1)
    _endpoint("https://first.example.test/", owner=signed_in)
    headless.prove()

    response = client.post(ENDPOINTS, {"url": "https://second.example.test/"}, content_type="application/json")

    assert response.status_code == 409
    assert response.json() == {
        "detail": "You have as many webhook endpoints as you may.",
        "code": "endpoint_limit_reached",
    }
{%- endif %}


@pytest.mark.django_db
def test_an_endpoint_stays_at_its_version_until_whoever_changes_it_moves_it(client, {{ "staff" if cookiecutter.webhooks == "staff" else "signed_in, headless" }}, monkeypatch):
    path = api_path("notifications:endpoints-list") + "versions/"
{%- if cookiecutter.webhooks == "users" %}
    headless.prove()
    endpoint = _endpoint("https://mine.example.test/", owner=signed_in)
{%- else %}
    endpoint = _endpoint("https://hooks.example.test/")
{%- endif %}
    assert client.get(path).json() == {"current": 1, "oldest": 1, "changes": []}

    monkeypatch.setattr(versions, "declared", [])
    versions.webhook_change(2, note="what changed", down={})
    assert client.get(path).json()["changes"] == [{"version": 2, "note": "what changed", "kinds": []}]
    assert Endpoint.objects.get().webhook_version == 1

    moved = client.patch(
        api_path("notifications:endpoints-detail", str(endpoint.pk)),
        {"webhook_version": 2},
        content_type="application/json",
        headers={"If-Match": "*"},
    )
    assert moved.status_code == 200, moved.content
    assert Endpoint.objects.get().webhook_version == 2
