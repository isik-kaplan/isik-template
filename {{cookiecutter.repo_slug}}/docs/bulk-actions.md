# Bulk actions

Most lists in the admin let staff tick several rows and act on them at once: deactivate people, delete groups, pause
tasks{% if cookiecutter.invitations != "excluded" %}, withdraw invitations{% endif %}{% if cookiecutter.personal_access_tokens != "excluded" %}, revoke tokens{% endif %}. Each action is confirmed in a dialog that says how many rows it
reaches, and does nothing its button for one row wouldn't be allowed to do.

There is nothing to switch on: whoever may do it to one row sees the boxes.

## Adding one

The API takes the ids in one request and does all of them or none. `GroupViewSet`
(`apps/users/api/viewsets/group.py`) is the pattern:

```python
@extend_schema(request=PickedGroupsSerializer, responses={status.HTTP_204_NO_CONTENT: None})
@action(detail=False, methods=["post"], url_path="delete")
def destroy_many(self, request):
    """Deletes the picked groups; any already gone are left so."""
    asked = PickedGroupsSerializer(data=request.data)
    asked.is_valid(raise_exception=True)
    with transaction.atomic():
        for group in self.get_queryset().filter(pk__in=asked.validated_data["ids"]):
            self.perform_destroy(group)
    return Response(status=status.HTTP_204_NO_CONTENT)
```

Give the action what the one-row act has: a place in `reauthentication_acts` if that asks for a proof, and a
`NoPrecondition(reason=...)`, since a list carries no versions.

On the web, `BulkSelection` (`components/app/BulkSelection.tsx`) holds what is ticked. Wrap the table in it, put a
`SelectAllBox` in the header and a `RowBox` in each row, and offer the actions above:

```tsx
export function GroupsBulkActions() {
  const { t } = useClientTranslation(['auth'])
  const remove = useBulkAct('groups:delete-picked', (ids, key) => createApi(apiOrigin()).deleteGroups(ids, key), {
    success: t('auth:groupsDeleted'),
    failure: t('auth:groupsBulkError'),
  })
  return (
    <BulkActions
      count={(picked) => t('auth:adminPicked', { count: picked })}
      actions={[
        {
          label: t('auth:groupsDelete'),
          confirm: { title: t('auth:groupsDeleteTitle'), description: t('auth:groupsDeleteHint') },
          destructive: true,
          run: remove,
        },
      ]}
    />
  )
}
```

`useBulkAct` (`lib/bulkAct.ts`) sends the ids, says how it went, reads the page again, and finishes the act when the
person comes back from proving who they are. Where there is no bulk endpoint, `eachOf` beside it calls the one-row one
for each id.

## Watch out for

- A selection is one page's rows. The `Picked...Serializer` takes 100 ids at most, which is a page.
- Go through `perform_destroy()` or `save()` for each row, not a queryset's `delete()`, so the rules and history hold.
