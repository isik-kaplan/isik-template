"""A person asking for a copy of their own data, and downloading it: theirs alone, while it is kept."""

import json
import uuid
from datetime import timedelta

import pytest
from django.conf import settings
from django.core.files.storage import default_storage
from django.utils import timezone
from isik.django.apps.exports.bases import ExportStatus
from isik.django.apps.exports.exporting import ExportRefused, sweep_exports

from apps.common.links import auth_path
from apps.exports import asking
from apps.exports.models import DataExport
from apps.exports.tests.conftest import OWN, an_export, download_of, read, told_of
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import IMPERSONATOR_SESSION_KEY
{%- endif %}
from apps.users.models.site_settings import SiteSettings
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.users.personal_access_tokens import make_token
{%- endif %}
from apps.users.tests.conftest import PASSWORD


DAY = timedelta(days=1)


def _moment(value):
    return value.isoformat().replace("+00:00", "Z")


@pytest.mark.django_db
def test_somebody_who_never_asked_may_ask_now(client, signed_in):
    response = client.get(OWN)

    assert response.status_code == 200
    assert response.json() == {"enabled": True, "keep_days": 7, "next_at": None, "exports": []}


@pytest.mark.django_db
def test_asking_needs_a_fresh_proof(client, signed_in):
    response = client.post(OWN)

    assert response.status_code == 403
    assert response["X-Reauthentication-Required"] == "1"
    assert not DataExport.objects.exists()


@pytest.mark.django_db
def test_asking_prepares_a_copy_that_only_they_download(client, signed_in, headless, audited, bob, on_disk):
    headless.prove()

    response = client.post(OWN)

    assert response.status_code == 202
    export = DataExport.objects.get()
    assert (export.user, export.asked_by, export.status) == (signed_in, None, "ready")
    assert export.expires_at - export.ready_at == 7 * DAY
    assert response.json() == {**told_of(export), "status": "queued", "ready_at": None, "expires_at": None}
    assert client.get(OWN).json() == {
        "enabled": True,
        "keep_days": 7,
        "next_at": _moment(export.created_at + DAY),
        "exports": [told_of(export)],
    }
    assert read(export)[1]["users.user"][0]["email"] == signed_in.email

    downloaded = client.get(download_of(export))

    assert downloaded.status_code == 200
    assert downloaded["X-Accel-Redirect"] == f"/internal/media/exports/{export.pk}.zip"
    assert downloaded["Content-Type"] == "application/zip"
    assert downloaded["Content-Disposition"] == f'attachment; filename="export-{export.ready_at.date()}.zip"'
    assert downloaded["Cache-Control"] == "private, no-store"
    said = [(line["event"], line["user"]) for line in audited if line["event"].startswith("data_export.")]
    assert said == [("data_export.requested", str(signed_in.pk)), ("data_export.downloaded", str(signed_in.pk))]

    client.force_login(bob)
    assert client.get(download_of(export)).status_code == 404
    client.logout()
    assert client.get(download_of(export)).status_code == 403


@pytest.mark.django_db
def test_the_app_downloads_with_its_session_token(client, alice):
    export = an_export(alice)
    login = client.post(
        auth_path("headless:app:account:login"),
        json.dumps({"email": alice.email, "password": PASSWORD}),
        content_type="application/json",
        HTTP_HOST=f"auth.{settings.PARENT_HOST}",
    )
    client.cookies.clear()

    assert client.get(download_of(export)).status_code == 403
    token = login.json()["meta"]["session_token"]
    assert client.get(download_of(export), HTTP_X_SESSION_TOKEN=token).status_code == 200


