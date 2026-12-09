from apps.common.api.routers import AppRouter
from apps.features.api.viewsets.feature import FeatureViewSet
from apps.features.api.viewsets.feature_grant import FeatureGrantViewSet
from apps.features.api.viewsets.feature_setting import FeatureSettingViewSet
from apps.features.api.viewsets.setting import SettingViewSet


app_name = "features"

router = AppRouter()
router.register("features", FeatureViewSet, basename=FeatureViewSet.endpoint)
router.register("settings", SettingViewSet, basename=SettingViewSet.endpoint)
router.register("feature-grants", FeatureGrantViewSet, basename=FeatureGrantViewSet.endpoint)
router.register("feature-settings", FeatureSettingViewSet, basename=FeatureSettingViewSet.endpoint)

urlpatterns = router.urls
