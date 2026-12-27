"""No request against a row that exists is answered with a server error.

The other half of every detail route: the lookup succeeds and the view, the serializer and the
services behind it run. Each row's id is read off the API's own list, so a route needs no entry here,
and the caller has just proved who they are, so a write reaches the view rather than the gate.
"""

import time
{%- if cookiecutter.oauth_provider != "excluded" or cookiecutter.data_export != "excluded" %}
from datetime import timedelta
{%- endif %}
from urllib.parse import quote

import pytest
from django.conf import settings
from django.core.cache import cache
{%- if cookiecutter.__attachments != "excluded" %}
from django.core.files.base import ContentFile
from django.core.files.storage import storages
{%- endif %}
from django.db import transaction
from django.utils import timezone
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.notifications import pipeline
from isik.django.apps.notifications.choices import DeliveryState
from isik.django.apps.notifications.kinds import raise_notice
from isik.django.apps.tasks.mirror import mirror_tasks
{%- if cookiecutter.oauth_provider != "excluded" %}
from oauth2_provider.models import get_access_token_model, get_device_grant_model
{%- endif %}

{% if cookiecutter.__attachments != "excluded" %}from apps.attachments.models.attachment import Attachment
from apps.attachments.models.attachment_membership import AttachmentMembership
{% endif %}{% if cookiecutter.billing != "excluded" %}from apps.billing.models import InboundEvent
{% endif %}from apps.common.links import api_path
{%- if cookiecutter.legal_documents != "excluded" %}
from apps.documents.tests.conftest import published
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
from apps.exports.models import DataExport
{%- endif %}
from apps.features.models import Feature, FeatureGrant
{%- if cookiecutter.impersonation != "excluded" %}
from apps.impersonation.models.support_session import SupportSession
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
from apps.invitations.models import PublicInvitation
from apps.invitations.services import issue_direct_invitation
from apps.invitations.tokens import digest
{%- endif %}
from apps.notifications.kinds import ACCOUNT_CHANGED
{%- if cookiecutter.webhooks != "excluded" %}
from apps.notifications.models import Delivery, Device, Endpoint{% if cookiecutter.personal_access_tokens != "excluded" %}, EndpointKind, NoticeKindPolicy{% endif %}, OneOffNotice
{%- else %}
from apps.notifications.models import Delivery, Device, OneOffNotice
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
from apps.oauth_provider import services
{%- endif %}
from apps.tasks.models.task_run import TaskRun
from apps.users.models.email_domain_list import EmailDomainList
from apps.users.models.group import Group
from apps.users.models.label import Label
from apps.users.models.user import User
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.users.personal_access_tokens import make_token
{%- endif %}
from conftest import give_authentication_records
from properties.rest.surface import detail_operations


pytestmark = pytest.mark.django_db

HOST = f"api.{settings.PARENT_HOST}"
METHODS = ("get", "put", "patch", "delete", "post")
{%- if cookiecutter.oauth_provider != "excluded" %}
AccessToken = get_access_token_model()
DeviceGrant = get_device_grant_model()
{%- endif %}
SUBSCRIPTIONS = api_path("notifications:subscriptions-list")
USER_CODE = "BCDFGHJK"
CLIENT_ID = "fuzzed-client-id"
{%- if cookiecutter.__attachments != "excluded" %}
ATTACHMENT_ID = "01900000-0000-7000-8000-00000000a771"
ATTACHMENT_PATH = "attachments/a7/fuzzed.png"
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
DATA_EXPORT_ID = "01900000-0000-7000-8000-00000000de00"
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
# A join link's token, which the holder's routes look up by.
LINK_TOKEN = "fuzzed-join-link-token"
{%- endif %}
# The caller's own.
PERSON_ID = "01900000-0000-7000-8000-00000000fe25"
# A collection with no list to read an id off.
UNLISTED = {
{%- if cookiecutter.offline != "excluded" %}
    "/v0/profiles/": PERSON_ID,
{%- endif %}
    # A summary is read by a feature's name, never listed. Without per-person webhooks no feature is declared, so the
    # route is asked about one that isn't.
    "/v0/feature-summaries/": "{% if cookiecutter.webhooks == "users" %}webhooks{% else %}undeclared{% endif %}",
{%- if cookiecutter.data_export != "excluded" %}
    "/v0/users/me/data-export/": DATA_EXPORT_ID,
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
    "/v0/invitation-tokens/": LINK_TOKEN,
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    "/v0/consent-applications/": CLIENT_ID,
    "/v0/device-authorizations/": USER_CODE,
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
    "/v0/documents/": "terms-of-service",
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
    "/v0/attachments/": ATTACHMENT_ID,
{%- endif %}
{%- if cookiecutter.webhooks != "excluded" and cookiecutter.personal_access_tokens == "excluded" and cookiecutter.oauth_provider == "excluded" %}
    # No kind here is one an endpoint may be sent, so no delivery can exist: the route is asked about one that doesn't.
    "/v0/notifications/deliveries/": "01900000-0000-7000-8000-00000000d311",
    "/v0/staff-webhook-deliveries/": "01900000-0000-7000-8000-00000000d311",
{%- endif %}
}
ROUTES = sorted({(method, path) for method in METHODS for path in detail_operations("api", method)})

