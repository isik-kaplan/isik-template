from isik.django.apps.idempotency.drf import IdempotencyMixin
from isik.django.drf.viewsets import PreconditionMixin
from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated

from apps.users.api.serializers.profile import ProfileSerializer
from apps.users.models.user import User


class ProfileViewSet(
    IdempotencyMixin,
    PreconditionMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """The signed-in person as their devices keep them, to work offline from. Anybody else is a 404, for staff too."""

    endpoint = "profiles"
    permission_classes = [IsAuthenticated]
    serializer_class = ProfileSerializer
    http_method_names = ["get", "patch", "head", "options"]
    # Only drf-spectacular reads it, for the model.
    queryset = User.objects.none()

    def get_queryset(self):
        return User.objects.filter(pk=self.request.user.pk)
