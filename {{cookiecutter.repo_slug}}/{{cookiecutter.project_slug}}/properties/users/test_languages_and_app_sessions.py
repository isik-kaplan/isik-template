"""The languages offered are shipped ones with the default among them, and are all the server speaks and lets
anybody pick; how long the app stays signed in is days, 0 or site, and nothing else starts."""

import pytest
from django.core.cache import cache
from django.core.exceptions import ImproperlyConfigured
from django.db import transaction
from django.test import RequestFactory, override_settings
from hypothesis import example, given
from hypothesis import strategies as st

from apps.common.language import saved_language
from apps.common.middleware.language import negotiated
from apps.common.offered_languages import offered_languages as parsed
from apps.common.on_off_or_site import between, number_or_site, on_off_or_site, one_of
from apps.users import site_decides as decides
from apps.users.models.site_settings import SiteSettings
from apps.users.models.user import User
from apps.users.session_lifetime import app_session_days
from conftest import versioned
from properties.users.test_groups_and_site_settings import URL, proved  # noqa: F401 - the fixture, by name


CATALOG = ["en", "de", "tr"]
SHIPPED = [("en", "English"), ("de", "German"), ("tr", "Turkish")]
# The default, and any of the rest.
OFFERED = st.lists(st.sampled_from(CATALOG[1:]), unique=True).map(lambda rest: ["en", *rest])
TAGS = st.sampled_from(["en", "de", "tr", "tr-TR", "de-AT", "xx", "*", "zz-YY"])


@given(st.lists(st.sampled_from([*CATALOG, "xx", " TR ", ""]), max_size=5), st.booleans())
@example([], False)
@example(["xx", "en"], False)
@example(["de"], False)
@example([], True)
def test_the_offered_languages_are_the_named_shipped_ones_in_catalog_order(listed, site):
    value = "Site" if site else ",".join(listed)
    codes = [code.strip().lower() for code in listed if code.strip()]
    try:
        offered = parsed(value, CATALOG, "en")
    except ImproperlyConfigured:
        assert not site and codes and (set(codes) - set(CATALOG) or "en" not in codes)
    else:
        assert offered == ("site" if site else [code for code in CATALOG if code in codes or not codes])


@given(TAGS.flatmap(lambda first: st.lists(TAGS, max_size=3).map(lambda rest: [first, *rest])), OFFERED)
@example(["tr-TR", "en"], ["en", "tr"])
@example(["*", "xx"], ["en"])
def test_the_browser_gets_its_first_offered_preference_else_the_default(tags, offered):
    with override_settings(LANGUAGES=SHIPPED, LANGUAGE_CODE="en"):
        request = RequestFactory().get("/", HTTP_ACCEPT_LANGUAGE=", ".join(tags))
        wanted = [tag.split("-")[0] for tag in tags]
        assert negotiated(request, offered) == next((code for code in wanted if code in offered), "en")


@given(saved=st.sampled_from(CATALOG), offered=OFFERED)
def test_a_saved_language_counts_only_while_offered(saved, offered):
    with override_settings(LANGUAGES=SHIPPED, LANGUAGE_CODE="en", OFFERED_LANGUAGES=offered):
        assert saved_language(User(language=saved)) == (saved if saved in offered else None)


@pytest.mark.django_db
@given(chosen=st.none() | st.lists(st.sampled_from([*CATALOG, "gone"]), unique=True))
def test_under_site_none_chosen_offers_every_one_and_a_code_no_longer_shipped_drops_out(chosen):
    try:
        with transaction.atomic(), override_settings(LANGUAGES=SHIPPED, OFFERED_LANGUAGES="site"):
            SiteSettings.objects.create(offered_languages=chosen)
            assert decides.offered_languages() == [code for code in CATALOG if chosen is None or code in chosen]
            transaction.set_rollback(True)
    finally:
        cache.delete(SiteSettings.CACHE_KEY)


@given(st.lists(st.sampled_from([*CATALOG, "xx"]), max_size=4) | st.none())
@example(["de", "en"])
@example(["xx", "en"])
@example(["tr"])
def test_staff_offer_shipped_languages_with_the_default_or_nothing_is_kept(client, proved, codes):  # noqa: F811
    try:
        with transaction.atomic(), override_settings(LANGUAGES=SHIPPED, LANGUAGE_CODE="en", OFFERED_LANGUAGES="site"):
            settings = SiteSettings.objects.create()
            body = {"offered_languages": codes, "mail_the_people_signed_out": False}
            response = client.patch(URL, body, content_type="application/json", headers=versioned(settings))

            kept = codes is None or (set(codes) <= set(CATALOG) and "en" in codes)
            assert response.status_code == (200 if kept else 400)
            if kept:
                expected = None if codes is None else [code for code in CATALOG if code in codes]
                assert SiteSettings.current().offered_languages == expected
                assert response.json()["languages"] == CATALOG
            transaction.set_rollback(True)
    finally:
        cache.delete(SiteSettings.CACHE_KEY)


