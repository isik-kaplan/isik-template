"""What a copy holds of a person, topic by topic, and what it must never hold: a secret, or somebody else."""

import json
from datetime import timedelta
{%- if cookiecutter.__attachments != "excluded" %}
from types import SimpleNamespace
{%- endif %}

import pytest
from allauth.mfa.models import Authenticator
{%- if cookiecutter.social_login != "excluded" %}
from allauth.socialaccount.models import SocialAccount
{%- endif %}
from allauth.usersessions.models import UserSession
from django.contrib.auth.models import Permission as PermissionRow
{%- if cookiecutter.profile_photo != "excluded" or cookiecutter.__attachments != "excluded" %}
from django.core.files.base import ContentFile
from django.core.files.storage import {% if cookiecutter.__attachments != "excluded" %}InMemoryStorage, {% endif %}default_storage
{%- endif %}
from django.core.serializers.json import DjangoJSONEncoder
from django.utils import timezone
from isik.django.apps.exports import registry
from isik.django.apps.exports.checks import export_problems
from isik.django.apps.exports.exporting import build_export, request_export
{%- if cookiecutter.oauth_provider != "excluded" %}
from oauth2_provider.models import (
    get_access_token_model,
    get_application_model,
    get_device_grant_model,
    get_grant_model,
    get_id_token_model,
    get_refresh_token_model,
)
{%- endif %}

{% if cookiecutter.__attachments != "excluded" -%}
from apps.attachments.models import Attachment
{% endif -%}
{% if cookiecutter.billing != "excluded" -%}
from apps.billing.models import Subscription
{% endif -%}
{% if cookiecutter.legal_documents != "excluded" -%}
from apps.documents.models import Acceptance
from apps.documents.tests.conftest import published
{% endif -%}
{% if cookiecutter.__attachments != "excluded" -%}
from apps.exports.exported import attachment_file
{% endif -%}
from apps.exports.tests.conftest import read
{%- if cookiecutter.impersonation != "excluded" %}
from apps.impersonation.models import SupportSession
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
from apps.invitations.models import DirectInvitation, PublicInvitation, PublicInvitationRedemption
{%- endif %}
{%- if cookiecutter.webhooks == "users" %}
from apps.notifications.models import Endpoint
{%- endif %}
from apps.users.models.group import Group
{%- if cookiecutter.profile_photo != "excluded" %}
from apps.users.models.profile_photo import ProfilePhoto
{%- endif %}
from apps.users.permissions import Permission
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.users.personal_access_tokens import make_token
{%- endif %}


def copy_of(person):
    """The zip as they would download it."""
    return read(build_export(request_export(person).pk))


def moment(value):
    """As the copy writes a time."""
    return json.loads(json.dumps(value, cls=DjangoJSONEncoder))


def test_every_model_with_a_key_to_a_person_is_decided_on_and_no_secret_unseen():
    assert export_problems() == []


def test_what_holds_nothing_of_theirs_is_said_to():
    nothing = {label for label, registered in registry.exports.items() if registered.nothing}

    assert nothing == {
        "common.IdempotencyClaim",
        "exports.DataExport",
        "notifications.OneOffNotice",
{%- if cookiecutter.oauth_provider != "excluded" %}
        "oauth2_provider.DeviceGrant",
        "oauth2_provider.Grant",
        "oauth2_provider.IDToken",
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
        "references.ReferenceUse",
{%- endif %}
    }


def test_each_topic_has_a_heading_of_its_own_in_plain_words():
    said = {name: str(each.heading) for name, each in registry.exports.items() if name.split(".")[0] != "features"}
    projects = {name: said[name] for name in said if registry.exports[name].label and not name.startswith("notif")}

    assert projects == {
        "users.User": "Your account",
        "users.UserEvent": "Your account's history",
{%- if cookiecutter.profile_photo != "excluded" %}
        "users.ProfilePhoto": "Your photo",
{%- endif %}
        "users.UserGroup": "Your groups",
        "users.UserPermission": "Your permissions",
        "users.UserLabel": "Labels on your account",
        "account.EmailAddress": "Your email addresses",
{%- if cookiecutter.social_login != "excluded" %}
        "socialaccount.SocialAccount": "Accounts you sign in with",
{%- endif %}
        "mfa.Authenticator": "Your two-factor methods",
        "usersessions.UserSession": "Where you are signed in",
{%- if cookiecutter.impersonation != "excluded" %}
        "impersonation.SupportSession": "Support signing in as you",
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
        "tokens.PersonalAccessToken": "Your personal access tokens",
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
        "oauth2_provider.AccessToken": "Applications using your account",
        "oauth2_provider.RefreshToken": "Applications you let in",
        "oauth_provider.Application": "Applications you registered",
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
        "invitations.DirectInvitation": "Invitations",
        "invitations.PublicInvitation": "Join links you made",
        "invitations.PublicInvitationRedemption": "Joining by a link",
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
        "documents.Acceptance": "Documents you agreed to",
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
        "attachments.Attachment": "Files you uploaded",
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
        "billing.Subscription": "Your subscriptions",
{%- endif %}
    }
{%- if cookiecutter.webhooks == "users" %}
    assert said["notifications.Endpoint"] == "Your webhooks"
{%- endif %}


