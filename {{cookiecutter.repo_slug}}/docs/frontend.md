# Pages and screens

A page says what it shows. Shared pieces do the rest: the filters, the table, the buttons and what they say, saving,
and coming back after somebody proved who they are. All of it is in `{{ cookiecutter.project_slug }}-frontend/apps/web/src`.

| To make | Use |
| --- | --- |
| A list, with filters, sorting and bulk actions | `listPage` |
| One row's page, or the page making a new one | `detailPage`, `newPage` |
| A list on another row's page | `listing`, with `rowsOf` |
| A button that does something | `act` |
| The same for several rows at once | `bulkActs` |
| A form for a row | `useRecord` with `RecordForm` and its fields |
| Anything else that asks the API | `usePageAct`, in a hook of its own |

A field, filter or sort the API doesn't have is a type error. Every shorthand also takes a plain function or element, so
one odd column doesn't mean leaving the rest behind.

## A list

First what a kind of row is, once for all its pages, in `app/admin/labels/resource.ts`:

```ts
export const labels = resource({
  list: 'labels', // the API client's method
  one: (api, id) => api.label(id),
  path: '/labels',
  see: maySeePeople,
  change: mayManagePeople,
  named: (label) => label.name,
  words: (t) => ({ title: t('auth:labelsTitle'), empty: t('auth:labelsEmpty') /* ... */ }),
})
```

Then the page:

```tsx
export default listPage(labels, {
  filters: (by) => [by.search(), by.date({ name: 'created_after', label: t('auth:labelsSince') })],
  sort: ['name', 'created_at'],
  fields: (show, { t, me }) => [
    show.own('name', t('auth:adminColumnName')), // leads to the row's own page
    show.moment('created_at', t('auth:adminColumnCreated')),
    maySeePeople(me) && { label: t('auth:adminPeople'), cell: (label) => <People of={label} /> },
  ],
  bulk: { may: mayManagePeople, acts: () => <LabelsBulkActions /> },
})
```

Whatever isn't for this visitor is `false` in the list. The kinds of `show` are in
`components/app-admin/pages/fields.tsx`; add one there when a second page needs it.

## One row

```tsx
export default detailPage(labels, {
  actions: ({ row, etag }) => <DeleteLabel id={row.id} etag={etag} />,
  fields: (show, { t }) => [show.text('reason', t('auth:labelReasonLabel'))],
  children: ({ row, etag }) => <LabelForm key={etag} label={row} etag={etag} />,
})
```

## A button

In a file starting with `'use client'`:

```tsx
export const DeleteLabel = act({
  name: 'labels:delete', // unique: it finds the act again after a proof
  call: (api, { id }: { id: string; etag: string | null }, { headers }) => api.deleteLabel(id, headers),
  version: ({ etag }) => etag,
  words: (t) => ({
    label: t('auth:labelDelete'),
    done: t('auth:labelDeleted'),
    failed: t('auth:labelDeleteError'),
    ask: { title: t('auth:labelDeleteTitle'), hint: t('auth:labelDeleteHint') },
  }),
  destructive: true,
  next: () => '/labels',
})
```

Leave `ask` out for a button that acts at once, `version` out for something that names none, and `next` out to read the
page again. What a button is given is kept while somebody proves who they are, so never give it a secret.

## A form

`useRecord` makes, saves and deletes; `RecordForm` lays it out. `components/app-admin/LabelForm.tsx` is one in full.

## A screen people use

The logic is a hook, `lib/use<Screen>.ts`, and the component is only the look: `useLogin` and `LoginForm`, `useEmails`
and `EmailsList`.{% if cookiecutter.include_mobile %} The app does the same, with hooks of the same names in `apps/mobile/lib/`.{% endif %} To give a screen another look,
write another component on the same hook.

## Pictures

`Tree` is a small drawn tree, for an empty list or while something loads. `PaintedTree` is a whole one in watercolor, for
a page with room, as the 404 has. Nothing is downloaded for it: the browser paints it from a seed, and the same seed
always gives the same tree.

```tsx
<PaintedTree seed={project.slug} season={Season.AUTUMN} className="w-72" />
```

Without `season` the seed picks one. `lib/paint/seasons.ts` holds the colors.

The profile and the admin have branches and splashes behind every page, painted from its address. Each person can turn
them off, keep to one season, or add brush strokes and a wash, with the brush in the top bar or under **Settings** in
their profile; a cookie keeps it. Buttons at the top right of a page need that corner, so a branch hangs there only on
the pages `DashboardShell` is given as `hangs`.

## Bringing an older page over

1. Write its `resource.ts`, and turn the page into `listPage` or `detailPage`. Keep the page's tests as they are: one that
   has to change says the page changed.
2. Turn each button into an `act`, and delete its component's own key, toast and refresh.
3. Move a screen's state and requests into a hook, and leave the markup.

`pagesAreComposed.test.ts` fails for a page that builds its own table, or a component that asks the API itself.

## Watch out for

- `resource.ts` is read by server pages and by client forms, so it never imports `serverApi`.
- Next can't hand a function from the server to the browser. That is why an act is a component made in a client file.
