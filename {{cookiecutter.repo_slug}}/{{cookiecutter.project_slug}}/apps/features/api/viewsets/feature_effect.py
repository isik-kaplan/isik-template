from isik.django.apps.features import drf


class FeatureEffectViewSet(drf.FeatureEffectViewSet):
    """Your values: every effect's, as the features you hold give them."""

    endpoint = "feature-effects"