@pytest.mark.django_db
def test_their_account_its_history_and_their_rights(alice, bob):
    alice.first_name = "Alice"
    alice.save()
    editors = Group.objects.create(name="Editors")
    alice.groups.add(editors)
    alice.user_permissions.add(PermissionRow.objects.get(codename=Permission.USERS_MANAGE_USER))
    bob.groups.add(editors)
    alice.refresh_from_db()

    names, topics, everything = copy_of(alice)

    account = {
        "email": "alice@example.test",
        "username": "alice",
        "first_name": "Alice",
        "last_name": "",
{%- if cookiecutter.phone != "excluded" %}
        "phone": alice.phone,
        "phone_verified": alice.phone_verified,
{%- endif %}
        "language": "",
        "is_active": True,
        "is_staff": False,
        "is_superuser": False,
    }
    assert topics["users.user"] == [
        {
            "id": str(alice.pk),
            **account,
            "created_at": moment(alice.created_at),
            "last_login": None,
            "last_used_on": alice.last_used_on.isoformat(),
            "time_zone": "",
            "deletes_at": None,
            "age_checked_on": None,
            "age_checked_against": None,
            "age_asked_from": None,
        }
    ]
    history = topics["users.userevent"]
    assert {event["pgh_label"] for event in history} == {"insert", "update"}
    # Not by their times: a test's own transaction gives every event the same one.
    assert account in [{key: event[key] for key in account} for event in history if event["pgh_label"] == "update"]
    assert all(set(event) == {"pgh_created_at", "pgh_label", *account} for event in history)
    membership = alice.groups.through.objects.get(user=alice)
    assert topics["users.usergroup"] == [{"group": "Editors", "since": moment(membership.created_at)}]
    (right,) = topics["users.userpermission"]
    assert (right["permission"], set(right)) == ("users:manage:user", {"permission", "since"})
    assert topics["account.emailaddress"] == [{"email": "alice@example.test", "verified": True, "primary": True}]
    assert "index.html" in names
    assert alice.password.encode() not in everything
    assert str(alice.session_epoch).encode() not in everything
    assert b"bob" not in everything


@pytest.mark.django_db
def test_how_they_sign_in_without_what_would_sign_somebody_in(alice{% if cookiecutter.impersonation != "excluded" %}, bob{% endif %}):
    now = timezone.now()
{%- if cookiecutter.social_login != "excluded" %}
    linked = SocialAccount.objects.create(
        user=alice, provider="google", uid="g-1", extra_data={"access_token": "S3CRET"}
    )
{%- endif %}
    app = Authenticator.objects.create(user=alice, type="totp", data={"secret": "S3CRET"}, last_used_at=now)
    key = Authenticator.objects.create(user=alice, type="webauthn", data={"name": "Phone", "credential": "S3CRET"})
    codes = Authenticator.objects.create(user=alice, type="recovery_codes", data={"seed": "S3CRET", "name": "S3CRET"})
    here = UserSession.objects.create(
        user=alice, ip="192.0.2.1", user_agent="Firefox", session_key="S3CRET", last_seen_at=now
    )
{%- if cookiecutter.impersonation != "excluded" %}
    theirs = UserSession.objects.create(
        user=alice, ip="198.51.100.7", user_agent="Support", session_key="S3CRET-2", last_seen_at=now
    )
    support = SupportSession.objects.create(
        user=alice, impersonator=bob, impersonator_label="Bob Tester", user_session=theirs, ended_at=now
    )
    # One whose session is gone takes nobody else's session with it.
    SupportSession.objects.create(user=bob, impersonator=alice, impersonator_label="alice")
    SupportSession.objects.create(user=alice, impersonator=bob, impersonator_label="Bob Tester")
{%- endif %}

    _, topics, everything = copy_of(alice)
{% if cookiecutter.social_login != "excluded" %}
    assert topics["socialaccount.socialaccount"] == [
        {
            "provider": "google",
            "uid": "g-1",
            "date_joined": moment(linked.date_joined),
            "last_login": moment(linked.last_login),
        }
    ]
{%- endif %}
    assert topics["mfa.authenticator"] == [
        {"type": "totp", "name": None, "created_at": moment(app.created_at), "last_used_at": moment(now)},
        {"type": "webauthn", "name": "Phone", "created_at": moment(key.created_at), "last_used_at": None},
        {"type": "recovery_codes", "name": None, "created_at": moment(codes.created_at), "last_used_at": None},
    ]
    assert topics["usersessions.usersession"] == [
        {
            "ip": "192.0.2.1",
            "user_agent": "Firefox",
            "created_at": moment(here.created_at),
            "last_seen_at": moment(here.last_seen_at),
        }
    ]
{%- if cookiecutter.impersonation != "excluded" %}
    supported = sorted(topics["impersonation.supportsession"], key=lambda session: session["started_at"])
    assert supported[0] == {"by": "support", "started_at": moment(support.created_at), "ended_at": moment(now)}
    assert (len(supported), supported[1]["ended_at"]) == (2, None)
    assert b"Bob" not in everything and b"198.51.100.7" not in everything
{%- endif %}
    assert b"S3CRET" not in everything
{%- if cookiecutter.personal_access_tokens != "excluded" %}


