import pytest
from django.conf import settings
from django.test import RequestFactory

from apps.tasks.starters import came_from{% if cookiecutter.impersonation != "excluded" %}, starter
from apps.users.models.user import User{% endif %}


@pytest.mark.parametrize(
    ("headers", "client"),
    [
        ({"X-Session-Token": "a"}, "app"),
        ({"Origin": f"https://admin.{settings.PARENT_HOST}"}, "admin"),
        ({"Origin": f"https://{settings.PARENT_HOST}:3000"}, "website"),
        ({"Origin": "https://elsewhere.example"}, "api"),
        ({}, "api"),
    ],
)
def test_a_start_says_which_client_it_came_from(headers, client):
    assert came_from(RequestFactory().post("/", headers=headers)) == client
{%- if cookiecutter.impersonation != "excluded" %}


@pytest.mark.django_db
def test_a_run_names_whoever_from_support_really_acted():
    ada = User.objects.create_user(username="ada", email="ada@example.test")
    found = starter({"user": None, "impersonator": str(ada.pk)})
    assert (found.impersonator_id, found.impersonator_name) == (str(ada.pk), str(ada))


@pytest.mark.django_db
@pytest.mark.parametrize("context", [None, {}, {"impersonator": None}])
def test_nobody_acted_as_anybody_otherwise(context):
    assert starter(context).impersonator_id is None


@pytest.mark.django_db
def test_a_run_names_whoever_the_request_was_signed_in_as():
    ada = User.objects.create_user(username="ada", email="ada@example.test")
    assert starter({"user": str(ada.pk)}).person_id == str(ada.pk)
{%- endif %}
