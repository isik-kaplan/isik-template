from types import SimpleNamespace

from django.core.validators import EMPTY_VALUES
from django.http import QueryDict
from rest_framework.exceptions import ValidationError
from rest_framework.fields import CharField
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
    for text in asked.get("search", ()):
        # Neither blank nor a null character, both of which the search drops.
        CharField().run_validation(text)
    # A yes-or-no filter reads "maybe" as nothing asked, and calls it valid.
    unread = [name for name in asked if name != "search" and found.form.cleaned_data[name] in EMPTY_VALUES]
    if unread:
        raise ValidationError({name: ["This is no value for it."] for name in sorted(unread)})
    return SearchFilter().filter_queryset(SimpleNamespace(query_params=params), found.qs, UserViewSet)
