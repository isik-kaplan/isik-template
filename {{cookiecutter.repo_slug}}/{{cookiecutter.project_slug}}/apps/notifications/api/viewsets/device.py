from isik.django.apps.notifications import drf


class DeviceViewSet(drf.DeviceViewSet):
    """The phones and browsers your notifications are pushed to. The app registers its install when you sign in, and
    forgets it when you sign out there; a browser, once you turn its notifications on."""

    endpoint = "devices"
