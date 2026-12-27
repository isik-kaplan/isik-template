from django.urls import path

from apps.common.api.routers import AppRouter
from apps.users.api.viewsets.account_deletion import AccountDeletionViewSet
from apps.users.api.viewsets.age import AgeViewSet
from apps.users.api.viewsets.age_asking import AgeAskingViewSet
from apps.users.api.viewsets.email_domain_list import EmailDomainListViewSet
from apps.users.api.viewsets.group import GroupViewSet
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.api.viewsets.impersonation import ImpersonationViewSet
{%- endif %}
from apps.users.api.viewsets.label import LabelViewSet
from apps.users.api.viewsets.people_activity import PeopleActivityViewSet
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.users.api.viewsets.personal_access_token import PersonalAccessTokenViewSet
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
from apps.users.api.viewsets.profile import ProfileViewSet
{%- endif %}
{%- if cookiecutter.profile_photo != "excluded" %}
from apps.users.api.viewsets.profile_photo import ProfilePhotoViewSet
{%- endif %}
from apps.users.api.viewsets.refused_email import RefusedEmailViewSet
from apps.users.api.viewsets.site_settings import SiteSettingsViewSet
from apps.users.api.viewsets.staff_account_deletion import StaffAccountDeletionViewSet
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.users.api.viewsets.staff_personal_access_token import StaffPersonalAccessTokenViewSet
{%- endif %}
from apps.users.api.viewsets.staff_second_factor import StaffSecondFactorViewSet
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.api.viewsets.staff_support_session import StaffSupportSessionViewSet
{%- endif %}
from apps.users.api.viewsets.user import UserViewSet


app_name = "users"

router = AppRouter()
# Ahead of users/, so no route of theirs is tried on it first.
router.register("users/me", AccountDeletionViewSet, basename=AccountDeletionViewSet.endpoint)
# Only users/me/age/ and users/me/age/store/, likewise.
router.register("users", AgeViewSet, basename=AgeViewSet.endpoint)
# Explicit basename: BaseModelViewSet has no class-level `.queryset` to derive one from.
# Only users/<id>/second-factor/ and users/reset-second-factors/, which no route of UserViewSet's matches.
router.register("users", StaffSecondFactorViewSet, basename=StaffSecondFactorViewSet.endpoint)
# Only users/me/refused-email/ and users/<id>/refused-email/, likewise.
router.register("users", RefusedEmailViewSet, basename=RefusedEmailViewSet.endpoint)
# Only users/set-active/, ahead of UserViewSet's users/<id>/ like the one above.
router.register("users", PeopleActivityViewSet, basename=PeopleActivityViewSet.endpoint)
# Only users/<id>/account/ and users/delete-accounts/, likewise.
router.register("users", StaffAccountDeletionViewSet, basename=StaffAccountDeletionViewSet.endpoint)
{%- if cookiecutter.profile_photo != "excluded" %}
# Only users/me/photo/ and users/<id>/photo/, likewise.
router.register("users", ProfilePhotoViewSet, basename=ProfilePhotoViewSet.endpoint)
{%- endif %}
router.register("users", UserViewSet, basename=UserViewSet.endpoint)
{%- if cookiecutter.offline != "excluded" %}
router.register("profiles", ProfileViewSet, basename=ProfileViewSet.endpoint)
{%- endif %}
router.register("groups", GroupViewSet, basename=GroupViewSet.endpoint)
router.register("labels", LabelViewSet, basename=LabelViewSet.endpoint)
router.register("email-domain-lists", EmailDomainListViewSet, basename=EmailDomainListViewSet.endpoint)
{%- if cookiecutter.impersonation != "excluded" %}
router.register("impersonation", ImpersonationViewSet, basename=ImpersonationViewSet.endpoint)
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
router.register("personal-access-tokens", PersonalAccessTokenViewSet, basename=PersonalAccessTokenViewSet.endpoint)
router.register(
    "staff-personal-access-tokens",
    StaffPersonalAccessTokenViewSet,
    basename=StaffPersonalAccessTokenViewSet.endpoint,
)
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
router.register("support-sessions", StaffSupportSessionViewSet, basename=StaffSupportSessionViewSet.endpoint)
{%- endif %}

urlpatterns = [
    *router.urls,
    path(
        "age-asking/",
        AgeAskingViewSet.as_view({"get": "current", "post": "ask"}),
        name=f"{AgeAskingViewSet.endpoint}-current",
    ),
    path(
        "site-settings/",
        SiteSettingsViewSet.as_view({"get": "current", "patch": "update_current"}),
        name=f"{SiteSettingsViewSet.endpoint}-current",
    ),
]
