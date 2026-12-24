# Legal documents

The terms and policies signing up agrees to: written in the admin, shown on the web{% if cookiecutter.include_mobile %} and in the app{% endif %}, and recorded for each person
who agrees.

## Switching it

{% if cookiecutter.legal_documents == "none" -%}
This project was generated with none, so signup asks nobody to agree to anything. To start using them, declare one as
below, set `LEGAL_DOCUMENTS_ENABLED = True` in `{{ cookiecutter.project_slug }}/{{ cookiecutter.project_slug }}/settings.py` and
`{{ cookiecutter.config_prefix }}__LEGAL_DOCUMENTS__ENABLED: "true"` in the `frontend` service of `docker-compose.yml`, and turn on
[attachments](attachments.md), whose images they show.
{%- else -%}
`{{ cookiecutter.config_prefix }}__LEGAL_DOCUMENTS__ENABLED`, {{ "on" if cookiecutter.legal_documents_enabled == "on" else "off" }} by default. Off, signup agrees to nothing and the pages
are gone; what was written stays. They need [attachments](attachments.md) on, whose images they show.
{%- endif %}

## How it works

`apps/documents/declarations.py` declares which documents there are, one
`LegalDocument` each with its slug and title; each gets a row after `migrate`, and the web{% if cookiecutter.include_mobile %} and mobile apps list{% else %} app lists{% endif %} them from
`GET /v0/documents/`, titled in the reader's language. Their text lives in the database (isik's documents app, owned here as
`apps.documents`): numbered versions per document, a draft until published and frozen after, one rich text per language in
the Tiptap editor's own JSON.

Staff read them in the admin's **Legal documents**; `documents:manage:legal` drafts, publishes (optionally
ahead of an "in force from" date) and deletes drafts. Each document's page shows the version in force, falling back
to English, offers every published version as a Markdown or plain-text download, and says a document has not been
added yet while nothing is published. The footer links every document; signup (password{% if cookiecutter.social_login != "excluded" %} or social{% endif %}{% if cookiecutter.include_mobile %}, web and mobile{% endif %})
says continuing means agreeing to them, and records an `Acceptance` of each version in force, in the language read.
No legal text ships: [SETUP.md](../SETUP.md#7-legal-documents) covers writing it.

## Adding a document

```python
# apps/documents/declarations.py
class LegalDocuments:
    REFUND_POLICY = LegalDocument("refund-policy", _("Refund Policy"))
```

After `migrate` it is in the admin. Published, it is at `/docs/legal/refund-policy`, in every footer and in what signup
agrees to.

## Watch out for

- A published version can't change. Fix a mistake with a new version.
- Don't list cookies in the privacy policy. Link `/docs/storage`, which lists what the site really stores: see
  [cookies](cookies.md).
- A document taken out of the declarations loses its page, and keeps its versions and who agreed to them.
