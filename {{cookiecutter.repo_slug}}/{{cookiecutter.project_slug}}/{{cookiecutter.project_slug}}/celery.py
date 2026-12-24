import os

from celery import Celery
from celery.signals import setup_logging


os.environ.setdefault("DJANGO_SETTINGS_MODULE", "{{ cookiecutter.project_slug }}.settings")


@setup_logging.connect
def keep_the_projects_logging(**kwargs):
    """Being connected is enough: a worker then leaves LOGGING alone, whose formatters are what scrub a line."""


app = Celery(
    "{{ cookiecutter.project_slug }}",
    task_cls="{{ cookiecutter.project_slug }}.celery_task:OnCommitTask",
)
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()
app.conf.task_time_limit = 240
app.conf.task_soft_time_limit = 120
{%- if cookiecutter.data_export != "excluded" %}
# Somebody with many files takes longer to write out. GIVE_UP_AFTER, in settings, is past both.
app.conf.task_annotations = {"isik.exports.build": {"time_limit": 1500, "soft_time_limit": 1200}}
{%- endif %}
