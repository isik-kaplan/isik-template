"""A phone is registered by whoever signs in on it, seen only by them, and forgotten when they sign out there."""

import base64
import copy

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

from apps.common.links import api_path
from apps.notifications.models import Device
from apps.users.models.user import User


DEVICES = api_path("notifications:devices-list")
WEB_PUSH_KEY = api_path("notifications:devices-web-push-key")
FORGET = api_path("notifications:devices-forget")
PHONE = {"platform": "apns", "token": "a1b2c3", "environment": "sandbox", "app_id": ""}


def _device(pk):
    return api_path("notifications:devices-detail", pk)


@pytest.mark.django_db
def test_signing_in_on_a_phone_registers_it_with_no_key(client, signed_in):
    response = client.post(DEVICES, PHONE, content_type="application/json")

    assert response.status_code == 201
    assert response.json() | {"id": None, "last_seen_at": None} == {
        **PHONE,
        "id": None,
        "is_active": True,
        "last_seen_at": None,
        # A browser's subscription key; its auth secret is never answered.
        "p256dh": "",
    }
    assert Device.objects.get().user == signed_in


@pytest.mark.django_db
def test_a_phone_signed_into_by_somebody_else_becomes_theirs(client, signed_in):
    bob = User.objects.create_user(username="bob", email="bob@example.test")
    Device.objects.create(user=bob, **PHONE, is_active=False)

    client.post(DEVICES, PHONE, content_type="application/json")

    device = Device.objects.get()
    assert (device.user, device.is_active) == (signed_in, True)


@pytest.mark.django_db
def test_only_your_own_phones_are_listed_or_forgotten(client, signed_in):
    bob = User.objects.create_user(username="bob", email="bob@example.test")
    theirs = Device.objects.create(user=bob, **{**PHONE, "token": "theirs"})
    mine = Device.objects.create(user=signed_in, **PHONE)

    assert [device["id"] for device in client.get(DEVICES).json()["results"]] == [str(mine.pk)]
    assert client.delete(_device(theirs.pk)).status_code == 404
    assert client.delete(_device(mine.pk)).status_code == 204
    assert list(Device.objects.all()) == [theirs]


@pytest.mark.django_db
def test_a_browser_is_forgotten_by_its_endpoint_only_for_whoever_asks(client, signed_in):
    bob = User.objects.create_user(username="bob", email="bob@example.test")
    theirs = Device.objects.create(user=bob, **{**PHONE, "token": "theirs"})
    Device.objects.create(user=signed_in, **PHONE)

    for token in ("a1b2c3", "theirs", "a1b2c3"):
        response = client.post(FORGET, {"platform": "apns", "token": token}, content_type="application/json")
        assert response.status_code == 204

    assert list(Device.objects.all()) == [theirs]


@pytest.mark.django_db
def test_a_browser_is_offered_no_key_while_web_push_is_off(client, signed_in):
    assert client.get(WEB_PUSH_KEY).json() == {"vapid_public_key": None}


@pytest.mark.django_db
def test_a_browser_subscribes_with_the_vapid_keys_public_half(client, signed_in, settings):
    private = ec.generate_private_key(ec.SECP256R1())
    pem = private.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    ).decode()
    settings.ISIK = copy.deepcopy(settings.ISIK)
    settings.ISIK["DJANGO"]["NOTIFICATIONS"]["PUSH"] = {"WEB": {"VAPID_KEY": pem, "SUBJECT": "https://example.test"}}

    key = client.get(WEB_PUSH_KEY).json()["vapid_public_key"]

    point = private.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    assert base64.urlsafe_b64decode(key + "=" * (-len(key) % 4)) == point


@pytest.mark.django_db
def test_only_a_signed_in_person_is_offered_the_key(client):
    assert client.get(WEB_PUSH_KEY).status_code in (401, 403)
