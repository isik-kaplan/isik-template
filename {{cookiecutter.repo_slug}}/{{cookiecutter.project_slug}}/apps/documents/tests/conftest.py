import pytest
from django.contrib.auth.models import Permission as PermissionRow

from apps.documents.models.document import Document
from apps.users.permissions import Permission
from apps.users.tests import conftest as users


# Shared with the users app's tests.
alice = users.alice
signed_in = users.signed_in


def tiptap(text):
    """A document of one paragraph, in the schema the editor writes."""
    paragraph = {"type": "paragraph", "content": [{"type": "text", "text": text}]}
    return {"format": "tiptap", "doc": {"type": "doc", "content": [paragraph]}}


def published(key="terms-of-service", text="The terms.", language="en", label=None, **version_fields):
    """A document with one published version holding one text."""
    document, _ = Document.objects.get_or_create(key=key)
    version = document.new_draft(label=label)
    for name, value in version_fields.items():
        setattr(version, name, value)
    version.save()
    version.texts.create(language=language, body=tiptap(text))
    version.publish()
    return version


@pytest.fixture
def looking(signed_in):
    """Staff with no permission: they read every version and change none."""
    signed_in.is_staff = True
    signed_in.save(update_fields=["is_staff"])
    return signed_in


@pytest.fixture
def writer(looking):
    """Staff who may draft, publish and delete."""
    looking.user_permissions.add(PermissionRow.objects.get(codename=Permission.DOCUMENTS_MANAGE_LEGAL))
    return looking
