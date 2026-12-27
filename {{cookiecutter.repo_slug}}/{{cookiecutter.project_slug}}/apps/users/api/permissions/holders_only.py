from isik.django.drf.permissions import SignedInPermission
from isik.django.permissions import all_of


class HoldersOnly(SignedInPermission):
    """Holders of `permission`, which a refusal and the API's document name."""

    permission = None
    # Whether staff read without it, which the API's document says beside it.
    staff_read = False

    @property
    def required(self):
        return all_of(self.permission)

    def holds(self, user):
        return user.has_perm(self.permission)

    def allows(self, user, request, view):
        return self.holds(user)