SCALARS = (
    st.none()
    | st.booleans()
    | st.integers(min_value=-(10**12), max_value=10**12)
    | st.text(max_size=24)
    | st.lists(st.text(max_size=8), max_size=3)
)
# The names the API's own fields go by, so a body reaches validation rather than being ignored whole.
FIELD_NAMES = (
    "name url is_active is_staff scopes requested_scopes approved_scopes redirect_uris description revoke value "
    "kinds first_name last_name username language email note effective_at document from_version version body "
    "markdown label max_uses expires_at names_issuer strict_to_email grants_is_staff grants_permissions read_at "
    "title audience channels forced marketing log keep_runs_for keep_files_for".split()
)
FIELDS = st.sampled_from(FIELD_NAMES)
BODIES = st.dictionaries(FIELDS | st.text(min_size=1, max_size=12), SCALARS, max_size=5)


@pytest.fixture
def caller(client, settings, db):
{%- if cookiecutter.oauth_provider != "excluded" %}
    settings.OAUTH_PROVIDER_MODE = "approval"
{%- endif %}
    person = User.objects.create_user(
        id=PERSON_ID, email="fuzz@example.test", username="fuzz", is_staff=True, is_superuser=True
    )
    client.force_login(person)
    session = client.session
    give_authentication_records(session, person, [{"method": "password", "at": time.time(), "reauthenticated": True}])
    session.save()

{%- if cookiecutter.webhooks != "excluded" %}
    {% if cookiecutter.personal_access_tokens != "excluded" %}endpoint = {% endif %}Endpoint.objects.create(url="https://hooks.example.test/", secret="s3cret"{% if cookiecutter.webhooks == "users" %}, owner=person{% endif %})
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    EndpointKind.objects.create(endpoint=endpoint, kind=NoticeKindPolicy.objects.get(name="token_created"))
{%- endif %}
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    make_token(user=person, scopes=[], name="fuzzed")
{%- endif %}
    # A migration leaves a row for each task, and a test that empties the database takes them.
    mirror_tasks()
    now = timezone.now()
    TaskRun.objects.create(
        task_id="fuzzed", task_name="ping", state="succeeded", via="code", input={}, queued_at=now, finished_at=now
    )
    Group.objects.create(name="fuzzed")
    EmailDomainList.objects.create(name="Fuzzed", effect="refuse", text="fuzzed.test", domains=["fuzzed.test"])
    Label.objects.create(slug="fuzzed", name="Fuzzed")
    OneOffNotice.objects.create(title="Fuzzed", body="Fuzzed", channels=["inbox"])
{%- if cookiecutter.billing != "excluded" %}
    InboundEvent.objects.create(
        source="revenuecat", event_id="fuzzed", event_type="RENEWAL", state="abandoned", payload={"event": {}}
    )
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
    issue_direct_invitation(email="fuzzed-invitee@example.test", issued_by=person)
    PublicInvitation.objects.create(token_hash=digest(LINK_TOKEN), token=LINK_TOKEN, issued_by=person, label="fuzzed")
{%- endif %}
    # A grant straight in the table: a project may declare no feature at all, and the route still has to find one.
    FeatureGrant.objects.create(holder=person, feature=Feature.objects.get_or_create(name="fuzzed")[0], source="staff")
{%- if cookiecutter.impersonation != "excluded" %}
    SupportSession.objects.create(user=person, impersonator=person, impersonator_label="Fuzz")
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    application = services.register_application(
        user=person, name="Fuzzed", redirect_uris="https://client.example.test/cb", requested_scopes=[]
    )
    services.approve_application(application, [])
    application.client_id = CLIENT_ID
    application.save(update_fields=["client_id"])
    AccessToken.objects.create(
        user=person, application=application, token="fuzzed", expires=timezone.now() + timedelta(hours=1)
    )
    DeviceGrant.objects.create(
        client_id=application.client_id,
        device_code="fuzzed-device-code",
        user_code=USER_CODE,
        scope="openid",
        expires=timezone.now() + timedelta(minutes=5),
    )
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
    now = timezone.now()
    DataExport.objects.create(
        pk=DATA_EXPORT_ID,
        user=person,
        status="ready",
        file="exports/fuzzed.zip",
        ready_at=now,
        expires_at=now + timedelta(days=1),
    )
{%- endif %}
    Device.objects.create(user=person, platform="apns", token="fuzzed", environment="sandbox", app_id="")
{%- if cookiecutter.legal_documents != "excluded" %}
    # A published version, a draft after it, and an image a published text shows.
{%- elif cookiecutter.__attachments != "excluded" %}
    # An image in the shared library: no document shows one.
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
    attachment = Attachment.objects.create(
        pk=ATTACHMENT_ID,
        name="fuzzed.png",
        storage="default",
        path=ATTACHMENT_PATH,
        content_type="image/png",
        size=3,
    )
{%- if cookiecutter.legal_documents != "excluded" %}
    # Where a legal text's images come from: its own library, or the shared one with no documents chosen.
    AttachmentMembership.objects.create(attachment=attachment, library="{{ 'shared' if cookiecutter.legal_documents == 'none' else 'legal' }}")
    version = published()
    image = {"type": "image", "attrs": {"src": None, "attachment": ATTACHMENT_ID}}
    draft = version.document.new_draft()
    draft.texts.create(language="en", body={"format": "tiptap", "doc": {"type": "doc", "content": [image]}})
    draft.publish()
    draft.new_draft()
{%- else %}
    AttachmentMembership.objects.create(attachment=attachment, library="shared")
{%- endif %}
{%- endif %}
    # Every bake has this kind, so the inbox has a notice whatever else was left out.
    raise_notice(ACCOUNT_CHANGED, variant="password_changed", snapshot={"user": str(person.pk)})
    pipeline.fan_out()
    client.post(SUBSCRIPTIONS, {"kind": "account_changed", "enabled": False}, content_type="application/json")
    pipeline.fan_out()
    # Not the webhook deliveries: sending one is a request to the endpoint's URL.
    waiting = Delivery.objects.filter(state=DeliveryState.PENDING).exclude(channel="webhook")
    list(map(pipeline.send, waiting.values_list("pk", flat=True)))
    return client


