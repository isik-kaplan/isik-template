import datetime

import pytest
from django.core.exceptions import ImproperlyConfigured

from apps.common.links import api_path
{%- if cookiecutter.oauth_provider != "excluded" %}
from apps.oauth_provider.mode import oauth_provider_mode
{%- endif %}
from apps.users import site_decides
from apps.users.deletion import self_deletion
from apps.users.models.site_settings import SiteSettings
from apps.users.second_factor_requirement import mfa_settings_are_valid, rule
from apps.users.tests.test_site_settings_api import _patch, staff  # noqa: F401 - the fixture, by name


URL = api_path("users:site-settings-current")
pytestmark = pytest.mark.django_db


def _site(**fields):
    settings, _ = SiteSettings.objects.get_or_create()
    for name, value in fields.items():
        setattr(settings, name, value)
    settings.save()


def test_the_environment_decides_unless_it_says_site(settings):
    settings.MFA_REQUIRED, settings.MFA_REQUIRED_FROM, settings.MFA_PAUSE_TOKENS = "staff", "2027-01-02", True
    settings.ACCOUNT_SELF_DELETION, settings.ACCOUNT_DELETION_AFTER_DAYS = False, 30
    settings.OAUTH_PROVIDER_MODE = "auto"
    settings.ACCOUNT_APP_SESSION_DAYS, settings.OFFERED_LANGUAGES = 0, ["en"]
    _site(
        mfa_required="everyone",
        self_deletion=True,
        deletion_after_days=3,
        oauth_provider_mode="off",
        app_session_days=7,
        offered_languages=None,
    )

    assert site_decides.mfa_required() == "staff"
    assert site_decides.mfa_required_from() == datetime.date(2027, 1, 2)
    assert site_decides.mfa_pause_tokens() is True
    assert site_decides.self_deletion() is False
    assert site_decides.deletion_after() == datetime.timedelta(days=30)
    assert site_decides.oauth_provider_mode() == "auto"
    assert site_decides.app_session_days() == 0
    assert site_decides.offered_languages() == ["en"]
    assert site_decides.fixed() == {
        "mfa_required": "staff",
        "mfa_required_from": "2027-01-02",
        "mfa_pause_tokens": True,
        "self_deletion": False,
        "deletion_after_days": 30,
        "oauth_provider_mode": "auto",
        "app_session_days": 0,
        "offered_languages": ["en"],
    }


def test_an_empty_day_in_the_environment_is_at_once(settings):
    settings.MFA_REQUIRED, settings.MFA_REQUIRED_FROM = "staff", ""
    assert site_decides.mfa_required_from() is None


def test_site_hands_each_to_the_site_settings(settings):
    settings.MFA_REQUIRED = settings.ACCOUNT_SELF_DELETION = settings.OAUTH_PROVIDER_MODE = "site"
    settings.ACCOUNT_APP_SESSION_DAYS = settings.OFFERED_LANGUAGES = "site"
    _site(
        mfa_required="superusers",
        mfa_required_from=datetime.date(2027, 3, 4),
        mfa_pause_tokens=True,
        self_deletion=False,
        deletion_after_days=7,
        oauth_provider_mode="approval",
        app_session_days=30,
        offered_languages=["en", "gone"],
    )

    assert site_decides.mfa_required() == "superusers"
    assert site_decides.mfa_required_from() == datetime.date(2027, 3, 4)
    assert site_decides.mfa_pause_tokens() is True
    assert site_decides.self_deletion() is False
    assert site_decides.deletion_after() == datetime.timedelta(days=7)
    assert site_decides.oauth_provider_mode() == "approval"
    assert site_decides.app_session_days() == 30
    # A code the build no longer ships drops out.
    assert site_decides.offered_languages() == ["en"]
    assert site_decides.fixed() == dict.fromkeys(site_decides.fixed(), None)


def test_a_change_in_the_admin_takes_without_a_restart(settings):
    settings.MFA_REQUIRED = "site"
    _site(mfa_required="off")
    assert rule() == rule("off")
    _site(mfa_required="everyone")
    assert rule() == rule("everyone")


def test_the_startup_check_leaves_site_to_the_admin(settings):
    settings.MFA_REQUIRED, settings.MFA_REQUIRED_FROM = "site", "not a day"
    assert mfa_settings_are_valid(None) == []


