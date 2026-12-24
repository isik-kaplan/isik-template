from importlib import import_module

from django.apps import AppConfig


class ExportsConfig(AppConfig):
    name = "apps.exports"

    def ready(self):
        # Receivers of isik's two signals, which nothing else imports.
        import_module("apps.exports.notices")
