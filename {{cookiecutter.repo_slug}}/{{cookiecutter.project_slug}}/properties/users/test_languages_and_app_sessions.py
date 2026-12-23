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
