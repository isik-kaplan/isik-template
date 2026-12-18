from apps.common.api.routers import AppRouter
from apps.invitations.api.viewsets.direct_invitation import DirectInvitationViewSet
from apps.invitations.api.viewsets.invitation_token import InvitationTokenViewSet
from apps.invitations.api.viewsets.public_invitation import PublicInvitationViewSet


app_name = "invitations"

router = AppRouter()
for viewset in (DirectInvitationViewSet, PublicInvitationViewSet, InvitationTokenViewSet):
    router.register(viewset.endpoint, viewset, basename=viewset.endpoint)

urlpatterns = router.urls