def _collection(path):
    return path.split("{pk}")[0]


def _an_id(caller, path):
    if _collection(path) in UNLISTED:
        return UNLISTED[_collection(path)]
    listed = caller.get(_collection(path), HTTP_HOST=HOST)
    # A collection this caller may not list has no id to offer.
    rows = listed.json() if listed.status_code == 200 else []
    rows = rows.get("results", rows) if isinstance(rows, dict) else rows
    return next((str(row.get("id", row.get("name", row.get("key")))) for row in rows), None)


def test_every_detail_route_found_a_row(caller):
    missing = sorted({_collection(path) for _, path in ROUTES if _an_id(caller, path) is None})
    assert missing == []


@pytest.mark.parametrize(("method", "path"), ROUTES)
@given(body=BODIES)
# A rename every run, which moves an attachment's bytes: drawn among this many field names, it's often missed.
@example(body={"name": "renamed.png"})
def test_no_request_is_a_server_error(body, method, path, caller):
    _assert_answered(caller, method, path, _an_id(caller, path), body)


# Postgres refuses a NUL byte outright, so every route meets one in every run, in its body and in its lookup.
@pytest.mark.parametrize(("method", "path"), ROUTES)
@pytest.mark.parametrize("where", ["body", "lookup"])
def test_a_nul_byte_is_never_a_server_error(where, method, path, caller):
    pk = _an_id(caller, path)
    for nul in ["\x00", ["\x00"]]:
        if where == "body":
            _assert_answered(caller, method, path, pk, dict.fromkeys(FIELD_NAMES, nul))
    if where == "lookup":
        _assert_answered(caller, method, path, quote(pk[:4] + "\x00" + pk[4:]), {})


def _assert_answered(caller, method, path, pk, body):
    cache.clear()
{%- if cookiecutter.__attachments != "excluded" %}
    # Its bytes behind it: a rename moves them in storage, which the rolled-back example before this one can't undo.
    if path.startswith("/v0/attachments/") and not storages["default"].exists(ATTACHMENT_PATH):
        storages["default"].save(ATTACHMENT_PATH, ContentFile(b"png"))
{%- endif %}
    url = path.replace("{pk}", pk)
    with transaction.atomic():
        if method == "get":
            response = caller.get(url, HTTP_HOST=HOST)
        else:
            current = caller.get(_collection(path) + pk + "/", HTTP_HOST=HOST)
            headers = {"If-Match": current["ETag"]} if current.has_header("ETag") else {}
            response = getattr(caller, method)(
                url, data=body, content_type="application/json", headers=headers, HTTP_HOST=HOST
            )
        transaction.set_rollback(True)
    assert response.status_code < 500, f"{method} {url} {body} -> {response.status_code} {response.content[:300]}"
