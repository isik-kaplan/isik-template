import uuid

import pytest

from apps.common.links import api_path
from apps.users.tests.conftest import alice, headless, signed_in  # noqa: F401 - shared with the users app's tests


PROTOCOL = {"Sync-Protocol": "1"}


class Device:
    """A device as the protocol has one: it asks what changed, and sends what was changed on it."""

    def __init__(self, client):
        self.client = client

    def changes(self, cursor=None):
        asked = {} if cursor is None else {"cursor": cursor}
        return self.client.get(api_path("offline:sync-changes"), asked, headers=PROTOCOL)

    def push(self, *entries):
        body = {"entries": [{"key": str(uuid.uuid4()), "method": "PATCH", **entry} for entry in entries]}
        return self.client.post(api_path("offline:sync-push"), body, content_type="application/json", headers=PROTOCOL)

    def sends(self, **entry):
        (result,) = self.push(entry).json()["results"]
        return result


def rows(page, model):
    return {change["id"]: change for change in page["changes"] if change["op"] == "upsert" and change["model"] == model}


@pytest.fixture
def device(client):
    return Device(client)
