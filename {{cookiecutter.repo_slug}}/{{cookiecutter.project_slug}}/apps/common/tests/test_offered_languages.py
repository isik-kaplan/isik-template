import pytest
from django.core.exceptions import ImproperlyConfigured

from apps.common.links import api_path
from apps.common.offered_languages import offered_languages


CATALOG = ["en", "de", "tr"]


@pytest.mark.parametrize(
    ("given", "offered"),
    [("", CATALOG), (" , ", CATALOG), (" TR, en ", ["en", "tr"]), ("en", ["en"]), (" Site ", "site")],
)
def test_reads_every_language_a_list_or_site(given, offered):
    assert offered_languages(given, CATALOG, "en") == offered


def test_a_language_with_no_catalog_stops_the_start():
    with pytest.raises(ImproperlyConfigured) as raised:
        offered_languages("en,fr,xx", CATALOG, "en")
    assert str(raised.value) == "LANGUAGES__OFFERED names fr, xx, which this build has no catalog for: en, de, tr"


def test_leaving_out_the_default_stops_the_start():
    with pytest.raises(ImproperlyConfigured) as raised:
        offered_languages("de,tr", CATALOG, "en")
    assert str(raised.value) == "LANGUAGES__OFFERED leaves out en, the language everything falls back to"


@pytest.mark.django_db
@pytest.mark.parametrize("offered", [["en"], ["en", "tr"]])
def test_anybody_may_ask_which_are_offered(client, settings, offered):
    settings.OFFERED_LANGUAGES = offered

    response = client.get(api_path("core:languages"))

    assert response.status_code == 200
    assert response.json() == {"offered": offered, "default": "en"}
