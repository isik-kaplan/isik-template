"""The codes of a refusal no permission would lift, so a client can say which it was."""

SWITCHED_OFF = "switched_off"
STAFF_ONLY = "staff_only"
SUPERUSERS_ONLY = "superusers_only"
MAY_NOT_GRANT = "may_not_grant"


def shows_missing_permissions(request, view):
    """Whether a refusal names the permissions it wanted: to staff, and to whoever holds one already. Nobody else
    learns what there is to hold."""
    user = request.user
    return bool(user.is_staff or user.is_superuser or user.get_all_permissions())
