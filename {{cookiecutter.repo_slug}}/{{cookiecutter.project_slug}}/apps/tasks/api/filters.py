from django_filters import CharFilter, ChoiceFilter, DateFilter, FilterSet
from isik.django.apps.tasks.choices import RunState

from apps.tasks.models.task_run import TaskRun
from apps.tasks.starters import StartedFrom


class TaskRunFilters(FilterSet):
    state = ChoiceFilter(choices=RunState.choices, help_text="Only runs that are, or ended, so.")
    via = ChoiceFilter(choices=StartedFrom.choices, help_text="Only runs started from there.")
    task = CharFilter(field_name="task_name", help_text="Only runs of this task.")
    person = CharFilter(field_name="person_id", help_text="Only runs this person started.")
    parent = CharFilter(field_name="parent_task_id", help_text="Only runs that this one, by its task id, sent.")
    queued_from = DateFilter(
        field_name="created_at", lookup_expr="date__gte", help_text="Only runs from this day or later."
    )
    queued_until = DateFilter(
        field_name="created_at", lookup_expr="date__lte", help_text="Only runs from this day or earlier."
    )

    class Meta:
        model = TaskRun
        fields = []