@pytest.mark.django_db
def test_their_tokens_by_name_and_scopes(alice, bob):
    scopes = PermissionRow.objects.filter(codename__in=[Permission.USERS_MANAGE_USER, Permission.USERS_GRANT_RIGHTS])
    token = make_token(user=alice, scopes=scopes, name="laptop", expires_at=timezone.now() + timedelta(days=1))
    make_token(user=bob, scopes=[], name="bob's")

    _, topics, everything = copy_of(alice)

    assert topics["tokens.personalaccesstoken"] == [
        {
            "name": "laptop",
            "scopes": ["users:grant:rights", "users:manage:user"],
            "created_at": moment(token.created_at),
            "expires_at": moment(token.expires_at),
            "last_used_at": None,
        }
    ]
    assert token.issued_token.encode() not in everything
    assert token.token_checksum.encode() not in everything
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}


@pytest.mark.django_db
def test_the_applications_they_let_in_and_those_they_registered(alice, bob):
    fields = {"client_type": "confidential", "authorization_grant_type": "authorization-code"}
    make = get_application_model().objects.create
    registered = make(user=alice, name="Notes", description="Takes notes", redirect_uris="https://n.test/", **fields)
    other = make(user=bob, name="Calendar", **fields)
    later = timezone.now() + timedelta(hours=1)
    access = get_access_token_model().objects.create(
        user=alice, application=other, token="S3CRET-A", scope="read write", expires=later
    )
    refresh = get_refresh_token_model().objects.create(
        user=alice, application=other, token="S3CRET-R", access_token=access
    )
    get_grant_model().objects.create(user=alice, application=other, code="S3CRET-C", expires=later, scope="read")
    get_id_token_model().objects.create(user=alice, application=other, expires=later, scope="read")
    get_device_grant_model().objects.create(
        user=alice, device_code="S3CRET-D", user_code="S3CRET-U", client_id=other.client_id, expires=later
    )

    _, topics, everything = copy_of(alice)

    assert topics["oauth2_provider.accesstoken"] == [
        {
            "application": "Calendar",
            "scopes": ["read", "write"],
            "created_at": moment(access.created),
            "expires_at": moment(later),
        }
    ]
    assert topics["oauth2_provider.refreshtoken"] == [
        {"application": "Calendar", "created_at": moment(refresh.created), "revoked_at": None}
    ]
    assert topics["oauth_provider.application"] == [
        {
            "name": "Notes",
            "description": "Takes notes",
            "client_id": registered.client_id,
            "client_type": "confidential",
            "authorization_grant_type": "authorization-code",
            "redirect_uris": "https://n.test/",
            "approval": "pending",
            "created": moment(registered.created),
        }
    ]
    assert b"S3CRET" not in everything
    assert registered.client_secret.encode() not in everything
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}


@pytest.mark.django_db
def test_invitations_without_naming_who_was_invited(alice, bob):
    soon = timezone.now() + timedelta(days=1)
    sent = DirectInvitation.objects.create(email="carol@example.test", token_hash="S3CRET-1", issued_by=alice)
    came_by = DirectInvitation.objects.create(email=alice.email, token_hash="S3CRET-2", issued_by=bob, expires_at=soon)
    came_by.accepted_by, came_by.status = alice, "accepted"
    came_by.save()
    DirectInvitation.objects.create(email="dave@example.test", token_hash="S3CRET-3", issued_by=bob)
    link = PublicInvitation.objects.create(token_hash="S3CRET-4", token="S3CRET-5", issued_by=alice, label="Friends")
    bobs = PublicInvitation.objects.create(token_hash="S3CRET-6", token="S3CRET-7", issued_by=bob, label="Bob's own")
    used = PublicInvitationRedemption.objects.create(invitation=bobs, user=alice)

    _, topics, everything = copy_of(alice)

    assert sorted(topics["invitations.directinvitation"], key=lambda row: row["role"]) == [
        {
            "role": "accepted",
            "status": "accepted",
            "created_at": moment(came_by.created_at),
            "expires_at": moment(soon),
        },
        {"role": "sent", "status": "pending", "created_at": moment(sent.created_at), "expires_at": None},
    ]
    assert topics["invitations.publicinvitation"] == [
        {
            "label": "Friends",
            "names_issuer": False,
            "is_revoked": False,
            "max_uses": None,
            "created_at": moment(link.created_at),
            "expires_at": None,
        }
    ]
    assert topics["invitations.publicinvitationredemption"] == [{"created_at": moment(used.created_at)}]
    for absent in (b"S3CRET", b"carol", b"dave", b"bob", b"Bob"):
        assert absent not in everything
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}


