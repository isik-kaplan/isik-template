"""Every kind of row a rich text can name: each app's `references.py`, imported here to register what it declares. A
field takes the kinds it lists, `RichTextField(references=["document"])`. See docs/references.md."""
{%- if cookiecutter.legal_documents != "excluded" %}

from apps.documents import references  # noqa: F401
{%- endif %}
