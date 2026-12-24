# Invitations and join links

Two ways to let somebody in, both in the admin under **People**:

- An **invitation** goes to one person by email. It can make them staff, put them in groups and give them permissions as
  they sign up. They see who invited them and may decline.
- A **join link** is a link anybody may sign up through, with an optional end and number of uses. It gives nothing beyond
  the account.

They matter most while [site settings](site-settings.md) let in **Only the invited**: then these are the only way to make an
account.

## Switching it

`{{ cookiecutter.config_prefix }}__INVITATIONS__ENABLED`, {{ "on" if cookiecutter.invitations == "on" else "off" }} by default. Off, none is issued and none works; the ones
made stay.

## Who may

- `invitations:issue:invitation` invites and withdraws. It can give only what its holder may grant
  themselves, and that is checked again when the person signs up.
- `invitations:issue:public_invitation` makes, changes and revokes join links.
- Staff see both lists.

## Inviting from code

```python
from apps.invitations.mail import send_direct_invitation
from apps.invitations.services import issue_direct_invitation
from apps.users.names import label

invitation, token = issue_direct_invitation(email="ada@example.com", issued_by=staff, groups=[editors])
send_direct_invitation(invitation, token=token, invited_by=label(staff))
```

It raises `InvitationError` for an address that already has an account. The mail is
`templates/invitations/email/direct_invitation/`.

`apps/invitations/receivers.py` spends the invitation when the signup is saved, so a signup that fails spends nothing.

## Watch out for

- An invitation's token exists only in its mail: the database keeps a digest. If the mail is lost, withdraw the
  invitation and send another.
- By default the person must sign up with the address invited. Unticking that lets whoever holds the link use it.
- **Nobody** in **Who may sign up** shuts out the invited too.
- An answered invitation and a used join link are kept, so who let whom in stays known. Revoke a link to shut it.