@pytest.mark.django_db
def test_what_they_agreed_to_and_when(alice, bob):
    text = published(key="terms-of-service", label="7").texts.get()
    agreed = Acceptance.objects.create(user=alice, text=text)
    Acceptance.objects.create(user=bob, text=text)

    _, topics, _ = copy_of(alice)

    assert topics["documents.acceptance"] == [
        {
            "document": "terms-of-service",
            "version": "7",
            "language": "en",
            "accepted_at": moment(agreed.accepted_at),
        }
    ]
{%- endif %}
{%- if cookiecutter.profile_photo != "excluded" %}


@pytest.mark.django_db
def test_their_photo_with_its_file(alice):
    photo = ProfilePhoto.objects.create(user=alice, image=ContentFile(b"a picture", name="me.jpg"))

    names, topics, everything = copy_of(alice)

    (row,) = topics["users.profilephoto"]
    assert row == {"image": photo.image.name.rsplit("/", 1)[-1], "created_at": moment(photo.created_at)}
    assert f"files/users.profilephoto/{photo.pk}/image/{row['image']}" in names
    assert b"a picture" in everything
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}


def test_an_uploads_file_is_read_from_where_that_one_is_kept():
    kept = InMemoryStorage()
    upload = SimpleNamespace(file_storage=kept, path="attachments/a.png")

    (file,) = attachment_file(upload)

    assert (file.instance, file.storage, file.name) == (upload, kept, "attachments/a.png")


@pytest.mark.django_db
def test_the_files_they_uploaded_and_nobody_elses(alice, bob):
    import pghistory

    def upload(name, **context):
        with pghistory.context(**context):
            path = default_storage.save(f"attachments/{name}", ContentFile(name.encode()))
            return Attachment.objects.create(
                name=name, alt="A dot", storage="default", path=path, content_type="image/png", size=len(name)
            )

    own = upload("own.png", user=str(alice.pk))
    upload("bobs.png", user=str(bob.pk))
{%- if cookiecutter.impersonation != "excluded" %}
    upload("supports.png", user=str(alice.pk), impersonator=str(bob.pk))
{%- endif %}
    # Renaming somebody else's file makes it nobody's upload.
    renamed = upload("other.png", user=str(bob.pk))
    with pghistory.context(user=str(alice.pk)):
        renamed.name = "renamed.png"
        renamed.save()

    names, topics, everything = copy_of(alice)

    assert topics["attachments.attachment"] == [
        {
            "name": "own.png",
            "alt": "A dot",
            "content_type": "image/png",
            "size": 7,
            "created_at": moment(own.created_at),
        }
    ]
    assert [name for name in names if name.startswith("files/")] == [
        f"files/attachments.attachment/{own.pk}/file/own.png"
    ]
    assert b"bobs.png" not in everything
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}


@pytest.mark.django_db
def test_their_subscriptions(alice, bob):
    now = timezone.now()
    fields = {"product": "pro_monthly", "renews": True, "in_trial": False, "billing_issue": False, "last_event_at": now}
    Subscription.objects.create(holder=alice, reference="1000", expires_at=now, **fields)
    Subscription.objects.create(holder=bob, reference="2000", **fields)

    _, topics, _ = copy_of(alice)

    assert topics["billing.subscription"] == [
        {
            "product": "pro_monthly",
            "period": "",
            "renews": True,
            "in_trial": False,
            "billing_issue": False,
            "expires_at": moment(now),
            "reference": "1000",
        }
    ]
{%- endif %}
{%- if cookiecutter.webhooks == "users" %}


@pytest.mark.django_db
def test_their_webhooks_without_what_signs_them(alice):
    endpoint = Endpoint.objects.create(owner=alice, url="https://hooks.example.test/", secret="whsec_S3CRET")

    _, topics, everything = copy_of(alice)

    assert topics["notifications.endpoint"] == [
        {"url": "https://hooks.example.test/", "is_active": True, "created_at": moment(endpoint.created_at)}
    ]
    assert b"S3CRET" not in everything
{%- endif %}