@pytest.mark.django_db
def test_one_from_being_asked_for_to_being_swept(client, signed_in, headless):
    headless.prove()
    assert client.post(OWN).status_code == 202
    (listed,) = client.get(OWN).json()["exports"]
    export = DataExport.objects.get(pk=listed["id"])
    stored = export.file.name

    assert client.get(download_of(export)).status_code == 200
    names, topics, _ = read(export)
    assert names[0] == "index.html" and topics["account.emailaddress"][0]["email"] == signed_in.email

    assert sweep_exports(export.expires_at - timedelta(seconds=1)) == (0, 0)
    assert default_storage.exists(stored)
    assert sweep_exports(export.expires_at) == (1, 0)

    export.refresh_from_db()
    assert (export.status, export.file.name) == ("expired", "")
    assert not default_storage.exists(stored)
    assert client.get(download_of(export)).status_code == 404
    assert client.get(OWN).json()["exports"] == []
{%- if cookiecutter.personal_access_tokens != "excluded" %}


@pytest.mark.django_db
def test_no_personal_access_token_reaches_any_of_it(client, alice):
    token = make_token(user=alice, scopes=[], name="laptop").issued_token
    bearer = {"HTTP_AUTHORIZATION": f"Bearer {token}"}

    for answer in (
        client.get(OWN, **bearer),
        client.post(OWN, **bearer),
        client.get(download_of(an_export(alice)), **bearer),
    ):
        assert answer.status_code == 403
        assert answer.json()["detail"] == "A token cannot do this on anybody's behalf."
{%- endif %}


@pytest.mark.django_db
@pytest.mark.parametrize("status", [ExportStatus.QUEUED, ExportStatus.BUILDING])
def test_while_one_is_being_prepared_another_is_refused_before_any_proof(client, signed_in, status):
    export = an_export(signed_in, status)

    response = client.post(OWN)

    assert response.status_code == 409
    assert response.json() == {"detail": "A copy is being prepared already.", "code": "in_progress", "retry_at": None}
    assert client.get(OWN).json()["exports"] == [told_of(export)]
    assert client.get(download_of(export)).status_code == 404


@pytest.mark.django_db
def test_too_soon_after_the_last_it_says_when(client, signed_in):
    export = an_export(signed_in, asked=DAY - timedelta(minutes=1))

    response = client.post(OWN)

    assert response.status_code == 409
    assert response.json() == {
        "detail": "A copy was made not long ago. Ask again later.",
        "code": "too_soon",
        "retry_at": _moment(export.created_at + DAY),
    }


@pytest.mark.django_db
@pytest.mark.parametrize("status", [ExportStatus.QUEUED, ExportStatus.READY])
def test_somebody_elses_holds_nobody_back(client, signed_in, bob, status):
    an_export(bob, status)

    assert client.get(OWN).json()["next_at"] is None
    asking.refuse_if_not_now(signed_in, by_staff=False)


@pytest.mark.django_db
def test_only_the_last_failure_is_shown(client, signed_in):
    an_export(signed_in, ExportStatus.FAILED, asked=2 * DAY)
    last = an_export(signed_in, ExportStatus.FAILED, asked=DAY)

    assert client.get(OWN).json()["exports"] == [told_of(last)]


@pytest.mark.django_db
def test_once_the_days_are_over_another_may_be_asked_for(client, signed_in, headless):
    an_export(signed_in, asked=DAY)
    headless.prove()

    assert client.get(OWN).json()["next_at"] is None
    assert client.post(OWN).status_code == 202


@pytest.mark.django_db
def test_a_failed_one_is_shown_and_holds_nobody_back(client, signed_in, headless):
    failed = an_export(signed_in, ExportStatus.FAILED)

    assert client.get(OWN).json() == {
        "enabled": True,
        "keep_days": 7,
        "next_at": None,
        "exports": [told_of(failed)],
    }
    assert client.get(download_of(failed)).status_code == 404
    headless.prove()
    assert client.post(OWN).status_code == 202


