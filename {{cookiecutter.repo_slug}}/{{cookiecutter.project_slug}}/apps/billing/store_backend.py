"""What this app asks of whoever tells it about purchases. Another provider is one more class here, named in
settings.BILLING_BACKENDS and picked by BILLING__BACKEND."""

import enum
from abc import ABC, abstractmethod
from dataclasses import dataclass

from isik.django.apps.billing import conf
from isik.django.apps.billing.backends import BillingBackend


class Reason(enum.Enum):
    """Why a subscription was cancelled or ended, where it matters to what the person is told."""

    UNPAID = "unpaid"
    GIVEN_BACK = "given_back"
    # By the person themselves, who starts it again when they like.
    PAUSED = "paused"


@dataclass(frozen=True)
class Purchase:
    # The provider's id of the one payment, where it says.
    reference: str | None
    # APP_STORE, PLAY_STORE, or any other name, for which the instructions stay general.
    store: str | None
    reason: Reason | None


class StoreBackend(BillingBackend, ABC):
    """An isik `BillingBackend` that also says what the notices and the admin's Store events read."""

    # The types of event handled, and a TextChoices of every type sent, labelled for staff.
    handled: tuple
    event_types: type
    # Where a kept event's payload has the subscription's reference and its store, as lookups.
    reference_lookup: str
    store_lookup: str

    @abstractmethod
    def purchase(self, payload):
        """The `Purchase` the payload is about."""

    @abstractmethod
    def account_ids(self, payload):
        """Every id it names the buyer by, the likeliest first. Never raises: staff read broken events too."""

    @abstractmethod
    def about(self, person):
        """The events naming the account `person`, as a Q."""


def store_backend():
    """The backend in use."""
    return conf.backend()()
