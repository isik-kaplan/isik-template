from isik.django.apps.features import drf


class SettingViewSet(drf.SettingViewSet):
    """Your settings: what each is, why it's that value, and whether you may change it. Changing one that guards your
    account asks you to prove it's you first."""

    endpoint = "settings"
    # Asked for by the settings that guard the account, each with a policy of its own; any change may be of one.
    reauthentication_acts = {"partial_update": None}