@pytest.mark.parametrize(("given", "read"), [("true", True), (" False ", False), ("site", "site")])
def test_self_deletion_reads_on_off_or_site(given, read):
    assert self_deletion(given) == read


def test_self_deletion_refuses_anything_else():
    with pytest.raises(ImproperlyConfigured) as raised:
        self_deletion("maybe")
    assert str(raised.value) == "ACCOUNTS__SELF_DELETION is 'maybe'; it is one of true, false, site"
{%- if cookiecutter.oauth_provider != "excluded" %}


def test_the_provider_may_be_left_to_the_site():
    assert oauth_provider_mode("site", "a key") == "site"
{%- endif %}


def test_staff_see_what_the_environment_fixes(client, staff, settings):  # noqa: F811
    # Not one that covers staff: they'd be sent to set up a second factor first.
    settings.MFA_REQUIRED, settings.MFA_REQUIRED_FROM, settings.MFA_PAUSE_TOKENS = "off", "", False
    settings.ACCOUNT_SELF_DELETION = "site"
{%- if cookiecutter.oauth_provider != "excluded" %}
    settings.OAUTH_PROVIDER_MODE = "approval"
{%- endif %}
    settings.ACCOUNT_APP_SESSION_DAYS, settings.OFFERED_LANGUAGES = 0, "site"

    fixed = client.get(URL).json()["fixed"]

    assert fixed == {
        "mfa_required": "off",
        "mfa_required_from": "",
        "mfa_pause_tokens": False,
        "self_deletion": None,
        "deletion_after_days": None,
{%- if cookiecutter.oauth_provider != "excluded" %}
        "oauth_provider_mode": "approval",
{%- endif %}
        "app_session_days": 0,
        "offered_languages": None,
    }


def test_staff_change_what_the_environment_hands_them(client, staff, settings):  # noqa: F811
    settings.ACCOUNT_SELF_DELETION = "site"

    response = _patch(client, {"self_deletion": False, "deletion_after_days": 30})

    assert response.status_code == 200, response.json()
    assert (response.json()["self_deletion"], response.json()["deletion_after_days"]) == (False, 30)
    assert site_decides.self_deletion() is False


def test_what_the_environment_fixes_is_refused_by_name(client, staff, settings):  # noqa: F811
    settings.MFA_REQUIRED, settings.ACCOUNT_SELF_DELETION = "off", "site"

    response = _patch(client, {"mfa_required": "everyone", "self_deletion": False})

    assert response.status_code == 400
    assert response.json() == {"mfa_required": [{"message": "Set in the server configuration.", "code": "invalid"}]}
    assert SiteSettings.objects.get().mfa_required == "off"


def test_staff_pick_the_offered_languages_from_every_one_shipped(client, staff, settings, a_second_language):  # noqa: F811
    settings.OFFERED_LANGUAGES, settings.ACCOUNT_APP_SESSION_DAYS = "site", "site"

    response = _patch(client, {"offered_languages": ["tr", "en"], "app_session_days": 0})

    assert response.status_code == 200, response.json()
    assert response.json()["languages"] == ["en", "tr"]
    # In the catalog's order, whatever order they were sent in.
    assert (response.json()["offered_languages"], response.json()["app_session_days"]) == (["en", "tr"], 0)
    assert site_decides.offered_languages() == ["en", "tr"]


@pytest.mark.parametrize(
    ("codes", "message"),
    [
        (["tr"], "The default language is always offered: everything falls back to it."),
        (["en", "xx", "yy"], "This build has no catalog for xx, yy."),
    ],
)
def test_no_catalog_or_no_default_is_refused(client, staff, settings, a_second_language, codes, message):  # noqa: F811
    settings.OFFERED_LANGUAGES = "site"

    response = _patch(client, {"offered_languages": codes})

    assert response.status_code == 400
    assert response.json() == {"offered_languages": [{"message": message, "code": "invalid"}]}


def test_offering_none_in_particular_offers_every_one(client, staff, settings, a_second_language):  # noqa: F811
    settings.OFFERED_LANGUAGES = "site"
    SiteSettings.objects.create(offered_languages=["en"])

    response = _patch(client, {"offered_languages": None})

    assert response.status_code == 200, response.json()
    assert site_decides.offered_languages() == ["en", "tr"]
