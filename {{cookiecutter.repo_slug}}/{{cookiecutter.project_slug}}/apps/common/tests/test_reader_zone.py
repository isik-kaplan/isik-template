"""Whose days a request means: those of the device it came from, and nobody's once it is answered."""

from concurrent.futures import ThreadPoolExecutor

import pytest
from django.test import RequestFactory
from django.utils import timezone

from apps.common.middleware.reader_zone import ReaderZoneMiddleware
from apps.common.time_zones import reader_zone


def _request(zone):
    return RequestFactory().get("/", headers={"X-Time-Zone": zone} if zone else {})


@pytest.mark.parametrize(
    ("said", "zone"), [("Asia%2FTokyo", "Asia/Tokyo"), ("Asia/Tokyo", "Asia/Tokyo"), ("Mars", "UTC"), (None, "UTC")]
)
def test_a_request_is_answered_in_the_zone_it_names_and_the_next_one_is_not(said, zone):
    middleware = ReaderZoneMiddleware(get_response=lambda request: str(reader_zone()))

    assert middleware(_request(said)) == zone
    assert reader_zone() == timezone.get_current_timezone()


def test_what_answers_no_request_reads_in_the_servers():
    with ThreadPoolExecutor(1) as elsewhere:
        assert elsewhere.submit(reader_zone).result() == timezone.get_current_timezone()


def test_one_that_fails_leaves_no_zone_behind():
    def fails(request):
        raise RuntimeError(str(reader_zone()))

    with pytest.raises(RuntimeError, match="Asia/Tokyo"):
        ReaderZoneMiddleware(get_response=fails)(_request("Asia/Tokyo"))
    assert reader_zone() == timezone.get_current_timezone()
