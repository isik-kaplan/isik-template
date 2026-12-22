from apps.common.api.routers import AppRouter
from apps.features.api.viewsets.feature import FeatureViewSet
from apps.features.api.viewsets.feature_changes import FeatureChangesViewSet
from apps.features.api.viewsets.feature_effect import FeatureEffectViewSet
from apps.features.api.viewsets.feature_grant import FeatureGrantViewSet
from apps.features.api.viewsets.feature_setting import FeatureSettingViewSet
from apps.features.api.viewsets.feature_summary import FeatureSummaryViewSet
from apps.features.api.viewsets.setting import SettingViewSet


app_name = "features"

router = AppRouter()
router.register("features", FeatureViewSet, basename=FeatureViewSet.endpoint)
router.register("settings", SettingViewSet, basename=SettingViewSet.endpoint)
router.register("feature-grants", FeatureGrantViewSet, basename=FeatureGrantViewSet.endpoint)
router.register("feature-settings", FeatureSettingViewSet, basename=FeatureSettingViewSet.endpoint)
router.register("feature-changes", FeatureChangesViewSet, basename=FeatureChangesViewSet.endpoint)
router.register("feature-summaries", FeatureSummaryViewSet, basename=FeatureSummaryViewSet.endpoint)
router.register("users/me/feature-effects", FeatureEffectViewSet, basename=FeatureEffectViewSet.endpoint)

urlpatterns = router.urls