@given(chosen=st.sampled_from(["en", "tr"]), offered=st.sampled_from([["en"], ["en", "tr"]]))
def test_nobody_picks_a_language_that_is_not_offered(client, a_second_language, settings, chosen, offered):
    settings.OFFERED_LANGUAGES = offered
    try:
        with transaction.atomic():
            user = User.objects.create_user(email="picks@example.test")
            client.force_login(user)
            body = {"language": chosen}
            response = client.patch("/v0/users/me/", body, content_type="application/json", headers=versioned(user))
            assert response.status_code == (200 if chosen in offered else 400)
            transaction.set_rollback(True)
    finally:
        client.logout()


@given(st.one_of(st.integers(0, 4000).map(str), st.sampled_from(["site", " SITE ", "-1", "1.5", "", "forever"])))
def test_the_app_stays_signed_in_a_number_of_days_or_as_the_site_says_and_nothing_else_starts(value):
    cleaned = value.strip().lower()
    try:
        days = app_session_days(value)
    except ImproperlyConfigured:
        assert cleaned != "site" and not cleaned.isdigit()
    else:
        assert days == ("site" if cleaned == "site" else int(cleaned))


@given(st.one_of(st.integers(0, 4000).map(str), st.sampled_from(["on", " OFF ", "Site", "-1", "yes", ""])))
@example("on")
@example("off")
@example("site")
@example("16")
@example("yes")
def test_a_switch_and_a_number_read_what_they_know_and_nothing_else_starts(value):
    cleaned = value.strip().lower()
    known = {"on": True, "off": False, "site": "site"}
    for read, expected in ((on_off_or_site, known), (number_or_site, {cleaned: None, "site": "site"})):
        try:
            answer = read("A__SETTING", value)
        except ImproperlyConfigured:
            assert cleaned not in known if read is on_off_or_site else cleaned != "site" and not cleaned.isdecimal()
        else:
            assert answer == (expected.get(cleaned) if expected.get(cleaned) is not None else int(cleaned))


@given(st.text(max_size=3), st.sets(st.text(max_size=3), max_size=4))
@example("a", {"a", "b"})
@example("c", {"a", "b"})
def test_only_a_known_name_is_taken(value, known):
    try:
        assert one_of("A__SETTING", value, known) == value
    except ImproperlyConfigured:
        assert value not in known
    else:
        assert value in known


@given(st.integers(-5, 20), st.integers(0, 5), st.integers(5, 10))
@example(0, 0, 5)
@example(5, 0, 5)
@example(6, 0, 5)
@example(-1, 0, 5)
def test_a_number_beyond_its_limits_stops_the_start(value, least, most):
    try:
        assert between("A__SETTING", value, least, most) == value
    except ImproperlyConfigured:
        assert value < least or value > most
    else:
        assert least <= value <= most


@pytest.mark.django_db
@given(
    st.data(),
    st.sets(st.sampled_from(["photo", "inactive", "age", "store", "temporary", "export", "people", "offline"])),
)
def test_each_new_switch_reads_the_site_only_where_the_environment_leaves_it(data, left):
    env = {
        "PROFILE_PHOTO": False,
        "DELETE_INACTIVE": False,
        "INACTIVE_AFTER_DAYS": 700,
        "INACTIVE_WARNING_DAYS": 20,
        "MINIMUM_AGE": 18,
        "STORE_AGE_CHECK": False,
        "REFUSE_TEMPORARY_EMAILS": False,
        "DATA_EXPORT": False,
        "DATA_EXPORT_EVERY_DAYS": 9,
        "DATA_EXPORT_KEEP_DAYS": 8,
        "PEOPLE_EXPORT": False,
        "OFFLINE": False,
        "OFFLINE_DAYS": 31,
    }
    switches = {
        "photo": ("PROFILE_PHOTO", ["profile_photo"]),
        "inactive": ("DELETE_INACTIVE", ["delete_inactive", "inactive_after_days", "inactive_warning_days"]),
        "age": ("MINIMUM_AGE", ["minimum_age"]),
        "store": ("STORE_AGE_CHECK", ["store_age_check"]),
        "temporary": ("REFUSE_TEMPORARY_EMAILS", ["refuse_temporary_emails"]),
        "export": ("DATA_EXPORT", ["data_export", "data_export_every_days", "data_export_keep_days"]),
        "people": ("PEOPLE_EXPORT", ["people_export"]),
        "offline": ("OFFLINE", ["offline", "offline_days"]),
    }
    site = {
        "profile_photo": True,
        "delete_inactive": True,
        "inactive_after_days": data.draw(st.integers(90, 3650)),
        "inactive_warning_days": data.draw(st.integers(7, 89)),
        "minimum_age": data.draw(st.integers(0, 17)),
        "store_age_check": True,
        "refuse_temporary_emails": True,
        "data_export": True,
        "data_export_every_days": data.draw(st.integers(0, 8)),
        "data_export_keep_days": data.draw(st.integers(1, 7)),
        "people_export": True,
        "offline": True,
        "offline_days": data.draw(st.integers(1, 30)),
    }
    held = {**env, **{switches[name][0]: "site" for name in left}}
    try:
        with transaction.atomic(), override_settings(**held):
            SiteSettings.objects.create(**site)
            for name, (_, fields) in switches.items():
                for field in fields:
                    expected = site[field] if name in left else env[field.upper()]
                    assert getattr(decides, field)() == expected
                    assert decides.fixed()[field] == (None if name in left else expected)
            transaction.set_rollback(True)
    finally:
        cache.delete(SiteSettings.CACHE_KEY)
