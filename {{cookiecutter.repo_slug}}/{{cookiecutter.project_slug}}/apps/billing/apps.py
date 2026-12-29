from importlib import import_module

from django.apps import AppConfig


class BillingConfig(AppConfig):
    name = "apps.billing"

    def ready(self):
        # The handler of the store's events, and what fills old subscriptions in: nothing else imports either.
        import_module("apps.billing.handling")
        import_module("apps.billing.stores")
