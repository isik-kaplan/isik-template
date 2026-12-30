import pytest

from apps.notifications.models import Delivery, InboxItem, Notice, NoticeKindPolicy
from apps.users.tests.conftest import alice, headless, signed_in  # noqa: F401 - shared with the users app's tests


@pytest.fixture
def inbox_item():
    """Puts one in somebody's inbox, at a time of its own."""

    def put(user, kind, at=None, **fields):
        policy = NoticeKindPolicy.objects.get(name=kind)
        notice = Notice.objects.create(kind=policy)
        delivery = Delivery.objects.create(notice=notice, channel="inbox", target_key=str(user.pk))
        item = InboxItem.objects.create(user=user, kind=policy, delivery_id=delivery.pk, **fields)
        if at:
            InboxItem.objects.filter(pk=item.pk).update(created_at=at)
        return item

    return put