@pytest.mark.django_db
def test_the_page_lists_what_still_matters_newest_first(client, signed_in, bob):
    an_export(signed_in, ExportStatus.FAILED, asked=4 * DAY)
    ready = an_export(signed_in, asked=3 * DAY)
    an_export(signed_in, ExportStatus.EXPIRED, asked=2 * DAY)
    an_export(signed_in, ExportStatus.READY, asked=2 * DAY, kept=timedelta(0))
    an_export(signed_in, ExportStatus.FAILED, staff=bob)
    an_export(bob)
    by_staff = an_export(signed_in, staff=bob, asked=DAY)
    failed = an_export(signed_in, ExportStatus.FAILED)

    assert client.get(OWN).json()["exports"] == [told_of(failed), told_of(by_staff), told_of(ready)]


@pytest.mark.django_db
def test_switched_off_only_what_staff_prepared_is_there(client, signed_in, headless, bob, data_export_off):
    own, by_staff = an_export(signed_in), an_export(signed_in, staff=bob)
    headless.prove()

    answer = client.get(OWN).json()
    refused = client.post(OWN)

    assert (answer["enabled"], answer["exports"]) == (False, [told_of(by_staff)])
    assert (refused.status_code, refused.json()["detail"]) == (403, "Downloading your data is switched off here.")
    assert client.get(download_of(own)).status_code == 404
    assert client.get(download_of(by_staff)).status_code == 200


@pytest.mark.django_db
def test_under_site_staff_decide_how_often_and_how_long(client, signed_in, headless, settings):
    settings.DATA_EXPORT = "site"
    SiteSettings.objects.create(data_export=True, data_export_every_days=3, data_export_keep_days=2)
    headless.prove()

    assert client.post(OWN).status_code == 202

    export = DataExport.objects.get()
    assert export.expires_at - export.ready_at == 2 * DAY
    answer = client.get(OWN).json()
    assert (answer["keep_days"], answer["next_at"]) == (2, _moment(export.created_at + 3 * DAY))


@pytest.mark.django_db
def test_nothing_is_downloaded_once_its_time_is_up_or_by_an_id_that_is_none(client, signed_in):
    assert client.get(download_of(an_export(signed_in, kept=timedelta(0)))).status_code == 404
    for unknown in (uuid.uuid4(), "-" * 36, "own"):
        assert client.get(f"{OWN}{unknown}/download/").status_code == 404


@pytest.mark.django_db
def test_one_whose_file_is_gone_is_not_found(client, signed_in):
    export = an_export(signed_in)
    DataExport.objects.filter(pk=export.pk).update(file="")

    assert client.get(download_of(export)).status_code == 404


@pytest.mark.django_db
def test_two_asking_at_once_get_one_and_the_same_words(signed_in, monkeypatch):
    def refused(*args, **kwargs):
        raise ExportRefused("in_progress")

    monkeypatch.setattr(asking, "request_export", refused)

    with pytest.raises(Exception) as answer:
        asking.ask(signed_in)

    assert answer.value.status_code == 409
    assert answer.value.detail == {
        "detail": "A copy is being prepared already.",
        "code": "in_progress",
        "retry_at": None,
    }


@pytest.mark.django_db
def test_a_refusal_met_only_in_asking_says_when_too(signed_in, monkeypatch):
    at = timezone.now()

    def refused(*args, **kwargs):
        raise ExportRefused("too_soon", at)

    monkeypatch.setattr(asking, "request_export", refused)

    with pytest.raises(Exception) as answer:
        asking.ask(signed_in)

    assert (answer.value.detail["code"], answer.value.detail["retry_at"]) == ("too_soon", at)
{%- if cookiecutter.impersonation != "excluded" %}


@pytest.mark.django_db
def test_support_signed_in_as_them_reaches_none_of_it(client, signed_in, headless, bob):
    export = an_export(signed_in)
    headless.prove()
    session = client.session
    session[IMPERSONATOR_SESSION_KEY] = str(bob.pk)
    session.save()

    for answer in (client.get(OWN), client.post(OWN), client.get(download_of(export))):
        assert answer.status_code == 403
        assert answer.json() == {
            "detail": "Not while signed in as somebody else for support.",
            "code": "impersonating",
        }
    assert DataExport.objects.count() == 1
{%- endif %}
