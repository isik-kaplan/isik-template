"""Who must have a second factor, from when, and the startup check that refuses a rule or date it can't read."""

import datetime

import pytest
from allauth.mfa.adapter import get_adapter
from allauth.mfa.models import Authenticator
from django.core.checks import Error
from django.db.models import Q
from isik.django.apps.features.operations import set_setting

from apps.users.models.user import User
from apps.users.second_factor_requirement import (
    Requirement,
    covered,
    has_a_second_factor,
    mfa_settings_are_valid,
    missing,
    required_from,
    requirement,
    rule,
)


TODAY = datetime.date(2030, 6, 1)
HERE = "apps.users.tests.test_second_factor_requirement"

# Rules of a project's own, as MFA__REQUIRED names them.
NAMED_BOB = Q(username="bob")


def named_carol():
    return Q(username="carol")


def staff_only():
    return User.objects.filter(is_staff=True)


def not_a_rule():
    return "everybody"


@pytest.fixture
def people(db):
    return {
        "plain": User.objects.create_user(username="plain", email="plain@example.test"),
        "staff": User.objects.create_user(username="staff", email="staff@example.test", is_staff=True),
        "root": User.objects.create_user(username="root", email="root@example.test", is_superuser=True),
        "bob": User.objects.create_user(username="bob", email="bob@example.test"),
        "carol": User.objects.create_user(username="carol", email="carol@example.test"),
    }


def _covered(settings, name):
    settings.MFA_REQUIRED = name
    return set(covered().values_list("username", flat=True))


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        ("off", set()),
        ("superusers", {"root"}),
        ("staff", {"staff", "root"}),
        ("everyone", {"plain", "staff", "root", "bob", "carol"}),
        (f"{HERE}.NAMED_BOB", {"bob"}),
        (f"{HERE}.named_carol", {"carol"}),
        (f"{HERE}.staff_only", {"staff"}),
    ],
)
def test_each_rule_covers_whom_it_names(settings, people, name, expected):
    assert _covered(settings, name) == expected


def test_with_mfa_off_nobody_is_covered(settings, people):
    settings.MFA_ENABLED = False

    assert _covered(settings, "everyone") == set()


def test_a_rule_giving_anything_else_is_refused(settings):
    with pytest.raises(TypeError, match="neither a Q nor a queryset of users"):
        rule(f"{HERE}.not_a_rule")


def test_the_date_is_read_and_empty_means_now(settings):
    settings.MFA_REQUIRED_FROM = "2030-06-08"

    assert required_from() == datetime.date(2030, 6, 8)
    assert required_from("") is None


def test_the_startup_check_passes_a_good_rule_and_date(settings):
    settings.MFA_REQUIRED = "staff"
    settings.MFA_REQUIRED_FROM = "2030-06-08"

    assert mfa_settings_are_valid(None) == []


def test_the_startup_check_names_a_bad_rule_and_a_bad_date(settings):
    settings.MFA_REQUIRED = f"{HERE}.not_a_rule"
    settings.MFA_REQUIRED_FROM = "next week"

    assert mfa_settings_are_valid(None) == [
        Error(
            f"MFA__REQUIRED is '{HERE}.not_a_rule', which gives no rule: MFA__REQUIRED's {HERE}.not_a_rule gave "
            "'everybody', which is neither a Q nor a queryset of users.",
            hint="Use off, superusers, staff, everyone, or a dotted path to a Q, or to an argless function "
            "returning a Q or a queryset of users.",
            id="users.E101",
        ),
        Error(
            "MFA__REQUIRED_FROM is 'next week', which is not a date.",
            hint="Use YYYY-MM-DD, or leave it empty for now.",
            id="users.E102",
        ),
    ]


def _factor(user, kind=Authenticator.Type.TOTP):
    return Authenticator.objects.create(user=user, type=kind, data={})


@pytest.mark.django_db
def test_only_an_authenticator_app_or_a_passkey_of_their_own_counts(alice):
    _factor(User.objects.create_user(username="bob", email="bob@example.test"))
    _factor(alice, Authenticator.Type.RECOVERY_CODES)
    assert has_a_second_factor(alice) is False

    _factor(alice, Authenticator.Type.WEBAUTHN)
    assert has_a_second_factor(alice) is True


@pytest.mark.django_db
def test_the_rule_applies_from_its_date_on(settings, alice):
    settings.MFA_REQUIRED = "everyone"
    settings.MFA_REQUIRED_FROM = "2030-06-08"

    ahead = requirement(alice, today=TODAY)
    on_the_day = requirement(alice, today=datetime.date(2030, 6, 8))

    assert ahead == Requirement(required=True, required_from=datetime.date(2030, 6, 8), reason="policy", has=False)
    assert on_the_day == Requirement(required=True, required_from=None, reason="policy", has=False)
    assert (missing(alice, today=TODAY), missing(alice, today=datetime.date(2030, 6, 8))) == (False, True)


@pytest.mark.django_db
def test_without_a_date_the_rule_applies_at_once_and_a_factor_satisfies_it(settings, alice):
    settings.MFA_REQUIRED = "everyone"

    assert missing(alice) is True
    _factor(alice)
    assert requirement(alice) == Requirement(required=True, required_from=None, reason="policy", has=True)
    assert missing(alice) is False


@pytest.mark.django_db
def test_their_own_setting_requires_one_at_once_whatever_the_rule_or_date(settings, alice):
    settings.MFA_REQUIRED_FROM = "2030-06-08"
    set_setting(alice, "two_factor_required", True)

    expected = Requirement(required=True, required_from=None, reason="setting", has=False)
    assert requirement(alice, today=TODAY) == expected
    assert missing(alice, today=TODAY) is True


@pytest.mark.django_db
def test_nobody_covered_needs_nothing(alice):
    assert requirement(alice) == Requirement(required=False, required_from=None, reason=None, has=False)
    assert missing(alice) is False


@pytest.mark.django_db
def test_a_rule_covering_somebody_else_requires_nothing_of_them(settings, alice):
    settings.MFA_REQUIRED = "superusers"
    User.objects.create_user(username="root", email="root@example.test", is_superuser=True)

    assert requirement(alice) == Requirement(required=False, required_from=None, reason=None, has=False)


@pytest.mark.django_db
def test_with_mfa_off_nothing_is_required_and_no_sign_in_asks_for_a_factor(settings, alice):
    settings.MFA_ENABLED = False
    settings.MFA_REQUIRED = "everyone"
    set_setting(alice, "two_factor_required", True)
    _factor(alice)

    assert requirement(alice) == Requirement(required=False, required_from=None, reason=None, has=True)
    assert get_adapter().is_mfa_enabled(alice) is False
    settings.MFA_ENABLED = True
    assert get_adapter().is_mfa_enabled(alice) is True
