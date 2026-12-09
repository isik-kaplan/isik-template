"""The scope field itself, whichever of tokens and applications is given one."""

import pytest
from rest_framework.exceptions import ValidationError

from apps.users.api.fields.scope import ScopeField


@pytest.mark.django_db
def test_a_name_with_a_nul_byte_in_it_is_no_scope_rather_than_an_error():
    with pytest.raises(ValidationError) as refused:
        ScopeField().to_internal_value("users:\x00")

    assert refused.value.detail[0].code == "does_not_exist"
