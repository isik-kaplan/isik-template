"""A store's payload as staff may read it."""

from apps.common.logging.redaction import REDACTED


SECRET_WORDS = ("authorization", "credential", "password", "receipt", "secret", "signature", "token")
# Whatever the app attached to its customer, push tokens and addresses included: named, never shown.
ATTACHED = "subscriber_attributes"


def without_secrets(value):
    if isinstance(value, list):
        return [without_secrets(each) for each in value]
    if isinstance(value, dict):
        return {name: _shown(name, each) for name, each in value.items()}
    return value


def _shown(name, value):
    if name == ATTACHED and isinstance(value, dict):
        return dict.fromkeys(value, REDACTED)
    if name == ATTACHED or any(word in name.lower() for word in SECRET_WORDS):
        return REDACTED
    return without_secrets(value)
