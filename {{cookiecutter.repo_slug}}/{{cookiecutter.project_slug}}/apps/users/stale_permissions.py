import pgtrigger


def deleting_stale():
    """What isik's sync deletes a permission no longer declared inside: ISIK's PERMISSIONS DELETING_STALE."""
    return pgtrigger.ignore("users.ProtectedPermission:protect_permission_delete")
