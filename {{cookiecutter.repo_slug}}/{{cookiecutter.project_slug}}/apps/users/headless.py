import dataclasses
from types import MappingProxyType

from allauth.headless.adapter import DefaultHeadlessAdapter

from apps.users.age import asks_the_store, requirement


# Any fixed uuid7-shaped value.
EXAMPLE_USER_ID = "01920000-0000-7000-8000-000000000000"


def _age_due(user):
    asked = requirement(user)
    if not asked.required:
        return ""
    return asked.required_from.isoformat() if asked.required_from else "now"


class HeadlessAdapter(DefaultHeadlessAdapter):
    """Adds to the headless user payload what the clients would else ask for on every page: "language", "age_due" (the
    day their account waits for a birth date from, or "now"), and whether the app asks its store for an age."""

    def get_user_dataclass(self):
        base = super().get_user_dataclass()
        # Upstream draws a random uuid4 example each call, so the schema would never be stable.
        identifier = base.__dataclass_fields__["id"]
        identifier.metadata = MappingProxyType({**identifier.metadata, "example": EXAMPLE_USER_ID})
        # Need a default: the base user_as_dataclass() builds this class without them.
        added = [
            ("language", str, dataclasses.field(default_factory=str)),
            ("age_due", str, dataclasses.field(default_factory=str)),
            ("store_age_check", bool, dataclasses.field(default_factory=bool)),
        ]
        return dataclasses.make_dataclass(base.__name__, added, bases=(base,))

    def user_as_dataclass(self, user):
        base = super().user_as_dataclass(user)
        added = {"language": user.language, "age_due": _age_due(user), "store_age_check": asks_the_store()}
        return dataclasses.replace(base, **added)
