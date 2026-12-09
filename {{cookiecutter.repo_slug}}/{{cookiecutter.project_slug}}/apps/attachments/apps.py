from django.apps import AppConfig


class AttachmentsConfig(AppConfig):
    # The tables are apps.common's; this app is their API and their sweep, kept whatever documents the bake has.
    name = "apps.attachments"
