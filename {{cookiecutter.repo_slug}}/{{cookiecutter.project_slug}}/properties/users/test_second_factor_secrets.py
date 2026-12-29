import pytest
from allauth.mfa.models import Authenticator
from allauth.mfa.utils import decrypt, encrypt
from cryptography.fernet import Fernet
from django.core.exceptions import ImproperlyConfigured
from hypothesis import example, given
from hypothesis import strategies as st

from apps.common.fields.encrypted import PREFIX
from apps.users.models.user import User
from apps.users.second_factor_secrets import SECRETS, encipher_stored, second_factors_have_a_key


# What Postgres keeps in JSON: no NUL, and nothing UTF-8 can't encode.
WORDS = st.text(st.characters(exclude_categories=("Cs",), exclude_characters="\x00"), max_size=30)
CLEAR = WORDS.filter(lambda text: not text.startswith(PREFIX))


@pytest.fixture
def key(settings):
    settings.CREDENTIAL_KEY = Fernet.generate_key().decode()


@given(secret=WORDS)
def test_a_secret_reads_back_as_given_and_is_stored_marked(secret, key):
    stored = encrypt(secret)

    assert stored.startswith(PREFIX)
    assert decrypt(stored) == secret


@given(secret=CLEAR)
def test_without_a_key_a_secret_is_stored_and_read_as_it_stands(secret, settings):
    settings.CREDENTIAL_KEY = ""

    assert decrypt(encrypt(secret)) == encrypt(secret) == secret


@given(token=st.text(min_size=1, max_size=20))
def test_an_enciphered_secret_never_reads_without_its_key(token, settings):
    settings.CREDENTIAL_KEY = ""

    with pytest.raises(ImproperlyConfigured):
        decrypt(PREFIX + token)


@pytest.mark.django_db
@given(
    kind=st.sampled_from(["totp", "recovery_codes", "webauthn"]),
    data=st.dictionaries(st.sampled_from(["secret", "seed", "name"]), CLEAR),
    keyed=st.booleans(),
)
@example(kind="totp", data={"secret": "a", "seed": "b"}, keyed=True)
@example(kind="recovery_codes", data={"secret": "a", "seed": "b"}, keyed=True)
@example(kind="totp", data={"secret": "a"}, keyed=False)
def test_only_the_secret_of_each_kind_is_enciphered_and_once(kind, data, keyed, settings):
    settings.CREDENTIAL_KEY = Fernet.generate_key().decode() if keyed else ""
    User.objects.filter(email="ada@example.test").delete()
    person = User.objects.create_user(email="ada@example.test")
    factor = Authenticator.objects.create(user=person, type=kind, data=data)

    encipher_stored()
    factor.refresh_from_db()
    once = factor.data
    encipher_stored()
    factor.refresh_from_db()

    assert factor.data == once
    assert {name: decrypt(value) for name, value in once.items()} == data
    secret = {SECRETS[kind]} & set(data) if keyed and kind in SECRETS else set()
    assert {name for name, value in once.items() if value.startswith(PREFIX)} == secret


@given(enabled=st.booleans(), credential_key=st.sampled_from(["", "a key"]))
@example(enabled=True, credential_key="")
def test_the_deploy_check_speaks_up_only_for_two_factor_without_a_key(enabled, credential_key, settings):
    settings.MFA_ENABLED = enabled
    settings.CREDENTIAL_KEY = credential_key

    assert len(second_factors_have_a_key(None)) == (enabled and not credential_key)
