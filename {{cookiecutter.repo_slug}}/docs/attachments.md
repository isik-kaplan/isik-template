{%- set legal = cookiecutter.legal_documents not in ("none", "excluded") -%}
# Attachments and the rich text editor

Images kept in libraries, and an editor that puts them in a text. In the admin, **Attachments** lists every image, with
what shows it, and **Libraries** the places they are kept, each with its rules and
its files.
{%- if cookiecutter.legal_documents != "excluded" %} The [legal documents](legal-documents.md) are written with both.{% endif %}

## Switching it

`{{ cookiecutter.config_prefix }}__ATTACHMENTS__ENABLED`, {{ "on" if cookiecutter.__attachments == "on" else "off" }} by default. Off, nothing is uploaded, listed or served, and
every file stays.{% if legal %} The legal documents need it on.{% endif %} Uploading, renaming and deleting take
`attachments:manage:attachment`; staff see the lists.

## Libraries

A library is declared in `apps/attachments/libraries.py`, with who may add to it, what it takes and how long an unused
file is kept:

```python
BLOG = declare_library(
    "blog",
    label=_("Blog"),
    add_permission=Permission.ATTACHMENTS_MANAGE_ATTACHMENT,
    content_types=IMAGES,
    max_size=MAXIMUM_SIZE,
    sweep_after=timedelta(days=30),
)
```

A file can sit in several, and every one's rules hold for it. `sweep_unused_attachments` deletes, daily, what no text has
shown for that long. Without `sweep_after` a library keeps its files for good.

## A rich text field of your own

On the backend, the text is a `RichTextField`, saved as the editor's own JSON and checked against
`richtext/tiptap-schema.json`:

```python
from isik.django.apps.common.db.richtext.fields import RichTextField

from apps.attachments.libraries import BLOG


class Post(BaseModel):
    body = RichTextField(
        attachment_libraries=[BLOG],
        help_text=_("What the post says."),
        db_comment="The post's text, as the editor's JSON.",
    )
```

On the web, `RichTextEditor` (`components/app/RichTextEditor.tsx`) writes it:

```tsx
<RichTextEditor label={t('posts:body')} content={body} onChange={setBody} uploadImage={uploadImage} pickImage={pickImage} />
```

`uploadImage` stores a file and answers its id and URL; `pickImage` finds images already in the field's libraries. Leave
either out and its button goes.
{%- if cookiecutter.legal_documents != "excluded" %} `components/app-admin/LegalVersionEditor.tsx` has both, and the
serializer that goes with them is `apps/documents/api/serializers/document_text.py`.

A field can also offer **variables**, values the backend fills in, such as the company's name. They are declared on the
field, as in `apps/documents/models/document_text.py`, and offered in the editor on typing two braces.
{%- endif %}

What a text may hold is `lib/richTextExtensions.ts`. After changing it, `npm run richtext:schema` in
`{{ cookiecutter.project_slug }}-frontend/apps/web` rewrites the backend's schema, and pre-commit does it for you.

## Watch out for

- Images only, by what their bytes are: PNG, JPEG, GIF or WebP, 10 MB at most. SVG is left out because it can run script.
{%- if cookiecutter.legal_documents != "excluded" %}
- An image is public once a published legal text shows it, and only then. For a text of your own, extend `_published()` in
  `apps/attachments/api/viewsets/attachment.py`, or its readers get a 404.
{%- else %}
- Only holders of the permission and staff are served an image. For a text the public reads, let its images through in
  `file()` of `apps/attachments/api/viewsets/attachment.py`.
{%- endif %}
- An image in use can't be deleted. A queryset's `update()` on a rich text field doesn't record what it shows: save rows.
- `components/app/Editor.tsx` is a plainer editor that reports HTML and knows nothing of attachments.
