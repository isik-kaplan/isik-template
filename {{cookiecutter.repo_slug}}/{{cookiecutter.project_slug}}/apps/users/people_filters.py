"""What a list of people can be narrowed by: the People page's filters, and who a one-off notice goes to."""

from allauth.account.models import EmailAddress
from allauth.mfa.models import Authenticator
from django.db.models import Exists, OuterRef
from django_filters import BooleanFilter, DateFilter
from isik.django.drf.filters import match_mode_filters

from apps.users.models.group import Group
from apps.users.models.label import Label
from apps.users.models.user_label import UserLabel
from apps.users.refused_addresses import with_refusals
from apps.users.second_factor_requirement import FACTORS


def _having(rows):
    """A yes-or-no filter on whether a person has any of `rows`. Not a join, which lists somebody once for each."""

    def narrow(queryset, name, wanted):
        has = Exists(rows().filter(user=OuterRef("pk")))
        return queryset.filter(has if wanted else ~has)

    return narrow


def _labellings():
    return UserLabel.objects.all()


def _second_factors():
    return Authenticator.objects.filter(type__in=FACTORS)


def _refused(queryset, name, wanted):
    return with_refusals(queryset).filter(email_refused_at__isnull=not wanted)


def _confirmed_addresses():
    return EmailAddress.objects.filter(primary=True, verified=True)


PEOPLE_FIELDS = {
    "is_active": ["exact"],
    "is_staff": ["exact"],
    "is_superuser": ["exact"],
    "language": ["exact"],
}
PEOPLE_FILTERS = {
    **match_mode_filters(
        "labels",
        field_name="labels",
        queryset=Label.objects.all(),
        to_field_name="slug",
        help_text="Only people with these labels, by slug.",
    ),
    "labelled": BooleanFilter(
        method=_having(_labellings), help_text="Only people with a label, or only those with none."
    ),
    **match_mode_filters(
        "groups", field_name="groups", queryset=Group.objects.all(), help_text="Only people in these groups."
    ),
    "second_factor": BooleanFilter(
        method=_having(_second_factors), help_text="Only people with a second factor, or only those without."
    ),
    "email_confirmed": BooleanFilter(
        method=_having(_confirmed_addresses),
        help_text="Only people who confirmed their address, or only those who haven't.",
    ),
    "email_refused": BooleanFilter(
        method=_refused, help_text="Only people whose address mail comes back from, or only the others."
    ),
    "joined_from": DateFilter(
        field_name="created_at", lookup_expr="date__gte", help_text="Only accounts made on this day or later."
    ),
    "joined_until": DateFilter(
        field_name="created_at", lookup_expr="date__lte", help_text="Only accounts made on this day or earlier."
    ),
    "used_from": DateFilter(
        field_name="last_used_on", lookup_expr="gte", help_text="Only accounts last used on this day or later."
    ),
    "used_until": DateFilter(
        field_name="last_used_on", lookup_expr="lte", help_text="Only accounts last used on this day or earlier."
    ),
}
