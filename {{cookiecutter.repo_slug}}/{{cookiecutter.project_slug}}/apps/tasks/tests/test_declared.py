import pytest
from celery import current_app
from isik.django import scheduling
from isik.django.apps.tasks.declarations import NOTHING_DONE, declared

from apps.tasks import declared as ours
from apps.tasks.models.task import Task


# Scheduled only while their feature is on, and described from there: off, they never run.
SWITCHED = {
    "clear_expired_tokens",
    "remind_of_second_factor",
{%- if cookiecutter.__attachments != "excluded" %}
    "sweep_unused_attachments",
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
    "mail_new_legal_versions",
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
    "remind_of_trials_ending",
{%- endif %}
}


def test_every_task_there_is_says_what_of_its_input_is_secret():
    """A new one fails here until it is in apps/tasks/declared.py: undeclared, staff never see what it was given."""
    current_app.loader.import_default_modules()
    # Nor the ones other tests declare.
    names = {name for name in current_app.tasks if not name.startswith(("celery.", "tests."))}
    # isik describes its own.
    assert sorted(name for name in names - SWITCHED - set(declared) if not name.startswith("isik.")) == []


@pytest.mark.django_db
def test_migrating_alone_writes_a_row_for_every_declared_task():
    assert set(Task.objects.filter(declared=True).values_list("name", flat=True)) == set(declared)


def test_what_an_account_mail_says_is_never_written_down():
    assert set(declared["send_account_mail"].secret) == {"subject", "text", "html", "recipient"}


def test_a_scheduled_task_goes_by_the_words_staff_know_it_by():
    named = declared["remove_unverified_accounts"]
    assert named.description
    assert named.log == ours.Log.WHEN_USEFUL


@pytest.mark.django_db
@pytest.mark.parametrize("name", sorted({scheduled.task for scheduled in scheduling.declared_tasks().values()}))
def test_a_scheduled_task_with_nothing_to_do_says_so(name):
    """Otherwise each of its runs is kept, and one of them runs every ten seconds."""
    current_app.loader.import_default_modules()
    assert current_app.tasks[name]() is NOTHING_DONE
