from importlib import import_module

from django.apps import AppConfig


class InvitationsConfig(AppConfig):
    name = "apps.invitations"

    def ready(self):
        # Spends the invitation a signup came through.
        import_module("apps.invitations.receivers")
