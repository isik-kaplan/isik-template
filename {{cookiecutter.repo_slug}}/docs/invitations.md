# Invitations and join links

Two ways to let somebody in, both in the admin under **People**:

- An **invitation** goes to one person by email. It can make them staff, put them in groups and give them permissions as
  they sign up. The mail and the page its link opens say who invited them and what they will arrive with, and they may
  decline.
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

## Confirming the address

Everybody else confirms their address by a mailed link. Whoever signs up through an invitation for one address is mailed
a code instead, to type where they signed up. A link would do harm here: somebody the invitation was passed on to could
sign up with the invited address, and its owner, who expects an invitation, would open the link and let them in.

The code lasts 15 minutes and three tries, and two more can be asked for. After that, logging in mails a new one, at most
every three minutes. It is `apps/invitations/address_code.py`, and its mail `templates/invitations/email/address_code/`.

## Without a mail server

While the backend's mail goes to its console (`DEBUG` on, or `{{ cookiecutter.config_prefix }}__EMAIL__BACKEND=console`), nobody gets the mail. The
admin then shows the invitation's link right after you send it, to copy and hand over yourself. It is shown that once, and
only there: not in the list, the invitation's page or its history. The mail printed to the backend's logs holds it too, as
every mail there does. If it is lost, withdraw the invitation and send another.

Whoever signs up through it still has to confirm their address by a mail that only reaches the logs. Set up a mail
provider before inviting people for real.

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

- An invitation's token exists only in its mail, or in the link shown when no mail is sent: the database keeps a
  digest. If it is lost, withdraw the invitation and send another.
- By default the person must sign up with the address invited. Unticking that lets whoever holds the link use it.{% if cookiecutter.social_login != "excluded" %}
  Through a provider, only that address is kept, and it is confirmed by the code unless the provider has confirmed it.{% endif %}
- **Nobody** in **Who may sign up** shuts out the invited too.
- An answered invitation and a used join link are kept, so who let whom in stays known. Revoke a link to shut it.
