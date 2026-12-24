from importlib import import_module

from django.apps import AppConfig


class BillingConfig(AppConfig):
    name = "apps.billing"

    def ready(self):
        # Registers the handler of the store's events, which nothing else imports.
        import_module("apps.billing.handling")
