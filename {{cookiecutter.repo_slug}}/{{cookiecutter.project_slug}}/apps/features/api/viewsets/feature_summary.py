from isik.django.apps.features import drf
from rest_framework.exceptions import NotFound

from apps.features.api.permissions.offered_or_staff import OfferedOrStaff


class FeatureSummaryViewSet(drf.FeatureSummaryViewSet):
    """What a feature gives, for a pricing page: an offered one to anybody, signed in or not, and any one to staff."""

    endpoint = "feature-summaries"
    permission_classes = [OfferedOrStaff]

    def permission_denied(self, request, message=None, code=None):
        # Not offered is not there, to whoever may not read it: a 403 would say it exists.
        raise NotFound()
