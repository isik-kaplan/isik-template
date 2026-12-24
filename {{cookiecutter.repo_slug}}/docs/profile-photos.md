# Profile photos

People may put a photo on their profile. It is cropped to a square and shown to them, and to whoever may see their
account. Staff holding `users:manage:user` can take one down from the person's page, which is audited as
`profile_photo.removed`.

## Switching it

`{{ cookiecutter.config_prefix }}__ACCOUNTS__PROFILE_PHOTO`: `on`, `off` or `site`, `{{ cookiecutter.profile_photo }}` here by default. Off, the photos already there are
hidden, not deleted. `site` leaves it to staff: see [site settings](site-settings.md).

## How it works

`apps/users/profile_photo.py` reads the upload, a JPEG, PNG or WebP of 10 MB at most, and draws a new 512-pixel JPEG from
it. Nothing else the file held is kept, such as where it was taken. The file goes with its row: replaced, removed, or
when the account is deleted.

## Showing one

`photo_path(person)` is where the API serves somebody's photo, or `None` for nobody's or while photos are off:

```python
from apps.users.profile_photo import photo_path


def get_author_photo(self, post):
    return photo_path(post.author)
```

On the web, `photoUrl()` (`lib/photoUrl.ts`) makes it an address the browser can load, and `PersonPhoto`
(`components/app/PersonPhoto.tsx`) shows it beside the person's name:

```tsx
<PersonPhoto name={post.author_label} photo={await photoUrl(post.author_photo)} size="sm" />
```

## Watch out for

- A photo is served to signed-in people who may see that account, never publicly. To show authors to everybody, open
  `photo` in `apps/users/api/viewsets/profile_photo.py` to them first.
- `photo_path()` reads `person.photo`: add `select_related("photo")` to a list, or it asks once per row.
