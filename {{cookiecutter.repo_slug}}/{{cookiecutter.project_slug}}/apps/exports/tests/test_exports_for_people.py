"""Holders of users:export:user having a copy of somebody's data prepared for them, never for themselves to read."""

from datetime import timedelta

import pytest
from isik.django.apps.exports.bases import ExportStatus

from apps.exports.models import DataExport
from apps.exports.tests.conftest import OWN, an_export, download_of, may_export, of, told_of
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import IMPERSONATOR_SESSION_KEY
{%- endif %}
from apps.users.models.user import User


DAY = timedelta(days=1)


@pytest.mark.django_db
def test_managing_people_is_not_enough(client, signed_in, headless, bob):
    User.objects.filter(pk=signed_in.pk).update(is_staff=True)
    headless.prove()

    for answer in (client.get(of(bob)), client.post(of(bob))):
        assert answer.status_code == 403
        assert answer.json()["detail"] == "You cannot prepare a copy of other people's data."
    assert not DataExport.objects.exists()


@pytest.mark.django_db
def test_it_asks_for_proof_first(client, exporter, bob):
    response = client.post(of(bob))

    assert response.status_code == 403
    assert response["X-Reauthentication-Required"] == "1"
    assert not DataExport.objects.exists()


@pytest.mark.django_db
def test_staff_have_one_prepared_that_only_the_person_downloads(client, exporter, headless, bob, audited):
    headless.prove()
    assert client.get(of(bob)).json() == {"latest": None, "next_at": None}

    response = client.post(of(bob))

    assert response.status_code == 202
    export = DataExport.objects.get()
    assert (export.user, export.asked_by, export.status) == (bob, exporter, "ready")
    assert response.json() == {**told_of(export), "status": "queued", "ready_at": None, "expires_at": None}
    assert client.get(of(bob)).json() == {
        "latest": told_of(export),
        "next_at": (export.created_at + DAY).isoformat().replace("+00:00", "Z"),
    }
    said = [line for line in audited if line["event"].startswith("data_export.")]
    assert [(line["event"], line["user"], line["staff"]) for line in said] == [
        ("data_export.requested_by_staff", str(bob.pk), str(exporter.pk))
    ]
    # Whoever asked for it never opens it, a superuser included.
    User.objects.filter(pk=exporter.pk).update(is_superuser=True)
    assert client.get(download_of(export)).status_code == 404
    client.force_login(bob)
    assert client.get(download_of(export)).status_code == 200


@pytest.mark.django_db
def test_it_works_whatever_the_switch_says(client, exporter, headless, bob, data_export_off):
    headless.prove()

    assert client.post(of(bob)).status_code == 202

    client.force_login(bob)
    assert [each["by_staff"] for each in client.get(OWN).json()["exports"]] == [True]


@pytest.mark.django_db
def test_theirs_and_staffs_count_apart(client, exporter, headless, bob):
    own = an_export(bob)

    assert client.get(of(bob)).json() == {"latest": told_of(own), "next_at": None}
    headless.prove()
    assert client.post(of(bob)).status_code == 202


@pytest.mark.django_db
def test_too_soon_after_staffs_last_or_during_theirs_it_is_refused_before_any_proof(client, exporter, bob):
    export = an_export(bob, staff=exporter)
    soon = client.post(of(bob))
    DataExport.objects.all().delete()
    an_export(bob, ExportStatus.BUILDING)
    busy = client.post(of(bob))

    assert (soon.status_code, soon.json()["code"]) == (409, "too_soon")
    assert soon.json()["retry_at"] == (export.created_at + DAY).isoformat().replace("+00:00", "Z")
    assert (busy.status_code, busy.json()["code"]) == (409, "in_progress")


@pytest.mark.django_db
def test_staff_see_the_last_one_failed(client, exporter, bob):
    an_export(bob, asked=2 * DAY)
    failed = an_export(bob, ExportStatus.FAILED, staff=exporter)
    DataExport.objects.filter(pk=failed.pk).update(error="ValueError: bob@example.test")

    # Its error is the log's: it may hold what the person's row did.
    assert client.get(of(bob)).json() == {"latest": told_of(failed), "next_at": None}


@pytest.mark.django_db
def test_nobody_has_their_own_prepared_this_way(client, exporter):
    response = client.post(of(exporter))

    assert (response.status_code, response.json()) == (
        400,
        [{"message": "You download your own data from your profile.", "code": "invalid"}],
    )


@pytest.mark.django_db
def test_somebody_who_cannot_sign_in_could_not_download_it(client, exporter, bob):
    User.objects.filter(pk=bob.pk).update(is_active=False)

    response = client.post(of(bob))

    assert (response.status_code, response.json()) == (
        400,
        [{"message": "A deactivated account can't sign in to download it.", "code": "invalid"}],
    )
{%- if cookiecutter.impersonation != "excluded" %}


@pytest.mark.django_db
def test_support_signed_in_as_staff_does_none_of_it(client, exporter, bob):
    session = client.session
    session[IMPERSONATOR_SESSION_KEY] = str(bob.pk)
    session.save()

    for answer in (client.get(of(bob)), client.post(of(bob))):
        assert (answer.status_code, answer.json()["code"]) == (403, "impersonating")
{%- endif %}


@pytest.mark.django_db
def test_the_permission_comes_with_seeing_everybody(bob):
    may_export(bob)

    assert User.objects.get(pk=bob.pk).may_see_every_account
