from types import SimpleNamespace

from django.http import QueryDict
from rest_framework.exceptions import ValidationError
from rest_framework.filters import SearchFilter


def people_matching(asked):
    """The accounts the People page lists for `asked`, {filter: [value, ...]}. Refuses what it can't read, which would
    otherwise narrow nothing and mean everybody."""
    from apps.users.api.viewsets.user import UserViewSet

    filters = UserViewSet.filterset_class
    unknown = set(asked) - set(filters.base_filters) - {"search"}
    if unknown:
        raise ValidationError({name: ["There is no such filter."] for name in sorted(unknown)})
    params = QueryDict(mutable=True)
    for name, values in asked.items():
        params.setlist(name, values)
    found = filters(params)
    if not found.is_valid():
        raise ValidationError(found.errors)
    return SearchFilter().filter_queryset(SimpleNamespace(query_params=params), found.qs, UserViewSet)
