import pytest

from apps.notifications.push import push_credentials


NONE = {
    "apns_team_id": "",
    "apns_key_id": "",
    "apns_key": "",
    "apns_keys": {"sandbox": ("", ""), "production": ("", "")},
    "apns_topic": "com.example.mobile",
    "fcm_credentials": "",
    "web_vapid_key": "",
    "web_subject": "https://example.test",
}


def test_push_is_off_until_a_service_has_credentials():
    assert push_credentials(**NONE) == {}


def test_apns_takes_its_key_with_its_line_breaks():
    apns = {"apns_team_id": "TEAM", "apns_key_id": "KEY", "apns_key": "-----BEGIN-----\\nabc\\n-----END-----"}

    assert push_credentials(**{**NONE, **apns}) == {
        "APNS": {
            "TEAM_ID": "TEAM",
            "KEY_ID": "KEY",
            "KEY": "-----BEGIN-----\nabc\n-----END-----",
            "TOPIC": "com.example.mobile",
        }
    }


def test_any_one_apns_key_turns_apns_on_so_a_missing_one_is_refused_at_startup():
    for key in ("apns_team_id", "apns_key_id", "apns_key"):
        assert push_credentials(**{**NONE, key: "set"})["APNS"][key.removeprefix("apns_").upper()] == "set"


def test_fcm_takes_the_service_account_as_given():
    assert push_credentials(**{**NONE, "fcm_credentials": '{"project_id": "p"}'}) == {
        "FCM": {"CREDENTIALS": '{"project_id": "p"}'}
    }


def test_web_push_takes_its_vapid_key_with_its_line_breaks():
    web = {"web_vapid_key": "-----BEGIN-----\\nabc\\n-----END-----"}

    assert push_credentials(**{**NONE, **web}) == {
        "WEB": {"VAPID_KEY": "-----BEGIN-----\nabc\n-----END-----", "SUBJECT": "https://example.test"}
    }


def test_each_apns_environment_takes_a_key_of_its_own():
    apns = {
        "apns_team_id": "TEAM",
        "apns_keys": {"sandbox": ("SANDBOX", "-----BEGIN-----\\ns\\n-----END-----"), "production": ("", "")},
    }

    assert push_credentials(**{**NONE, **apns}) == {
        "APNS": {
            "TEAM_ID": "TEAM",
            "TOPIC": "com.example.mobile",
            "KEYS": {"sandbox": {"KEY_ID": "SANDBOX", "KEY": "-----BEGIN-----\ns\n-----END-----"}},
        }
    }


@pytest.mark.parametrize("single", [{"apns_key_id": "ONE"}, {"apns_key": "ONE"}])
def test_a_single_key_beside_per_environment_ones_is_passed_on_for_startup_to_refuse(single):
    apns = {**single, "apns_keys": {"sandbox": ("", ""), "production": ("PROD", "")}}

    credentials = push_credentials(**{**NONE, **apns})["APNS"]

    assert "ONE" in (credentials["KEY_ID"], credentials["KEY"])
    assert credentials["KEYS"] == {"production": {"KEY_ID": "PROD", "KEY": ""}}
