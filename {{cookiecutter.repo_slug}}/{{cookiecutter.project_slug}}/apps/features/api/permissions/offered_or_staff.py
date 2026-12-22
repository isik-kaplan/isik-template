from rest_framework.permissions import BasePermission


class OfferedOrStaff(BasePermission):
    """Anybody reads what an offered feature gives, signed in or not; staff read any feature's."""

    def has_permission(self, request, view):
        return True

    def has_object_permission(self, request, view, obj):
        user = request.user
        return obj.offered or (user.is_authenticated and (user.is_staff or user.is_superuser))
