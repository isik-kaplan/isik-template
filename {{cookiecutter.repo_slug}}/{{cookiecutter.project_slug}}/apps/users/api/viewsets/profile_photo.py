from django.utils.translation import gettext as _
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from isik.django.apps.idempotency.drf import IdempotencyMixin
from isik.django.drf.permissions import guarding
from isik.django.drf.viewsets import NoReadableVersion, PreconditionMixin
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.api.refusals import SUPERUSERS_ONLY
from apps.common.files import serve_file
from apps.common.logging import PROFILE_PHOTO_REMOVED, audit
from apps.users.api.permissions.may_manage_users import MayManageUsers
from apps.users.api.permissions.profile_photos_on import ProfilePhotosOn
from apps.users.api.serializers.managed_user import ManagedUserSerializer
from apps.users.api.serializers.profile_photo import ProfilePhotoSerializer
from apps.users.api.serializers.user import UserSerializer
from apps.users.models.user import User
from apps.users.profile_photo import photo_of, remove_photo, set_photo


HANDED_OUT = NoReadableVersion(reason="users/me/ and users/<id>/ hand out the version, which the photo is part of")


class ProfilePhotoViewSet(IdempotencyMixin, PreconditionMixin, viewsets.GenericViewSet):
    """People's photos: everybody sets and removes their own, and holders of `users:manage:user` remove somebody
    else's. Whoever may read a person's account may load their photo, and nobody else: it shows who they are as
    their name does, so there is no public address for it."""

    endpoint = "profile-photos"
    permission_classes = [
        IsAuthenticated,
        guarding(ProfilePhotosOn, actions=["own", "remove_own", "remove"]),
        guarding(MayManageUsers, actions=["remove"]),
    ]
    # Only drf-spectacular reads it, for the model.
    queryset = User.objects.none()
    precondition_unread_actions = {"own": HANDED_OUT, "remove_own": HANDED_OUT, "remove": HANDED_OUT}
    # As UserViewSet's reads: an application may load the photos of the accounts it may read.
    token_actions = frozenset({"photo"})

    def get_serializer_class(self):
        # What a refused write shows as `current`: the account as the read its version came from shows it.
        return ManagedUserSerializer if self.detail else UserSerializer

    def get_queryset(self):
        """The accounts UserViewSet shows them, so somebody else's photo is a 404, not a hint they exist."""
        people = User.objects.all()
        if not self.request.user.may_see_every_account:
            return people.filter(pk=self.request.user.pk)
        return people

    def _own_row(self):
        """Through get_object(), which checks If-Match."""
        self.kwargs[self.lookup_field] = self.request.user.pk
        return self.get_object()

    def _as_they_are_now(self, person):
        person.refresh_from_db()
        return Response(self.get_serializer(person).data)

    @extend_schema(request={"multipart/form-data": ProfilePhotoSerializer}, responses=UserSerializer)
    @action(detail=False, methods=["put"], url_path="me/photo", parser_classes=[MultiPartParser])
    def own(self, request):
        """The signed-in person's photo from now on, in place of any before it."""
        person = self._own_row()
        asked = ProfilePhotoSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        set_photo(person, asked.validated_data["photo"])
        return self._as_they_are_now(person)

    # The status spelled out, or drf-spectacular documents a DELETE as answering nothing.
    @extend_schema(request=None, responses={status.HTTP_200_OK: UserSerializer})
    @own.mapping.delete
    def remove_own(self, request):
        """The signed-in person is shown without a photo again."""
        person = self._own_row()
        remove_photo(person)
        return self._as_they_are_now(person)

    @extend_schema(responses={(200, "image/jpeg"): OpenApiTypes.BINARY})
    @action(detail=True, methods=["get"])
    def photo(self, request, pk=None):
        """Their photo, a square JPEG."""
        photo = photo_of(self.get_object())
        if photo is None:
            raise NotFound()
        response = serve_file(photo.image.name)
        # Each photo has an address of its own (photo_path), so a changed one is never the kept one.
        response["Cache-Control"] = "private, max-age=86400"
        return response

    @extend_schema(request=None, responses={status.HTTP_204_NO_CONTENT: None})
    @photo.mapping.delete
    def remove(self, request, pk=None):
        """Whoever manages accounts removes this person's photo."""
        person = self.get_object()
        if person.is_superuser and not request.user.is_superuser:
            raise PermissionDenied(_("Only a superuser changes a superuser's account."), code=SUPERUSERS_ONLY)
        remove_photo(person)
        audit(PROFILE_PHOTO_REMOVED, user=str(person.pk), staff=str(request.user.pk))
        return Response(status=status.HTTP_204_NO_CONTENT)
