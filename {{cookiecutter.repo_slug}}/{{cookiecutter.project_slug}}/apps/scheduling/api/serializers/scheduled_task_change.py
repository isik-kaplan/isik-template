from rest_framework import serializers

from apps.scheduling.models.scheduled_task_state import ScheduledTaskState


class ScheduledTaskChangeSerializer(serializers.ModelSerializer):
    """What staff do to a task, as its history shows it: pause it, move it, run it now. A run's own bookkeeping is
    left out, so the history isn't one entry per run."""

    class Meta:
        model = ScheduledTaskState
        fields = ["name", "paused", "every", "crontab", "run_by_hand_at"]
        read_only_fields = fields
