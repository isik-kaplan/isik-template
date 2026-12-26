# References in a text

A rich text can name something else in the app: another document now, a person or an order once you declare them.
Whoever writes types `@` and picks from a search. The text then shows what is named as it is today, with a link there.
{%- if cookiecutter.legal_documents != "excluded" %}

## Documents

The [legal documents](legal-documents.md) can name each other, in three ways. The arrow beside a result, or the right
arrow key, lists them:

- **Link to the latest version**: always leads to the version in force, in a published text too.
- **Link to the version in force on publishing**: keeps leading to that very version.
- **Version number on publishing**: its number, linked to it.

The last two freeze as the text is published, so what people agreed to doesn't change under them. Publishing is refused
while the document named has no version in force yet.
{%- endif %}

## Naming something else

Declare it in the app's `references.py`, and import that file in `apps/references/declarations.py`:

```python
@referenceable("person", label=_("Person"))
class PersonReference(Reference):
    viewset = UserViewSet
    shows = {"name": Show(lambda person: Link(label(person), f"/users/{person.pk}"), label=_("Name"))}
    mention = ["@", Mention("[[", closes="]]")]
```

Then list it on each field that takes it: `RichTextField(references=["document", "person"])`. The editor needs no change.

- **Who finds what.** With `viewset`, its permissions, rows, search and filters decide. Without one, `queryset(user)` says
  which rows somebody finds, and `search` which fields are searched. With neither, nobody finds any. Override
  `matching(rows, q)` to search what no column holds.
- **Its filters.** Those of the viewset's filterset stand above the results, with the mouse or by Alt+Down, the arrow keys
  and Enter: a choice, a yes or no, or a field for anything else. One that picks a row, a foreign key's say, isn't drawn,
  as nobody types a row's id; give it `choices` of your own to offer it.
- **What is shown.** Each of `shows` is a function of the row, giving a text or a `Link`. The first is what a pick puts in.
  In a field with `snapshot_when` each freezes with the text, unless it says `frozen=False`.
- **Without a query for each.** A text's references of one kind are fetched together, and so are those of every text in
  a list the API answers with. If a show reads something related,
  an order's customer say, fetch that along: override `resolve(ids)` and call `prefetch_related_objects` on the rows it
  returns.
- **How it is typed.** `mention` is one opening, one with a closing, or several of either. `@` when left out.
- **What becomes one by itself.** See [below](#a-text-that-becomes-a-reference-by-itself). Nothing does until you say so.
- **Who sees it.** A reader who couldn't find the row reads its last known text, without the link. Set `hidden_text` to
  show them that instead, or write `visible_to(reader, target)`.

## A text that becomes a reference by itself

```python
from isik.django.apps.common.db.richtext.typed import Typed

class OrderReference(Reference):
    typed = Typed(r"ORD-([0-9]+)", field="number")
```

Typing `ORD-1042` and going on, or pasting it, turns it into a reference to order 1042. One undo gives the text back.

- **What is looked up.** The part in brackets, or the whole text without any, in `field`. `find=` takes a function of the
  rows and the texts instead, giving `(text, row)` pairs. `typed` may be a list of several.
- **What the pattern may hold.** Letters and signs, `[0-9]` and the like, `(a|b)`, `?`, `+`, `*` and `{2,4}`. The next
  character has to say whether a repeat goes on, so that no text is slow to match: `[A-Z]+-[0-9]+` is fine, and
  `[0-9]+[0-9]{4}` is refused. The server says what is wrong with a pattern as it starts.
- **Where it holds.** Everywhere the kind may be named. A field says otherwise with `Referenced("order", typed=[])`.
- **When it stays text.** When it names nothing, or several rows, or one the writer can't find, and it doesn't say which.
  So does a part of something longer, like `ORD-10-5`, and anything in code or a link.
- **A long paste** is asked about 100 texts at a time: `typed_limit` in `apps/references/api/viewsets/reference.py`, with
  `typedLimit` in `packages/api/src/client.ts` to match.

## Doing something when it is named

```python
    def when_referenced(self, target, by):
        # by.row holds the text, by.field is the field, by.user saved it, or None.
        raise_notice(NAMED_YOU, snapshot={"user": str(target.pk), "by": label(by.user) if by.user else ""})

    def when_no_longer_referenced(self, target, by): ...
```

`NAMED_YOU` here is a [notification](notifications.md#adding-a-kind) you declare. Each runs once, after the save commits;
in a field that freezes, only once the text is published. `when = Moment.SAVE` runs it on drafts too, and
`act_again = True` again when something taken out is named again. One that fails leaves the save alone, and
`repair_reference_uses` tries it again that night. `on_delete = OnDelete.REFUSE` keeps a row from being deleted while a
text names it.

`uses_of(row)` from `isik.django.apps.references.uses` gives the texts naming a row, and `holders_of(...)` the rows they
are on: say yourself who may see those.
{%- if cookiecutter.legal_documents != "excluded" %} The admin's page of a legal document lists them under **Named in**.{% endif %}

## What is kept

The text keeps only the kind, the id, the way it is shown and its last known text, never an address. The server writes
that text on each save and refuses a row the writer couldn't find, whatever the editor sent.

On the web, `RichTextEditor` takes `references`: where to search (`createApi(apiOrigin()).references(field)`), what the
saved text's own references show now (`references` beside it in the API), and a callback for one just put in.
`components/app-admin/LegalVersionEditor.tsx` has all three.
