"""Mechanisms every project carries whichever features it left out: a token narrowing what its person may do, the
actions a token may take, the context notice mail gets, a trigger built from its model, and the re-authentication
policy's refusals. Properties elsewhere reach them through tokens and applications, which a project may not have."""

from types import SimpleNamespace

import pgtrigger
import pytest
from django.contrib.auth.models import AnonymousUser
from django.db import transaction
from hypothesis import given
from hypothesis import strategies as st
from isik.django.apps.permissions.rows import rows_named
from rest_framework.exceptions import ValidationError

from apps.common.api.request_policies import RecentlyProvedWhoTheyAre
from apps.common.api.token_actions import takes_a_token
from apps.common.email import mail_goes_to_the_console, notice_email_context
from apps.common.triggers import BuiltTrigger
from apps.users.models.user import User
from apps.users.permissions import Permission
from apps.users.reauthentication.proof import SET_PASSWORD_BY_EMAIL_FLOW, has_proven_who_they_are, ways_to_prove


ACTIONS = st.sampled_from(["list", "retrieve", "create", "destroy"])


@given(action=ACTIONS | st.none(), allowed=st.lists(ACTIONS, unique=True))
def test_a_token_takes_only_the_actions_named_for_it(action, allowed):
    assert takes_a_token(SimpleNamespace(action=action, token_actions=tuple(allowed))) is (action in allowed)


def test_notice_mail_names_the_site_by_its_stored_domain(settings):
    assert notice_email_context(None, None) == {"site_name": settings.PROJECT_NAME, "site_url": settings.PARENT_HOST}


@pytest.mark.parametrize("backend", ["console", "smtp", "locmem"])
def test_mail_goes_nowhere_only_where_it_is_printed(settings, backend):
    settings.EMAIL_BACKEND = f"django.core.mail.backends.{backend}.EmailBackend"

    assert mail_goes_to_the_console() is (backend == "console")


def test_a_built_trigger_s_body_is_what_its_build_makes_of_the_model():
    trigger = BuiltTrigger(
        name="built", when=pgtrigger.Before, operation=pgtrigger.Update, build=lambda model: model._meta.db_table
    )

    assert trigger.get_func(User) == User._meta.db_table


@pytest.mark.django_db
@given(through_a_token=st.booleans(), staff=st.booleans())
def test_a_token_holds_no_more_than_its_scopes(through_a_token, staff):
    with transaction.atomic():
        person = User.objects.create_user(username="holder", email="holder@example.test", is_staff=staff)
        person.user_permissions.add(*rows_named([str(Permission.USERS_MANAGE_USER)]))
        person = User.objects.get(pk=person.pk)
        if through_a_token:
            # What a token authenticator sets: here a token given no scope at all.
            person.token_scopes = []

        assert person.has_perm(str(Permission.USERS_MANAGE_USER)) is not through_a_token
        assert person.may_see_every_account is not through_a_token
        if through_a_token:
            assert person.has_module_perms("users") is False
        transaction.set_rollback(True)


def test_nobody_signed_out_has_proven_who_they_are():
    assert has_proven_who_they_are(SimpleNamespace(user=AnonymousUser(), session={})) is False


@given(refusal=st.text(min_size=1, max_size=40))
def test_a_view_may_refuse_an_act_before_any_proof_is_asked_for(refusal):
    view = SimpleNamespace(
        action="create", reauthentication_acts={"create": None}, refuse_before_proving=lambda _: refusal
    )

    with pytest.raises(ValidationError):
        RecentlyProvedWhoTheyAre().allows(SimpleNamespace(method="POST", data={}), view)


@pytest.mark.django_db
@given(has_a_password=st.booleans())
def test_setting_a_password_by_email_is_offered_only_to_somebody_without_one(has_a_password):
    with transaction.atomic():
        person = User.objects.create_user(
            username="prover",
            email="prover@example.test",
            password="a long enough password" if has_a_password else None,
        )

        offered = [flow["id"] for flow in ways_to_prove(SimpleNamespace(user=person))]

        assert (SET_PASSWORD_BY_EMAIL_FLOW in offered) is not has_a_password
        transaction.set_rollback(True)
