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
to English, on a sheet with a bar that stays in view: a menu of what is on the page, and the other documents. It says a
document has not been added yet while nothing is published. Every published version keeps an address of its own,
`/docs/legal/<slug>/v<label>`, and downloads as Markdown or plain text from
`GET /v0/documents/<slug>/versions/<label>/download/`, which no page links. The footer links every document; signup (password{% if cookiecutter.social_login != "excluded" %} or social{% endif %}{% if cookiecutter.include_mobile %}, web and mobile{% endif %})
says continuing means agreeing to them, and records an `Acceptance` of each version in force, in the language read.
No legal text ships: [SETUP.md](../SETUP.md#7-legal-documents) covers writing it.

## A new version

Publishing one mails everybody who has an active account, once: which document, what changed (the version's note), the
page of that very version, and the day it is in force from when that lies ahead. Nothing more is sent on that day. It is
a service mail, so nobody can turn it off, and it goes out for every version, the first one too. An account made since
isn't mailed, nor one whose address was never confirmed.

The scheduled task `mail_new_legal_versions` writes a hundred mails a minute for each version, so sign-in codes never
wait long behind them: 10,000 accounts take under two hours. `VersionMailing` keeps how far it got in the same
transaction, so a crash or a retry goes on where it stopped. Staff may pause it in the admin's **Scheduled tasks**.

A version that **requires agreement** (`requires_reacceptance`) also has the web{% if cookiecutter.include_mobile %} and the app{% endif %} ask everybody who hasn't
agreed to it, accounts that never agreed to anything included, before they go on. The server only says what is left and
records the answer (`/v0/document-agreements/`); it refuses no other request, so an older app goes on working. It asks
once the version is in force, never before.

A later version that doesn't require agreement leaves an earlier one owed: somebody who never agreed to version 3 is
still asked once version 4 only corrects its spelling. They agree to the version in force, 4, and are told what changed
in both. Without a requirement since the version they agreed to, they get the mail alone.

What they see is one screen in place of the page they opened: each document that is left, what changed in it, a link to
its full text and a box to tick, and one **Continue** button once all are ticked. The address stays, so agreeing opens
what they came for. It comes after a birth date and a second factor, where those are asked for.

- **Not asked:** in the admin, and while support is signed in as somebody.
- **Without agreeing** people can still sign out and read the documents. Where those are on, they can also{% if cookiecutter.data_export != "excluded" %} download
  their data and{% endif %} delete their account.
- **If the list can't be read** nobody is held up: the page opens, and the next one asks again.
- **When it asks:** the browser does, once a full page load and again on a page opened five minutes later, so no page
  waits for it. The page can show for a moment first.{% if cookiecutter.include_mobile %} The app asks when it opens and after signing in, on the same terms.{% endif %}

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
- "Requires agreement" starts ticked on a new version. Untick it for a change nobody needs to agree to.
- The note is mailed as it was written, in one language, to everybody.
- Don't list cookies in the privacy policy. Link `/docs/storage`, which lists what the site really stores: see
  [cookies](cookies.md).
- A document taken out of the declarations loses its page, and keeps its versions and who agreed to them.
