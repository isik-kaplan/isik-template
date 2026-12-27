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


def _groundwork():
    return (
        site_decides.profile_photo(),
        site_decides.delete_inactive(),
        site_decides.inactive_after_days(),
        site_decides.inactive_warning_days(),
        site_decides.minimum_age(),
        site_decides.store_age_check(),
        site_decides.refuse_temporary_emails(),
        site_decides.unclear_bounces(),
        site_decides.data_export(),
        site_decides.data_export_every_days(),
        site_decides.data_export_keep_days(),
        site_decides.people_export(),
        site_decides.offline(),
        site_decides.offline_days(),
    )


def test_the_environment_decides_unless_it_says_site(settings):
    settings.MFA_REQUIRED, settings.MFA_REQUIRED_FROM, settings.MFA_PAUSE_TOKENS = "staff", "2027-01-02", True
    settings.ACCOUNT_SELF_DELETION, settings.ACCOUNT_DELETION_AFTER_DAYS = False, 30
    settings.OAUTH_PROVIDER_MODE = "auto"
    settings.ACCOUNT_APP_SESSION_DAYS, settings.OFFERED_LANGUAGES = 0, ["en"]
    settings.PROFILE_PHOTO, settings.MINIMUM_AGE, settings.STORE_AGE_CHECK = False, 16, True
    settings.DELETE_INACTIVE, settings.INACTIVE_AFTER_DAYS, settings.INACTIVE_WARNING_DAYS = True, 400, 20
    settings.REFUSE_TEMPORARY_EMAILS, settings.UNCLEAR_BOUNCES = True, 4
    settings.DATA_EXPORT, settings.DATA_EXPORT_EVERY_DAYS, settings.DATA_EXPORT_KEEP_DAYS = False, 2, 3
    settings.PEOPLE_EXPORT, settings.OFFLINE, settings.OFFLINE_DAYS = False, True, 9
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
    assert _groundwork() == (False, True, 400, 20, 16, True, True, 4, False, 2, 3, False, True, 9)
    assert site_decides.fixed() == {
        "mfa_required": "staff",
        "mfa_required_from": "2027-01-02",
        "mfa_pause_tokens": True,
        "self_deletion": False,
        "deletion_after_days": 30,
        "oauth_provider_mode": "auto",
        "app_session_days": 0,
        "offered_languages": ["en"],
        "profile_photo": False,
        "delete_inactive": True,
        "inactive_after_days": 400,
        "inactive_warning_days": 20,
        "minimum_age": 16,
        "store_age_check": True,
        "refuse_temporary_emails": True,
        "unclear_bounces": 4,
        "data_export": False,
        "data_export_every_days": 2,
        "data_export_keep_days": 3,
        "people_export": False,
        "offline": True,
        "offline_days": 9,
    }


def test_an_empty_day_in_the_environment_is_at_once(settings):
    settings.MFA_REQUIRED, settings.MFA_REQUIRED_FROM = "staff", ""
    assert site_decides.mfa_required_from() is None


def test_site_hands_each_to_the_site_settings(settings):
    settings.MFA_REQUIRED = settings.ACCOUNT_SELF_DELETION = settings.OAUTH_PROVIDER_MODE = "site"
    settings.ACCOUNT_APP_SESSION_DAYS = settings.OFFERED_LANGUAGES = "site"
    settings.PROFILE_PHOTO = settings.DELETE_INACTIVE = settings.MINIMUM_AGE = "site"
    settings.STORE_AGE_CHECK = settings.DATA_EXPORT = settings.OFFLINE = "site"
    settings.REFUSE_TEMPORARY_EMAILS = settings.UNCLEAR_BOUNCES = settings.PEOPLE_EXPORT = "site"
    _site(
        mfa_required="superusers",
        mfa_required_from=datetime.date(2027, 3, 4),
        mfa_pause_tokens=True,
        self_deletion=False,
        deletion_after_days=7,
        oauth_provider_mode="approval",
        app_session_days=30,
        offered_languages=["en", "gone"],
        profile_photo=False,
        delete_inactive=True,
        inactive_after_days=500,
        inactive_warning_days=40,
        minimum_age=13,
        store_age_check=True,
        refuse_temporary_emails=True,
        unclear_bounces=5,
        data_export=False,
        data_export_every_days=4,
        data_export_keep_days=5,
        people_export=True,
        offline=True,
        offline_days=6,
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
    assert _groundwork() == (False, True, 500, 40, 13, True, True, 5, False, 4, 5, True, True, 6)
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
    settings.PROFILE_PHOTO, settings.MINIMUM_AGE, settings.STORE_AGE_CHECK = False, 16, "site"
    settings.DELETE_INACTIVE, settings.DATA_EXPORT = "site", True
    settings.DATA_EXPORT_EVERY_DAYS, settings.DATA_EXPORT_KEEP_DAYS = 2, 3
    settings.PEOPLE_EXPORT, settings.OFFLINE, settings.OFFLINE_DAYS = True, False, 12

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
{%- if cookiecutter.profile_photo != "excluded" %}
        "profile_photo": False,
{%- endif %}
        "delete_inactive": None,
        "inactive_after_days": None,
        "inactive_warning_days": None,
        "minimum_age": 16,
        "store_age_check": None,
        "refuse_temporary_emails": False,
        "unclear_bounces": None,
{%- if cookiecutter.data_export != "excluded" %}
        "data_export": True,
        "data_export_every_days": 2,
        "data_export_keep_days": 3,
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
        "people_export": True,
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
        "offline": False,
        "offline_days": 12,
{%- endif %}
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
