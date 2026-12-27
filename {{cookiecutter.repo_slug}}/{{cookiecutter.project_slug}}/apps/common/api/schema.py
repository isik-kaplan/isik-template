from isik.django.drf.spectacular import AutoSchema as IsikAutoSchema
from rest_framework.permissions import SAFE_METHODS


class AutoSchema(IsikAutoSchema):
    """isik's, with each act a viewset gates behind a fresh proof marked on its operation, so a client can hold its
    own list of them to the document: x-reauthentication is true for the whole act, or the fields that make it one.

    x-permissions, isik's, names the permissions an operation takes; x-staff-read marks what staff read without them."""

    def get_operation(self, path, path_regex, path_prefix, method, registry):
        operation = super().get_operation(path, path_regex, path_prefix, method, registry)
        acts = getattr(self.view, "reauthentication_acts", {})
        action = getattr(self.view, "action", None)
        if operation is not None and action in acts:
            fields = acts[action]
            operation["x-reauthentication"] = True if fields is None else sorted(fields)
        # Beside isik's x-permissions, on what being staff opens as well.
        if operation is not None and method in SAFE_METHODS:
            if any(getattr(check, "staff_read", False) for check in self.view.get_permissions()):
                operation["x-staff-read"] = True
        return operation
