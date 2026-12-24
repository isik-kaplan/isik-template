"""isik's five event states as the three staff tell apart."""

from django.db import models
from django.utils.translation import gettext_lazy as _
from isik.django.apps.inbound.choices import EventState


class StoreEventOutcome(models.TextChoices):
    HANDLED = "handled", _("handled")
    WAITING = "waiting", _("waiting")
    FAILED = "failed", _("failed")


STATES = {
    StoreEventOutcome.HANDLED: (EventState.PROCESSED, EventState.IGNORED),
    StoreEventOutcome.WAITING: (EventState.PENDING, EventState.PROCESSING),
    StoreEventOutcome.FAILED: (EventState.ABANDONED,),
}
OUTCOME_OF = {state: outcome for outcome, states in STATES.items() for state in states}
