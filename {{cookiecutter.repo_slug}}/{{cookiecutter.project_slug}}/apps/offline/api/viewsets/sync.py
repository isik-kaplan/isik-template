from drf_spectacular.utils import extend_schema
from isik.django.apps.sync import drf
from rest_framework.permissions import IsAuthenticated

from apps.offline.api.permissions.offline_on import OfflineOn


# Left out of the document: only the devices' own library speaks the protocol.
@extend_schema(exclude=True)
class SyncViewSet(drf.SyncViewSet):
    """What a device asks to keep its copy current: what changed, and a place to send what was changed offline."""

    endpoint = "sync"
    permission_classes = [IsAuthenticated, OfflineOn]
